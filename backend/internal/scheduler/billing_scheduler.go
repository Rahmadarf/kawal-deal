package scheduler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"kawaldeal-backend/internal/agent"
	"kawaldeal-backend/internal/models"
	"kawaldeal-backend/internal/services"
)

type BillingScheduler struct {
	db          *pgxpool.Pool
	orch        *agent.Orchestrator
	midtrans    *services.MidtransService
	onOrderPaid func(ctx context.Context, orderID string) bool
}

func NewBillingScheduler(db *pgxpool.Pool, orch *agent.Orchestrator, midtrans *services.MidtransService, onOrderPaid func(ctx context.Context, orderID string) bool) *BillingScheduler {
	return &BillingScheduler{db: db, orch: orch, midtrans: midtrans, onOrderPaid: onOrderPaid}
}

// Start runs a lightweight ticker every 1 minute to process due scheduled_billings
// and actively sync pending Midtrans payments as a safety net for webhooks.
func (s *BillingScheduler) Start(ctx context.Context) {
	if s.db == nil {
		return
	}
	log.Println("[OK] Scheduled Billing & Midtrans Sync Worker started (interval: 1m)")

	go func() {
		// Short initial delay so HTTP server finishes booting first
		select {
		case <-ctx.Done():
			return
		case <-time.After(10 * time.Second):
			s.processDueBillings(ctx)
			s.syncPendingMidtransInvoices(ctx)
		}

		ticker := time.NewTicker(1 * time.Minute)
		defer ticker.Stop()

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				s.processDueBillings(ctx)
				s.syncPendingMidtransInvoices(ctx)
			}
		}
	}()
}

// syncPendingMidtransInvoices polls Midtrans Core API for recent unpaid/overdue invoices
// that have a real midtrans_order_id, ensuring paid status & Auto-WA fire even if a webhook is delayed.
func (s *BillingScheduler) syncPendingMidtransInvoices(ctx context.Context) {
	if s.midtrans == nil || s.onOrderPaid == nil {
		return
	}
	rows, err := s.db.Query(ctx,
		`SELECT midtrans_order_id FROM invoices
		 WHERE status IN ('unpaid', 'overdue') AND COALESCE(midtrans_order_id, '') != ''
		 ORDER BY created_at DESC LIMIT 15`,
	)
	if err != nil {
		return
	}
	defer rows.Close()

	var orderIDs []string
	for rows.Next() {
		var oid string
		if err := rows.Scan(&oid); err == nil && oid != "" {
			orderIDs = append(orderIDs, oid)
		}
	}

	for _, oid := range orderIDs {
		st, err := s.midtrans.GetTransactionStatus(ctx, oid)
		if err != nil {
			continue
		}
		if st.TransactionStatus == "settlement" || st.TransactionStatus == "capture" {
			s.onOrderPaid(ctx, oid)
		}
	}
}

