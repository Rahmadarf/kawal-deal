# 04 — Kontrak API & AI Agent Tools

Base URL lokal: `http://localhost:8080/api`  
Format request & response: `application/json` (kecuali SSE `text/event-stream`).

---

## 1. Kontrak REST API (Go + Echo)

### 1.1 Health & Multi-User Authentication (JWT)

Semua endpoint data di bawah mendukung isolasi per user melalui header `Authorization: Bearer <token>` (khusus SSE `/api/agent/runs/:id/stream` juga mendukung query `?token=<token>`).

| Method | Path | Request Body | Fungsi | Status Sukses |
|--------|------|--------------|--------|---------------|
| `GET` | `/api/health` | — | Mengecek kesiapan server, koneksi PostgreSQL, dan status integrasi | `200 OK` |
| `POST` | `/api/auth/register` | `{ "name", "business_name", "email", "password" }` | Daftar akun baru (password di-hash `bcrypt`), kembalikan `{ token, user, demo_mode: false }` | `201 Created` |
| `POST` | `/api/auth/login` | `{ "email", "password" }` | Login akun terdaftar (termasuk `demo@kawaldeal.id` / `kawaldeal-demo`), kembalikan `{ token, user, demo_mode }` | `200 OK` |
| `GET` | `/api/auth/providers` | — | Cek ketersediaan OAuth & Client ID publik (`google_enabled`, `google_client_id`, `github_enabled`, `github_client_id`) | `200 OK` |
| `POST` | `/api/auth/google` | `{ "credential": "<id_token>" }` atau `{ "access_token": "..." }` | Verifikasi login/daftar dengan Google, auto-upsert user, kembalikan `{ token, user, is_new_account, provider: "google" }` | `200 OK` |
| `POST` | `/api/auth/github` | `{ "code": "<oauth_code>", "redirect_uri"?: "..." }` | Tukar kode OAuth GitHub, ambil profil & email terverifikasi, auto-upsert user, kembalikan `{ token, user, is_new_account, provider: "github" }` | `200 OK` |
| `GET` | `/api/auth/me` | Header `Authorization: Bearer <token>` | Verifikasi sesi JWT aktif & kembalikan profil `{ user, demo_mode }` | `200 OK` |
| `PATCH` | `/api/auth/profile` | `{ "name", "business_name" }` *(Bearer token)* | Perbarui nama lengkap & nama studio di PostgreSQL (sinkron dengan PDF & tanda tangan AI), kembalikan `{ token, user, demo_mode }` | `200 OK` |
| `POST` | `/api/auth/demo-login` | — | Mengembalikan JWT + profil pengguna Demo (`KawalDeal Studio`) tanpa registrasi | `200 OK` |
| `GET` | `/api/dashboard/summary` | — | Mengembalikan ringkasan *cashflow* milik user yang login | `200 OK` |

### 1.1b Master Data (Rate Cards, Projects & Invoices)

| Method | Path | Request Body / Query | Fungsi | Status Sukses |
|--------|------|----------------------|--------|---------------|
| `GET` | `/api/rate-cards` | — | Daftar *rate card* milik user | `200 OK` |
| `POST` | `/api/rate-cards` | `{ "service_name", "unit", "rate_idr", "description" }` | Tambah *rate card* baru (`rate_idr >= 0`) | `201 Created` |
| `DELETE` | `/api/rate-cards/:id` | — | Hapus *rate card* berdasarkan ID | `200 OK` |
| `GET` | `/api/clients` | — | Daftar klien milik user (`id`, `name`, `company`, `email`, `phone`, `created_at`) | `200 OK` |
| `DELETE` | `/api/clients/:id` | — | Hapus klien berdasarkan ID (otomatis menghapus proyek & invoice terkait via cascade) | `200 OK` |
| `GET` | `/api/projects` | — | Daftar proyek beserta `client_name`, `client_email`, `paid_amount_idr`, dan array `milestones[]` | `200 OK` |
| `DELETE` | `/api/projects/:id` | — | Hapus proyek beserta seluruh terminnya berdasarkan ID | `200 OK` |
| `GET` | `/api/invoices` | `?status=paid\|unpaid\|overdue` *(opsional)* | Daftar invoice beserta `client_name`, `client_email`, `client_phone`, `pdf_url`, dan `payment_url` | `200 OK` |
| `GET` | `/api/notifications` | `?channel=email\|whatsapp` *(opsional)* | Riwayat pencatatan pemberitahuan Email & WhatsApp (`notification_logs`) | `200 OK` |
| `GET` | `/api/scheduled-billings` | `?status=scheduled\|sent\|paid\|cancelled` *(opsional)* | Daftar jadwal penagihan otomatis (*Pre-Approved Schedule*) | `200 OK` |
| `POST` | `/api/scheduled-billings` | `{ "client_name", "client_email", "client_phone", "order_item", "quantity", "unit_price_idr", "total_idr", "billing_date", "due_date", "auto_wa_on_paid", "pre_approved", "notes" }` | Simpan & setujui jadwal penagihan otomatis baru | `201 Created` |
| `PATCH` | `/api/scheduled-billings/:id/status` | `{ "status": "scheduled" \| "cancelled" }` | Ubah status jadwal (mis. batalkan sebelum tanggal kirim) | `200 OK` |
| `DELETE` | `/api/scheduled-billings/:id` | — | Hapus jadwal penagihan berdasarkan ID | `200 OK` |

