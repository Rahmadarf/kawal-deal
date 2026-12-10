package agent

import (
	"github.com/openai/openai-go"
	"github.com/openai/openai-go/shared"
)

// CriticalTools lists tools that MUST pause at the Human-in-the-Loop Approval Gate
// before executing permanent external or financial actions.
var CriticalTools = map[string]bool{
	"send_quotation_to_client":       true,
	"issue_invoice_and_payment_link": true,
	"send_overdue_followup":          true,
}

func IsCriticalTool(name string) bool {
	return CriticalTools[name]
}

// ToolDefinitions returns the OpenAI function-calling schema for all KawalDeal agent tools.
func ToolDefinitions() []openai.ChatCompletionToolParam {
	return []openai.ChatCompletionToolParam{
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "get_rate_cards",
				Description: openai.String("Mengambil daftar layanan dan tarif standar (rate card) milik freelancer dari database PostgreSQL."),
				Parameters: shared.FunctionParameters{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "list_overdue_invoices",
				Description: openai.String("Mengambil daftar invoice yang mendekati atau melewati tanggal jatuh tempo (overdue) dari database."),
				Parameters: shared.FunctionParameters{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "draft_project_plan",
				Description: openai.String("Menyimpan draft rencana proyek dan pembagian milestone ke database (status: draft)."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"client_name":   map[string]any{"type": "string"},
						"client_email":  map[string]any{"type": "string"},
						"project_title": map[string]any{"type": "string"},
						"brief_summary": map[string]any{"type": "string"},
						"total_idr":     map[string]any{"type": "integer"},
						"milestones": map[string]any{
							"type": "array",
							"items": map[string]any{
								"type": "object",
								"properties": map[string]any{
									"name":       map[string]any{"type": "string"},
									"percentage": map[string]any{"type": "integer"},
									"amount_idr": map[string]any{"type": "integer"},
								},
								"required": []string{"name", "percentage", "amount_idr"},
							},
						},
					},
					"required": []string{"client_name", "client_email", "project_title", "total_idr", "milestones"},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "send_quotation_to_client",
				Description: openai.String("[CRITICAL - BUTUH APPROVAL] Generate PDF Quotation, upload ke storage, dan kirim email penawaran ke klien."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"project_title": map[string]any{"type": "string"},
						"client_name":   map[string]any{"type": "string"},
						"client_email":  map[string]any{"type": "string"},
						"total_idr":     map[string]any{"type": "integer"},
						"email_subject": map[string]any{"type": "string"},
						"email_body":    map[string]any{"type": "string"},
						"items": map[string]any{
							"type": "array",
							"items": map[string]any{
								"type": "object",
								"properties": map[string]any{
									"name":       map[string]any{"type": "string"},
									"percentage": map[string]any{"type": "integer"},
									"amount_idr": map[string]any{"type": "integer"},
								},
								"required": []string{"name", "amount_idr"},
							},
						},
					},
					"required": []string{"project_title", "client_name", "client_email", "total_idr", "email_subject", "email_body", "items"},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "issue_invoice_and_payment_link",
				Description: openai.String("[CRITICAL - BUTUH APPROVAL] Terbitkan Invoice PDF, buat Payment Link via Midtrans Sandbox, dan kirim email tagihan ke klien."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"client_name":   map[string]any{"type": "string"},
						"client_email":  map[string]any{"type": "string"},
						"project_title": map[string]any{"type": "string"},
						"milestone_name": map[string]any{"type": "string"},
						"amount_idr":    map[string]any{"type": "integer"},
						"due_date":      map[string]any{"type": "string", "description": "YYYY-MM-DD"},
						"email_subject": map[string]any{"type": "string"},
						"email_body":    map[string]any{"type": "string"},
					},
					"required": []string{"client_name", "client_email", "project_title", "milestone_name", "amount_idr", "due_date", "email_subject", "email_body"},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "send_overdue_followup",
				Description: openai.String("[CRITICAL - BUTUH APPROVAL] Kirim email pengingat penagihan adaptif (ramah/profesional/tegas) untuk invoice yang jatuh tempo."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"invoice_number": map[string]any{"type": "string"},
						"client_name":    map[string]any{"type": "string"},
						"client_email":   map[string]any{"type": "string"},
						"tone":           map[string]any{"type": "string", "enum": []string{"friendly", "professional", "firm"}},
						"email_subject":  map[string]any{"type": "string"},
						"email_body":     map[string]any{"type": "string"},
						"payment_url":    map[string]any{"type": "string"},
					},
					"required": []string{"invoice_number", "client_name", "client_email", "tone", "email_subject", "email_body"},
				},
			},
		},
	}
}
