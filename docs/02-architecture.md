# 02 — Arsitektur Sistem

## 1. Pilihan Tech Stack

| Lapisan | Pilihan | Alasan |
|---------|---------|--------|
| **Frontend** | React 19 + Vite 6 + TypeScript | Aplikasi dashboard interaktif (*client-heavy*); SPA statis lebih cepat dibangun, bebas masalah *hydration*, dan instan di-deploy di Vercel |
| **Styling & State** | Tailwind CSS v4 + `shadcn/ui` + TanStack Query | Komponen bersih, konsisten, dan manajemen *cache* + invalidasi otomatis setelah *Approve* |
| **Backend & AI Agent** | Go 1.24+ + Echo v4 | Binary ringan, *strongly-typed*, performa tinggi, dukungan SSE native, serta kontrol penuh atas *Agentic Loop* dan *Approval Gate* |
| **LLM & Tool Calling** | OpenAI API (`gpt-4o-mini`) via `github.com/openai/openai-go` | Latensi rendah (penting untuk *live demo* 2–3 menit) dan *function calling* JSON Schema yang konsisten |
| **PDF Generator** | `github.com/johnfercher/maroto/v2` | Pure-Go tanpa *headless browser* (Chromium/Puppeteer), sehingga Docker image kecil (~20 MB) dan cepat |
| **Database & Storage** | Supabase (PostgreSQL + Storage) via `pgx/v5` | Transaksi ACID, JSONB untuk *payload* agen/approval, serta object storage publik untuk menyimpan PDF |
| **Payment Gateway** | Midtrans Sandbox (Snap API + Webhook) | Standar pembayaran di Indonesia; menyediakan *payment link* aktif dan simulator pembayaran untuk *smoke test* juri |
| **Email Delivery** | Resend (`github.com/resend/resend-go/v2`) | Kanal resmi untuk mengirim dokumen PDF Quotation/Invoice langsung sebagai lampiran |
| **WhatsApp Notification** | Fonnte REST API (`services/whatsapp.go`) | Jembatan notifikasi cepat `Freelancer → KawalDeal → WA Client` agar klien yang jarang membuka email langsung menerima info & tautan bayar |
| **Telegram Bot (Freelancer)** | Telegram Bot API Long Polling (`services/telegram.go` + `bot/telegram_bot.go`) | Kanal kendali internal untuk freelancer: kirim brief/perintah `/summary` & `/overdue`, klik tombol *Inline Keyboard* (`Approve`/`Tolak`) untuk *Approval Gate*, dan terima notifikasi pembayaran Midtrans masuk |
| **Hosting** | Vercel (Frontend) + Google Cloud Run / Railway (Backend Docker) | Tanpa *cold start* berkepanjangan dan aktif stabil hingga Awarding (30 Jan 2027) |

### Kenapa tanpa Python atau Redis terpisah

- **Tanpa Python terpisah:** Menjalankan layanan Python + Go sekaligus hanya menambah titik gagal, *network hop*, dan kerumitan deploy untuk tenggat 3,5 minggu. Seluruh orkestrasi *tool calling* dan *state machine* *Human-in-the-Loop* dapat ditulis rapi dalam ~250 baris kode Go.
- **Tanpa Redis:** Beban kompetisi kecil (< 50 sesi bersamaan). State *approval* dan *trace* jauh lebih aman disimpan di PostgreSQL (persisten walau container *restart*), sedangkan *live streaming* cukup memakai kanal SSE *in-memory* per `run_id`.

## 2. Diagram Komponen

```mermaid
flowchart LR
  subgraph Client["Browser (Freelancer / Juri)"]
    UI["React + Vite SPA<br/>Dashboard, Trace, Approval Inbox"]
    SSE["EventSource (SSE)<br/>Live Agent Trace"]
  end

  subgraph Backend["Go + Echo Server (Docker — Cloud Run / Railway)"]
    API["Echo REST & SSE Handlers"]
    ORCH["Agent Orchestrator<br/>Tool-Calling Loop + Gate"]
    PDF["PDF Service<br/>(maroto/v2)"]
    PAY["Midtrans Service<br/>(Snap + Webhook SHA-512)"]
    MAIL["Email Service<br/>(Resend SDK)"]
  end

  subgraph External["Layanan Eksternal"]
    OAI["OpenAI API<br/>(gpt-4o-mini)"]
    MID["Midtrans Sandbox"]
    RES["Resend Email"]
  end

  subgraph Data["Supabase"]
    PG[("PostgreSQL<br/>9 Tabel + JSONB")]
    ST["Supabase Storage<br/>Bucket: documents"]
  end

  UI -->|"REST API"| API
  API -->|"SSE stream"| SSE
  API --> ORCH
  ORCH <-->|"Function Calling"| OAI
  ORCH <-->|"Query / Save Steps & Approval"| PG
  ORCH --> PDF
  PDF -->|"Upload PDF"| ST
  ORCH --> PAY
  PAY <-->|"Create Payment Link"| MID
  MID -->|"Webhook status=paid"| API
  ORCH --> MAIL
  MAIL -->|"Kirim Email + PDF"| RES
```

## 3. Alur Data Utama

### 3.1 Brief-to-Quotation & Auto-Invoicing (dengan Approval Gate)

