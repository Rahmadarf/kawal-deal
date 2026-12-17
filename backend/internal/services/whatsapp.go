package services

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type WhatsAppService struct {
	apiURL     string
	token      string
	httpClient *http.Client
}

type SendWhatsAppInput struct {
	To      string
	Message string
}

func NewWhatsAppService(apiURL, token string) *WhatsAppService {
	if apiURL == "" {
		apiURL = "https://api.fonnte.com/send"
	}
	return &WhatsAppService{
		apiURL:     apiURL,
		token:      strings.TrimSpace(token),
		httpClient: &http.Client{Timeout: 15 * time.Second},
	}
}

// NormalizeIndoPhone cleans phone formatting and normalizes 08xxx -> 628xxx.
func NormalizeIndoPhone(raw string) string {
	var b strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	digits := b.String()
	if strings.HasPrefix(digits, "0") {
		return "62" + digits[1:]
	}
	return digits
}

// Send dispatches a WhatsApp message via Fonnte REST API.
func (s *WhatsAppService) Send(ctx context.Context, in SendWhatsAppInput) (string, error) {
	if s.token == "" {
		return "", fmt.Errorf("WHATSAPP_API_TOKEN is not configured")
	}

	target := NormalizeIndoPhone(in.To)
	if target == "" {
		return "", fmt.Errorf("client phone number is empty")
	}

	form := url.Values{}
	form.Set("target", target)
	form.Set("message", in.Message)
	form.Set("countryCode", "62")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.apiURL, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", s.token)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("whatsapp request failed: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("whatsapp gateway error (%d): %s", resp.StatusCode, string(bodyBytes))
	}

	var parsed struct {
		Status bool     `json:"status"`
		Detail string   `json:"detail"`
		Reason string   `json:"reason"`
		ID     []string `json:"id"`
	}
	if err := json.Unmarshal(bodyBytes, &parsed); err == nil {
		if !parsed.Status {
			msg := parsed.Reason
			if msg == "" {
				msg = parsed.Detail
			}
			return "", fmt.Errorf("fonnte rejected: %s", msg)
		}
		if len(parsed.ID) > 0 {
			return parsed.ID[0], nil
		}
	}

	return "sent", nil
}
