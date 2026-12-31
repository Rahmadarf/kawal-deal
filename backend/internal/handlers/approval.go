package handlers

import (
	"encoding/json"
	"log"
	"net/http"

	"github.com/labstack/echo/v4"

	"kawaldeal-backend/internal/models"
)

func (h *Handler) ListApprovals(c echo.Context) error {
	status := c.QueryParam("status")
	if status == "" {
		status = "pending"
	}

	if h.DB == nil {
		return c.JSON(http.StatusOK, []models.ApprovalRequest{})
	}

	rows, err := h.DB.Query(c.Request().Context(),
		`SELECT id, run_id, user_id, tool_name, title, description, payload, status, COALESCE(decision_note, ''), result, created_at, decided_at
		 FROM approval_requests
		 WHERE user_id = $1 AND status = $2
		 ORDER BY created_at DESC`,
		h.currentUserID(c), status,
	)
	if err != nil {
		log.Printf("[ERROR] ListApprovals query failed: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal memuat daftar persetujuan"})
	}
	defer rows.Close()

	list := []models.ApprovalRequest{}
	for rows.Next() {
		var r models.ApprovalRequest
		if err := rows.Scan(&r.ID, &r.RunID, &r.UserID, &r.ToolName, &r.Title, &r.Description, &r.Payload, &r.Status, &r.DecisionNote, &r.Result, &r.CreatedAt, &r.DecidedAt); err == nil {
			list = append(list, r)
		}
	}

	return c.JSON(http.StatusOK, list)
}

type approveBody struct {
	EditedPayload json.RawMessage `json:"edited_payload,omitempty"`
	DecisionNote  string          `json:"decision_note,omitempty"`
}

func (h *Handler) ApproveRequest(c echo.Context) error {
	id := c.Param("id")
	if h.DB == nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "database not configured"})
	}

	var body approveBody
	_ = c.Bind(&body)

	ctx := c.Request().Context()
	userID := h.currentUserID(c)
	var req models.ApprovalRequest

	// Atomic lock: transition pending -> approved in a single statement to prevent TOCTOU double-execution
	err := h.DB.QueryRow(ctx,
		`UPDATE approval_requests
		 SET status = 'approved'
		 WHERE id = $1 AND user_id = $2 AND status = 'pending'
		 RETURNING id, run_id, user_id, tool_name, title, description, payload, status`,
		id, userID,
	).Scan(&req.ID, &req.RunID, &req.UserID, &req.ToolName, &req.Title, &req.Description, &req.Payload, &req.Status)
	if err != nil {
		var existingStatus string
		if checkErr := h.DB.QueryRow(ctx,
			`SELECT status FROM approval_requests WHERE id = $1 AND user_id = $2`,
			id, userID,
		).Scan(&existingStatus); checkErr == nil && existingStatus != "" {
			return c.JSON(http.StatusConflict, map[string]string{"error": "permintaan persetujuan sedang diproses atau sudah selesai"})
		}
		return c.JSON(http.StatusNotFound, map[string]string{"error": "permintaan persetujuan tidak ditemukan"})
	}

	result, execErr := h.Orchestrator.ExecuteApprovedTool(ctx, &req, body.EditedPayload)
	if execErr != nil {
		// Roll back lock to pending so user can retry if external provider failed transiently
		_, _ = h.DB.Exec(ctx, `UPDATE approval_requests SET status = 'pending' WHERE id = $1 AND status = 'approved'`, id)
		log.Printf("[ERROR] ExecuteApprovedTool failed for approval %s (%s): %v", id, req.ToolName, execErr)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal mengeksekusi aksi persetujuan, silakan coba lagi"})
	}

	resBytes, _ := json.Marshal(result)
	_, _ = h.DB.Exec(ctx,
		`UPDATE approval_requests
		 SET status = 'executed', decision_note = $1, result = $2, decided_at = NOW()
		 WHERE id = $3`,
		body.DecisionNote, resBytes, id,
	)

	return c.JSON(http.StatusOK, map[string]any{
		"status": "executed",
		"result": result,
	})
}

func (h *Handler) RejectRequest(c echo.Context) error {
	id := c.Param("id")
	if h.DB == nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "database not configured"})
	}

	var body struct {
		DecisionNote string `json:"decision_note"`
	}
	_ = c.Bind(&body)

	_, err := h.DB.Exec(c.Request().Context(),
		`UPDATE approval_requests
		 SET status = 'rejected', decision_note = $1, decided_at = NOW()
		 WHERE id = $2 AND user_id = $3 AND status = 'pending'`,
		body.DecisionNote, id, h.currentUserID(c),
	)
	if err != nil {
		log.Printf("[ERROR] ListApprovals query failed: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal memuat daftar persetujuan"})
	}

	return c.JSON(http.StatusOK, map[string]string{"status": "rejected"})
}
