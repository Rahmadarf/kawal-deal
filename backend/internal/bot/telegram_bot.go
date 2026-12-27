package bot

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"

	"kawaldeal-backend/internal/agent"
	"kawaldeal-backend/internal/handlers"
	"kawaldeal-backend/internal/models"
	"kawaldeal-backend/internal/services"
)

type TelegramRunner struct {
	tg   *services.TelegramService
	db   *pgxpool.Pool
	orch *agent.Orchestrator
}

func NewTelegramRunner(tg *services.TelegramService, db *pgxpool.Pool, orch *agent.Orchestrator) *TelegramRunner {
	r := &TelegramRunner{tg: tg, db: db, orch: orch}

	// Hook: push interactive Approval Gate card to freelancer's Telegram whenever any agent run pauses.
	orch.OnApprovalCreated = func(req models.ApprovalRequest) {
		if !tg.IsConfigured() {
			return
		}
		summary := formatApprovalSummary(req)
		_ = tg.SendApprovalCard(context.Background(), 0, req.ID, req.Title, summary)
	}

	// Hook: push direct text answers (e.g. client contact lookup) back to Telegram when triggered from Telegram.
	orch.OnRunCompleted = func(run models.AgentRun, finalText string) {
		if !tg.IsConfigured() || run.TriggerType != "telegram" {
			return
		}
		_ = tg.SendMessage(context.Background(), 0, finalText)
	}

	return r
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
	case text == "/start" || text == "/help":
		help := fmt.Sprintf(
			"Halo! Ini KawalDeal AI Agent untuk Freelancer.\n"+
				"Chat ID Anda: %d\n\n"+
				"Anda bisa langsung mengirim brief klien atau perintah bebas di chat ini, atau gunakan perintah cepat:\n"+
				"• /summary — Lihat ringkasan cashflow & pending approval\n"+
				"• /overdue — Cek invoice jatuh tempo & siapkan follow-up Email + WA\n\n"+
				"Setiap aksi eksternal/finansial akan berhenti di Approval Gate dengan tombol Approve/Tolak.",
			chatID,
		)
		_ = r.tg.SendMessage(ctx, chatID, help)

	case text == "/summary":
		r.sendSummary(ctx, chatID)

	case text == "/overdue":
		_ = r.tg.SendMessage(ctx, chatID, "Memeriksa invoice yang mendekati/melewati jatuh tempo...")
		_, err := r.orch.StartRun(ctx, handlers.DemoUserID, "check_overdue",
			"Periksa semua invoice yang mendekati atau melewati jatuh tempo di database, lalu siapkan pengingat penagihan adaptif melalui Email dan WhatsApp.",
		)
		if err != nil {
			_ = r.tg.SendMessage(ctx, chatID, "Gagal menjalankan agen: "+err.Error())
		}

	default:
		_ = r.tg.SendMessage(ctx, chatID, "Agen KawalDeal sedang menganalisis instruksi Anda (task decomposition & tool calling)...")
		_, err := r.orch.StartRun(ctx, handlers.DemoUserID, "telegram", text)
		if err != nil {
			_ = r.tg.SendMessage(ctx, chatID, "Gagal menjalankan agen: "+err.Error())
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

	var req models.ApprovalRequest
	err := r.db.QueryRow(ctx,
		`SELECT id, run_id, user_id, tool_name, title, description, payload, status
		 FROM approval_requests WHERE id = $1`, approvalID,
	).Scan(&req.ID, &req.RunID, &req.UserID, &req.ToolName, &req.Title, &req.Description, &req.Payload, &req.Status)
	if err != nil {
		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Permintaan tidak ditemukan.")
		return
	}
	if req.Status != "pending" {
		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Permintaan ini sudah diproses sebelumnya.")
		return
	}

	switch action {
	case "approve":
		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Disetujui! Mengeksekusi PDF, Payment Link, Email & WA...")
		result, execErr := r.orch.ExecuteApprovedTool(ctx, &req, nil)
		if execErr != nil {
			_ = r.tg.EditMessageText(ctx, chatID, msgID, fmt.Sprintf("Gagal mengeksekusi %s:\n%v", req.Title, execErr))
			return
		}
		resBytes, _ := json.Marshal(result)
		_, _ = r.db.Exec(ctx,
			`UPDATE approval_requests SET status = 'executed', decision_note = 'Approved via Telegram', result = $1, decided_at = NOW() WHERE id = $2`,
			resBytes, approvalID,
		)
		_ = r.tg.EditMessageText(ctx, chatID, msgID, formatExecutionResult(req.Title, result))

	case "reject":
		_, _ = r.db.Exec(ctx,
			`UPDATE approval_requests SET status = 'rejected', decision_note = 'Rejected via Telegram', decided_at = NOW() WHERE id = $1 AND status = 'pending'`,
			approvalID,
		)
		_ = r.tg.AnswerCallbackQuery(ctx, cb.ID, "Aksi dibatalkan.")
		_ = r.tg.EditMessageText(ctx, chatID, msgID, fmt.Sprintf("❌ DITOLAK via Telegram\n\n%s\nTidak ada email, WA, atau tagihan yang dikirim.", req.Title))
	}
}

func (r *TelegramRunner) sendSummary(ctx context.Context, chatID int64) {
	if r.db == nil {
		_ = r.tg.SendMessage(ctx, chatID, "Database belum terhubung.")
		return
	}
	var paid, pending, overdue int64
	var pendingApprovals int
	_ = r.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'paid'`, handlers.DemoUserID).Scan(&paid)
	_ = r.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'unpaid'`, handlers.DemoUserID).Scan(&pending)
	_ = r.db.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'overdue'`, handlers.DemoUserID).Scan(&overdue)
	_ = r.db.QueryRow(ctx, `SELECT COUNT(*) FROM approval_requests WHERE user_id = $1 AND status = 'pending'`, handlers.DemoUserID).Scan(&pendingApprovals)

	msg := fmt.Sprintf(
		"Ringkasan Cashflow KawalDeal\n\n"+
			"• Total Masuk (Paid): Rp%d\n"+
			"• Menunggu Bayar: Rp%d\n"+
			"• Jatuh Tempo (Overdue): Rp%d\n"+
			"• Approval Gate Pending: %d aksi",
		paid, pending, overdue, pendingApprovals,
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
