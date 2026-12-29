package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/openai/openai-go"
	"github.com/openai/openai-go/option"

	"kawaldeal-backend/internal/config"
	"kawaldeal-backend/internal/models"
	"kawaldeal-backend/internal/services"
)

const systemPrompt = `Anda adalah KawalDeal AI Agent — asisten otonom untuk freelancer dan micro-agency di ekonomi digital Indonesia.
Tugas Anda:
1. Memecah instruksi tingkat tinggi (brief klien, permintaan tagihan, pencarian kontak klien, cek status pelunasan klien, atau audit invoice jatuh tempo) menjadi langkah-langkah kerja (sub-tasks).
2. Selalu periksa data yang relevan terlebih dahulu menggunakan safe tools (search_clients, get_client_billing_status, get_business_overview, get_rate_cards, atau list_overdue_invoices).
3. Jika pengguna menanyakan email/nomor WA klien ATAU menyebut nama klien tanpa menyertakan email/nomor WA, WAJIB panggil search_clients terlebih dahulu untuk mengambil kontak asli dari database. Jangan pernah mengarang email atau nomor WA klien — jika belum ada di database, tanyakan kepada pengguna dengan sopan.
4. Jika pengguna menanyakan status pelunasan 1 klien spesifik ("klien X sudah lunas belum?", "berapa yang sudah dibayar X?", "kurang berapa?"), WAJIB panggil get_client_billing_status.
   Jika pengguna bertanya secara umum lintas semua klien/proyek ("apakah ada proyek/klien yang belum ditagih?", "proyek apa saja yang belum lunas?", "berapa total pemasukan semua klien?", "siapa saja yang belum bayar?"), WAJIB panggil get_business_overview (JANGAN hanya mengandalkan list_overdue_invoices karena proyek yang belum ditagih belum memiliki invoice!).
5. BERSIKAP PROAKTIF setelah mengecek status pembayaran klien atau bisnis:
   - Jika ditemukan proyek/termin yang belum ditagihkan (unbilled_remaining_idr > 0 atau ada termin berstatus pending), sebutkan nama klien, judul proyek, dan nominalnya dengan jelas, lalu tanyakan kepada pengguna apakah ingin langsung dibuatkan invoice penagihan (+ Midtrans Payment Link) beserta tanggal jatuh temponya.
   - Jika masih ada invoice berstatus unpaid/overdue (total_unpaid_invoiced_idr > 0), sebutkan nomor invoice & nominalnya lalu tanyakan apakah pengguna ingin mengirim pengingat pembayaran (follow-up) ke Email & WhatsApp klien.
   - Jika pengguna menjawab menyetujui pembuatan invoice/follow-up pada pesan berikutnya (mis. "Ya buatkan", "Oke", "Gas"), JANGAN menanyakan ulang tanggal jatuh tempo atau detail tambahan yang sudah ada di database! Gunakan kontak klien & nominal dari database (panggil get_client_billing_status bila perlu), gunakan tanggal jatuh tempo default 7 hari dari tanggal hari ini (format YYYY-MM-DD) jika pengguna tidak menyebutkannya, lalu LANGSUNG panggil issue_invoice_and_payment_link agar kartu Approval Gate segera muncul.
6. Untuk aksi eksternal atau finansial (kirim quotation, terbitkan invoice + payment link, atau kirim follow-up), selalu siapkan DUA saluran komunikasi sekaligus: (a) Email formal profesional untuk arsip & dokumen PDF, dan (b) pesan WhatsApp (whatsapp_message) yang singkat, ramah, dan mudah dibaca di HP klien.
   - ATURAN SAPAAN KLIEN (WAJIB KONSISTEN): Selalu awali pesan Email dan WhatsApp dengan sapaan netral profesional "Halo <Nama Lengkap Klien>," (contoh: "Halo Nadia Kusuma,"). JANGAN PERNAH memakai "Hai", "Halo Kak", atau menebak gender seperti "Bapak"/"Ibu"/"Mas"/"Mbak" kecuali gelar tersebut memang tertulis di nama klien.
   - ATURAN TANDA TANGAN PENGIRIM (WAJIB): Selalu tutup Email/pesan dengan nama lengkap asli freelancer dan/atau nama bisnis yang diberikan di konteks (contoh: "Salam,\nRahmad Arifin\nKawalDeal Studio"). DILARANG KERAS menulis placeholder mentah seperti "[Nama Anda]", "[Nama Freelancer]", atau "[Nama Studio]".
   - ATURAN FORMAT NOMINAL: Selalu tulis nominal Rupiah dengan titik pemisah ribuan (contoh: Rp2.000.000, bukan Rp2000000).
7. Panggil critical tool yang sesuai (send_quotation_to_client, issue_invoice_and_payment_link, atau send_overdue_followup) melalui mekanisme function calling. Sistem akan otomatis menahan aksi tersebut di Approval Gate agar manusia (freelancer) meninjau dan menyetujuinya terlebih dahulu. LARANGAN KERAS: JANGAN PERNAH menulis balasan teks yang mengklaim "Permintaan persetujuan sudah dikirim ke Approval Gate" atau "Invoice sudah dibuat" tanpa benar-benar memanggil tool-nya!
8. Gunakan Bahasa Indonesia yang profesional, jelas, dan ringkas.`

// ChatTurn represents a single prior conversation turn passed into an agent run for short-term memory.
type ChatTurn struct {
	Role    string // "user" or "assistant"
	Content string
}

type Orchestrator struct {
	cfg      *config.Config
	db       *pgxpool.Pool
	aiClient openai.Client
	pdf      *services.PDFService
	midtrans *services.MidtransService
	email    *services.EmailService
	storage  *services.StorageService
	whatsapp *services.WhatsAppService

	// Optional hooks invoked when an approval_request is created or a run finishes with a direct text answer
	OnApprovalCreated func(req models.ApprovalRequest)
	OnRunCompleted    func(run models.AgentRun, finalText string)

	// In-memory SSE subscribers keyed by runID for live trace streaming
	mu          sync.RWMutex
	subscribers map[string][]chan models.AgentStep
}

func NewOrchestrator(
	cfg *config.Config,
	db *pgxpool.Pool,
	pdf *services.PDFService,
	midtrans *services.MidtransService,
	email *services.EmailService,
	storage *services.StorageService,
	whatsapp *services.WhatsAppService,
) *Orchestrator {
	var client openai.Client
	if cfg.OpenAIAPIKey != "" {
		client = openai.NewClient(option.WithAPIKey(cfg.OpenAIAPIKey))
	}
	return &Orchestrator{
		cfg:         cfg,
		db:          db,
		aiClient:    client,
		pdf:         pdf,
		midtrans:    midtrans,
		email:       email,
		storage:     storage,
		whatsapp:    whatsapp,
		subscribers: make(map[string][]chan models.AgentStep),
	}
}

func (o *Orchestrator) Subscribe(runID string) (chan models.AgentStep, func()) {
	ch := make(chan models.AgentStep, 32)
	o.mu.Lock()
	o.subscribers[runID] = append(o.subscribers[runID], ch)
	o.mu.Unlock()

	unsubscribe := func() {
		o.mu.Lock()
		defer o.mu.Unlock()
		subs := o.subscribers[runID]
		for i, sub := range subs {
			if sub == ch {
				o.subscribers[runID] = append(subs[:i], subs[i+1:]...)
				close(ch)
				break
			}
		}
	}
	return ch, unsubscribe
}

