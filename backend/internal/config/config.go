package config

import (
	"log"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port                  string
	AppEnv                string
	FrontendURL           string
	JWTSecret             string
	OpenAIAPIKey          string
	OpenAIModel           string
	DatabaseURL           string
	SupabaseURL           string
	SupabaseServiceKey    string
	SupabaseStorageBucket string
	MidtransServerKey     string
	MidtransClientKey     string
	MidtransIsProduction  bool
	ResendAPIKey          string
	ResendFromEmail       string
	WhatsAppAPIURL        string
	WhatsAppAPIToken      string
	TelegramBotToken      string
	TelegramAllowedChatID string
	GoogleClientID        string
	GitHubClientID        string
	GitHubClientSecret    string
}

func Load() *Config {
	// Load .env if present (ignored in production where env vars are injected)
	_ = godotenv.Load()

	cfg := &Config{
		Port:                  getEnv("PORT", "8080"),
		AppEnv:                getEnv("APP_ENV", "development"),
		FrontendURL:           getEnv("FRONTEND_URL", "http://localhost:5173"),
		JWTSecret:             getEnv("JWT_SECRET", "kawaldeal-dev-secret"),
		OpenAIAPIKey:          os.Getenv("OPENAI_API_KEY"),
		OpenAIModel:           getEnv("OPENAI_MODEL", "gpt-4o-mini"),
		DatabaseURL:           os.Getenv("DATABASE_URL"),
		SupabaseURL:           os.Getenv("SUPABASE_URL"),
		SupabaseServiceKey:    os.Getenv("SUPABASE_SERVICE_ROLE_KEY"),
		SupabaseStorageBucket: getEnv("SUPABASE_STORAGE_BUCKET", "documents"),
		MidtransServerKey:     os.Getenv("MIDTRANS_SERVER_KEY"),
		MidtransClientKey:     os.Getenv("MIDTRANS_CLIENT_KEY"),
		MidtransIsProduction:  os.Getenv("MIDTRANS_IS_PRODUCTION") == "true",
		ResendAPIKey:          os.Getenv("RESEND_API_KEY"),
		ResendFromEmail:       getEnv("RESEND_FROM_EMAIL", "KawalDeal <onboarding@resend.dev>"),
		WhatsAppAPIURL:        getEnv("WHATSAPP_API_URL", "https://api.fonnte.com/send"),
		WhatsAppAPIToken:      os.Getenv("WHATSAPP_API_TOKEN"),
		TelegramBotToken:      os.Getenv("TELEGRAM_BOT_TOKEN"),
		TelegramAllowedChatID: os.Getenv("TELEGRAM_ALLOWED_CHAT_ID"),
		GoogleClientID:        os.Getenv("GOOGLE_CLIENT_ID"),
		GitHubClientID:        os.Getenv("GITHUB_CLIENT_ID"),
		GitHubClientSecret:    os.Getenv("GITHUB_CLIENT_SECRET"),
	}

	if strings.EqualFold(cfg.AppEnv, "production") {
		secret := strings.TrimSpace(cfg.JWTSecret)
		if secret == "" || secret == "kawaldeal-dev-secret" || secret == "change-this-to-a-random-32-char-secret" {
			log.Fatal("[FATAL] JWT_SECRET wajib diisi dengan secret acak yang aman saat APP_ENV=production")
		}
	}

	return cfg
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
