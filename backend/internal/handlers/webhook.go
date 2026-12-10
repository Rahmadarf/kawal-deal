package handlers

import (
	"net/http"

	"github.com/labstack/echo/v4"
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
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid webhook payload"})
	}

	if !h.Midtrans.VerifyWebhookSignature(n.OrderID, n.StatusCode, n.GrossAmount, n.SignatureKey) {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "invalid signature"})
	}

	if h.DB != nil && (n.TransactionStatus == "settlement" || n.TransactionStatus == "capture") {
		_, _ = h.DB.Exec(c.Request().Context(),
			`UPDATE invoices SET status = 'paid', paid_at = NOW() WHERE midtrans_order_id = $1 OR invoice_number = $1`,
			n.OrderID,
		)
	}

	return c.JSON(http.StatusOK, map[string]string{"status": "received"})
}
