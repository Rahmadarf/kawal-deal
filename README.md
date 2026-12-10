# KawalDeal — Autonomous Deal, Invoice & Follow-Up AI Agent

> **Tech League 2026 — GDG on Campus IPB University (Cabang Software Development)**  
> Tema: *"Agentic Era: Human-AI Collaboration in the Digital Economy"*

KawalDeal adalah aplikasi perangkat lunak berbasis AI Agent untuk freelancer dan *micro-agency* di ekonomi digital yang mengotomatiskan penyusunan penawaran (*quotation*), penerbitan invoice + *payment link*, serta *follow-up* penagihan jatuh tempo dengan **Human-in-the-Loop Approval Gate**.

---

## 1. Key Features

1. **Brief-to-Quotation & Milestone Agent:** Memecah brief klien menjadi *deliverables*, *milestone* termin, dan estimasi harga berdasarkan *rate card* di PostgreSQL.
2. **Auto-Invoicing & Payment Link Execution:** Menghasilkan dokumen PDF (`maroto/v2`), mengunggah ke Supabase Storage, membuat tautan pembayaran aktif via **Midtrans Sandbox**, dan mengirim email via **Resend**.
3. **Smart Overdue Monitor & Adaptive Follow-Up:** Memantau status pembayaran (via webhook Midtrans) dan menyiapkan pengingat penagihan adaptif (*friendly → professional → firm*).
4. **Approval Gate Inbox & Live Agent Trace (SSE):** Menampilkan proses *reasoning* & *tool calling* agen secara *real-time* serta menahan seluruh aksi eksternal/finansial hingga disetujui manusia.

---

## 2. Tech Stack

- **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack Query, Lucide Icons
- **Backend & AI Agent:** Go 1.24+, Echo v4, Official OpenAI Go SDK (`openai-go`), `maroto/v2` (PDF), `pgx/v5`
- **External Integrations:** OpenAI API (`gpt-4o-mini`), Midtrans Sandbox API, Resend Email API
- **Database & Storage:** Supabase (PostgreSQL + Object Storage)
- **Deployment:** Vercel (Frontend), Google Cloud Run / Railway via Docker (Backend)

---

## 3. System Prerequisites

- Go `>= 1.24`
- Node.js `>= 20` & npm `>= 10`
- Akun & API Key: OpenAI, Supabase, Midtrans Sandbox, dan Resend

---

## 4. Environment Variables

### Backend (`backend/.env`)
Salin `backend/.env.example` menjadi `backend/.env` dan isi nilai berikut:

| Variable | Keterangan | Sumber |
| :--- | :--- | :--- |
| `OPENAI_API_KEY` | API key untuk OpenAI Function Calling | platform.openai.com/api-keys |
| `OPENAI_MODEL` | Model LLM (default: `gpt-4o-mini`) | OpenAI |
| `DATABASE_URL` | PostgreSQL Connection URI | Supabase → Project Settings → Database |
| `SUPABASE_URL` | Project URL Supabase | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Service Role Key untuk upload Storage | Supabase → Project Settings → API |
| `SUPABASE_STORAGE_BUCKET` | Nama bucket public (default: `documents`) | Supabase → Storage |
| `MIDTRANS_SERVER_KEY` | Sandbox Server Key (`SB-Mid-server-...`) | dashboard.sandbox.midtrans.com |
| `MIDTRANS_CLIENT_KEY` | Sandbox Client Key (`SB-Mid-client-...`) | dashboard.sandbox.midtrans.com |
| `RESEND_API_KEY` | API Key pengiriman email (`re_...`) | resend.com/api-keys |
| `RESEND_FROM_EMAIL` | Alamat pengirim email | `KawalDeal <onboarding@resend.dev>` |

### Frontend (`frontend/.env`)
| Variable | Keterangan |
| :--- | :--- |
| `VITE_API_BASE_URL` | URL API Backend Go (lokal: `http://localhost:8080/api`) |

---

## 5. Getting Started

### 1. Setup Database Supabase
1. Buka **Supabase SQL Editor**, jalankan isi `supabase/migrations/001_init.sql`.
2. Jalankan isi `supabase/seed.sql` untuk mengisi data demo sintetis.
3. Buat bucket **Storage** bernama `documents` dengan akses **Public**.

### 2. Jalankan Backend (Go + Echo)
```bash
cd backend
cp .env.example .env   # lalu isi API key Anda
go mod tidy
go run ./cmd/server
```

### 3. Jalankan Frontend (React + Vite)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Buka `http://localhost:5173`.

---

## 6. Usage Example

1. Pilih salah satu *preset prompt* di dashboard (mis. **Brief Klien → Quotation**).
2. Klik **Jalankan Agen** dan amati **Live Agent Trace** (agen memanggil `get_rate_cards`, menyusun *milestone*, lalu berhenti di **Approval Gate**).
3. Tinjau payload di **Approval Gate Inbox**, lalu klik **Approve & Eksekusi** untuk menghasilkan PDF, Payment Link Midtrans, dan mengirim email.

---

## 7. Demo Credentials

Aplikasi mendukung **Demo Mode** langsung tanpa registrasi:
- **Email:** `demo@kawaldeal.id`
- **Role:** Freelancer Studio (`KawalDeal Studio`) — seluruh data klien & transaksi bersifat sintetis/dummy.

---

## 8. License & Acknowledgments

- Lisensi: MIT License.
- Menggunakan pustaka *open-source*: Echo (MIT), `openai-go` (Apache-2.0), `maroto/v2` (MIT), `pgx` (MIT), React (MIT), Tailwind CSS (MIT), TanStack Query (MIT), Lucide (ISC).
- Seluruh alat bantu AI yang digunakan selama pengembangan dideklarasikan pada Surat Pernyataan Orisinalitas sesuai ketentuan Tech League 2026.
