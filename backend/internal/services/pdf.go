package services

import (
	"fmt"
	"time"

	"github.com/johnfercher/maroto/v2"
	"github.com/johnfercher/maroto/v2/pkg/components/col"
	"github.com/johnfercher/maroto/v2/pkg/components/line"
	"github.com/johnfercher/maroto/v2/pkg/components/row"
	"github.com/johnfercher/maroto/v2/pkg/components/text"
	"github.com/johnfercher/maroto/v2/pkg/config"
	"github.com/johnfercher/maroto/v2/pkg/consts/align"
	"github.com/johnfercher/maroto/v2/pkg/consts/fontstyle"
	"github.com/johnfercher/maroto/v2/pkg/props"
)

type DocumentItem struct {
	Name       string `json:"name"`
	Percentage int    `json:"percentage,omitempty"`
	AmountIDR  int64  `json:"amount_idr"`
}

type DocumentPDFInput struct {
	DocumentType string         // "QUOTATION" or "INVOICE"
	Number       string         // e.g. "INV-2026-001"
	BusinessName string         // Freelancer / Studio Name
	ClientName   string
	ClientEmail  string
	ProjectTitle string
	Items        []DocumentItem
	TotalIDR     int64
	DueDate      string
	PaymentURL   string
	Notes        string
}

type PDFService struct{}

func NewPDFService() *PDFService {
	return &PDFService{}
}

func (s *PDFService) GenerateDocumentPDF(in DocumentPDFInput) ([]byte, error) {
	cfg := config.NewBuilder().
		WithLeftMargin(15).
		WithRightMargin(15).
		WithTopMargin(15).
		Build()

	m := maroto.New(cfg)

	// Header
	m.AddRows(
		row.New(14).Add(
			col.New(6).Add(
				text.New(in.BusinessName, props.Text{
					Size:  16,
					Style: fontstyle.Bold,
					Color: &props.Color{Red: 15, Green: 23, Blue: 42},
				}),
			),
			col.New(6).Add(
				text.New(in.DocumentType, props.Text{
					Size:  16,
					Style: fontstyle.Bold,
					Align: align.Right,
					Color: &props.Color{Red: 37, Green: 99, Blue: 235},
				}),
			),
		),
		row.New(8).Add(
			col.New(6).Add(
				text.New(fmt.Sprintf("No: %s", in.Number), props.Text{Size: 10}),
			),
			col.New(6).Add(
				text.New(fmt.Sprintf("Tanggal: %s", time.Now().Format("02 Jan 2006")), props.Text{
					Size:  10,
					Align: align.Right,
				}),
			),
		),
		line.NewRow(4),
	)

	// Client Info
	m.AddRows(
		row.New(8).Add(
			col.New(12).Add(
				text.New(fmt.Sprintf("Ditujukan kepada: %s (%s)", in.ClientName, in.ClientEmail), props.Text{
					Size:  10,
					Style: fontstyle.Bold,
				}),
			),
		),
		row.New(8).Add(
			col.New(12).Add(
				text.New(fmt.Sprintf("Proyek: %s", in.ProjectTitle), props.Text{Size: 10}),
			),
		),
	)

	if in.DueDate != "" {
		m.AddRows(
			row.New(8).Add(
				col.New(12).Add(
					text.New(fmt.Sprintf("Jatuh Tempo: %s", in.DueDate), props.Text{Size: 10}),
				),
			),
		)
	}

	m.AddRows(line.NewRow(4))

	// Table Header
	m.AddRows(
		row.New(10).Add(
			col.New(8).Add(text.New("Deskripsi / Milestone", props.Text{Size: 10, Style: fontstyle.Bold})),
			col.New(4).Add(text.New("Nominal (IDR)", props.Text{Size: 10, Style: fontstyle.Bold, Align: align.Right})),
		),
		line.NewRow(2),
	)

	// Items
	for _, item := range in.Items {
		label := item.Name
		if item.Percentage > 0 {
			label = fmt.Sprintf("%s (%d%%)", item.Name, item.Percentage)
		}
		m.AddRows(
			row.New(9).Add(
				col.New(8).Add(text.New(label, props.Text{Size: 10})),
				col.New(4).Add(text.New(formatIDR(item.AmountIDR), props.Text{Size: 10, Align: align.Right})),
			),
		)
	}

	// Total
	m.AddRows(
		line.NewRow(4),
		row.New(12).Add(
			col.New(8).Add(text.New("TOTAL", props.Text{Size: 12, Style: fontstyle.Bold})),
			col.New(4).Add(text.New(formatIDR(in.TotalIDR), props.Text{
				Size:  12,
				Style: fontstyle.Bold,
				Align: align.Right,
				Color: &props.Color{Red: 15, Green: 23, Blue: 42},
			})),
		),
	)

	if in.PaymentURL != "" {
		m.AddRows(
			row.New(10).Add(
				col.New(12).Add(
					text.New(fmt.Sprintf("Tautan Pembayaran: %s", in.PaymentURL), props.Text{
						Size:  9,
						Color: &props.Color{Red: 37, Green: 99, Blue: 235},
					}),
				),
			),
		)
	}

	if in.Notes != "" {
		m.AddRows(
			row.New(10).Add(
				col.New(12).Add(
					text.New(fmt.Sprintf("Catatan: %s", in.Notes), props.Text{Size: 9}),
				),
			),
		)
	}

	doc, err := m.Generate()
	if err != nil {
		return nil, fmt.Errorf("generate pdf: %w", err)
	}

	return doc.GetBytes(), nil
}

// FormatIDR formats an integer IDR amount with dot thousand separators (e.g. "Rp2.000.000").
func FormatIDR(amount int64) string {
	return formatIDR(amount)
}

func formatIDR(amount int64) string {
	s := fmt.Sprintf("%d", amount)
	n := len(s)
	if n <= 3 {
		return "Rp" + s
	}
	var out []byte
	rem := n % 3
	if rem > 0 {
		out = append(out, s[:rem]...)
		if n > rem {
			out = append(out, '.')
		}
	}
	for i := rem; i < n; i += 3 {
		out = append(out, s[i:i+3]...)
		if i+3 < n {
			out = append(out, '.')
		}
	}
	return "Rp" + string(out)
}
