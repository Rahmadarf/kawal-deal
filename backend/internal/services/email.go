package services

import (
	"fmt"

	"github.com/resend/resend-go/v2"
)

type EmailService struct {
	client    *resend.Client
	fromEmail string
	apiKey    string
}

type SendEmailInput struct {
	To             string
	Subject        string
	HTMLBody       string
	AttachmentName string
	AttachmentData []byte
}

func NewEmailService(apiKey, fromEmail string) *EmailService {
	var client *resend.Client
	if apiKey != "" {
		client = resend.NewClient(apiKey)
	}
	return &EmailService{
		client:    client,
		fromEmail: fromEmail,
		apiKey:    apiKey,
	}
}

func (s *EmailService) Send(in SendEmailInput) (string, error) {
	if s.client == nil {
		return "", fmt.Errorf("RESEND_API_KEY is not configured")
	}

	params := &resend.SendEmailRequest{
		From:    s.fromEmail,
		To:      []string{in.To},
		Subject: in.Subject,
		Html:    in.HTMLBody,
	}

	if in.AttachmentName != "" && len(in.AttachmentData) > 0 {
		params.Attachments = []*resend.Attachment{
			{
				Filename: in.AttachmentName,
				Content:  in.AttachmentData,
			},
		}
	}

	sent, err := s.client.Emails.Send(params)
	if err != nil {
		return "", fmt.Errorf("resend email failed: %w", err)
	}

	return sent.Id, nil
}
