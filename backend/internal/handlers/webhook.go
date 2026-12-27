package handlers

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"

	"kawaldeal-backend/internal/services"
)

type midtransNotification struct {
	OrderID           string `json:"order_id"`
	StatusCode        string `json:"status_code"`
	GrossAmount       string `json:"gross_amount"`
	SignatureKey      string `json:"signature_key"`
	TransactionStatus string `json:"transaction_status"`
}

func (h *Handler) MidtransWebhook(c echo.Context) error {
	var n midtransNotification
	if err := c.Bind(&n); err != nil {
		log.Printf("[WEBHOOK] Midtrans invalid JSON body: %v", err)
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid webhook payload"})
	}

	log.Printf("[WEBHOOK] Midtrans received order_id=%s status=%s code=%s gross=%s", n.OrderID, n.TransactionStatus, n.StatusCode, n.GrossAmount)

	// Midtrans Dashboard "Test notification URL" sends a synthetic test ping (payment_notif_test_*)
	if n.OrderID == "" || strings.HasPrefix(n.OrderID, "payment_notif_test_") {
		return c.JSON(http.StatusOK, map[string]string{"status": "test_ok"})
	}

	ctx := c.Request().Context()
	verifiedStatus := n.TransactionStatus

	if !h.Midtrans.VerifyWebhookSignature(n.OrderID, n.StatusCode, n.GrossAmount, n.SignatureKey) {
		// Fallback: verify directly with Midtrans Core API over TLS (handles secondary generated Server Keys safely)
		log.Printf("[WEBHOOK] Signature mismatch for %s — verifying directly via Midtrans Core API", n.OrderID)
		liveStatus, err := h.Midtrans.GetTransactionStatus(ctx, n.OrderID)
		if err != nil {
			log.Printf("[WEBHOOK] Direct Midtrans verification failed for %s: %v", n.OrderID, err)
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "invalid signature"})
		}
		verifiedStatus = liveStatus.TransactionStatus
		log.Printf("[WEBHOOK] Direct Midtrans verification OK for %s: status=%s", n.OrderID, verifiedStatus)
	}

	if verifiedStatus == "settlement" || verifiedStatus == "capture" {
		h.MarkInvoicePaidByOrderID(ctx, n.OrderID)
	}

	return c.JSON(http.StatusOK, map[string]string{"status": "received"})
}

// MarkInvoicePaidByOrderID idempotently marks an invoice + linked scheduled_billing as paid
// and dispatches Auto-WA client confirmation + Telegram freelancer alert.
func (h *Handler) MarkInvoicePaidByOrderID(ctx context.Context, orderID string) bool {
	if h.DB == nil || orderID == "" {
		return false
	}

	var invID, userID, clientID, invNum string
	var amountIDR int64

	err := h.DB.QueryRow(ctx,
		`UPDATE invoices
		 SET status = 'paid', paid_at = NOW()
		 WHERE (midtrans_order_id = $1 OR invoice_number = $1) AND status != 'paid'
		 RETURNING id, user_id, client_id, invoice_number, amount_idr`,
		orderID,
	).Scan(&invID, &userID, &clientID, &invNum, &amountIDR)
	if err != nil || invID == "" {
		return false
	}

	log.Printf("[OK] Invoice %s (%s) marked as PAID", invNum, invID)

	autoWA := true
	var schedAutoWA bool
	if sErr := h.DB.QueryRow(ctx,
		`UPDATE scheduled_billings SET status = 'paid' WHERE invoice_id = $1 RETURNING auto_wa_on_paid`,
		invID,
	).Scan(&schedAutoWA); sErr == nil {
		autoWA = schedAutoWA
	}

	var clientName, clientPhone string
	_ = h.DB.QueryRow(ctx, `SELECT name, COALESCE(phone, '') FROM clients WHERE id = $1`, clientID).Scan(&clientName, &clientPhone)

	go h.dispatchPaidNotifications(userID, clientID, invID, invNum, clientName, clientPhone, amountIDR, autoWA)
	return true
}

func (h *Handler) dispatchPaidNotifications(userID, clientID, invID, invNum, clientName, clientPhone string, amountIDR int64, autoWA bool) {
	bgCtx := context.Background()
	waSentNote := ""

	// 1. Auto-WA konfirmasi lunas ke klien via Fonnte + catat di notification_logs
	if autoWA && clientPhone != "" && h.WhatsApp != nil {
		waMsg := fmt.Sprintf(
			"Halo %s,\n\nTerima kasih! Pembayaran Anda untuk invoice *%s* sebesar *Rp%d* telah kami terima dan berstatus *LUNAS*.\n\nStatus tagihan Anda di sistem KawalDeal sudah otomatis diperbarui. Terima kasih atas kepercayaannya!",
			clientName, invNum, amountIDR,
		)
		waRef, waErr := h.WhatsApp.Send(bgCtx, services.SendWhatsAppInput{
			To:      clientPhone,
			Message: waMsg,
		})

		status := "sent"
		errMsg := ""
		if waErr != nil {
			status = "failed"
			errMsg = waErr.Error()
			log.Printf("[WARN] Auto-WA paid confirmation failed for %s: %v", invNum, waErr)
		} else {
			waSentNote = " Konfirmasi lunas telah otomatis dikirim ke WhatsApp klien."
			log.Printf("[OK] Auto-WA paid confirmation sent to %s for %s", clientPhone, invNum)
		}

		if h.DB != nil {
			_, _ = h.DB.Exec(bgCtx,
				`INSERT INTO notification_logs (id, user_id, client_id, invoice_id, channel, recipient, subject, message_body, status, provider_ref, error_message)
				 VALUES ($1, $2, $3, $4, 'whatsapp', $5, 'Konfirmasi Pembayaran Lunas', $6, $7, $8, $9)`,
				uuid.NewString(), userID, clientID, invID, services.NormalizeIndoPhone(clientPhone), waMsg, status, waRef, errMsg,
			)
		}
	}

	// 2. Alert pembayaran masuk ke Telegram Bot Freelancer
	if h.Telegram != nil && h.Telegram.IsConfigured() {
		if err := h.Telegram.SendMessage(bgCtx, 0,
			fmt.Sprintf("💰 Pembayaran Masuk! Invoice %s (%s) sebesar Rp%d telah LUNAS via Midtrans.%s", invNum, clientName, amountIDR, waSentNote),
		); err != nil {
			log.Printf("[WARN] Telegram paid alert failed for %s: %v", invNum, err)
		}
	}
}
