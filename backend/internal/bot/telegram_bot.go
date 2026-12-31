package bot

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"

	"github.com/jackc/pgx/v5/pgxpool"

	"kawaldeal-backend/internal/agent"
	"kawaldeal-backend/internal/handlers"
	"kawaldeal-backend/internal/models"
	"kawaldeal-backend/internal/services"
)

const maxChatHistoryTurns = 6

type TelegramRunner struct {
	tg   *services.TelegramService
	db   *pgxpool.Pool
	orch *agent.Orchestrator

	mu        sync.Mutex
	history   map[int64][]agent.ChatTurn
	runChatID map[string]int64
}

func NewTelegramRunner(tg *services.TelegramService, db *pgxpool.Pool, orch *agent.Orchestrator) *TelegramRunner {
	r := &TelegramRunner{
		tg:        tg,
		db:        db,
		orch:      orch,
		history:   make(map[int64][]agent.ChatTurn),
		runChatID: make(map[string]int64),
	}

	// Dynamic authorization & chat lookup backed by PostgreSQL telegram_connections
	tg.CheckAuthorized = func(chatID int64) bool {
		if db == nil || chatID == 0 {
			return false
		}
		var exists bool
		err := db.QueryRow(context.Background(),
			`SELECT EXISTS(SELECT 1 FROM telegram_connections WHERE chat_id = $1)`,
			chatID,
		).Scan(&exists)
		return err == nil && exists
	}
	tg.ResolveChatID = func(userID string) int64 {
		if db == nil || userID == "" {
			return 0
		}
		var cid int64
		if err := db.QueryRow(context.Background(),
			`SELECT chat_id FROM telegram_connections WHERE user_id = $1 LIMIT 1`,
			userID,
		).Scan(&cid); err == nil {
			return cid
		}
		return 0
	}

	// Hook: push interactive Approval Gate card to freelancer's Telegram whenever any agent run pauses.
	orch.OnApprovalCreated = func(req models.ApprovalRequest) {
		if !tg.IsConfigured() {
			return
		}
		summary := formatApprovalSummary(req)
		chatID := r.popRunChat(req.RunID)
		if chatID == 0 {
			chatID = tg.TargetChatIDForUser(req.UserID)
		}
		_ = tg.SendApprovalCard(context.Background(), chatID, req.ID, req.Title, summary)
	}

	// Hook: push direct text answers (e.g. client contact, billing status, or /overdue) back to Telegram when triggered from Telegram.
	orch.OnRunCompleted = func(run models.AgentRun, finalText string) {
		if !tg.IsConfigured() || (run.TriggerType != "telegram" && run.TriggerType != "telegram_overdue") {
			return
		}
		chatID := r.popRunChat(run.ID)
		if chatID == 0 {
			chatID = tg.TargetChatIDForUser(run.UserID)
		}
		if chatID != 0 {
			r.appendHistory(chatID, "assistant", finalText)
		}
		_ = tg.SendMessage(context.Background(), chatID, finalText)
	}

	return r
}

func (r *TelegramRunner) getHistory(chatID int64) []agent.ChatTurn {
	r.mu.Lock()
	defer r.mu.Unlock()
	src := r.history[chatID]
	if len(src) == 0 {
		return nil
	}
	out := make([]agent.ChatTurn, len(src))
	copy(out, src)
	return out
}

func (r *TelegramRunner) appendHistory(chatID int64, role, content string) {
	content = strings.TrimSpace(content)
	if chatID == 0 || content == "" {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	h := append(r.history[chatID], agent.ChatTurn{Role: role, Content: content})
	if len(h) > maxChatHistoryTurns {
		h = h[len(h)-maxChatHistoryTurns:]
	}
	r.history[chatID] = h
}

func (r *TelegramRunner) clearHistory(chatID int64) {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.history, chatID)
}

