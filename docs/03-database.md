# 03 — Skema Database (PostgreSQL / Supabase)

Skema resmi disimpan di [`supabase/migrations/001_init.sql`](../supabase/migrations/001_init.sql) dan data demo sintetis di [`supabase/seed.sql`](../supabase/seed.sql).

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
  users ||--o{ rate_cards : "memiliki"
  users ||--o{ clients : "mengelola"
  users ||--o{ projects : "memiliki"
  users ||--o{ invoices : "menerbitkan"
  users ||--o{ agent_runs : "menjalankan"
  users ||--o{ approval_requests : "memvalidasi"

  clients ||--o{ projects : "memesan"
  clients ||--o{ invoices : "ditagih"

  projects ||--o{ milestones : "dipecah menjadi"
  milestones ||--o{ invoices : "ditagihkan lewat"

  agent_runs ||--o{ agent_steps : "mencatat"
  agent_runs ||--o{ approval_requests : "menghasilkan"

  users {
    uuid id PK
    text name
    text email UK
    text business_name
    timestamptz created_at
  }

  rate_cards {
    uuid id PK
    uuid user_id FK
    text service_name
    text unit
    bigint rate_idr
    text description
  }

  clients {
    uuid id PK
    uuid user_id FK
    text name
    text company
    text email
  }

  projects {
    uuid id PK
    uuid user_id FK
    uuid client_id FK
    text title
    text brief_summary
    bigint total_amount
    text status
  }

  milestones {
    uuid id PK
    uuid project_id FK
    text name
    int percentage
    bigint amount_idr
    date due_date
    text status
  }

  invoices {
    uuid id PK
    uuid user_id FK
    uuid client_id FK
    uuid milestone_id FK
    text invoice_number UK
    bigint amount_idr
    text status
    date due_date
    text pdf_url
    text midtrans_order_id
    text payment_url
    timestamptz paid_at
  }

  agent_runs {
    uuid id PK
    uuid user_id FK
    text trigger_type
    text prompt
    text status
    text final_answer
  }

  agent_steps {
    uuid id PK
    uuid run_id FK
    int step_number
    text step_type
    text tool_name
    text content
    jsonb payload
  }

  approval_requests {
    uuid id PK
    uuid run_id FK
    uuid user_id FK
    text tool_name
    text title
    text description
    jsonb payload
    text status
    text decision_note
    jsonb result
    timestamptz decided_at
  }
```

## 2. Ringkasan Tabel & Aturan Data

| # | Tabel | Fungsi | Constraint / Catatan Penting |
|---|-------|--------|------------------------------|
| 1 | `users` | Profil freelancer / studio | `email` UNIQUE. Akun demo memakai UUID tetap `00000000-0000-0000-0000-000000000001` |
| 2 | `rate_cards` | Katalog layanan & tarif acuan | `rate_idr >= 0` (`BIGINT`). Dibaca langsung oleh *Safe Tool* `get_rate_cards` |
| 3 | `clients` | Data klien penerima dokumen | Menyimpan `email` **dan** `phone` (nomor WA format `628...`). Menggunakan data sintetis/dummy untuk demo |
| 4 | `projects` | Proyek hasil ekstraksi brief | `status IN ('draft', 'quoted', 'active', 'completed')` |
| 5 | `milestones` | Termin pembayaran proyek | `percentage` (mis. 40, 60), `status IN ('pending', 'invoiced', 'paid')` |
| 6 | `invoices` | Tagihan resmi + tautan bayar | `invoice_number` UNIQUE, `status IN ('unpaid', 'paid', 'overdue')`, menyimpan `pdf_url` (Supabase Storage) dan `payment_url` (Midtrans) |
| 7 | `agent_runs` | Sesi eksekusi AI Agent | `status IN ('running', 'waiting_approval', 'completed', 'failed')` |
| 8 | `agent_steps` | Jejak langkah *Live Agent Trace* | `step_type IN ('thought', 'tool_call', 'tool_result', 'approval_gate', 'final')`, payload tersimpan dalam `JSONB` |
| 9 | `approval_requests` | Antrean *Human-in-the-Loop* | `status IN ('pending', 'approved', 'rejected', 'executed')`. `payload` menyimpan argumen *Critical Tool* yang dapat diedit manusia sebelum dieksekusi |
| 10 | `notification_logs` | Sistem pencatatan pemberitahuan (Email & WA) | `channel IN ('email', 'whatsapp')`, `status IN ('sent', 'failed')`, menyimpan `recipient`, `subject`, `message_body`, `provider_ref`, dan `error_message` (migrasi `002_whatsapp_notifications.sql`) |
| 11 | `scheduled_billings` | Jadwal penagihan otomatis multi-klien | `status IN ('scheduled', 'sent', 'paid', 'cancelled')`, `billing_date`, `due_date`, `pre_approved` (eksekusi otomatis vs *Approval Gate*), `auto_wa_on_paid`, dan relasi `invoice_id` (migrasi `003_scheduled_billings.sql`) |

## 3. Indeks

Semua kolom *foreign key* dan filter utama sudah diberi indeks pada `001_init.sql`:
- `idx_rate_cards_user_id` pada `rate_cards(user_id)`
- `idx_clients_user_id` pada `clients(user_id)`
- `idx_projects_user_status` pada `projects(user_id, status)`
- `idx_milestones_project_id` pada `milestones(project_id)`
- `idx_invoices_user_status` pada `invoices(user_id, status)` dan `idx_invoices_due_date` pada `invoices(due_date)`
- `idx_agent_runs_user_id` pada `agent_runs(user_id)` dan `idx_agent_steps_run_id` pada `agent_steps(run_id, step_number)`
- `idx_approval_requests_user_status` pada `approval_requests(user_id, status)`

## 4. Supabase Storage

- **Bucket:** `documents` (akses: **Public Read**, tulis hanya dari Backend Go memakai `SUPABASE_SERVICE_ROLE_KEY`).
- **Struktur path:**
  - `quotations/QUO-YYYYMMDD-HHMM.pdf`
  - `invoices/INV-YYYYMMDD-HHMMSS.pdf`

## 5. Data Demo Sintetis (`seed.sql`)

Untuk memudahkan *smoke test* juri tanpa input manual berulang, `seed.sql` mengisi:
- 1 akun demo (`KawalDeal Studio`, `demo@kawaldeal.id`).
- 4 *rate card* realistis (Landing Page Rp3.500.000, Backend API Go Rp5.000.000, Integrasi Midtrans Rp1.500.000, Desain UI/UX Rp2.500.000).
- 2 klien fiktif (`Budi Santoso — Kopi Nusantara (Demo)` dan `Siti Rahma — Batik Karya Digital (Demo)`).
- 3 invoice fiktif dengan status beragam: `INV-2026-001` (`paid`), `INV-2026-002` (`unpaid`, jatuh tempo +5 hari), dan `INV-2026-003` (`overdue`, telat 5 hari) agar fitur *Overdue Follow-Up* bisa langsung didemokan.