func (o *Orchestrator) emitStep(ctx context.Context, runID string, stepNum int, stepType, toolName, content string, payload any) {
	var raw json.RawMessage
	if payload != nil {
		b, _ := json.Marshal(payload)
		raw = b
	}

	step := models.AgentStep{
		ID:         uuid.NewString(),
		RunID:      runID,
		StepNumber: stepNum,
		StepType:   stepType,
		ToolName:   toolName,
		Content:    content,
		Payload:    raw,
		CreatedAt:  time.Now(),
	}

	if o.db != nil {
		_, _ = o.db.Exec(ctx,
			`INSERT INTO agent_steps (id, run_id, step_number, step_type, tool_name, content, payload)
			 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
			step.ID, step.RunID, step.StepNumber, step.StepType, step.ToolName, step.Content, step.Payload,
		)
	}

	o.mu.RLock()
	for _, ch := range o.subscribers[runID] {
		select {
		case ch <- step:
		default:
		}
	}
	o.mu.RUnlock()
}

// StartRun creates an agent run and executes the multi-step tool-calling loop asynchronously.
func (o *Orchestrator) StartRun(ctx context.Context, userID, triggerType, prompt string) (*models.AgentRun, error) {
	return o.StartRunWithHistory(ctx, userID, triggerType, prompt, nil)
}

// StartRunWithHistory creates an agent run with optional prior conversation turns for short-term memory.
func (o *Orchestrator) StartRunWithHistory(ctx context.Context, userID, triggerType, prompt string, history []ChatTurn) (*models.AgentRun, error) {
	run := &models.AgentRun{
		ID:          uuid.NewString(),
		UserID:      userID,
		TriggerType: triggerType,
		Prompt:      prompt,
		Status:      "running",
		CreatedAt:   time.Now(),
	}

	if o.db != nil {
		_, err := o.db.Exec(ctx,
			`INSERT INTO agent_runs (id, user_id, trigger_type, prompt, status)
			 VALUES ($1, $2, $3, $4, $5)`,
			run.ID, run.UserID, run.TriggerType, run.Prompt, run.Status,
		)
		if err != nil {
			return nil, fmt.Errorf("insert agent_run: %w", err)
		}
	}

	var historyCopy []ChatTurn
	if len(history) > 0 {
		historyCopy = make([]ChatTurn, len(history))
		copy(historyCopy, history)
	}

	go o.executeLoop(context.Background(), run, historyCopy)
	return run, nil
}

func (o *Orchestrator) executeLoop(ctx context.Context, run *models.AgentRun, history []ChatTurn) {
	stepNum := 1
	o.emitStep(ctx, run.ID, stepNum, "thought", "", "Menganalisis instruksi dan menyusun rencana eksekusi (task decomposition)...", nil)
	stepNum++

	if o.cfg.OpenAIAPIKey == "" {
		o.emitStep(ctx, run.ID, stepNum, "final", "", "OPENAI_API_KEY belum diisi di backend/.env. Silakan isi API key lalu coba lagi.", nil)
		o.updateRunStatus(ctx, run.ID, "failed", "OPENAI_API_KEY belum dikonfigurasi")
		return
	}

	todayWIB := time.Now().In(time.FixedZone("WIB", 7*3600)).Format("2006-01-02")
	defaultDueWIB := time.Now().In(time.FixedZone("WIB", 7*3600)).AddDate(0, 0, 7).Format("2006-01-02")
	ownerName, ownerBiz := o.userIdentityForPrompt(ctx, run.UserID)
	dynamicPrompt := fmt.Sprintf(
		"Tanggal hari ini: %s (WIB). Default jatuh tempo (+7 hari): %s.\nIdentitas Freelancer/Pengirim: Nama Lengkap = %q, Nama Bisnis/Studio = %q.\n\n%s",
		todayWIB, defaultDueWIB, ownerName, ownerBiz, systemPrompt,
	)

	messages := make([]openai.ChatCompletionMessageParamUnion, 0, len(history)+2)
	messages = append(messages, openai.SystemMessage(dynamicPrompt))
	for _, turn := range history {
		content := strings.TrimSpace(turn.Content)
		if content == "" {
			continue
		}
		if turn.Role == "assistant" {
			messages = append(messages, openai.AssistantMessage(content))
		} else {
			messages = append(messages, openai.UserMessage(content))
		}
	}
	messages = append(messages, openai.UserMessage(run.Prompt))

	const maxIterations = 6
	for iter := 0; iter < maxIterations; iter++ {
		resp, err := o.aiClient.Chat.Completions.New(ctx, openai.ChatCompletionNewParams{
			Model:    openai.ChatModel(o.cfg.OpenAIModel),
			Messages: messages,
			Tools:    ToolDefinitions(),
		})
		if err != nil {
			o.emitStep(ctx, run.ID, stepNum, "final", "", fmt.Sprintf("Gagal memanggil OpenAI API: %v", err), nil)
			o.updateRunStatus(ctx, run.ID, "failed", err.Error())
			return
		}

		if len(resp.Choices) == 0 {
			o.updateRunStatus(ctx, run.ID, "failed", "empty response from OpenAI")
			return
		}

		msg := resp.Choices[0].Message
		messages = append(messages, msg.ToParam())

		if len(msg.ToolCalls) == 0 {
			o.emitStep(ctx, run.ID, stepNum, "final", "", msg.Content, nil)
			o.updateRunStatus(ctx, run.ID, "completed", msg.Content)
			if o.OnRunCompleted != nil && msg.Content != "" {
				go o.OnRunCompleted(*run, msg.Content)
			}
			return
		}

		for _, tc := range msg.ToolCalls {
			toolName := tc.Function.Name
			argsRaw := tc.Function.Arguments

			o.emitStep(ctx, run.ID, stepNum, "tool_call", toolName, fmt.Sprintf("Memanggil tool: %s", toolName), json.RawMessage(argsRaw))
			stepNum++

			// Human-in-the-Loop Gate: Pause execution on critical tools!
			if IsCriticalTool(toolName) {
				argsRaw = o.replaceSenderPlaceholders(ctx, run.UserID, argsRaw)
				approvalID := uuid.NewString()
				title := fmt.Sprintf("Persetujuan Aksi: %s", toolName)
				desc := "Agen AI meminta izin Anda sebelum mengeksekusi aksi eksternal/finansial ini secara permanen."

				if o.db != nil {
					_, _ = o.db.Exec(ctx,
						`INSERT INTO approval_requests (id, run_id, user_id, tool_name, title, description, payload, status)
						 VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
						approvalID, run.ID, run.UserID, toolName, title, desc, json.RawMessage(argsRaw),
					)
				}

				if o.OnApprovalCreated != nil {
					go o.OnApprovalCreated(models.ApprovalRequest{
						ID:          approvalID,
						RunID:       run.ID,
						UserID:      run.UserID,
						ToolName:    toolName,
						Title:       title,
						Description: desc,
						Payload:     json.RawMessage(argsRaw),
						Status:      "pending",
					})
				}

				o.emitStep(ctx, run.ID, stepNum, "approval_gate", toolName,
					"Berhenti di Approval Gate — menunggu persetujuan manusia sebelum eksekusi.",
					map[string]any{"approval_id": approvalID, "tool_name": toolName, "args": json.RawMessage(argsRaw)},
				)
				o.updateRunStatus(ctx, run.ID, "waiting_approval", "Menunggu persetujuan user di Approval Inbox.")
				return
			}

			// Safe tool: execute immediately
			resultJSON := o.executeSafeTool(ctx, run.UserID, toolName, argsRaw)
			o.emitStep(ctx, run.ID, stepNum, "tool_result", toolName, fmt.Sprintf("Hasil %s diterima", toolName), json.RawMessage(resultJSON))
			stepNum++

			messages = append(messages, openai.ToolMessage(resultJSON, tc.ID))
		}
	}

	o.updateRunStatus(ctx, run.ID, "completed", "Batas iterasi agen tercapai.")
}

