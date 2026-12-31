package handlers

import (
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"

	"kawaldeal-backend/internal/models"
	"kawaldeal-backend/internal/services"
)

func (h *Handler) ListScheduledBillings(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusOK, []models.ScheduledBilling{})
	}

	status := strings.TrimSpace(c.QueryParam("status"))
	query := `SELECT id, user_id, client_id, client_name, client_email, client_phone,
	                 order_item, quantity, unit_price_idr, total_idr,
	                 to_char(billing_date, 'YYYY-MM-DD'), to_char(due_date, 'YYYY-MM-DD'),
	                 auto_wa_on_paid, pre_approved, notes, status, invoice_id, created_at
	          FROM scheduled_billings
	          WHERE user_id = $1`
	args := []any{h.currentUserID(c)}

	if status == "scheduled" || status == "sent" || status == "paid" || status == "cancelled" {
		query += ` AND status = $2`
		args = append(args, status)
	}
	query += ` ORDER BY billing_date ASC, created_at DESC`

	rows, err := h.DB.Query(c.Request().Context(), query, args...)
	if err != nil {
		log.Printf("[ERROR] scheduled_billings db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan saat memproses jadwal tagihan"})
	}
	defer rows.Close()

	list := []models.ScheduledBilling{}
	for rows.Next() {
		var sb models.ScheduledBilling
		if err := rows.Scan(
			&sb.ID, &sb.UserID, &sb.ClientID, &sb.ClientName, &sb.ClientEmail, &sb.ClientPhone,
			&sb.OrderItem, &sb.Quantity, &sb.UnitPriceIDR, &sb.TotalIDR,
			&sb.BillingDate, &sb.DueDate, &sb.AutoWAOnPaid, &sb.PreApproved,
			&sb.Notes, &sb.Status, &sb.InvoiceID, &sb.CreatedAt,
		); err == nil {
			list = append(list, sb)
		}
	}

	return c.JSON(http.StatusOK, list)
}

type createScheduledBillingRequest struct {
	ClientName   string `json:"client_name"`
	ClientEmail  string `json:"client_email"`
	ClientPhone  string `json:"client_phone"`
	OrderItem    string `json:"order_item"`
	Quantity     int    `json:"quantity"`
	UnitPriceIDR int64  `json:"unit_price_idr"`
	TotalIDR     int64  `json:"total_idr"`
	BillingDate  string `json:"billing_date"`
	DueDate      string `json:"due_date"`
	AutoWAOnPaid bool   `json:"auto_wa_on_paid"`
	PreApproved  bool   `json:"pre_approved"`
	Notes        string `json:"notes"`
}

