package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
)

type telegramConnectionDTO struct {
	ChatID      int64     `json:"chat_id"`
	Username    string    `json:"username"`
	FirstName   string    `json:"first_name"`
	ConnectedAt time.Time `json:"connected_at"`
}

type telegramPairingCodeDTO struct {
	Code      string    `json:"code"`
	DeepLink  string    `json:"deep_link"`
	ExpiresAt time.Time `json:"expires_at"`
}

// GetTelegramIntegration returns current Telegram pairing status, bot username, and any active pairing code.
func (h *Handler) GetTelegramIntegration(c echo.Context) error {
	ctx := c.Request().Context()
	botConfigured := h.Telegram != nil && h.Telegram.IsConfigured()
	botUsername := ""
	if botConfigured {
		botUsername = h.Telegram.BotUsername(ctx)
	}

	resp := map[string]any{
		"bot_configured": botConfigured,
		"bot_username":   botUsername,
		"connected":      false,
		"connection":     nil,
		"active_code":    nil,
	}

	if h.DB == nil {
		return c.JSON(http.StatusOK, resp)
	}

	userID := h.currentUserID(c)

	var conn telegramConnectionDTO
	err := h.DB.QueryRow(ctx,
		`SELECT chat_id, username, first_name, connected_at
		 FROM telegram_connections
		 WHERE user_id = $1
		 LIMIT 1`,
		userID,
	).Scan(&conn.ChatID, &conn.Username, &conn.FirstName, &conn.ConnectedAt)
	if err == nil && conn.ChatID != 0 {
		resp["connected"] = true
		resp["connection"] = conn
	}

	var code string
	var expiresAt time.Time
	codeErr := h.DB.QueryRow(ctx,
		`SELECT code, expires_at
		 FROM telegram_pairing_codes
		 WHERE user_id = $1 AND used_at IS NULL AND expires_at > NOW()
		 ORDER BY created_at DESC
		 LIMIT 1`,
		userID,
	).Scan(&code, &expiresAt)
	if codeErr == nil && code != "" {
		resp["active_code"] = telegramPairingCodeDTO{
			Code:      code,
			DeepLink:  buildTelegramDeepLink(botUsername, code),
			ExpiresAt: expiresAt,
		}
	}

	return c.JSON(http.StatusOK, resp)
}

// CreateTelegramPairCode generates a fresh 10-minute OTP pairing code & 1-click Telegram deep link.
func (h *Handler) CreateTelegramPairCode(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not connected"})
	}
	if h.Telegram == nil || !h.Telegram.IsConfigured() {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "TELEGRAM_BOT_TOKEN belum dikonfigurasi di server"})
	}

	ctx := c.Request().Context()
	botUsername := h.Telegram.BotUsername(ctx)

	raw := make([]byte, 3)
	if _, err := rand.Read(raw); err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "failed to generate code"})
	}
	code := "KD" + strings.ToUpper(hex.EncodeToString(raw))
	expiresAt := time.Now().Add(10 * time.Minute)

	userID := h.currentUserID(c)

	// Invalidate previous unused codes for this user so only the latest code is active
	_, _ = h.DB.Exec(ctx,
		`UPDATE telegram_pairing_codes SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
		userID,
	)

	_, err := h.DB.Exec(ctx,
		`INSERT INTO telegram_pairing_codes (code, user_id, expires_at) VALUES ($1, $2, $3)`,
		code, userID, expiresAt,
	)
	if err != nil {
		log.Printf("[ERROR] telegram integration db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan saat memproses integrasi Telegram"})
	}

	return c.JSON(http.StatusCreated, map[string]any{
		"code":         code,
		"deep_link":    buildTelegramDeepLink(botUsername, code),
		"expires_at":   expiresAt,
		"bot_username": botUsername,
	})
}

// SendTelegramTestMessage sends a verification ping to the currently paired Telegram account.
func (h *Handler) SendTelegramTestMessage(c echo.Context) error {
	if h.Telegram == nil || !h.Telegram.IsConfigured() {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "Telegram bot belum dikonfigurasi"})
	}

	ctx := c.Request().Context()
	chatID := h.Telegram.TargetChatIDForUser(h.currentUserID(c))
	if chatID == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Belum ada akun Telegram yang terhubung"})
	}

	err := h.Telegram.SendMessage(ctx, chatID, "✅ Tes koneksi berhasil! Bot KawalDeal sudah terhubung dan siap mengirim Approval Gate serta notifikasi pembayaran lunas ke akun Telegram Anda.")
	if err != nil {
		log.Printf("[ERROR] SendTelegramTestMessage failed: %v", err)
		return c.JSON(http.StatusBadGateway, map[string]string{"error": "gagal mengirim pesan tes ke Telegram, pastikan bot belum diblokir"})
	}

	return c.JSON(http.StatusOK, map[string]any{
		"status":  "sent",
		"chat_id": chatID,
	})
}

// DisconnectTelegram removes the paired Telegram account for the current user.
func (h *Handler) DisconnectTelegram(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not connected"})
	}
	ctx := c.Request().Context()
	_, err := h.DB.Exec(ctx, `DELETE FROM telegram_connections WHERE user_id = $1`, h.currentUserID(c))
	if err != nil {
		log.Printf("[ERROR] telegram integration db error: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "terjadi kesalahan saat memproses integrasi Telegram"})
	}
	return c.JSON(http.StatusOK, map[string]string{"status": "disconnected"})
}

func buildTelegramDeepLink(botUsername, code string) string {
	if botUsername == "" {
		return ""
	}
	return fmt.Sprintf("https://t.me/%s?start=pair_%s", botUsername, code)
}