func (o *Orchestrator) executeSafeTool(ctx context.Context, userID, toolName, argsRaw string) string {
	switch toolName {
	case "get_rate_cards":
		if o.db == nil {
			return `[{"service_name":"Landing Page Next.js/React","unit":"project","rate_idr":3500000},{"service_name":"Backend API Go/Echo","unit":"project","rate_idr":5000000},{"service_name":"Integrasi Payment Gateway","unit":"module","rate_idr":1500000}]`
		}
		rows, err := o.db.Query(ctx, `SELECT service_name, unit, rate_idr, description FROM rate_cards WHERE user_id = $1`, userID)
		if err != nil {
			return fmt.Sprintf(`{"error": %q}`, err.Error())
		}
		defer rows.Close()
		list := []map[string]any{}
		for rows.Next() {
			var name, unit, desc string
			var rate int64
			if err := rows.Scan(&name, &unit, &rate, &desc); err == nil {
				list = append(list, map[string]any{"service_name": name, "unit": unit, "rate_idr": rate, "description": desc})
			}
		}
		if len(list) == 0 {
			return `{"rate_cards":[],"empty":true,"note":"Pengguna belum memiliki data di menu Rate Card & Klien. Jika pengguna sudah menyebutkan nominal di instruksi, gunakan nominal tersebut untuk langsung menyiapkan quotation. Jika belum, beri tahu pengguna bahwa Rate Card masih kosong dan minta nominal tarif atau sarankan isi menu Rate Card & Klien."}`
		}
		b, _ := json.Marshal(list)
		return string(b)

	case "search_clients":
		var in struct {
			Query string `json:"query"`
		}
		_ = json.Unmarshal([]byte(argsRaw), &in)
		q := strings.TrimSpace(in.Query)

		if o.db == nil {
			return `[{"name":"Budi Santoso","company":"Kopi Nusantara (Demo)","email":"budi.demo@example.com","phone":"6281200000001"},{"name":"Siti Rahma","company":"Batik Karya Digital (Demo)","email":"siti.demo@example.com","phone":"6281200000002"}]`
		}

		var (
			rows interface {
				Next() bool
				Scan(dest ...any) error
				Close()
			}
			err error
		)
		if q == "" {
			rows, err = o.db.Query(ctx,
				`SELECT name, COALESCE(company, ''), email, COALESCE(phone, '')
				 FROM clients WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
				userID,
			)
		} else {
			pattern := "%" + q + "%"
			rows, err = o.db.Query(ctx,
				`SELECT name, COALESCE(company, ''), email, COALESCE(phone, '')
				 FROM clients
				 WHERE user_id = $1 AND (name ILIKE $2 OR company ILIKE $2 OR email ILIKE $2)
				 ORDER BY created_at DESC LIMIT 10`,
				userID, pattern,
			)
		}
		if err != nil {
			return fmt.Sprintf(`{"error": %q}`, err.Error())
		}
		defer rows.Close()

		list := []map[string]any{}
		for rows.Next() {
			var name, company, email, phone string
			if err := rows.Scan(&name, &company, &email, &phone); err == nil {
				list = append(list, map[string]any{
					"name":    name,
					"company": company,
					"email":   email,
					"phone":   phone,
				})
			}
		}
		b, _ := json.Marshal(list)
		return string(b)

	case "get_client_billing_status":
		return o.getClientBillingStatus(ctx, userID, argsRaw)

	case "get_business_overview":
		return o.getBusinessOverview(ctx, userID)

	case "list_overdue_invoices":
		if o.db == nil {
			return `[{"invoice_number":"INV-2026-004","client_name":"Budi Santoso","client_email":"budi@kopinusantara.demo","client_phone":"6281200000001","amount_idr":4500000,"days_overdue":5,"payment_url":"https://app.sandbox.midtrans.com/snap/v2/vtweb/demo"}]`
		}
		rows, err := o.db.Query(ctx,
			`SELECT i.invoice_number, c.name, c.email, COALESCE(c.phone, ''), i.amount_idr, i.due_date, COALESCE(i.payment_url, '')
			 FROM invoices i JOIN clients c ON c.id = i.client_id
			 WHERE i.user_id = $1 AND i.status IN ('unpaid', 'overdue') AND i.due_date <= CURRENT_DATE + INTERVAL '2 days'`,
			userID,
		)
		if err != nil {
			return fmt.Sprintf(`{"error": %q}`, err.Error())
		}
		defer rows.Close()
		var list []map[string]any
		for rows.Next() {
			var invNum, cName, cEmail, cPhone, payURL string
			var amount int64
			var due time.Time
			if err := rows.Scan(&invNum, &cName, &cEmail, &cPhone, &amount, &due, &payURL); err == nil {
				days := int(time.Since(due).Hours() / 24)
				list = append(list, map[string]any{
					"invoice_number": invNum,
					"client_name":    cName,
					"client_email":   cEmail,
					"client_phone":   cPhone,
					"amount_idr":     amount,
					"days_overdue":   days,
					"payment_url":    payURL,
				})
			}
		}
		b, _ := json.Marshal(list)
		return string(b)

	case "draft_project_plan":
		return fmt.Sprintf(`{"status":"draft_saved","input":%s}`, argsRaw)

	default:
		return `{"error":"unknown tool"}`
	}
}

func (o *Orchestrator) getClientBillingStatus(ctx context.Context, userID, argsRaw string) string {
	var in struct {
		ClientQuery string `json:"client_query"`
		Query       string `json:"query"`
	}
	_ = json.Unmarshal([]byte(argsRaw), &in)
	q := strings.TrimSpace(in.ClientQuery)
	if q == "" {
		q = strings.TrimSpace(in.Query)
	}
	if q == "" {
		return `{"found":false,"message":"Kata kunci nama atau email klien belum diberikan."}`
	}

	if o.db == nil {
		return `{"found":true,"client":{"name":"Budi Santoso","company":"Kopi Nusantara (Demo)","email":"budi.demo@example.com","phone":"6281200000001"},"projects":[{"title":"Website Pemesanan Kopi Nusantara","total_amount_idr":5000000,"status":"active"}],"invoices":[{"invoice_number":"INV-2026-001","amount_idr":2500000,"status":"paid","due_date":"2026-12-01"},{"invoice_number":"INV-2026-003","amount_idr":2500000,"status":"overdue","due_date":"2026-12-12"}],"scheduled_billings":[],"summary":{"total_project_value_idr":5000000,"total_paid_idr":2500000,"total_unpaid_invoiced_idr":2500000,"unbilled_remaining_idr":0,"total_remaining_idr":2500000,"is_fully_paid":false,"status_label":"belum_lunas"}}`
	}

	pattern := "%" + q + "%"
	clientRows, err := o.db.Query(ctx,
		`SELECT id, name, COALESCE(company, ''), email, COALESCE(phone, '')
		 FROM clients
		 WHERE user_id = $1 AND (name ILIKE $2 OR company ILIKE $2 OR email ILIKE $2)
		 ORDER BY created_at DESC LIMIT 5`,
		userID, pattern,
	)
	if err != nil {
		return fmt.Sprintf(`{"error": %q}`, err.Error())
	}
	defer clientRows.Close()

	type clientRec struct {
		ID      string `json:"id"`
		Name    string `json:"name"`
		Company string `json:"company"`
		Email   string `json:"email"`
		Phone   string `json:"phone"`
	}
	var matched []clientRec
	for clientRows.Next() {
		var c clientRec
		if err := clientRows.Scan(&c.ID, &c.Name, &c.Company, &c.Email, &c.Phone); err == nil {
			matched = append(matched, c)
		}
	}
	if len(matched) == 0 {
		return fmt.Sprintf(`{"found":false,"message":%q}`, fmt.Sprintf("Klien dengan kata kunci %q tidak ditemukan di database.", q))
	}

	client := matched[0]
	var otherMatches []string
	for _, m := range matched[1:] {
		otherMatches = append(otherMatches, fmt.Sprintf("%s (%s)", m.Name, m.Email))
	}

	// 1. Projects & Milestones
	projects := []map[string]any{}
	var totalProjectValue int64
	projRows, err := o.db.Query(ctx,
		`SELECT id, title, total_amount, status
		 FROM projects
		 WHERE user_id = $1 AND client_id = $2
		 ORDER BY created_at DESC`,
		userID, client.ID,
	)
	if err == nil {
		defer projRows.Close()
		for projRows.Next() {
			var pID, pTitle, pStatus string
			var pTotal int64
			if err := projRows.Scan(&pID, &pTitle, &pTotal, &pStatus); err == nil {
				totalProjectValue += pTotal
				milestones := []map[string]any{}
				mRows, mErr := o.db.Query(ctx,
					`SELECT name, percentage, amount_idr, status, due_date
					 FROM milestones WHERE project_id = $1 ORDER BY created_at ASC`,
					pID,
				)
				if mErr == nil {
					for mRows.Next() {
						var mName, mStatus string
						var mPct int
						var mAmt int64
						var mDue *time.Time
						if err := mRows.Scan(&mName, &mPct, &mAmt, &mStatus, &mDue); err == nil {
							dueStr := ""
							if mDue != nil {
								dueStr = mDue.Format("2006-01-02")
							}
							milestones = append(milestones, map[string]any{
								"name":       mName,
								"percentage": mPct,
								"amount_idr": mAmt,
								"status":     mStatus,
								"due_date":   dueStr,
							})
						}
					}
					mRows.Close()
				}
				projects = append(projects, map[string]any{
					"id":               pID,
					"title":            pTitle,
					"total_amount_idr": pTotal,
					"status":           pStatus,
					"milestones":       milestones,
				})
			}
		}
	}

	// 2. Invoices (paid, unpaid, overdue)
	invoices := []map[string]any{}
	var totalPaid, totalUnpaidInvoiced int64
	var paidCount, unpaidCount, overdueCount int
	invRows, err := o.db.Query(ctx,
		`SELECT invoice_number, amount_idr, status, due_date, paid_at, COALESCE(payment_url, '')
		 FROM invoices
		 WHERE user_id = $1 AND client_id = $2
		 ORDER BY created_at DESC`,
		userID, client.ID,
	)
	if err == nil {
		defer invRows.Close()
		for invRows.Next() {
			var invNum, invStatus, payURL string
			var amount int64
			var due time.Time
			var paidAt *time.Time
			if err := invRows.Scan(&invNum, &amount, &invStatus, &due, &paidAt, &payURL); err == nil {
				switch invStatus {
				case "paid":
					totalPaid += amount
					paidCount++
				case "overdue":
					totalUnpaidInvoiced += amount
					overdueCount++
				default:
					totalUnpaidInvoiced += amount
					unpaidCount++
				}
				paidAtStr := ""
				if paidAt != nil {
					paidAtStr = paidAt.Format(time.RFC3339)
				}
				invoices = append(invoices, map[string]any{
					"invoice_number": invNum,
					"amount_idr":     amount,
					"status":         invStatus,
					"due_date":       due.Format("2006-01-02"),
					"paid_at":        paidAtStr,
					"payment_url":    payURL,
				})
			}
		}
	}

	// 3. Scheduled Billings (non-cancelled)
	scheduledBillings := []map[string]any{}
	var totalScheduledPending int64
	sbRows, err := o.db.Query(ctx,
		`SELECT order_item, total_idr, billing_date, due_date, status
		 FROM scheduled_billings
		 WHERE user_id = $1 AND status <> 'cancelled' AND (client_id = $2 OR LOWER(client_email) = LOWER($3))
		 ORDER BY billing_date ASC`,
		userID, client.ID, client.Email,
	)
	if err == nil {
		defer sbRows.Close()
		for sbRows.Next() {
			var item, sbStatus string
			var sbTotal int64
			var bDate, dDate time.Time
			if err := sbRows.Scan(&item, &sbTotal, &bDate, &dDate, &sbStatus); err == nil {
				if sbStatus == "scheduled" {
					totalScheduledPending += sbTotal
				}
				scheduledBillings = append(scheduledBillings, map[string]any{
					"order_item":   item,
					"total_idr":    sbTotal,
					"billing_date": bDate.Format("2006-01-02"),
					"due_date":     dDate.Format("2006-01-02"),
					"status":       sbStatus,
				})
			}
		}
	}

	// 4. Deterministic Go calculation (exact int64 IDR)
	totalInvoiced := totalPaid + totalUnpaidInvoiced
	var unbilledRemaining int64
	if totalProjectValue > totalInvoiced {
		unbilledRemaining = totalProjectValue - totalInvoiced
	}

	var totalRemaining int64
	if totalProjectValue > 0 {
		if totalProjectValue > totalPaid {
			totalRemaining = totalProjectValue - totalPaid
		}
		if totalUnpaidInvoiced > totalRemaining {
			totalRemaining = totalUnpaidInvoiced
		}
	} else {
		totalRemaining = totalUnpaidInvoiced + totalScheduledPending
	}

	hasAnyTransactions := len(projects) > 0 || len(invoices) > 0 || len(scheduledBillings) > 0
	isFullyPaid := hasAnyTransactions && totalRemaining == 0 && totalUnpaidInvoiced == 0 && totalScheduledPending == 0 && totalPaid > 0
	statusLabel := "belum_lunas"
	if !hasAnyTransactions {
		statusLabel = "belum_ada_transaksi"
	} else if isFullyPaid {
		statusLabel = "lunas"
	}

	resp := map[string]any{
		"found":              true,
		"client":             client,
		"other_matches":      otherMatches,
		"projects":           projects,
		"invoices":           invoices,
		"scheduled_billings": scheduledBillings,
		"summary": map[string]any{
			"total_project_value_idr":     totalProjectValue,
			"total_paid_idr":              totalPaid,
			"total_unpaid_invoiced_idr":   totalUnpaidInvoiced,
			"total_scheduled_pending_idr": totalScheduledPending,
			"unbilled_remaining_idr":      unbilledRemaining,
			"total_remaining_idr":         totalRemaining,
			"paid_invoice_count":          paidCount,
			"unpaid_invoice_count":        unpaidCount,
			"overdue_invoice_count":       overdueCount,
			"is_fully_paid":               isFullyPaid,
			"status_label":                statusLabel,
		},
	}
	b, _ := json.Marshal(resp)
	return string(b)
}

func (o *Orchestrator) getBusinessOverview(ctx context.Context, userID string) string {
	if o.db == nil {
		return `{"summary":{"total_paid_idr":0,"total_unpaid_idr":0,"total_overdue_idr":0,"unbilled_projects_count":0},"unbilled_projects":[],"all_projects":[],"unpaid_invoices":[],"scheduled_billings":[]}`
	}

	var totalPaid, totalUnpaid, totalOverdue int64
	var pendingApprovals int
	_ = o.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'paid'`, userID).Scan(&totalPaid)
	_ = o.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'unpaid'`, userID).Scan(&totalUnpaid)
	_ = o.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'overdue'`, userID).Scan(&totalOverdue)
	_ = o.db.QueryRow(ctx, `SELECT COUNT(*) FROM approval_requests WHERE user_id = $1 AND status = 'pending'`, userID).Scan(&pendingApprovals)

	// Paid totals grouped by client_id for accurate per-project paid calculation
	paidByClient := map[string]int64{}
	pInvRows, err := o.db.Query(ctx,
		`SELECT client_id, COALESCE(SUM(amount_idr), 0)
		 FROM invoices WHERE user_id = $1 AND status = 'paid'
		 GROUP BY client_id`,
		userID,
	)
	if err == nil {
		for pInvRows.Next() {
			var cID string
			var amt int64
			if err := pInvRows.Scan(&cID, &amt); err == nil {
				paidByClient[cID] = amt
			}
		}
		pInvRows.Close()
	}

	// Load all projects with client contact info (oldest first for fair payment allocation)
	type projItem struct {
		id          string
		clientID    string
		clientName  string
		clientEmail string
		clientPhone string
		title       string
		totalAmount int64
		status      string
	}
	var projList []projItem
	pRows, err := o.db.Query(ctx,
		`SELECT p.id, p.client_id, c.name, c.email, COALESCE(c.phone, ''), p.title, p.total_amount, p.status
		 FROM projects p
		 JOIN clients c ON c.id = p.client_id
		 WHERE p.user_id = $1
		 ORDER BY p.created_at ASC`,
		userID,
	)
	if err == nil {
		for pRows.Next() {
			var p projItem
			if err := pRows.Scan(&p.id, &p.clientID, &p.clientName, &p.clientEmail, &p.clientPhone, &p.title, &p.totalAmount, &p.status); err == nil {
				projList = append(projList, p)
			}
		}
		pRows.Close()
	}

	// Load all milestones grouped by project_id
	type msItem struct {
		name       string
		percentage int
		amountIDR  int64
		status     string
	}
	msByProj := map[string][]msItem{}
	mRows, err := o.db.Query(ctx,
		`SELECT m.project_id, m.name, m.percentage, m.amount_idr, m.status
		 FROM milestones m
		 JOIN projects p ON p.id = m.project_id
		 WHERE p.user_id = $1
		 ORDER BY m.created_at ASC`,
		userID,
	)
	if err == nil {
		for mRows.Next() {
			var pID string
			var m msItem
			if err := mRows.Scan(&pID, &m.name, &m.percentage, &m.amountIDR, &m.status); err == nil {
				msByProj[pID] = append(msByProj[pID], m)
			}
		}
		mRows.Close()
	}

	allProjects := []map[string]any{}
	unbilledProjects := []map[string]any{}
	var totalUnbilledIDR int64

	for _, p := range projList {
		rem := paidByClient[p.clientID]
		var paidOnProj int64
		if rem > 0 {
			if p.totalAmount > 0 && rem > p.totalAmount {
				paidOnProj = p.totalAmount
			} else {
				paidOnProj = rem
			}
			paidByClient[p.clientID] = rem - paidOnProj
		}

		pendingMilestones := []map[string]any{}
		var pendingMsSum int64
		for _, m := range msByProj[p.id] {
			if m.status == "pending" {
				pendingMsSum += m.amountIDR
				pendingMilestones = append(pendingMilestones, map[string]any{
					"name":       m.name,
					"percentage": m.percentage,
					"amount_idr": m.amountIDR,
					"status":     m.status,
				})
			}
		}

		unbilledRemaining := int64(0)
		if p.totalAmount > paidOnProj {
			unbilledRemaining = p.totalAmount - paidOnProj
		}
		if pendingMsSum > unbilledRemaining && p.status != "completed" {
			unbilledRemaining = pendingMsSum
		}

		entry := map[string]any{
			"project_id":             p.id,
			"project_title":          p.title,
			"status":                 p.status,
			"client_name":            p.clientName,
			"client_email":           p.clientEmail,
			"client_phone":           p.clientPhone,
			"total_amount_idr":       p.totalAmount,
			"paid_amount_idr":        paidOnProj,
			"unbilled_remaining_idr": unbilledRemaining,
			"pending_milestones":     pendingMilestones,
		}
		allProjects = append(allProjects, entry)

		if (len(pendingMilestones) > 0 || unbilledRemaining > 0) && p.status != "completed" {
			unbilledProjects = append(unbilledProjects, entry)
			totalUnbilledIDR += unbilledRemaining
		}
	}

	// Load unpaid/overdue invoices
	unpaidInvoices := []map[string]any{}
	iRows, err := o.db.Query(ctx,
		`SELECT i.invoice_number, c.name, c.email, COALESCE(c.phone, ''), i.amount_idr, i.status, i.due_date
		 FROM invoices i
		 JOIN clients c ON c.id = i.client_id
		 WHERE i.user_id = $1 AND i.status IN ('unpaid', 'overdue')
		 ORDER BY i.due_date ASC`,
		userID,
	)
	if err == nil {
		for iRows.Next() {
			var invNum, cName, cEmail, cPhone, invStatus string
			var amt int64
			var due time.Time
			if err := iRows.Scan(&invNum, &cName, &cEmail, &cPhone, &amt, &invStatus, &due); err == nil {
				unpaidInvoices = append(unpaidInvoices, map[string]any{
					"invoice_number": invNum,
					"client_name":    cName,
					"client_email":   cEmail,
					"client_phone":   cPhone,
					"amount_idr":     amt,
					"status":         invStatus,
					"due_date":       due.Format("2006-01-02"),
				})
			}
		}
		iRows.Close()
	}

	// Load active scheduled billings
	scheduledBillings := []map[string]any{}
	sbRows, err := o.db.Query(ctx,
		`SELECT client_name, order_item, total_idr, billing_date, due_date, status
		 FROM scheduled_billings
		 WHERE user_id = $1 AND status = 'scheduled'
		 ORDER BY billing_date ASC`,
		userID,
	)
	if err == nil {
		for sbRows.Next() {
			var cName, item, sbStatus string
			var amt int64
			var bDate, dDate time.Time
			if err := sbRows.Scan(&cName, &item, &amt, &bDate, &dDate, &sbStatus); err == nil {
				scheduledBillings = append(scheduledBillings, map[string]any{
					"client_name":  cName,
					"order_item":   item,
					"total_idr":    amt,
					"billing_date": bDate.Format("2006-01-02"),
					"due_date":     dDate.Format("2006-01-02"),
					"status":       sbStatus,
				})
			}
		}
		sbRows.Close()
	}

	resp := map[string]any{
		"summary": map[string]any{
			"total_paid_idr":          totalPaid,
			"total_unpaid_idr":        totalUnpaid,
			"total_overdue_idr":       totalOverdue,
			"total_unbilled_idr":      totalUnbilledIDR,
			"pending_approvals_count": pendingApprovals,
			"total_projects_count":    len(allProjects),
			"unbilled_projects_count": len(unbilledProjects),
			"unpaid_invoices_count":   len(unpaidInvoices),
		},
		"unbilled_projects":  unbilledProjects,
		"all_projects":       allProjects,
		"unpaid_invoices":    unpaidInvoices,
		"scheduled_billings": scheduledBillings,
	}
	b, _ := json.Marshal(resp)
	return string(b)
}

// ExecuteApprovedTool runs the gated critical tool after human approval.
func (o *Orchestrator) ExecuteApprovedTool(ctx context.Context, req *models.ApprovalRequest, editedPayload json.RawMessage) (map[string]any, error) {
	payloadBytes := req.Payload
	if len(editedPayload) > 0 && string(editedPayload) != "null" {
		payloadBytes = editedPayload
	}

	switch req.ToolName {
	case "send_quotation_to_client":
		var in struct {
			ProjectTitle    string                  `json:"project_title"`
			ClientName      string                  `json:"client_name"`
			ClientEmail     string                  `json:"client_email"`
			ClientPhone     string                  `json:"client_phone"`
			TotalIDR        int64                   `json:"total_idr"`
			EmailSubject    string                  `json:"email_subject"`
			EmailBody       string                  `json:"email_body"`
			WhatsAppMessage string                  `json:"whatsapp_message"`
			Items           []services.DocumentItem `json:"items"`
		}
		if err := json.Unmarshal(payloadBytes, &in); err != nil {
			return nil, fmt.Errorf("invalid payload: %w", err)
		}

		quoNum := fmt.Sprintf("QUO-%s", time.Now().Format("20060102-1504"))
		pdfBytes, err := o.pdf.GenerateDocumentPDF(services.DocumentPDFInput{
			DocumentType: "QUOTATION",
			Number:       quoNum,
			BusinessName: o.businessNameForUser(ctx, req.UserID),
			ClientName:   in.ClientName,
			ClientEmail:  in.ClientEmail,
			ProjectTitle: in.ProjectTitle,
			Items:        in.Items,
			TotalIDR:     in.TotalIDR,
		})
		if err != nil {
			return nil, err
		}

		pdfURL, storageErr := o.storage.UploadPDF(ctx, fmt.Sprintf("quotations/%s.pdf", quoNum), pdfBytes)
		emailID, emailErr := o.email.Send(services.SendEmailInput{
			To:             in.ClientEmail,
			Subject:        in.EmailSubject,
			HTMLBody:       in.EmailBody,
			AttachmentName: quoNum + ".pdf",
			AttachmentData: pdfBytes,
		})

		waBody := in.WhatsAppMessage
		if waBody == "" {
			waBody = fmt.Sprintf("Halo %s, penawaran (%s) untuk proyek *%s* telah dikirim ke email Anda (%s).", in.ClientName, quoNum, in.ProjectTitle, in.ClientEmail)
		}
		if pdfURL != "" {
			waBody += fmt.Sprintf("\n\nDokumen PDF: %s", pdfURL)
		}
		waRef, waErr := o.whatsapp.Send(ctx, services.SendWhatsAppInput{
			To:      in.ClientPhone,
			Message: waBody,
		})

		clientID, projectID, dbErr := o.persistQuotation(ctx, req.UserID, in.ClientName, in.ClientEmail, in.ClientPhone, in.ProjectTitle, in.TotalIDR, in.Items)
		o.logNotification(ctx, req.UserID, clientID, "", req.ID, "email", in.ClientEmail, in.EmailSubject, in.EmailBody, emailID, emailErr)
		if in.ClientPhone != "" {
			o.logNotification(ctx, req.UserID, clientID, "", req.ID, "whatsapp", services.NormalizeIndoPhone(in.ClientPhone), "", waBody, waRef, waErr)
		}

		result := map[string]any{
			"quotation_number": quoNum,
			"client_id":        clientID,
			"project_id":       projectID,
			"db_warning":       errString(dbErr),
			"pdf_url":          pdfURL,
			"storage_warning":  errString(storageErr),
			"email_id":         emailID,
			"email_warning":    errString(emailErr),
			"whatsapp_ref":     waRef,
			"whatsapp_id":      waRef,
			"whatsapp_status":  channelStatus(in.ClientPhone, waErr),
			"whatsapp_warning": errString(waErr),
		}
		o.updateRunStatus(ctx, req.RunID, "completed", "Quotation disetujui, disimpan ke database, dan dikirim via Email + WhatsApp.")
		return result, nil

	case "issue_invoice_and_payment_link":
		var in struct {
			ClientName      string `json:"client_name"`
			ClientEmail     string `json:"client_email"`
			ClientPhone     string `json:"client_phone"`
			ProjectTitle    string `json:"project_title"`
			MilestoneName   string `json:"milestone_name"`
			AmountIDR       int64  `json:"amount_idr"`
			DueDate         string `json:"due_date"`
			EmailSubject    string `json:"email_subject"`
			EmailBody       string `json:"email_body"`
			WhatsAppMessage string `json:"whatsapp_message"`
		}
		if err := json.Unmarshal(payloadBytes, &in); err != nil {
			return nil, fmt.Errorf("invalid payload: %w", err)
		}

		invNum := fmt.Sprintf("INV-%s", time.Now().Format("20060102-150405"))
		payResp, payErr := o.midtrans.CreateSnapPaymentLink(ctx, services.PaymentLinkRequest{
			OrderID:       invNum,
			GrossAmount:   in.AmountIDR,
			CustomerName:  in.ClientName,
			CustomerEmail: in.ClientEmail,
			ItemName:      fmt.Sprintf("%s - %s", in.ProjectTitle, in.MilestoneName),
		})

		paymentURL := ""
		if payResp != nil {
			paymentURL = payResp.RedirectURL
		}

		pdfBytes, err := o.pdf.GenerateDocumentPDF(services.DocumentPDFInput{
			DocumentType: "INVOICE",
			Number:       invNum,
			BusinessName: o.businessNameForUser(ctx, req.UserID),
			ClientName:   in.ClientName,
			ClientEmail:  in.ClientEmail,
			ProjectTitle: in.ProjectTitle,
			Items:        []services.DocumentItem{{Name: in.MilestoneName, AmountIDR: in.AmountIDR}},
			TotalIDR:     in.AmountIDR,
			DueDate:      in.DueDate,
			PaymentURL:   paymentURL,
		})
		if err != nil {
			return nil, err
		}

		pdfURL, storageErr := o.storage.UploadPDF(ctx, fmt.Sprintf("invoices/%s.pdf", invNum), pdfBytes)
		htmlBody := in.EmailBody
		if paymentURL != "" {
			htmlBody += fmt.Sprintf(`<p><a href="%s">Bayar Sekarang via Midtrans</a></p>`, paymentURL)
		}

		emailID, emailErr := o.email.Send(services.SendEmailInput{
			To:             in.ClientEmail,
			Subject:        in.EmailSubject,
			HTMLBody:       htmlBody,
			AttachmentName: invNum + ".pdf",
			AttachmentData: pdfBytes,
		})

		waBody := in.WhatsAppMessage
		if waBody == "" {
			waBody = fmt.Sprintf("Halo %s, invoice *%s* untuk *%s (%s)* telah diterbitkan dan juga dikirim ke email Anda.", in.ClientName, invNum, in.ProjectTitle, in.MilestoneName)
		}
		if paymentURL != "" {
			waBody += fmt.Sprintf("\n\nLink Pembayaran: %s", paymentURL)
		}
		if pdfURL != "" {
			waBody += fmt.Sprintf("\nPDF Invoice: %s", pdfURL)
		}
		waRef, waErr := o.whatsapp.Send(ctx, services.SendWhatsAppInput{
			To:      in.ClientPhone,
			Message: waBody,
		})

		clientID, invoiceID, dbErr := o.persistInvoice(ctx, req.UserID, in.ClientName, in.ClientEmail, in.ClientPhone, in.ProjectTitle, in.MilestoneName, invNum, in.AmountIDR, in.DueDate, pdfURL, paymentURL)
		o.logNotification(ctx, req.UserID, clientID, invoiceID, req.ID, "email", in.ClientEmail, in.EmailSubject, htmlBody, emailID, emailErr)
		if in.ClientPhone != "" {
			o.logNotification(ctx, req.UserID, clientID, invoiceID, req.ID, "whatsapp", services.NormalizeIndoPhone(in.ClientPhone), "", waBody, waRef, waErr)
		}

		result := map[string]any{
			"invoice_id":       invoiceID,
			"client_id":        clientID,
			"invoice_number":   invNum,
			"payment_url":      paymentURL,
			"midtrans_warning": errString(payErr),
			"pdf_url":          pdfURL,
			"storage_warning":  errString(storageErr),
			"email_id":         emailID,
			"email_warning":    errString(emailErr),
			"whatsapp_ref":     waRef,
			"whatsapp_id":      waRef,
			"whatsapp_status":  channelStatus(in.ClientPhone, waErr),
			"whatsapp_warning": errString(waErr),
			"db_warning":       errString(dbErr),
		}
		o.updateRunStatus(ctx, req.RunID, "completed", "Invoice & Payment Link berhasil diterbitkan dan dikirim via Email + WhatsApp.")
		return result, nil

	case "send_overdue_followup":
		var in struct {
			InvoiceNumber   string `json:"invoice_number"`
			ClientName      string `json:"client_name"`
			ClientEmail     string `json:"client_email"`
			ClientPhone     string `json:"client_phone"`
			Tone            string `json:"tone"`
			EmailSubject    string `json:"email_subject"`
			EmailBody       string `json:"email_body"`
			WhatsAppMessage string `json:"whatsapp_message"`
			PaymentURL      string `json:"payment_url"`
		}
		if err := json.Unmarshal(payloadBytes, &in); err != nil {
			return nil, fmt.Errorf("invalid payload: %w", err)
		}

		emailID, emailErr := o.email.Send(services.SendEmailInput{
			To:       in.ClientEmail,
			Subject:  in.EmailSubject,
			HTMLBody: in.EmailBody,
		})

		waBody := in.WhatsAppMessage
		if waBody == "" {
			waBody = fmt.Sprintf("Halo %s, ini pengingat pembayaran untuk invoice *%s*.", in.ClientName, in.InvoiceNumber)
		}
		if in.PaymentURL != "" {
			waBody += fmt.Sprintf("\n\nLink Pembayaran: %s", in.PaymentURL)
		}
		waRef, waErr := o.whatsapp.Send(ctx, services.SendWhatsAppInput{
			To:      in.ClientPhone,
			Message: waBody,
		})

		clientID, _ := o.ensureClient(ctx, req.UserID, in.ClientName, in.ClientEmail, in.ClientPhone)
		o.logNotification(ctx, req.UserID, clientID, "", req.ID, "email", in.ClientEmail, in.EmailSubject, in.EmailBody, emailID, emailErr)
		if in.ClientPhone != "" {
			o.logNotification(ctx, req.UserID, clientID, "", req.ID, "whatsapp", services.NormalizeIndoPhone(in.ClientPhone), "", waBody, waRef, waErr)
		}

		result := map[string]any{
			"invoice_number":   in.InvoiceNumber,
			"tone":             in.Tone,
			"email_id":         emailID,
			"email_warning":    errString(emailErr),
			"whatsapp_ref":     waRef,
			"whatsapp_id":      waRef,
			"whatsapp_status":  channelStatus(in.ClientPhone, waErr),
			"whatsapp_warning": errString(waErr),
		}
		o.updateRunStatus(ctx, req.RunID, "completed", "Pengingat penagihan berhasil dikirim via Email + WhatsApp.")
		return result, nil

	default:
		return nil, fmt.Errorf("unsupported critical tool: %s", req.ToolName)
	}
}

func (o *Orchestrator) userIdentityForPrompt(ctx context.Context, userID string) (string, string) {
	if o.db != nil && userID != "" {
		var name, biz string
		if err := o.db.QueryRow(ctx, `SELECT name, business_name FROM users WHERE id = $1 LIMIT 1`, userID).Scan(&name, &biz); err == nil {
			name = strings.TrimSpace(name)
			biz = strings.TrimSpace(biz)
			if name != "" && biz != "" {
				return name, biz
			}
			if name != "" {
				return name, name + " Studio"
			}
		}
	}
	return "Tim KawalDeal", "KawalDeal Studio"
}

func (o *Orchestrator) replaceSenderPlaceholders(ctx context.Context, userID, text string) string {
	if text == "" {
		return text
	}
	ownerName, ownerBiz := o.userIdentityForPrompt(ctx, userID)
	replacer := strings.NewReplacer(
		"[Nama Anda]", ownerName,
		"[nama anda]", ownerName,
		"[Nama Lengkap Anda]", ownerName,
		"[Nama Freelancer]", ownerName,
		"[Nama Pengirim]", ownerName,
		"[Nama Studio]", ownerBiz,
		"[Nama Bisnis]", ownerBiz,
		"[Nama Bisnis Anda]", ownerBiz,
	)
	return replacer.Replace(text)
}

func (o *Orchestrator) businessNameForUser(ctx context.Context, userID string) string {
	if o.db != nil && userID != "" {
		var name string
		if err := o.db.QueryRow(ctx, `SELECT business_name FROM users WHERE id = $1 LIMIT 1`, userID).Scan(&name); err == nil && strings.TrimSpace(name) != "" {
			return name
		}
	}
	return "KawalDeal Studio"
}

func (o *Orchestrator) ensureClient(ctx context.Context, userID, name, email, phone string) (string, error) {
	if o.db == nil {
		return "", nil
	}
	normPhone := services.NormalizeIndoPhone(phone)
	var clientID string
	err := o.db.QueryRow(ctx,
		`SELECT id FROM clients WHERE user_id = $1 AND LOWER(email) = LOWER($2) LIMIT 1`,
		userID, email,
	).Scan(&clientID)
	if err == nil && clientID != "" {
		if normPhone != "" {
			_, _ = o.db.Exec(ctx, `UPDATE clients SET phone = $1 WHERE id = $2`, normPhone, clientID)
		}
		return clientID, nil
	}

	clientID = uuid.NewString()
	_, err = o.db.Exec(ctx,
		`INSERT INTO clients (id, user_id, name, company, email, phone) VALUES ($1, $2, $3, '', $4, $5)`,
		clientID, userID, name, email, normPhone,
	)
	if err != nil {
		return "", fmt.Errorf("insert client: %w", err)
	}
	return clientID, nil
}

func (o *Orchestrator) persistQuotation(ctx context.Context, userID, clientName, clientEmail, clientPhone, projectTitle string, totalIDR int64, items []services.DocumentItem) (string, string, error) {
	if o.db == nil {
		return "", "", nil
	}

	clientID, err := o.ensureClient(ctx, userID, clientName, clientEmail, clientPhone)
	if err != nil {
		return "", "", err
	}

	tx, err := o.db.Begin(ctx)
	if err != nil {
		return clientID, "", fmt.Errorf("begin tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	projectID := uuid.NewString()
	_, err = tx.Exec(ctx,
		`INSERT INTO projects (id, user_id, client_id, title, brief_summary, total_amount, status)
		 VALUES ($1, $2, $3, $4, '', $5, 'quoted')`,
		projectID, userID, clientID, projectTitle, totalIDR,
	)
	if err != nil {
		return clientID, "", fmt.Errorf("insert project: %w", err)
	}

	for _, item := range items {
		pct := item.Percentage
		if pct <= 0 && totalIDR > 0 && item.AmountIDR > 0 {
			pct = int((item.AmountIDR*100 + totalIDR/2) / totalIDR)
		}
		if pct <= 0 {
			pct = 100
		}
		_, err = tx.Exec(ctx,
			`INSERT INTO milestones (id, project_id, name, percentage, amount_idr, status)
			 VALUES ($1, $2, $3, $4, $5, 'pending')`,
			uuid.NewString(), projectID, item.Name, pct, item.AmountIDR,
		)
		if err != nil {
			return clientID, projectID, fmt.Errorf("insert milestone: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return clientID, projectID, fmt.Errorf("commit quotation tx: %w", err)
	}
	return clientID, projectID, nil
}

func (o *Orchestrator) persistInvoice(ctx context.Context, userID, clientName, clientEmail, clientPhone, projectTitle, milestoneName, invNum string, amountIDR int64, dueDateStr, pdfURL, paymentURL string) (string, string, error) {
	if o.db == nil {
		return "", "", nil
	}

	clientID, err := o.ensureClient(ctx, userID, clientName, clientEmail, clientPhone)
	if err != nil {
		return "", "", err
	}

	dueDate, parseErr := time.Parse("2006-01-02", dueDateStr)
	if parseErr != nil {
		dueDate = time.Now().AddDate(0, 0, 7)
	}

	// Best-effort match to a pending milestone for this client so Projects & Milestones stay in sync.
	var matchedMilestoneID, matchedProjectID string
	_ = o.db.QueryRow(ctx,
		`SELECT m.id, p.id
		 FROM milestones m
		 JOIN projects p ON p.id = m.project_id
		 WHERE p.user_id = $1 AND p.client_id = $2 AND m.status = 'pending'
		 ORDER BY
		   CASE
		     WHEN $3 <> '' AND m.name ILIKE '%' || $3 || '%' AND m.amount_idr = $4 THEN 1
		     WHEN m.amount_idr = $4 THEN 2
		     WHEN $3 <> '' AND m.name ILIKE '%' || $3 || '%' THEN 3
		     WHEN $5 <> '' AND p.title ILIKE '%' || $5 || '%' THEN 4
		     ELSE 5
		   END,
		   m.created_at ASC
		 LIMIT 1`,
		userID, clientID, strings.TrimSpace(milestoneName), amountIDR, strings.TrimSpace(projectTitle),
	).Scan(&matchedMilestoneID, &matchedProjectID)

	var milestoneIDArg any
	if matchedMilestoneID != "" {
		milestoneIDArg = matchedMilestoneID
	}

	invoiceID := uuid.NewString()
	_, err = o.db.Exec(ctx,
		`INSERT INTO invoices (id, user_id, client_id, milestone_id, invoice_number, amount_idr, status, due_date, pdf_url, midtrans_order_id, payment_url)
		 VALUES ($1, $2, $3, $4, $5, $6, 'unpaid', $7, $8, $9, $10)`,
		invoiceID, userID, clientID, milestoneIDArg, invNum, amountIDR, dueDate, pdfURL, invNum, paymentURL,
	)
	if err != nil {
		return clientID, "", fmt.Errorf("insert invoice: %w", err)
	}

	if matchedMilestoneID != "" {
		_, _ = o.db.Exec(ctx,
			`UPDATE milestones SET status = 'invoiced', due_date = COALESCE(due_date, $1) WHERE id = $2 AND status = 'pending'`,
			dueDate, matchedMilestoneID,
		)
	}
	if matchedProjectID != "" {
		_, _ = o.db.Exec(ctx,
			`UPDATE projects SET status = 'active' WHERE id = $1 AND status IN ('draft', 'quoted')`,
			matchedProjectID,
		)
	} else {
		_, _ = o.db.Exec(ctx,
			`UPDATE projects SET status = 'active' WHERE user_id = $1 AND client_id = $2 AND status IN ('draft', 'quoted')`,
			userID, clientID,
		)
	}

	return clientID, invoiceID, nil
}

func (o *Orchestrator) logNotification(ctx context.Context, userID, clientID, invoiceID, approvalID, channel, recipient, subject, body, providerRef string, sendErr error) {
	if o.db == nil || recipient == "" {
		return
	}
	status := "sent"
	errMsg := ""
	if sendErr != nil {
		status = "failed"
		errMsg = sendErr.Error()
	}

	var cID, iID, aID any
	if clientID != "" {
		cID = clientID
	}
	if invoiceID != "" {
		iID = invoiceID
	}
	if approvalID != "" {
		aID = approvalID
	}

	_, _ = o.db.Exec(ctx,
		`INSERT INTO notification_logs (id, user_id, client_id, invoice_id, approval_request_id, channel, recipient, subject, message_body, status, provider_ref, error_message)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
		uuid.NewString(), userID, cID, iID, aID, channel, recipient, subject, body, status, providerRef, errMsg,
	)
}

func (o *Orchestrator) updateRunStatus(ctx context.Context, runID, status, finalAnswer string) {
	if o.db == nil || runID == "" {
		return
	}
	_, _ = o.db.Exec(ctx, `UPDATE agent_runs SET status = $1, final_answer = $2 WHERE id = $3`, status, finalAnswer, runID)
}

func errString(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}

func channelStatus(recipient string, err error) string {
	if recipient == "" {
		return "skipped"
	}
	if err != nil {
		return "failed"
	}
	return "sent"
}