func (h *Handler) CreateScheduledBilling(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	var req createScheduledBillingRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}

	req.ClientName = strings.TrimSpace(req.ClientName)
	req.ClientEmail = strings.TrimSpace(req.ClientEmail)
	req.ClientPhone = services.NormalizeIndoPhone(req.ClientPhone)
	req.OrderItem = strings.TrimSpace(req.OrderItem)
	req.Notes = strings.TrimSpace(req.Notes)

	if req.ClientName == "" || req.ClientEmail == "" || req.OrderItem == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "client_name, client_email, dan order_item wajib diisi"})
	}
	if req.Quantity <= 0 {
		req.Quantity = 1
	}
	if req.UnitPriceIDR < 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "unit_price_idr must be >= 0"})
	}
	if req.TotalIDR <= 0 {
		req.TotalIDR = int64(req.Quantity) * req.UnitPriceIDR
	}

	billingDate, err := time.Parse("2006-01-02", req.BillingDate)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "billing_date harus berformat YYYY-MM-DD"})
	}
	dueDate, err := time.Parse("2006-01-02", req.DueDate)
	if err != nil {
		dueDate = billingDate.AddDate(0, 0, 7)
	}

	ctx := c.Request().Context()
	userID := h.currentUserID(c)

	// Upsert client record so WhatsApp/Email contact stays synced
	var clientID string
	err = h.DB.QueryRow(ctx,
		`SELECT id FROM clients WHERE user_id = $1 AND LOWER(email) = LOWER($2) LIMIT 1`,
		userID, req.ClientEmail,
	).Scan(&clientID)
	if err != nil || clientID == "" {
		clientID = uuid.NewString()
		_, _ = h.DB.Exec(ctx,
			`INSERT INTO clients (id, user_id, name, company, email, phone) VALUES ($1, $2, $3, '', $4, $5)`,
			clientID, userID, req.ClientName, req.ClientEmail, req.ClientPhone,
		)
	} else if req.ClientPhone != "" {
		_, _ = h.DB.Exec(ctx, `UPDATE clients SET phone = $1 WHERE id = $2`, req.ClientPhone, clientID)
	}

	sb := models.ScheduledBilling{
		ID:           uuid.NewString(),
		UserID:       userID,
		ClientID:     &clientID,
		ClientName:   req.ClientName,
		ClientEmail:  req.ClientEmail,
		ClientPhone:  req.ClientPhone,
		OrderItem:    req.OrderItem,
		Quantity:     req.Quantity,
		UnitPriceIDR: req.UnitPriceIDR,
		TotalIDR:     req.TotalIDR,
		BillingDate:  billingDate.Format("2006-01-02"),
		DueDate:      dueDate.Format("2006-01-02"),
		AutoWAOnPaid: req.AutoWAOnPaid,
		PreApproved:  req.PreApproved,
		Notes:        req.Notes,
		Status:       "scheduled",
		CreatedAt:    time.Now(),
	}

	_, err = h.DB.Exec(ctx,
		`INSERT INTO scheduled_billings
		 (id, user_id, client_id, client_name, client_email, client_phone, order_item, quantity, unit_price_idr, total_idr, billing_date, due_date, auto_wa_on_paid, pre_approved, notes, status, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
		sb.ID, sb.UserID, clientID, sb.ClientName, sb.ClientEmail, sb.ClientPhone,
		sb.OrderItem, sb.Quantity, sb.UnitPriceIDR, sb.TotalIDR,
		billingDate, dueDate, sb.AutoWAOnPaid, sb.PreApproved, sb.Notes, sb.Status, sb.CreatedAt,
	)
	if err != nil {
		log.Printf("[ERROR] scheduled_billings db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan saat memproses jadwal tagihan"})
	}

	return c.JSON(http.StatusCreated, sb)
}

func (h *Handler) UpdateScheduledBillingStatus(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	id := c.Param("id")
	var body struct {
		Status string `json:"status"`
	}
	if err := c.Bind(&body); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}
	if body.Status != "scheduled" && body.Status != "cancelled" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "status hanya boleh 'scheduled' atau 'cancelled'"})
	}

	tag, err := h.DB.Exec(c.Request().Context(),
		`UPDATE scheduled_billings SET status = $1 WHERE id = $2 AND user_id = $3 AND status IN ('scheduled', 'cancelled')`,
		body.Status, id, h.currentUserID(c),
	)
	if err != nil {
		log.Printf("[ERROR] scheduled_billings db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan saat memproses jadwal tagihan"})
	}
	if tag.RowsAffected() == 0 {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "jadwal tagihan tidak ditemukan atau sudah terkirim"})
	}

	return c.JSON(http.StatusOK, map[string]string{"status": body.Status})
}

func (h *Handler) DeleteScheduledBilling(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	id := c.Param("id")
	tag, err := h.DB.Exec(c.Request().Context(),
		`DELETE FROM scheduled_billings WHERE id = $1 AND user_id = $2`,
		id, h.currentUserID(c),
	)
	if err != nil {
		log.Printf("[ERROR] scheduled_billings db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan saat memproses jadwal tagihan"})
	}
	if tag.RowsAffected() == 0 {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "jadwal tagihan tidak ditemukan"})
	}

	return c.JSON(http.StatusOK, map[string]string{"status": "deleted"})
}
