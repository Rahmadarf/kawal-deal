package services

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type StorageService struct {
	supabaseURL string
	serviceKey  string
	bucket      string
	httpClient  *http.Client
}

func NewStorageService(supabaseURL, serviceKey, bucket string) *StorageService {
	return &StorageService{
		supabaseURL: strings.TrimRight(supabaseURL, "/"),
		serviceKey:  serviceKey,
		bucket:      bucket,
		httpClient:  &http.Client{Timeout: 20 * time.Second},
	}
}

// UploadPDF uploads a PDF file to Supabase Storage and returns its public URL.
func (s *StorageService) UploadPDF(ctx context.Context, objectPath string, data []byte) (string, error) {
	if s.supabaseURL == "" || s.serviceKey == "" {
		return "", fmt.Errorf("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured")
	}

	cleanPath := strings.TrimLeft(objectPath, "/")
	uploadURL := fmt.Sprintf("%s/storage/v1/object/%s/%s", s.supabaseURL, s.bucket, cleanPath)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, uploadURL, bytes.NewReader(data))
	if err != nil {
		return "", err
	}

	req.Header.Set("Authorization", "Bearer "+s.serviceKey)
	req.Header.Set("apikey", s.serviceKey)
	req.Header.Set("Content-Type", "application/pdf")
	req.Header.Set("x-upsert", "true")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("supabase upload failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return "", fmt.Errorf("supabase storage error (%d): %s", resp.StatusCode, string(body))
	}

	publicURL := fmt.Sprintf("%s/storage/v1/object/public/%s/%s", s.supabaseURL, s.bucket, cleanPath)
	return publicURL, nil
}
