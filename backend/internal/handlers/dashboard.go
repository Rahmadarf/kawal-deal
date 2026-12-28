package handlers

import (
	"net/http"

	"github.com/labstack/echo/v4"

	"kawaldeal-backend/internal/models"
)

func (h *Handler) GetDashboardSummary(c echo.Context) error {
	ctx := c.Request().Context()
	summary := models.DashboardSummary{
		TotalPaidIDR:     12500000,
		TotalPendingIDR:  6000000,
		TotalOverdueIDR:  4500000,
		PendingApprovals: 0,
		ActiveProjects:   2,
	}

	if h.DB == nil {
		return c.JSON(http.StatusOK, summary)
	}

	userID := h.currentUserID(c)
	_ = h.DB.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'paid'`, userID).Scan(&summary.TotalPaidIDR)
	_ = h.DB.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'unpaid'`, userID).Scan(&summary.TotalPendingIDR)
	_ = h.DB.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM invoices WHERE user_id = $1 AND status = 'overdue'`, userID).Scan(&summary.TotalOverdueIDR)
	_ = h.DB.QueryRow(ctx, `SELECT COUNT(*) FROM approval_requests WHERE user_id = $1 AND status = 'pending'`, userID).Scan(&summary.PendingApprovals)
	_ = h.DB.QueryRow(ctx, `SELECT COUNT(*) FROM projects WHERE user_id = $1 AND status IN ('quoted', 'active')`, userID).Scan(&summary.ActiveProjects)

	return c.JSON(http.StatusOK, summary)
}
