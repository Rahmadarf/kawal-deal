package services

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

type TelegramService struct {
	token         string
	allowedChatID int64
	httpClient    *http.Client

	// Optional dynamic resolvers backed by PostgreSQL (telegram_connections)
	CheckAuthorized func(chatID int64) bool
	ResolveChatID   func(userID string) int64

	mu               sync.RWMutex
	lastActiveChatID int64
	botUsername      string
}

type TelegramUser struct {
	ID        int64  `json:"id"`
	Username  string `json:"username"`
	FirstName string `json:"first_name"`
	LastName  string `json:"last_name"`
}

type TelegramMessage struct {
	MessageID int64 `json:"message_id"`
	Chat      struct {
		ID int64 `json:"id"`
	} `json:"chat"`
	From *TelegramUser `json:"from,omitempty"`
	Text string        `json:"text"`
}

type TelegramCallbackQuery struct {
	ID      string           `json:"id"`
	Data    string           `json:"data"`
	Message *TelegramMessage `json:"message"`
}

type telegramUpdate struct {
	UpdateID      int64                  `json:"update_id"`
	Message       *TelegramMessage       `json:"message"`
	CallbackQuery *TelegramCallbackQuery `json:"callback_query"`
}

func NewTelegramService(token, allowedChatIDStr string) *TelegramService {
	var allowed int64
	if s := strings.TrimSpace(allowedChatIDStr); s != "" {
		if parsed, err := strconv.ParseInt(s, 10, 64); err == nil {
			allowed = parsed
		}
	}
	return &TelegramService{
		token:            strings.TrimSpace(token),
		allowedChatID:    allowed,
		lastActiveChatID: allowed,
		httpClient:       &http.Client{Timeout: 35 * time.Second},
	}
}

func (s *TelegramService) IsConfigured() bool {
	return s.token != ""
}

func (s *TelegramService) IsAuthorized(chatID int64) bool {
	if s.CheckAuthorized != nil && s.CheckAuthorized(chatID) {
		return true
	}
	if s.allowedChatID != 0 {
		return chatID == s.allowedChatID
	}
	return false
}

// BotUsername returns the bot's Telegram username via getMe (cached in memory).
func (s *TelegramService) BotUsername(ctx context.Context) string {
	s.mu.RLock()
	cached := s.botUsername
	s.mu.RUnlock()
	if cached != "" || !s.IsConfigured() {
		return cached
	}

	respBytes, err := s.apiCall(ctx, "getMe", nil)
	if err != nil {
		return ""
	}
	var env struct {
		OK     bool `json:"ok"`
		Result struct {
			Username string `json:"username"`
		} `json:"result"`
	}
	if err := json.Unmarshal(respBytes, &env); err == nil && env.OK && env.Result.Username != "" {
		s.mu.Lock()
		s.botUsername = env.Result.Username
		s.mu.Unlock()
		return env.Result.Username
	}
	return ""
}

// TargetChatIDForUser resolves the paired chat_id for a user, falling back to TargetChatID.
func (s *TelegramService) TargetChatIDForUser(userID string) int64 {
	if s.ResolveChatID != nil && userID != "" {
		if cid := s.ResolveChatID(userID); cid != 0 {
			return cid
		}
	}
	return s.TargetChatID()
}

func isPairingCommand(text string) bool {
	t := strings.TrimSpace(text)
	return strings.HasPrefix(t, "/pair ") || strings.HasPrefix(t, "/start pair_")
}

func (s *TelegramService) RememberChatID(chatID int64) {
	if chatID == 0 {
		return
	}
	s.mu.Lock()
	s.lastActiveChatID = chatID
	s.mu.Unlock()
}

func (s *TelegramService) TargetChatID() int64 {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.allowedChatID != 0 {
		return s.allowedChatID
	}
	return s.lastActiveChatID
}

func (s *TelegramService) apiCall(ctx context.Context, method string, payload any) ([]byte, error) {
	if !s.IsConfigured() {
		return nil, fmt.Errorf("TELEGRAM_BOT_TOKEN is not configured")
	}

	endpoint := fmt.Sprintf("https://api.telegram.org/bot%s/%s", s.token, method)
	var body io.Reader
	if payload != nil {
		b, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}
		body = bytes.NewReader(b)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("telegram %s error (%d): %s", method, resp.StatusCode, string(respBytes))
	}
	return respBytes, nil
}

