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
				Name:        "search_clients",
				Description: openai.String("Mencari data kontak klien (nama, perusahaan, email, nomor WhatsApp) di database PostgreSQL. Panggil tool ini saat pengguna menanyakan kontak klien atau menyebut nama klien tanpa mencantumkan email/nomor WA. Kosongkan query untuk melihat semua klien."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"query": map[string]any{
							"type":        "string",
							"description": "Kata kunci nama, perusahaan, atau email klien (opsional; kosongkan untuk menampilkan semua klien).",
						},
					},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "get_client_billing_status",
				Description: openai.String("Mengambil ringkasan lengkap status pembayaran & penagihan seorang klien dari database PostgreSQL: kontak klien, daftar proyek & milestone, seluruh invoice (paid/unpaid/overdue), jadwal penagihan otomatis (scheduled_billings), serta kalkulasi otomatis total nilai proyek, total sudah dibayar (lunas), tagihan belum dibayar, sisa yang belum ditagihkan, dan total sisa kekurangan pembayaran. WAJIB panggil tool ini setiap kali pengguna menanyakan apakah klien sudah lunas, berapa total pembayaran yang masuk, atau berapa sisa kekurangan klien."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"client_query": map[string]any{
							"type":        "string",
							"description": "Nama, perusahaan, atau email klien yang ingin dicek status pembayarannya.",
						},
					},
					"required": []string{"client_query"},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "get_business_overview",
				Description: openai.String("Mengambil ringkasan menyeluruh seluruh bisnis freelancer dari database PostgreSQL: total pemasukan (paid/unpaid/overdue), daftar SEMUA proyek beserta termin yang belum ditagih (pending/unbilled), daftar invoice yang belum dibayar, dan jadwal tagihan aktif. WAJIB panggil tool ini saat pengguna bertanya secara umum tanpa menyebut 1 nama klien spesifik — misalnya 'apakah ada proyek atau klien yang belum ditagih?', 'proyek apa saja yang belum lunas?', 'berapa total pemasukan semua klien?', atau 'siapa saja yang belum bayar?'."),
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
				Description: openai.String("[CRITICAL - BUTUH APPROVAL] Generate PDF Quotation, upload ke storage, kirim email penawaran resmi, dan kirim notifikasi ringkas ke WhatsApp klien."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"project_title":    map[string]any{"type": "string"},
						"client_name":      map[string]any{"type": "string"},
						"client_email":     map[string]any{"type": "string"},
						"client_phone":     map[string]any{"type": "string", "description": "Nomor WhatsApp klien format 628xxx atau 08xxx"},
						"total_idr":        map[string]any{"type": "integer"},
						"email_subject":    map[string]any{"type": "string"},
						"email_body":       map[string]any{"type": "string"},
						"whatsapp_message": map[string]any{"type": "string", "description": "Pesan notifikasi singkat untuk WhatsApp klien. WAJIB diawali 'Halo <Nama Lengkap Klien>,' tanpa menebak gelar Bapak/Ibu/Kak, dan format nominal pakai titik ribuan (mis. Rp5.000.000)."},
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
					"required": []string{"project_title", "client_name", "client_email", "client_phone", "total_idr", "email_subject", "email_body", "whatsapp_message", "items"},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "issue_invoice_and_payment_link",
				Description: openai.String("[CRITICAL - BUTUH APPROVAL] Terbitkan Invoice PDF, buat Payment Link via Midtrans Sandbox, kirim email tagihan resmi, dan kirim notifikasi cepat ke WhatsApp klien."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"client_name":      map[string]any{"type": "string"},
						"client_email":     map[string]any{"type": "string"},
						"client_phone":     map[string]any{"type": "string", "description": "Nomor WhatsApp klien format 628xxx atau 08xxx"},
						"project_title":    map[string]any{"type": "string"},
						"milestone_name":   map[string]any{"type": "string"},
						"amount_idr":       map[string]any{"type": "integer"},
						"due_date":         map[string]any{"type": "string", "description": "YYYY-MM-DD"},
						"email_subject":    map[string]any{"type": "string"},
						"email_body":       map[string]any{"type": "string"},
						"whatsapp_message": map[string]any{"type": "string", "description": "Pesan notifikasi singkat berisi info tagihan untuk WhatsApp klien. WAJIB diawali 'Halo <Nama Lengkap Klien>,' tanpa menebak gelar Bapak/Ibu/Kak, dan format nominal pakai titik ribuan (mis. Rp2.000.000)."},
					},
					"required": []string{"client_name", "client_email", "client_phone", "project_title", "milestone_name", "amount_idr", "due_date", "email_subject", "email_body", "whatsapp_message"},
				},
			},
		},
		{
			Function: shared.FunctionDefinitionParam{
				Name:        "send_overdue_followup",
				Description: openai.String("[CRITICAL - BUTUH APPROVAL] Kirim pengingat penagihan adaptif (ramah/profesional/tegas) melalui Email resmi dan WhatsApp klien."),
				Parameters: shared.FunctionParameters{
					"type": "object",
					"properties": map[string]any{
						"invoice_number":   map[string]any{"type": "string"},
						"client_name":      map[string]any{"type": "string"},
						"client_email":     map[string]any{"type": "string"},
						"client_phone":     map[string]any{"type": "string", "description": "Nomor WhatsApp klien format 628xxx atau 08xxx"},
						"tone":             map[string]any{"type": "string", "enum": []string{"friendly", "professional", "firm"}},
						"email_subject":    map[string]any{"type": "string"},
						"email_body":       map[string]any{"type": "string"},
						"whatsapp_message": map[string]any{"type": "string", "description": "Pesan pengingat singkat sesuai tone untuk WhatsApp klien. WAJIB diawali 'Halo <Nama Lengkap Klien>,' tanpa menebak gelar Bapak/Ibu/Kak, dan format nominal pakai titik ribuan."},
						"payment_url":      map[string]any{"type": "string"},
					},
					"required": []string{"invoice_number", "client_name", "client_email", "client_phone", "tone", "email_subject", "email_body", "whatsapp_message"},
				},
			},
		},
	}
}
