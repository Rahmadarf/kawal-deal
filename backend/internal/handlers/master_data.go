package handlers

import (
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"

	"kawaldeal-backend/internal/models"
)

// --- Rate Cards ---

func (h *Handler) ListRateCards(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusOK, []models.RateCard{})
	}

	userID := h.currentUserID(c)
	rows, err := h.DB.Query(c.Request().Context(),
		`SELECT id, user_id, service_name, unit, rate_idr, description, created_at
		 FROM rate_cards
		 WHERE user_id = $1
		 ORDER BY created_at DESC`,
		userID,
	)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}
	defer rows.Close()

	list := []models.RateCard{}
	for rows.Next() {
		var rc models.RateCard
		if err := rows.Scan(&rc.ID, &rc.UserID, &rc.ServiceName, &rc.Unit, &rc.RateIDR, &rc.Description, &rc.CreatedAt); err == nil {
			list = append(list, rc)
		}
	}

	return c.JSON(http.StatusOK, list)
}

type createRateCardRequest struct {
	ServiceName string `json:"service_name"`
	Unit        string `json:"unit"`
	RateIDR     int64  `json:"rate_idr"`
	Description string `json:"description"`
}

func (h *Handler) CreateRateCard(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	var req createRateCardRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}

	req.ServiceName = strings.TrimSpace(req.ServiceName)
	req.Unit = strings.TrimSpace(req.Unit)
	req.Description = strings.TrimSpace(req.Description)

	if req.ServiceName == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "service_name is required"})
	}
	if req.RateIDR < 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "rate_idr must be >= 0"})
	}
	if req.Unit == "" {
		req.Unit = "project"
	}

	rc := models.RateCard{
		ID:          uuid.NewString(),
		UserID:      h.currentUserID(c),
		ServiceName: req.ServiceName,
		Unit:        req.Unit,
		RateIDR:     req.RateIDR,
		Description: req.Description,
		CreatedAt:   time.Now(),
	}

	_, err := h.DB.Exec(c.Request().Context(),
		`INSERT INTO rate_cards (id, user_id, service_name, unit, rate_idr, description, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		rc.ID, rc.UserID, rc.ServiceName, rc.Unit, rc.RateIDR, rc.Description, rc.CreatedAt,
	)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}

	return c.JSON(http.StatusCreated, rc)
}

func (h *Handler) DeleteRateCard(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	id := c.Param("id")
	tag, err := h.DB.Exec(c.Request().Context(),
		`DELETE FROM rate_cards WHERE id = $1 AND user_id = $2`,
		id, h.currentUserID(c),
	)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}
	if tag.RowsAffected() == 0 {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "rate card not found"})
	}

	return c.JSON(http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Projects (with Milestones) ---

type projectWithDetails struct {
	models.Project
	ClientName    string             `json:"client_name"`
	ClientEmail   string             `json:"client_email"`
	PaidAmountIDR int64              `json:"paid_amount_idr"`
	Milestones    []models.Milestone `json:"milestones"`
}

func (h *Handler) ListProjects(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusOK, []projectWithDetails{})
	}

	ctx := c.Request().Context()
	userID := h.currentUserID(c)
	rows, err := h.DB.Query(ctx,
		`SELECT p.id, p.user_id, p.client_id, p.title, p.brief_summary, p.total_amount, p.status, p.created_at,
		        c.name, c.email
		 FROM projects p
		 JOIN clients c ON c.id = p.client_id
		 WHERE p.user_id = $1
		 ORDER BY p.created_at DESC`,
		userID,
	)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}

	list := []projectWithDetails{}
	indexByID := map[string]int{}
	for rows.Next() {
		var p projectWithDetails
		p.Milestones = []models.Milestone{}
		if err := rows.Scan(
			&p.ID, &p.UserID, &p.ClientID, &p.Title, &p.BriefSummary, &p.TotalAmount, &p.Status, &p.CreatedAt,
			&p.ClientName, &p.ClientEmail,
		); err == nil {
			indexByID[p.ID] = len(list)
			list = append(list, p)
		}
	}
	rows.Close()

	if len(list) > 0 {
		mRows, mErr := h.DB.Query(ctx,
			`SELECT m.id, m.project_id, m.name, m.percentage, m.amount_idr, m.due_date, m.status
			 FROM milestones m
			 JOIN projects p ON p.id = m.project_id
			 WHERE p.user_id = $1
			 ORDER BY m.created_at ASC`,
			userID,
		)
		if mErr == nil {
			for mRows.Next() {
				var m models.Milestone
				if err := mRows.Scan(&m.ID, &m.ProjectID, &m.Name, &m.Percentage, &m.AmountIDR, &m.DueDate, &m.Status); err == nil {
					if idx, ok := indexByID[m.ProjectID]; ok {
						list[idx].Milestones = append(list[idx].Milestones, m)
					}
				}
			}
			mRows.Close()
		}

		// Compute true paid_amount_idr per project from actual paid invoices (oldest project first per client),
		// consistent with the AI Agent's get_client_billing_status tool.
		paidByClient := map[string]int64{}
		iRows, iErr := h.DB.Query(ctx,
			`SELECT client_id, COALESCE(SUM(amount_idr), 0)
			 FROM invoices
			 WHERE user_id = $1 AND status = 'paid'
			 GROUP BY client_id`,
			userID,
		)
		if iErr == nil {
			for iRows.Next() {
				var cID string
				var sumPaid int64
				if err := iRows.Scan(&cID, &sumPaid); err == nil {
					paidByClient[cID] = sumPaid
				}
			}
			iRows.Close()
		}

		// list is ordered DESC by created_at; walk in reverse (oldest first) to allocate client payments fairly.
		for i := len(list) - 1; i >= 0; i-- {
			var milestonePaid int64
			for _, m := range list[i].Milestones {
				if m.Status == "paid" {
					milestonePaid += m.AmountIDR
				}
			}

			rem := paidByClient[list[i].ClientID]
			var allocated int64
			if rem > 0 {
				if list[i].TotalAmount > 0 && rem > list[i].TotalAmount {
					allocated = list[i].TotalAmount
				} else {
					allocated = rem
				}
				paidByClient[list[i].ClientID] = rem - allocated
			}

			if allocated > milestonePaid {
				list[i].PaidAmountIDR = allocated
			} else {
				list[i].PaidAmountIDR = milestonePaid
			}
		}
	}

	return c.JSON(http.StatusOK, list)
}

func (h *Handler) DeleteProject(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	id := c.Param("id")
	tag, err := h.DB.Exec(c.Request().Context(),
		`DELETE FROM projects WHERE id = $1 AND user_id = $2`,
		id, h.currentUserID(c),
	)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}
	if tag.RowsAffected() == 0 {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "proyek tidak ditemukan"})
	}

	return c.JSON(http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Clients ---

func (h *Handler) ListClients(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusOK, []models.Client{})
	}

	rows, err := h.DB.Query(c.Request().Context(),
		`SELECT id, user_id, name, COALESCE(company, ''), email, COALESCE(phone, ''), created_at
		 FROM clients
		 WHERE user_id = $1
		 ORDER BY created_at DESC`,
		h.currentUserID(c),
	)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}
	defer rows.Close()

	list := []models.Client{}
	for rows.Next() {
		var cl models.Client
		if err := rows.Scan(&cl.ID, &cl.UserID, &cl.Name, &cl.Company, &cl.Email, &cl.Phone, &cl.CreatedAt); err == nil {
			list = append(list, cl)
		}
	}

	return c.JSON(http.StatusOK, list)
}

func (h *Handler) DeleteClient(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	id := c.Param("id")
	tag, err := h.DB.Exec(c.Request().Context(),
		`DELETE FROM clients WHERE id = $1 AND user_id = $2`,
		id, h.currentUserID(c),
	)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}
	if tag.RowsAffected() == 0 {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "klien tidak ditemukan"})
	}

	return c.JSON(http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Invoices ---

func (h *Handler) ListInvoices(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusOK, []models.Invoice{})
	}

	status := strings.TrimSpace(c.QueryParam("status"))
	ctx := c.Request().Context()

	query := `SELECT i.id, i.user_id, i.client_id, c.name, c.email, COALESCE(c.phone, ''), i.milestone_id,
	                 i.invoice_number, i.amount_idr, i.status, i.due_date,
	                 COALESCE(i.pdf_url, ''), COALESCE(i.midtrans_order_id, ''),
	                 COALESCE(i.payment_url, ''), i.paid_at, i.created_at
	          FROM invoices i
	          JOIN clients c ON c.id = i.client_id
	          WHERE i.user_id = $1`
	args := []any{h.currentUserID(c)}

	if status == "paid" || status == "unpaid" || status == "overdue" {
		query += ` AND i.status = $2`
		args = append(args, status)
	}
	query += ` ORDER BY i.created_at DESC`

	rows, err := h.DB.Query(ctx, query, args...)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}
	defer rows.Close()

	list := []models.Invoice{}
	for rows.Next() {
		var inv models.Invoice
		if err := rows.Scan(
			&inv.ID, &inv.UserID, &inv.ClientID, &inv.ClientName, &inv.ClientEmail, &inv.ClientPhone, &inv.MilestoneID,
			&inv.InvoiceNumber, &inv.AmountIDR, &inv.Status, &inv.DueDate,
			&inv.PDFURL, &inv.MidtransOrderID, &inv.PaymentURL, &inv.PaidAt, &inv.CreatedAt,
		); err == nil {
			list = append(list, inv)
		}
	}

	return c.JSON(http.StatusOK, list)
}

// --- Notification Logs (Email & WhatsApp) ---

func (h *Handler) ListNotifications(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusOK, []models.NotificationLog{})
	}

	channel := strings.TrimSpace(c.QueryParam("channel"))
	ctx := c.Request().Context()

	query := `SELECT n.id, n.user_id, n.client_id, COALESCE(c.name, ''), n.invoice_id, n.approval_request_id,
	                 n.channel, n.recipient, n.subject, n.message_body, n.status, n.provider_ref, n.error_message, n.created_at
	          FROM notification_logs n
	          LEFT JOIN clients c ON c.id = n.client_id
	          WHERE n.user_id = $1`
	args := []any{h.currentUserID(c)}

	if channel == "email" || channel == "whatsapp" {
		query += ` AND n.channel = $2`
		args = append(args, channel)
	}
	query += ` ORDER BY n.created_at DESC LIMIT 100`

	rows, err := h.DB.Query(ctx, query, args...)
	if err != nil {
		log.Printf("[ERROR] master_data db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan pada server saat memproses data"})
	}
	defer rows.Close()

	list := []models.NotificationLog{}
	for rows.Next() {
		var item models.NotificationLog
		if err := rows.Scan(
			&item.ID, &item.UserID, &item.ClientID, &item.ClientName, &item.InvoiceID, &item.ApprovalRequestID,
			&item.Channel, &item.Recipient, &item.Subject, &item.MessageBody, &item.Status, &item.ProviderRef, &item.ErrorMessage, &item.CreatedAt,
		); err == nil {
			list = append(list, item)
		}
	}

	return c.JSON(http.StatusOK, list)
}