```mermaid
sequenceDiagram
  actor U as Freelancer
  participant FE as React SPA
  participant BE as Go + Echo Orchestrator
  participant OAI as OpenAI API
  participant DB as PostgreSQL
  participant EXT as PDF / Midtrans / Resend

  U->>FE: Paste brief klien & klik "Jalankan Agen"
  FE->>BE: POST /api/agent/runs
  BE->>DB: INSERT agent_runs (status=running)
  BE-->>FE: 202 Accepted { run_id }
  FE->>BE: GET /api/agent/runs/:id/stream (SSE)

  BE->>OAI: ChatCompletion (systemPrompt + prompt + ToolDefinitions)
  OAI-->>BE: tool_call: get_rate_cards (Safe Tool)
  BE->>DB: SELECT * FROM rate_cards
  BE-->>FE: SSE event: tool_call & tool_result

  BE->>OAI: Kirim hasil rate_cards
  OAI-->>BE: tool_call: send_quotation_to_client (Critical Tool)
  Note over BE: Critical Tool terdeteksi!<br/>Loop BERHENTI di Approval Gate.
  BE->>DB: INSERT approval_requests (status=pending, payload_json)
  BE->>DB: UPDATE agent_runs (status=waiting_approval)
  BE-->>FE: SSE event: approval_gate & done

  U->>FE: Tinjau rincian harga/email di Approval Inbox, klik "Approve"
  FE->>BE: POST /api/approvals/:id/approve (edited_payload opsional)
  BE->>EXT: Generate PDF (maroto/v2) → Upload Supabase Storage
  BE->>EXT: Buat Payment Link (Midtrans Sandbox) [jika invoice]
  BE->>EXT: Kirim Email + PDF (Resend)
  BE->>DB: UPDATE approval_requests (status=executed, result)
  BE-->>FE: 200 OK { pdf_url, payment_url, email_id }
```

### 3.2 Pembaruan Status Pembayaran Otomatis (Midtrans Webhook)

```mermaid
sequenceDiagram
  actor C as Klien (atau Juri di Simulator)
  participant MID as Midtrans Sandbox
  participant BE as Go + Echo (/api/webhooks/midtrans)
  participant DB as PostgreSQL

  C->>MID: Buka payment_url & selesaikan pembayaran
  MID->>BE: POST /api/webhooks/midtrans (order_id, status_code, gross_amount, signature_key)
  BE->>BE: Verifikasi SHA-512(order_id + status_code + gross_amount + server_key)
  alt Signature valid & status settlement/capture
    BE->>DB: UPDATE invoices SET status='paid', paid_at=NOW()
    BE-->>MID: 200 OK
  else Signature tidak valid
    BE-->>MID: 401 Unauthorized
  end
```

### 3.3 Smart Overdue Monitor & Adaptive Follow-Up

1. User mengklik preset **"Cek Invoice Overdue"** (atau mengetik instruksi bebas).
2. Agen memanggil *Safe Tool* `list_overdue_invoices` untuk membaca semua invoice `unpaid`/`overdue` dengan `due_date <= CURRENT_DATE + 2 days`.
3. Agen menghitung jumlah hari keterlambatan dan menentukan nada bahasa (*tone*):
   - `days_overdue <= 0` → `friendly` (pengingat lembut sebelum jatuh tempo).
   - `1 <= days_overdue <= 6` → `professional` (pengingat sopan + sertakan ulang `payment_url`).
   - `days_overdue >= 7` → `firm` (tegas + peringatan jeda pengerjaan/denda sesuai kesepakatan).
4. Agen memanggil *Critical Tool* `send_overdue_followup` → **berhenti di Approval Gate** agar freelancer memvalidasi isi dan nada email sebelum dikirim via Resend.

## 4. Struktur Repositori

```text
kawaldeal/
├── README.md                          # 9 poin wajib Tech League 2026
├── docker-compose.yml
├── docs/                              # Dokumentasi rekayasa (file ini)
├── supabase/
│   ├── migrations/001_init.sql        # Skema 9 tabel + indeks + constraint
│   └── seed.sql                       # Data sintetis akun demo
├── backend/
│   ├── Dockerfile                     # Multi-stage alpine build
│   ├── .env.example
│   ├── go.mod
│   ├── cmd/server/main.go             # Entry point Echo + wiring dependency
│   └── internal/
│       ├── config/config.go
│       ├── database/db.go             # pgxpool connection
│       ├── models/models.go
│       ├── agent/
│       │   ├── tools.go               # Definisi JSON Schema & CriticalTools map
│       │   └── orchestrator.go        # Tool-calling loop, SSE pub/sub, ExecuteApprovedTool
│       ├── services/
│       │   ├── pdf.go                 # maroto/v2 Quotation & Invoice PDF
│       │   ├── midtrans.go            # Midtrans Snap Sandbox + SHA-512 verify
│       │   ├── email.go               # Resend email + PDF attachment
│       │   └── storage.go             # Supabase Storage REST upload
│       └── handlers/
│           ├── health.go              # /health & /auth/demo-login
│           ├── dashboard.go           # /dashboard/summary
│           ├── agent.go               # /agent/runs & SSE /stream
│           ├── approval.go            # /approvals, /approve, /reject
│           └── webhook.go             # /webhooks/midtrans
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.ts
    ├── components.json                # Konfigurasi shadcn/ui
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── lib/
        │   ├── api.ts                 # Typed fetch client + SSE EventSource
        │   └── utils.ts               # cn() & formatIDR()
        └── pages/
            └── DashboardPage.tsx      # Dashboard, Agent Runner, Live Trace, Approval Inbox
```
