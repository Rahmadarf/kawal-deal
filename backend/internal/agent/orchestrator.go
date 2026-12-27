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
1. Memecah instruksi tingkat tinggi (brief klien, permintaan tagihan, pencarian kontak klien, atau audit invoice jatuh tempo) menjadi langkah-langkah kerja (sub-tasks).
2. Selalu periksa data yang relevan terlebih dahulu menggunakan safe tools (seperti search_clients, get_rate_cards, atau list_overdue_invoices).
3. Jika pengguna menanyakan email/nomor WA klien ATAU menyebut nama klien tanpa menyertakan email/nomor WA, WAJIB panggil search_clients terlebih dahulu untuk mengambil kontak asli dari database. Jangan pernah mengarang email atau nomor WA klien — jika belum ada di database, tanyakan kepada pengguna dengan sopan.
4. Untuk aksi eksternal atau finansial (kirim quotation, terbitkan invoice + payment link, atau kirim follow-up), selalu siapkan DUA saluran komunikasi sekaligus: (a) Email formal profesional untuk arsip & dokumen PDF, dan (b) pesan WhatsApp (whatsapp_message) yang singkat, ramah, dan mudah dibaca di HP klien.
5. Panggil critical tool yang sesuai. Sistem akan otomatis menahan aksi tersebut di Approval Gate agar manusia (freelancer) meninjau dan menyetujuinya terlebih dahulu.
6. Gunakan Bahasa Indonesia yang profesional dan ringkas.`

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

	go o.executeLoop(context.Background(), run)
	return run, nil
}

func (o *Orchestrator) executeLoop(ctx context.Context, run *models.AgentRun) {
	stepNum := 1
	o.emitStep(ctx, run.ID, stepNum, "thought", "", "Menganalisis instruksi dan menyusun rencana eksekusi (task decomposition)...", nil)
	stepNum++

	if o.cfg.OpenAIAPIKey == "" {
		o.emitStep(ctx, run.ID, stepNum, "final", "", "OPENAI_API_KEY belum diisi di backend/.env. Silakan isi API key lalu coba lagi.", nil)
		o.updateRunStatus(ctx, run.ID, "failed", "OPENAI_API_KEY belum dikonfigurasi")
		return
	}

	messages := []openai.ChatCompletionMessageParamUnion{
		openai.SystemMessage(systemPrompt),
		openai.UserMessage(run.Prompt),
	}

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
		var list []map[string]any
		for rows.Next() {
			var name, unit, desc string
			var rate int64
			if err := rows.Scan(&name, &unit, &rate, &desc); err == nil {
				list = append(list, map[string]any{"service_name": name, "unit": unit, "rate_idr": rate, "description": desc})
			}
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
			BusinessName: "KawalDeal Studio (Demo)",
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
			BusinessName: "KawalDeal Studio (Demo)",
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

		clientID, invoiceID, dbErr := o.persistInvoice(ctx, req.UserID, in.ClientName, in.ClientEmail, in.ClientPhone, invNum, in.AmountIDR, in.DueDate, pdfURL, paymentURL)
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

func (o *Orchestrator) persistInvoice(ctx context.Context, userID, clientName, clientEmail, clientPhone, invNum string, amountIDR int64, dueDateStr, pdfURL, paymentURL string) (string, string, error) {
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

	invoiceID := uuid.NewString()
	_, err = o.db.Exec(ctx,
		`INSERT INTO invoices (id, user_id, client_id, invoice_number, amount_idr, status, due_date, pdf_url, midtrans_order_id, payment_url)
		 VALUES ($1, $2, $3, $4, $5, 'unpaid', $6, $7, $8, $9)`,
		invoiceID, userID, clientID, invNum, amountIDR, dueDate, pdfURL, invNum, paymentURL,
	)
	if err != nil {
		return clientID, "", fmt.Errorf("insert invoice: %w", err)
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