### 1.2 AI Agent Runs & Live Trace (SSE)

#### `POST /api/agent/runs`
Memulai sesi eksekusi AI Agent secara asinkron.

**Request:**
```json
{
  "trigger_type": "brief_intake",
  "prompt": "Klien baru Andi Wijaya (andi@kopisenja.demo) butuh landing page + Midtrans..."
}
```
Nilai `trigger_type`: `brief_intake` | `issue_invoice` | `check_overdue`.

**Response (`202 Accepted`):**
```json
{
  "id": "b7f2c9a1-...",
  "trigger_type": "brief_intake",
  "status": "running",
  "created_at": "2026-12-10T03:20:00Z"
}
```

#### `GET /api/agent/runs/:id/stream` (Server-Sent Events)
Menyediakan *streaming* langkah agen secara *real-time*.

- Event `step`: data JSON berupa objek `AgentStep` (`step_number`, `step_type`, `tool_name`, `content`, `payload`).
- Event `done`: dikirim saat `step_type` mencapai `final` atau `approval_gate`, lalu koneksi ditutup rapi.

#### `GET /api/agent/runs/:id`
Mengembalikan detail `AgentRun` beserta seluruh array `steps` yang tersimpan di PostgreSQL (digunakan sebagai *fallback* bila koneksi SSE terputus atau halaman di-refresh).

### 1.3 Human-in-the-Loop (Approval Gate)

| Method | Path | Request Body | Fungsi |
|--------|------|--------------|--------|
| `GET` | `/api/approvals?status=pending` | — | Daftar permintaan persetujuan berdasarkan status (`pending`, `executed`, `rejected`) |
| `POST` | `/api/approvals/:id/approve` | `{ "edited_payload": { ... }, "decision_note": "..." }` | Menyetujui & mengeksekusi *Critical Tool* terkait (bila `edited_payload` diisi, nilai manusia menimpa argumen awal AI) |
| `POST` | `/api/approvals/:id/reject` | `{ "decision_note": "Harga terlalu rendah" }` | Menolak aksi agen; tidak ada aksi eksternal yang dijalankan |

**Response `POST /api/approvals/:id/approve` (`200 OK`):**
```json
{
  "status": "executed",
  "result": {
    "invoice_number": "INV-20261210-103000",
    "payment_url": "https://app.sandbox.midtrans.com/snap/v4/redirection/...",
    "pdf_url": "https://[project].supabase.co/storage/v1/object/public/documents/invoices/INV-20261210-103000.pdf",
    "email_id": "re_abc123..."
  }
}
```

### 1.4 Webhook Midtrans

#### `POST /api/webhooks/midtrans`
Menerima notifikasi pembayaran dari Midtrans Sandbox (`order_id`, `status_code`, `gross_amount`, `signature_key`, `transaction_status`). Bila tanda tangan valid dan status `settlement` atau `capture`, sistem memperbarui `invoices.status = 'paid'` dan `paid_at = NOW()`, serta (bila `auto_wa_on_paid` aktif) mengirim konfirmasi pembayaran lunas ke WhatsApp klien via Fonnte dan mencatatnya di `notification_logs`.

### 1.5 Integrasi Telegram (Dynamic Account Pairing)

Menggantikan hardcode `TELEGRAM_ALLOWED_CHAT_ID` agar user dapat menghubungkan atau memutus akun Telegram sendiri langsung dari Dashboard Web.

| Method | Path | Fungsi | Status Sukses |
|--------|------|--------|---------------|
| `GET` | `/api/integrations/telegram` | Cek status koneksi Telegram (`bot_configured`, `bot_username`, `connected`, `connection`, `active_code`) | `200 OK` |
| `POST` | `/api/integrations/telegram/pair-code` | Generate kode OTP 10 menit + `deep_link` 1-klik (`https://t.me/<bot>?start=pair_<CODE>`) | `201 Created` |
| `POST` | `/api/integrations/telegram/test` | Kirim pesan tes ke akun Telegram yang sedang terhubung | `200 OK` |
| `DELETE` | `/api/integrations/telegram` | Putuskan koneksi akun Telegram user saat ini | `200 OK` |