func (s *BillingScheduler) processDueBillings(ctx context.Context) {
	rows, err := s.db.Query(ctx,
		`SELECT id, user_id, client_name, client_email, client_phone,
		        order_item, quantity, total_idr, to_char(due_date, 'YYYY-MM-DD'), pre_approved, notes
		 FROM scheduled_billings
		 WHERE status = 'scheduled' AND billing_date <= CURRENT_DATE
		 ORDER BY billing_date ASC
		 LIMIT 20`,
	)
	if err != nil {
		// Table might not be migrated yet — fail quietly without crashing server
		return
	}
	defer rows.Close()

	type dueRow struct {
		id, userID, clientName, clientEmail, clientPhone, orderItem, dueDate, notes string
		quantity                                                                    int
		totalIDR                                                                    int64
		preApproved                                                                 bool
	}
	var batch []dueRow
	for rows.Next() {
		var r dueRow
		if err := rows.Scan(&r.id, &r.userID, &r.clientName, &r.clientEmail, &r.clientPhone, &r.orderItem, &r.quantity, &r.totalIDR, &r.dueDate, &r.preApproved, &r.notes); err == nil {
			batch = append(batch, r)
		}
	}

	for _, item := range batch {
		// Atomic claim so a schedule is never processed twice
		tag, claimErr := s.db.Exec(ctx,
			`UPDATE scheduled_billings SET status = 'sent' WHERE id = $1 AND status = 'scheduled'`,
			item.id,
		)
		if claimErr != nil || tag.RowsAffected() == 0 {
			continue
		}

		milestoneLabel := item.orderItem
		if item.quantity > 1 {
			milestoneLabel = fmt.Sprintf("%s (x%d)", item.orderItem, item.quantity)
		}

		formattedAmount := services.FormatIDR(item.totalIDR)
		emailSubject := fmt.Sprintf("Invoice Tagihan: %s — KawalDeal", item.orderItem)
		emailBody := fmt.Sprintf(
			"<p>Halo %s,</p><p>Berikut kami kirimkan tagihan terjadwal untuk <strong>%s</strong> sebesar <strong>%s</strong> dengan jatuh tempo <strong>%s</strong>.</p>",
			item.clientName, milestoneLabel, formattedAmount, item.dueDate,
		)
		if item.notes != "" {
			emailBody += fmt.Sprintf("<p>Catatan: %s</p>", item.notes)
		}

		waMsg := fmt.Sprintf(
			"Halo %s, tagihan terjadwal untuk *%s* sebesar *%s* (jatuh tempo %s) telah diterbitkan dan dokumen PDF-nya dikirim ke email Anda.",
			item.clientName, milestoneLabel, formattedAmount, item.dueDate,
		)

		payloadBytes, _ := json.Marshal(map[string]any{
			"client_name":      item.clientName,
			"client_email":     item.clientEmail,
			"client_phone":     item.clientPhone,
			"project_title":    item.orderItem,
			"milestone_name":   milestoneLabel,
			"amount_idr":       item.totalIDR,
			"due_date":         item.dueDate,
			"email_subject":    emailSubject,
			"email_body":       emailBody,
			"whatsapp_message": waMsg,
		})

		if item.preApproved {
			// Human already pre-authorized this schedule at creation time -> execute directly
			res, execErr := s.orch.ExecuteApprovedTool(ctx, &models.ApprovalRequest{
				ID:       "",
				RunID:    "",
				UserID:   item.userID,
				ToolName: "issue_invoice_and_payment_link",
				Payload:  payloadBytes,
			}, nil)
			if execErr != nil {
				log.Printf("[WARN] Scheduled billing %s failed: %v", item.id, execErr)
				_, _ = s.db.Exec(ctx, `UPDATE scheduled_billings SET status = 'scheduled' WHERE id = $1`, item.id)
				continue
			}
			if invID, ok := res["invoice_id"].(string); ok && invID != "" {
				_, _ = s.db.Exec(ctx, `UPDATE scheduled_billings SET invoice_id = $1 WHERE id = $2`, invID, item.id)
			}
			log.Printf("[OK] Scheduled billing %s executed (pre-approved) -> invoice %v", item.id, res["invoice_number"])
		} else {
			// Route through Human-in-the-Loop Approval Gate + Telegram Bot
			runID := uuid.NewString()
			approvalID := uuid.NewString()
			title := fmt.Sprintf("Jadwal Tagihan Tiba: %s (%s)", item.clientName, item.orderItem)
			desc := "Tanggal penagihan terjadwal telah tiba. Setujui untuk menerbitkan Invoice PDF, Midtrans Link, serta mengirim Email & WA."

			_, _ = s.db.Exec(ctx,
				`INSERT INTO agent_runs (id, user_id, trigger_type, prompt, status) VALUES ($1, $2, 'scheduled_billing', $3, 'waiting_approval')`,
				runID, item.userID, title,
			)
			_, _ = s.db.Exec(ctx,
				`INSERT INTO approval_requests (id, run_id, user_id, tool_name, title, description, payload, status)
				 VALUES ($1, $2, $3, 'issue_invoice_and_payment_link', $4, $5, $6, 'pending')`,
				approvalID, runID, item.userID, title, desc, payloadBytes,
			)
			if s.orch.OnApprovalCreated != nil {
				go s.orch.OnApprovalCreated(models.ApprovalRequest{
					ID:          approvalID,
					RunID:       runID,
					UserID:      item.userID,
					ToolName:    "issue_invoice_and_payment_link",
					Title:       title,
					Description: desc,
					Payload:     payloadBytes,
					Status:      "pending",
				})
			}
		}
	}
}
