package handlers

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"

	"github.com/labstack/echo/v4"

	"kawaldeal-backend/internal/models"
)

type startRunRequest struct {
	TriggerType string `json:"trigger_type"` // brief_intake, issue_invoice, check_overdue
	Prompt      string `json:"prompt"`
}

func (h *Handler) StartAgentRun(c echo.Context) error {
	var req startRunRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}
	if req.Prompt == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "prompt is required"})
	}
	if req.TriggerType == "" {
		req.TriggerType = "brief_intake"
	}

	run, err := h.Orchestrator.StartRun(c.Request().Context(), h.currentUserID(c), req.TriggerType, req.Prompt)
	if err != nil {
		log.Printf("[ERROR] StartAgentRun failed: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal memulai sesi AI Agent, silakan coba lagi"})
	}

	return c.JSON(http.StatusAccepted, run)
}

func (h *Handler) StreamAgentRun(c echo.Context) error {
	runID := c.Param("id")
	ctx := c.Request().Context()

	// Verify the requested run belongs to the authenticated user
	if h.DB != nil {
		var owned bool
		err := h.DB.QueryRow(ctx,
			`SELECT EXISTS(SELECT 1 FROM agent_runs WHERE id = $1 AND user_id = $2)`,
			runID, h.currentUserID(c),
		).Scan(&owned)
		if err != nil || !owned {
			return c.JSON(http.StatusNotFound, map[string]string{"error": "run not found"})
		}
	}

	res := c.Response()
	res.Header().Set(echo.HeaderContentType, "text/event-stream")
	res.Header().Set(echo.HeaderCacheControl, "no-cache")
	res.Header().Set("Connection", "keep-alive")
	res.WriteHeader(http.StatusOK)

	ch, unsubscribe := h.Orchestrator.Subscribe(runID)
	defer unsubscribe()

	flusher, ok := res.Writer.(http.Flusher)
	if !ok {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "streaming unsupported"})
	}

	// Send initial connected comment
	fmt.Fprintf(res, ": connected to run %s\n\n", runID)
	flusher.Flush()

	for {
		select {
		case <-ctx.Done():
			return nil
		case step, open := <-ch:
			if !open {
				return nil
			}
			b, _ := json.Marshal(step)
			fmt.Fprintf(res, "event: step\ndata: %s\n\n", string(b))
			flusher.Flush()

			if step.StepType == "final" || step.StepType == "approval_gate" {
				fmt.Fprintf(res, "event: done\ndata: {\"status\":%q}\n\n", step.StepType)
				flusher.Flush()
				return nil
			}
		}
	}
}

func (h *Handler) GetAgentRun(c echo.Context) error {
	runID := c.Param("id")
	if h.DB == nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "database not configured"})
	}

	ctx := c.Request().Context()
	var run models.AgentRun
	err := h.DB.QueryRow(ctx,
		`SELECT id, user_id, trigger_type, prompt, status, COALESCE(final_answer, ''), created_at
		 FROM agent_runs WHERE id = $1 AND user_id = $2`, runID, h.currentUserID(c),
	).Scan(&run.ID, &run.UserID, &run.TriggerType, &run.Prompt, &run.Status, &run.FinalAnswer, &run.CreatedAt)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "run not found"})
	}

	rows, err := h.DB.Query(ctx,
		`SELECT id, run_id, step_number, step_type, COALESCE(tool_name, ''), content, payload, created_at
		 FROM agent_steps WHERE run_id = $1 ORDER BY step_number ASC`, runID,
	)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var s models.AgentStep
			if err := rows.Scan(&s.ID, &s.RunID, &s.StepNumber, &s.StepType, &s.ToolName, &s.Content, &s.Payload, &s.CreatedAt); err == nil {
				run.Steps = append(run.Steps, s)
			}
		}
	}

	return c.JSON(http.StatusOK, run)
}