**Response `GET /api/integrations/telegram` (`200 OK`):**
```json
{
  "bot_configured": true,
  "bot_username": "KawalDealSupportBot",
  "connected": true,
  "connection": {
    "chat_id": 123456789,
    "username": "rahmadarifin",
    "first_name": "Rahmad Arifin",
    "connected_at": "2026-12-28T06:00:00Z"
  },
  "active_code": null
}
```

**Response `POST /api/integrations/telegram/pair-code` (`201 Created`):**
```json
{
  "code": "KD8A4F2C",
  "deep_link": "https://t.me/KawalDealSupportBot?start=pair_KD8A4F2C",
  "expires_at": "2026-12-28T06:15:00Z",
  "bot_username": "KawalDealSupportBot"
}
```

---

## 2. Kontrak *Tool Calling* AI Agent

Seluruh *tool* didaftarkan di [`backend/internal/agent/tools.go`](../backend/internal/agent/tools.go).

### 2.1 Safe Tools (Dieksekusi Langsung)

| Tool | Input | Output |
|------|-------|--------|
| `get_rate_cards` | `{}` | Array layanan, unit, `rate_idr`, dan deskripsi dari PostgreSQL |
| `search_clients` | `{ "query"?: "..." }` | Mencari data kontak klien (`name`, `company`, `email`, `phone`) di PostgreSQL berdasarkan nama/perusahaan/email (kosongkan `query` untuk semua klien) |
| `get_client_billing_status` | `{ "client_query": "..." }` | Ringkasan lengkap status pembayaran klien: kontak, proyek & milestone, seluruh invoice (`paid`/`unpaid`/`overdue`), `scheduled_billings`, serta kalkulasi total nilai proyek, total lunas, tagihan belum dibayar, sisa belum ditagihkan, dan total sisa kekurangan |
| `get_business_overview` | `{}` | Ringkasan menyeluruh lintas semua klien & proyek: total pemasukan (`paid`/`unpaid`/`overdue`), daftar semua proyek beserta termin yang belum ditagih (`pending`), invoice belum dibayar, dan jadwal tagihan aktif |
| `list_overdue_invoices` | `{}` | Array invoice `unpaid`/`overdue` dengan `due_date <= CURRENT_DATE + 2 days` beserta `days_overdue` dan `payment_url` |
| `draft_project_plan` | `client_name`, `client_email`, `project_title`, `brief_summary`, `total_idr`, `milestones[]` | Konfirmasi draft tersimpan |

### 2.2 Critical Tools (Wajib Berhenti di Approval Gate)

#### 1. `send_quotation_to_client`
- **Aksi saat Approved:** Generate PDF Quotation (`maroto/v2`) → Upload Supabase Storage → Kirim **Email + lampiran PDF (Resend)** & **Notifikasi WhatsApp (Fonnte)** → Catat keduanya ke `notification_logs`.
- **Fields:** `project_title`, `client_name`, `client_email`, `client_phone`, `total_idr`, `email_subject`, `email_body`, `whatsapp_message`, `items[]` (`name`, `percentage`, `amount_idr`).

#### 2. `issue_invoice_and_payment_link`
- **Aksi saat Approved:** Panggil Midtrans Snap Sandbox API (`redirect_url`) → Generate PDF Invoice (`maroto/v2`) → Upload Supabase Storage → Kirim **Email tagihan + PDF (Resend)** & **Notifikasi WhatsApp + Payment Link (Fonnte)** → Catat keduanya ke `notification_logs`.
- **Fields:** `client_name`, `client_email`, `client_phone`, `project_title`, `milestone_name`, `amount_idr`, `due_date` (`YYYY-MM-DD`), `email_subject`, `email_body`, `whatsapp_message`.

#### 3. `send_overdue_followup`
- **Aksi saat Approved:** Kirim **Email pengingat (Resend)** & **Pesan WhatsApp pengingat (Fonnte)** sesuai nada yang disetujui freelancer → Catat keduanya ke `notification_logs`.
- **Fields:** `invoice_number`, `client_name`, `client_email`, `client_phone`, `tone` (`friendly` | `professional` | `firm`), `email_subject`, `email_body`, `whatsapp_message`, `payment_url` (opsional).

---

## 3. Kode Error Standar

| HTTP Status | Kondisi |
|-------------|---------|
| `400 Bad Request` | Payload JSON tidak valid atau field wajib (`prompt`) kosong |
| `401 Unauthorized` | Tanda tangan SHA-512 webhook Midtrans tidak cocok |
| `404 Not Found` | `run_id` atau `approval_id` tidak ditemukan |
| `409 Conflict` | Permintaan *approval* sudah pernah diproses (`executed` atau `rejected`) — mencegah eksekusi ganda |
| `500 Internal Server Error` | Kegagalan integrasi eksternal (OpenAI/Midtrans/Resend) atau database; pesan error tetap dikembalikan terstruktur agar mudah ditangani UI |
