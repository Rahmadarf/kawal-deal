package handlers

import (
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v4"

	"kawaldeal-backend/internal/agent"
	"kawaldeal-backend/internal/config"
	"kawaldeal-backend/internal/services"
)

const DemoUserID = "00000000-0000-0000-0000-000000000001"

type Handler struct {
	Cfg          *config.Config
	DB           *pgxpool.Pool
	Orchestrator *agent.Orchestrator
	Midtrans     *services.MidtransService
	Telegram     *services.TelegramService
	WhatsApp     *services.WhatsAppService
}

func New(cfg *config.Config, db *pgxpool.Pool, orch *agent.Orchestrator, midtrans *services.MidtransService, telegram *services.TelegramService, whatsapp *services.WhatsAppService) *Handler {
	return &Handler{
		Cfg:          cfg,
		DB:           db,
		Orchestrator: orch,
		Midtrans:     midtrans,
		Telegram:     telegram,
		WhatsApp:     whatsapp,
	}
}

func (h *Handler) Health(c echo.Context) error {
	dbStatus := "not_configured"
	if h.DB != nil {
		if err := h.DB.Ping(c.Request().Context()); err != nil {
			dbStatus = "error"
		} else {
			dbStatus = "connected"
		}
	}
	return c.JSON(http.StatusOK, map[string]any{
		"status":         "ok",
		"service":        "kawaldeal-backend",
		"database":       dbStatus,
		"openai_ready":   h.Cfg.OpenAIAPIKey != "",
		"midtrans_ready": h.Cfg.MidtransServerKey != "",
		"resend_ready":   h.Cfg.ResendAPIKey != "",
		"whatsapp_ready": h.Cfg.WhatsAppAPIToken != "",
		"telegram_ready": h.Cfg.TelegramBotToken != "",
	})
}

func (h *Handler) DemoLogin(c echo.Context) error {
	return c.JSON(http.StatusOK, map[string]any{
		"user": map[string]any{
			"id":            DemoUserID,
			"name":          "Raka Pratama (Demo)",
			"email":         "demo@kawaldeal.id",
			"business_name": "KawalDeal Studio",
		},
		"demo_mode": true,
	})
}
