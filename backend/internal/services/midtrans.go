package services

import (
	"bytes"
	"context"
	"crypto/sha512"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type MidtransService struct {
	serverKey    string
	isProduction bool
	httpClient   *http.Client
}

type PaymentLinkRequest struct {
	OrderID       string
	GrossAmount   int64
	CustomerName  string
	CustomerEmail string
	ItemName      string
}

type PaymentLinkResponse struct {
	Token       string `json:"token"`
	RedirectURL string `json:"redirect_url"`
}

func NewMidtransService(serverKey string, isProduction bool) *MidtransService {
	return &MidtransService{
		serverKey:    strings.TrimSpace(serverKey),
		isProduction: isProduction,
		httpClient:   &http.Client{Timeout: 15 * time.Second},
	}
}

func (s *MidtransService) CreateSnapPaymentLink(ctx context.Context, req PaymentLinkRequest) (*PaymentLinkResponse, error) {
	if s.serverKey == "" {
		return nil, fmt.Errorf("MIDTRANS_SERVER_KEY is not configured")
	}

	endpoint := "https://app.sandbox.midtrans.com/snap/v1/transactions"
	if s.isProduction {
		endpoint = "https://app.midtrans.com/snap/v1/transactions"
	}

	payload := map[string]any{
		"transaction_details": map[string]any{
			"order_id":     req.OrderID,
			"gross_amount": req.GrossAmount,
		},
		"customer_details": map[string]any{
			"first_name": req.CustomerName,
			"email":      req.CustomerEmail,
		},
		"item_details": []map[string]any{
			{
				"id":       req.OrderID,
				"price":    req.GrossAmount,
				"quantity": 1,
				"name":     truncate(req.ItemName, 50),
			},
		},
	}

	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, err
	}

	authHeader := base64.StdEncoding.EncodeToString([]byte(s.serverKey + ":"))
	httpReq.Header.Set("Authorization", "Basic "+authHeader)
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")

	resp, err := s.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("midtrans request failed: %w", err)
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("midtrans error (%d): %s", resp.StatusCode, string(respBody))
	}

	var result PaymentLinkResponse
	if err := json.Unmarshal(respBody, &result); err != nil {
		return nil, fmt.Errorf("decode midtrans response: %w", err)
	}

	return &result, nil
}

// VerifyWebhookSignature validates Midtrans SHA-512 webhook signature.
func (s *MidtransService) VerifyWebhookSignature(orderID, statusCode, grossAmount, signatureKey string) bool {
	if s.serverKey == "" || signatureKey == "" {
		return false
	}
	raw := orderID + statusCode + grossAmount + s.serverKey
	sum := sha512.Sum512([]byte(raw))
	expected := hex.EncodeToString(sum[:])
	return strings.EqualFold(expected, strings.TrimSpace(signatureKey))
}

// TransactionStatusResponse represents Midtrans Core API GET /v2/{order_id}/status response.
type TransactionStatusResponse struct {
	StatusCode        string `json:"status_code"`
	OrderID           string `json:"order_id"`
	TransactionStatus string `json:"transaction_status"`
	GrossAmount       string `json:"gross_amount"`
}

// GetTransactionStatus queries Midtrans Core API directly to verify payment status over TLS.
func (s *MidtransService) GetTransactionStatus(ctx context.Context, orderID string) (*TransactionStatusResponse, error) {
	if s.serverKey == "" || orderID == "" {
		return nil, fmt.Errorf("midtrans not configured or empty orderID")
	}

	base := "https://api.sandbox.midtrans.com"
	if s.isProduction {
		base = "https://api.midtrans.com"
	}
	endpoint := fmt.Sprintf("%s/v2/%s/status", base, orderID)

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	authHeader := base64.StdEncoding.EncodeToString([]byte(s.serverKey + ":"))
	req.Header.Set("Authorization", "Basic "+authHeader)
	req.Header.Set("Accept", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("midtrans status error (%d): %s", resp.StatusCode, string(bodyBytes))
	}

	var out TransactionStatusResponse
	if err := json.Unmarshal(bodyBytes, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func truncate(str string, max int) string {
	if len(str) <= max {
		return str
	}
	return str[:max-3] + "..."
}
