package main

import (
	"context"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"golang.org/x/time/rate"

	"kawaldeal-backend/internal/agent"
	"kawaldeal-backend/internal/bot"
	"kawaldeal-backend/internal/config"
	"kawaldeal-backend/internal/database"
	"kawaldeal-backend/internal/handlers"
	"kawaldeal-backend/internal/scheduler"
	"kawaldeal-backend/internal/services"
)

func main() {
	cfg := config.Load()

	var db *pgxpool.Pool
	if cfg.DatabaseURL != "" {
		pool, err := database.Connect(context.Background(), cfg.DatabaseURL)
		if err != nil {
			log.Printf("[WARN] Database not connected yet (%v). Running in fallback mode until DATABASE_URL is configured.", err)
		} else {
			db = pool
			defer db.Close()
			log.Println("[OK] Connected to PostgreSQL (Supabase)")
			// Ensure auth & OAuth columns exist idempotently
			_, _ = db.Exec(context.Background(), `ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT ''`)
			_, _ = db.Exec(context.Background(), `ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email'`)
			_, _ = db.Exec(context.Background(), `ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT ''`)
		}
	} else {
		log.Println("[WARN] DATABASE_URL is empty. Fill backend/.env to enable PostgreSQL persistence.")
	}

	pdfSvc := services.NewPDFService()
	midtransSvc := services.NewMidtransService(cfg.MidtransServerKey, cfg.MidtransIsProduction)
	emailSvc := services.NewEmailService(cfg.ResendAPIKey, cfg.ResendFromEmail)
	storageSvc := services.NewStorageService(cfg.SupabaseURL, cfg.SupabaseServiceKey, cfg.SupabaseStorageBucket)
	whatsappSvc := services.NewWhatsAppService(cfg.WhatsAppAPIURL, cfg.WhatsAppAPIToken)
	telegramSvc := services.NewTelegramService(cfg.TelegramBotToken, cfg.TelegramAllowedChatID)

	orch := agent.NewOrchestrator(cfg, db, pdfSvc, midtransSvc, emailSvc, storageSvc, whatsappSvc)
	tgRunner := bot.NewTelegramRunner(telegramSvc, db, orch)
	tgRunner.Start(context.Background())

	h := handlers.New(cfg, db, orch, midtransSvc, telegramSvc, whatsappSvc)

	billingWorker := scheduler.NewBillingScheduler(db, orch, midtransSvc, h.MarkInvoicePaidByOrderID)
	billingWorker.Start(context.Background())

	e := echo.New()
	e.HideBanner = true
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	origins := []string{"http://localhost:5173"}
	for _, raw := range strings.Split(cfg.FrontendURL, ",") {
		if trimmed := strings.TrimRight(strings.TrimSpace(raw), "/"); trimmed != "" && trimmed != "http://localhost:5173" {
			origins = append(origins, trimmed)
		}
	}
	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: origins,
		AllowMethods: []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowHeaders: []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization},
	}))

	// Rate limiters to prevent auth brute-force and OpenAI agent quota abuse
	authRateLimiter := middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
			Rate:      rate.Limit(15.0 / 60.0), // 15 req/min per IP
			Burst:     20,
			ExpiresIn: 3 * time.Minute,
		}),
		DenyHandler: func(c echo.Context, _ string, _ error) error {
			return c.JSON(http.StatusTooManyRequests, map[string]string{
				"error": "terlalu banyak percobaan autentikasi, silakan tunggu sebentar lalu coba lagi",
			})
		},
	})
	agentRateLimiter := middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
			Rate:      rate.Limit(12.0 / 60.0), // 12 agent runs/min per IP
			Burst:     6,
			ExpiresIn: 3 * time.Minute,
		}),
		DenyHandler: func(c echo.Context, _ string, _ error) error {
			return c.JSON(http.StatusTooManyRequests, map[string]string{
				"error": "batas permintaan AI Agent tercapai sementara, silakan tunggu beberapa detik",
			})
		},
	})

	api := e.Group("/api")
	// Public routes (Health, Auth, Midtrans Webhook)
	api.GET("/health", h.Health)
	api.GET("/auth/providers", h.AuthProviders)
	api.POST("/auth/register", h.Register, authRateLimiter)
	api.POST("/auth/login", h.Login, authRateLimiter)
	api.POST("/auth/google", h.GoogleAuth, authRateLimiter)
	api.POST("/auth/github", h.GitHubAuth, authRateLimiter)
	api.GET("/auth/me", h.AuthMe)
	api.POST("/auth/demo-login", h.DemoLogin, authRateLimiter)
	api.POST("/webhooks/midtrans", h.MidtransWebhook)

	// Protected routes (require valid JWT Bearer token or ?token= for SSE)
	authed := api.Group("", h.RequireAuth)
	authed.PATCH("/auth/profile", h.UpdateProfile)
	authed.GET("/dashboard/summary", h.GetDashboardSummary)

	// Master Data (Rate Cards, Clients, Projects, Invoices)
	authed.GET("/rate-cards", h.ListRateCards)
	authed.POST("/rate-cards", h.CreateRateCard)
	authed.DELETE("/rate-cards/:id", h.DeleteRateCard)
	authed.GET("/clients", h.ListClients)
	authed.DELETE("/clients/:id", h.DeleteClient)
	authed.GET("/projects", h.ListProjects)
	authed.DELETE("/projects/:id", h.DeleteProject)
	authed.GET("/invoices", h.ListInvoices)
	authed.GET("/notifications", h.ListNotifications)

	// Scheduled Billings (Jadwal Tagihan Otomatis)
	authed.GET("/scheduled-billings", h.ListScheduledBillings)
	authed.POST("/scheduled-billings", h.CreateScheduledBilling)
	authed.PATCH("/scheduled-billings/:id/status", h.UpdateScheduledBillingStatus)
	authed.DELETE("/scheduled-billings/:id", h.DeleteScheduledBilling)

	// AI Agent & Live Trace (SSE)
	authed.POST("/agent/runs", h.StartAgentRun, agentRateLimiter)
	authed.GET("/agent/runs/:id", h.GetAgentRun)
	authed.GET("/agent/runs/:id/stream", h.StreamAgentRun)

	// Human-in-the-Loop (Approval Gate)
	authed.GET("/approvals", h.ListApprovals)
	authed.POST("/approvals/:id/approve", h.ApproveRequest)
	authed.POST("/approvals/:id/reject", h.RejectRequest)

	// Integrations (Dynamic Telegram Pairing)
	authed.GET("/integrations/telegram", h.GetTelegramIntegration)
	authed.POST("/integrations/telegram/pair-code", h.CreateTelegramPairCode)
	authed.POST("/integrations/telegram/test", h.SendTelegramTestMessage)
	authed.DELETE("/integrations/telegram", h.DisconnectTelegram)

	log.Printf("KawalDeal Backend listening on :%s", cfg.Port)
	if err := e.Start(":" + cfg.Port); err != nil && err != http.ErrServerClosed {
		log.Fatalf("server failed: %v", err)
	}
}
