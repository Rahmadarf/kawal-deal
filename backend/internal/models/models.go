package models

import (
	"encoding/json"
	"time"
)

type User struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Email        string    `json:"email"`
	BusinessName string    `json:"business_name"`
	CreatedAt    time.Time `json:"created_at"`
}

type RateCard struct {
	ID          string    `json:"id"`
	UserID      string    `json:"user_id"`
	ServiceName string    `json:"service_name"`
	Unit        string    `json:"unit"` // e.g. "project", "page", "hour"
	RateIDR     int64     `json:"rate_idr"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
}

type Client struct {
	ID        string    `json:"id"`
	UserID    string    `json:"user_id"`
	Name      string    `json:"name"`
	Company   string    `json:"company"`
	Email     string    `json:"email"`
	Phone     string    `json:"phone"`
	CreatedAt time.Time `json:"created_at"`
}

type Project struct {
	ID           string    `json:"id"`
	UserID       string    `json:"user_id"`
	ClientID     string    `json:"client_id"`
	Title        string    `json:"title"`
	BriefSummary string    `json:"brief_summary"`
	TotalAmount  int64     `json:"total_amount"`
	Status       string    `json:"status"` // draft, quoted, active, completed
	CreatedAt    time.Time `json:"created_at"`
}

type Milestone struct {
	ID         string     `json:"id"`
	ProjectID  string     `json:"project_id"`
	Name       string     `json:"name"`
	Percentage int        `json:"percentage"`
	AmountIDR  int64      `json:"amount_idr"`
	DueDate    *time.Time `json:"due_date,omitempty"`
	Status     string     `json:"status"` // pending, invoiced, paid
}

type Invoice struct {
	ID              string     `json:"id"`
	UserID          string     `json:"user_id"`
	ClientID        string     `json:"client_id"`
	ClientName      string     `json:"client_name,omitempty"`
	ClientEmail     string     `json:"client_email,omitempty"`
	ClientPhone     string     `json:"client_phone,omitempty"`
	MilestoneID     *string    `json:"milestone_id,omitempty"`
	InvoiceNumber   string     `json:"invoice_number"`
	AmountIDR       int64      `json:"amount_idr"`
	Status          string     `json:"status"` // unpaid, paid, overdue
	DueDate         time.Time  `json:"due_date"`
	PDFURL          string     `json:"pdf_url,omitempty"`
	MidtransOrderID string     `json:"midtrans_order_id,omitempty"`
	PaymentURL      string     `json:"payment_url,omitempty"`
	PaidAt          *time.Time `json:"paid_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
}

type AgentRun struct {
	ID          string      `json:"id"`
	UserID      string      `json:"user_id"`
	TriggerType string      `json:"trigger_type"` // brief_intake, issue_invoice, check_overdue
	Prompt      string      `json:"prompt"`
	Status      string      `json:"status"` // running, waiting_approval, completed, failed
	FinalAnswer string      `json:"final_answer,omitempty"`
	Steps       []AgentStep `json:"steps,omitempty"`
	CreatedAt   time.Time   `json:"created_at"`
}

type AgentStep struct {
	ID         string          `json:"id"`
	RunID      string          `json:"run_id"`
	StepNumber int             `json:"step_number"`
	StepType   string          `json:"step_type"` // thought, tool_call, tool_result, approval_gate, final
	ToolName   string          `json:"tool_name,omitempty"`
	Content    string          `json:"content"`
	Payload    json.RawMessage `json:"payload,omitempty"`
	CreatedAt  time.Time       `json:"created_at"`
}

type ApprovalRequest struct {
	ID          string          `json:"id"`
	RunID       string          `json:"run_id"`
	UserID      string          `json:"user_id"`
	ToolName    string          `json:"tool_name"`
	Title       string          `json:"title"`
	Description string          `json:"description"`
	Payload     json.RawMessage `json:"payload"`
	Status      string          `json:"status"` // pending, approved, rejected, executed
	DecisionNote string         `json:"decision_note,omitempty"`
	Result      json.RawMessage `json:"result,omitempty"`
	CreatedAt   time.Time       `json:"created_at"`
	DecidedAt   *time.Time      `json:"decided_at,omitempty"`
}

type DashboardSummary struct {
	TotalPaidIDR     int64 `json:"total_paid_idr"`
	TotalPendingIDR  int64 `json:"total_pending_idr"`
	TotalOverdueIDR  int64 `json:"total_overdue_idr"`
	PendingApprovals int   `json:"pending_approvals"`
	ActiveProjects   int   `json:"active_projects"`
}

type NotificationLog struct {
	ID                string    `json:"id"`
	UserID            string    `json:"user_id"`
	ClientID          *string   `json:"client_id,omitempty"`
	ClientName        string    `json:"client_name,omitempty"`
	InvoiceID         *string   `json:"invoice_id,omitempty"`
	ApprovalRequestID *string   `json:"approval_request_id,omitempty"`
	Channel           string    `json:"channel"` // email, whatsapp
	Recipient         string    `json:"recipient"`
	Subject           string    `json:"subject,omitempty"`
	MessageBody       string    `json:"message_body"`
	Status            string    `json:"status"` // sent, failed
	ProviderRef       string    `json:"provider_ref,omitempty"`
	ErrorMessage      string    `json:"error_message,omitempty"`
	CreatedAt         time.Time `json:"created_at"`
}

type ScheduledBilling struct {
	ID           string    `json:"id"`
	UserID       string    `json:"user_id,omitempty"`
	ClientID     *string   `json:"client_id,omitempty"`
	ClientName   string    `json:"client_name"`
	ClientEmail  string    `json:"client_email"`
	ClientPhone  string    `json:"client_phone"`
	OrderItem    string    `json:"order_item"`
	Quantity     int       `json:"quantity"`
	UnitPriceIDR int64     `json:"unit_price_idr"`
	TotalIDR     int64     `json:"total_idr"`
	BillingDate  string    `json:"billing_date"` // YYYY-MM-DD
	DueDate      string    `json:"due_date"`     // YYYY-MM-DD
	AutoWAOnPaid bool      `json:"auto_wa_on_paid"`
	PreApproved  bool      `json:"pre_approved"`
	Notes        string    `json:"notes,omitempty"`
	Status       string    `json:"status"` // scheduled, sent, paid, cancelled
	InvoiceID    *string   `json:"invoice_id,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
}