func (r *TelegramRunner) setRunChat(runID string, chatID int64) {
	if runID == "" || chatID == 0 {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.runChatID[runID] = chatID
}

func (r *TelegramRunner) popRunChat(runID string) int64 {
	if runID == "" {
		return 0
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	chatID := r.runChatID[runID]
	delete(r.runChatID, runID)
	return chatID
}

func (r *TelegramRunner) Start(ctx context.Context) {
	if !r.tg.IsConfigured() {
		return
	}
	go r.tg.StartPolling(ctx, r.handleMessage, r.handleCallback)
}

func (r *TelegramRunner) handleMessage(ctx context.Context, msg *services.TelegramMessage) {
	text := strings.TrimSpace(msg.Text)
	chatID := msg.Chat.ID

	switch {
	case strings.HasPrefix(text, "/start pair_"):
		code := strings.TrimSpace(strings.TrimPrefix(text, "/start pair_"))
		r.handlePairing(ctx, msg, code)

	case strings.HasPrefix(text, "/pair "):
		code := strings.TrimSpace(strings.TrimPrefix(text, "/pair "))
		r.handlePairing(ctx, msg, code)

	case text == "/start" || text == "/help":
		r.clearHistory(chatID)
		help := fmt.Sprintf(
			"Halo! Ini KawalDeal AI Agent untuk Freelancer.\n"+
				"Chat ID Anda: %d\n\n"+
				"Anda bisa langsung mengirim brief klien, cek status pelunasan klien, atau perintah bebas di chat ini, atau gunakan perintah cepat:\n"+
				"• /summary — Lihat ringkasan cashflow & pending approval\n"+
				"• /overdue — Cek invoice jatuh tempo & siapkan follow-up Email + WA\n"+
				"• /reset — Bersihkan memori percakapan singkat\n\n"+
				"Setiap aksi eksternal/finansial akan berhenti di Approval Gate dengan tombol Approve/Tolak.",
			chatID,
		)
		_ = r.tg.SendMessage(ctx, chatID, help)

	case text == "/reset":
		r.clearHistory(chatID)
		_ = r.tg.SendMessage(ctx, chatID, "Memori percakapan singkat sudah direset.")

	case text == "/summary":
		r.sendSummary(ctx, chatID)

	case text == "/overdue":
		_ = r.tg.SendMessage(ctx, chatID, "Memeriksa invoice yang mendekati/melewati jatuh tempo...")
		userID := r.resolveUserID(ctx, chatID)
		run, err := r.orch.StartRun(ctx, userID, "telegram_overdue",
			"Periksa semua invoice yang mendekati atau melewati jatuh tempo di database, lalu siapkan pengingat penagihan adaptif melalui Email dan WhatsApp.",
		)
		if err != nil {
			_ = r.tg.SendMessage(ctx, chatID, "Gagal menjalankan agen: "+err.Error())
		} else if run != nil {
			r.setRunChat(run.ID, chatID)
		}

	default:
		_ = r.tg.SendMessage(ctx, chatID, "Agen KawalDeal sedang menganalisis instruksi Anda (task decomposition & tool calling)...")
		userID := r.resolveUserID(ctx, chatID)
		prior := r.getHistory(chatID)
		r.appendHistory(chatID, "user", text)
		run, err := r.orch.StartRunWithHistory(ctx, userID, "telegram", text, prior)
		if err != nil {
			_ = r.tg.SendMessage(ctx, chatID, "Gagal menjalankan agen: "+err.Error())
		} else if run != nil {
			r.setRunChat(run.ID, chatID)
		}
	}
}

func (r *TelegramRunner) handleCallback(ctx context.Context, cb *services.TelegramCallbackQuery) {
	chatID := cb.Message.Chat.ID
	msgID := cb.Message.MessageID
	parts := strings.SplitN(cb.Data, ":", 2)
	if len(parts) != 2 {
		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Aksi tidak dikenali.")
		return
	}

	action, approvalID := parts[0], parts[1]
	if r.db == nil {
		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Database belum terhubung.")
		return
	}

	switch action {
	case "approve":
		// Atomic lock: transition pending -> approved before executing to prevent Web+Telegram race condition
		var req models.ApprovalRequest
		err := r.db.QueryRow(ctx,
			`UPDATE approval_requests
			 SET status = 'approved'
			 WHERE id = $1 AND status = 'pending'
			 RETURNING id, run_id, user_id, tool_name, title, description, payload, status`,
			approvalID,
		).Scan(&req.ID, &req.RunID, &req.UserID, &req.ToolName, &req.Title, &req.Description, &req.Payload, &req.Status)
		if err != nil {
			_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Permintaan ini sedang diproses atau sudah selesai.")
			return
		}

		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Disetujui! Mengeksekusi PDF, Payment Link, Email & WA...")
		result, execErr := r.orch.ExecuteApprovedTool(ctx, &req, nil)
		if execErr != nil {
			_, _ = r.db.Exec(ctx, `UPDATE approval_requests SET status = 'pending' WHERE id = $1 AND status = 'approved'`, approvalID)
			_ = r.tg.EditMessageText(ctx, chatID, msgID, fmt.Sprintf("Gagal mengeksekusi %s. Silakan coba lagi.", req.Title))
			return
		}
		resBytes, _ := json.Marshal(result)
		_, _ = r.db.Exec(ctx,
			`UPDATE approval_requests SET status = 'executed', decision_note = 'Approved via Telegram', result = $1, decided_at = NOW() WHERE id = $2`,
			resBytes, approvalID,
		)
		_ = r.tg.EditMessageText(ctx, chatID, msgID, formatExecutionResult(req.Title, result))

	case "reject":
		var title string
		err := r.db.QueryRow(ctx,
			`UPDATE approval_requests
			 SET status = 'rejected', decision_note = 'Rejected via Telegram', decided_at = NOW()
			 WHERE id = $1 AND status = 'pending'
			 RETURNING title`,
			approvalID,
		).Scan(&title)
		if err != nil {
			_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Permintaan ini sudah diproses sebelumnya.")
			return
		}
		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Aksi dibatalkan.")
		_ = r.tg.EditMessageText(ctx, chatID, msgID, fmt.Sprintf("❌ DITOLAK via Telegram\n\n%s\nTidak ada email, WA, atau tagihan yang dikirim.", title))
	}
}

func (r *TelegramRunner) handlePairing(ctx context.Context, msg *services.TelegramMessage, rawCode string) {
	chatID := msg.Chat.ID
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	if r.db == nil {
		_ = r.tg.SendMessage(ctx, chatID, "Database belum terhubung. Coba lagi beberapa saat.")
		return
	}
	if code == "" {
		_ = r.tg.SendMessage(ctx, chatID, "Format pairing tidak valid. Kirim /pair KODE atau gunakan tombol 1-klik di Dashboard KawalDeal.")
		return
	}

	var userID string
	err := r.db.QueryRow(ctx,
		`SELECT user_id FROM telegram_pairing_codes
		 WHERE code = $1 AND used_at IS NULL AND expires_at > NOW()`,
		code,
	).Scan(&userID)
	if err != nil || userID == "" {
		_ = r.tg.SendMessage(ctx, chatID, "❌ Kode pairing tidak valid atau sudah kedaluwarsa (berlaku 10 menit).\n\nSilakan buat kode baru di Dashboard Web KawalDeal → Integrasi Telegram.")
		return
	}

	username := ""
	firstName := ""
	if msg.From != nil {
		username = msg.From.Username
		firstName = strings.TrimSpace(msg.From.FirstName + " " + msg.From.LastName)
	}

	// Ensure chat_id is not bound to a stale row, then upsert connection for this user
	_, _ = r.db.Exec(ctx, `DELETE FROM telegram_connections WHERE chat_id = $1 AND user_id <> $2`, chatID, userID)
	_, err = r.db.Exec(ctx,
		`INSERT INTO telegram_connections (user_id, chat_id, username, first_name, connected_at)
		 VALUES ($1, $2, $3, $4, NOW())
		 ON CONFLICT (user_id) DO UPDATE
		 SET chat_id = EXCLUDED.chat_id,
		     username = EXCLUDED.username,
		     first_name = EXCLUDED.first_name,
		     connected_at = NOW()`,
		userID, chatID, username, firstName,
	)
	if err != nil {
		_ = r.tg.SendMessage(ctx, chatID, "Gagal menyimpan koneksi Telegram: "+err.Error())
		return
	}

	_, _ = r.db.Exec(ctx, `UPDATE telegram_pairing_codes SET used_at = NOW() WHERE code = $1`, code)
	r.tg.RememberChatID(chatID)
	r.clearHistory(chatID)

	label := firstName
	if username != "" {
		label = "@" + username
	}
	if label == "" {
		label = fmt.Sprintf("Chat ID %d", chatID)
	}

	_ = r.tg.SendMessage(ctx, chatID, fmt.Sprintf(
		"✅ Akun Telegram (%s) berhasil terhubung dengan KawalDeal!\n\n"+
			"Sekarang Anda bisa langsung:\n"+
			"• Kirim brief klien atau perintah bebas untuk AI Agent\n"+
			"• Cek status pelunasan & kekurangan pembayaran klien\n"+
			"• Approve / Tolak Approval Gate langsung dari Telegram\n"+
			"• Menerima alert otomatis saat klien melunasi invoice Midtrans\n\n"+
			"Ketik /summary untuk melihat ringkasan cashflow saat ini.",
		label,
	))
}

func (r *TelegramRunner) resolveUserID(ctx context.Context, chatID int64) string {
	if r.db != nil && chatID != 0 {
		var userID string
		if err := r.db.QueryRow(ctx,
			`SELECT user_id FROM telegram_connections WHERE chat_id = $1 LIMIT 1`,
			chatID,
		).Scan(&userID); err == nil && userID != "" {
			return userID
		}
	}
	return handlers.DemoUserID
}

func (r *TelegramRunner) sendSummary(ctx context.Context, chatID int64) {
	if r.db == nil {
		_ = r.tg.SendMessage(ctx, chatID, "Database belum terhubung.")
		return
	}
	userID := r.resolveUserID(ctx, chatID)
	var paid, pending, overdue int64
	var pendingApprovals int
	_ = r.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'paid'`, userID).Scan(&paid)
	_ = r.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'unpaid'`, userID).Scan(&pending)
	_ = r.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'overdue'`, userID).Scan(&overdue)
	_ = r.db.QueryRow(ctx, `SELECT COUNT(*) FROM approval_requests WHERE user_id = $1 AND status = 'pending'`, userID).Scan(&pendingApprovals)

	msg := fmt.Sprintf(
		"Ringkasan Cashflow KawalDeal\n\n"+
			"• Total Masuk (Paid): %s\n"+
			"• Menunggu Bayar: %s\n"+
			"• Jatuh Tempo (Overdue): %s\n"+
			"• Approval Gate Pending: %d aksi",
		services.FormatIDR(paid), services.FormatIDR(pending), services.FormatIDR(overdue), pendingApprovals,
	)
	_ = r.tg.SendMessage(ctx, chatID, msg)
}

func formatApprovalSummary(req models.ApprovalRequest) string {
	var m map[string]any
	if err := json.Unmarshal(req.Payload, &m); err != nil {
		return string(req.Payload)
	}
	var lines []string
	for _, k := range []string{"project_title", "client_name", "client_email", "client_phone", "invoice_number", "milestone_name", "total_idr", "amount_idr", "tone"} {
		if v, ok := m[k]; ok && fmt.Sprint(v) != "" {
			lines = append(lines, fmt.Sprintf("• %s: %v", k, v))
		}
	}
	return strings.Join(lines, "\n")
}

func formatExecutionResult(title string, res map[string]any) string {
	var lines []string
	lines = append(lines, "✅ DISETUJUI & DIEKSEKUSI via Telegram", "", title)
	for _, k := range []string{"quotation_number", "invoice_number", "pdf_url", "payment_url", "email_id", "whatsapp_ref"} {
		if v, ok := res[k]; ok && fmt.Sprint(v) != "" {
			lines = append(lines, fmt.Sprintf("• %s: %v", k, v))
		}
	}
	return strings.Join(lines, "\n")
}