func (s *TelegramService) SendMessage(ctx context.Context, chatID int64, text string) error {
	if chatID == 0 {
		chatID = s.TargetChatID()
	}
	if chatID == 0 {
		return nil
	}
	_, err := s.apiCall(ctx, "sendMessage", map[string]any{
		"chat_id": chatID,
		"text":    text,
	})
	return err
}

func (s *TelegramService) SendApprovalCard(ctx context.Context, chatID int64, approvalID, title, summary string) error {
	if chatID == 0 {
		chatID = s.TargetChatID()
	}
	if chatID == 0 {
		return nil
	}

	text := fmt.Sprintf("APPROVAL GATE (Human-in-the-Loop)\n\n%s\n\n%s\n\nPilih tindakan di bawah ini (atau edit detailnya di Dashboard Web KawalDeal):", title, summary)

	_, err := s.apiCall(ctx, "sendMessage", map[string]any{
		"chat_id": chatID,
		"text":    text,
		"reply_markup": map[string]any{
			"inline_keyboard": [][]map[string]string{
				{
					{"text": "✅ Approve & Eksekusi", "callback_data": "approve:" + approvalID},
					{"text": "❌ Tolak", "callback_data": "reject:" + approvalID},
				},
			},
		},
	})
	return err
}

func (s *TelegramService) AnswerCallbackQuery(ctx context.Context, callbackID, text string) error {
	_, err := s.apiCall(ctx, "answerCallbackQuery", map[string]any{
		"callback_query_id": callbackID,
		"text":              text,
	})
	return err
}

func (s *TelegramService) EditMessageText(ctx context.Context, chatID, messageID int64, text string) error {
	_, err := s.apiCall(ctx, "editMessageText", map[string]any{
		"chat_id":    chatID,
		"message_id": messageID,
		"text":       text,
	})
	return err
}

// StartPolling runs a background Telegram getUpdates long-polling loop.
func (s *TelegramService) StartPolling(
	ctx context.Context,
	onMessage func(ctx context.Context, msg *TelegramMessage),
	onCallback func(ctx context.Context, cb *TelegramCallbackQuery),
) {
	if !s.IsConfigured() {
		return
	}

	log.Println("[OK] Telegram Bot Long Polling started (Freelancer Control Channel)")
	var offset int64

	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		respBytes, err := s.apiCall(ctx, "getUpdates", map[string]any{
			"offset":  offset,
			"timeout": 25,
		})
		if err != nil {
			log.Printf("[WARN] Telegram polling error: %v", err)
			time.Sleep(3 * time.Second)
			continue
		}

		var envelope struct {
			OK     bool             `json:"ok"`
			Result []telegramUpdate `json:"result"`
		}
		if err := json.Unmarshal(respBytes, &envelope); err != nil || !envelope.OK {
			time.Sleep(2 * time.Second)
			continue
		}

		for _, upd := range envelope.Result {
			if upd.UpdateID >= offset {
				offset = upd.UpdateID + 1
			}
			if upd.Message != nil && upd.Message.Text != "" {
				if !isPairingCommand(upd.Message.Text) && !s.IsAuthorized(upd.Message.Chat.ID) {
					_ = s.SendMessage(ctx, upd.Message.Chat.ID, "Akun Telegram ini belum terhubung dengan KawalDeal.\n\nBuka Dashboard Web KawalDeal → menu Integrasi Telegram untuk membuat kode/link pairing 1-klik.")
					continue
				}
				if s.IsAuthorized(upd.Message.Chat.ID) {
					s.RememberChatID(upd.Message.Chat.ID)
				}
				go onMessage(ctx, upd.Message)
			}
			if upd.CallbackQuery != nil && upd.CallbackQuery.Message != nil {
				if !s.IsAuthorized(upd.CallbackQuery.Message.Chat.ID) {
					_ = s.AnswerCallbackQuery(ctx, upd.CallbackQuery.ID, "Tidak diizinkan.")
					continue
				}
				s.RememberChatID(upd.CallbackQuery.Message.Chat.ID)
				go onCallback(ctx, upd.CallbackQuery)
			}
		}
	}
}
