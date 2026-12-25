# 07 — Roadmap Pengerjaan, Pengujian & Checklist Lomba

Target kunci: **Upload seluruh berkas Preliminary pada 5 Januari 2027 (H-1)** sebelum penutupan otomatis **6 Januari 2027 pukul 23.59 WIB**.

---

## 1. Pembagian Peran Tim (4 Orang)

| Nama | Peran | Branch | Tanggung Jawab Utama |
|------|-------|--------|----------------------|
| **Rahmad** | **Backend Lead, AI Agent & DevOps (Go)** | `rahmad` | Orchestrator OpenAI, *Safe/Critical Tools*, `maroto/v2` PDF, Midtrans Sandbox + Webhook, Resend, Supabase SQL, Docker deploy, & satu-satunya yang *merge* ke `main` |
| **Arla** | **Frontend Engineer (React)** | `arla` | Dashboard React + Vite + `shadcn/ui`, *Live Agent Trace* (SSE), *Approval Inbox* (termasuk edit payload sebelum approve), tab *Invoices/Rate Cards*, deploy Vercel |
| **Deki** | **UI/UX Designer & Visual Deliverables** | `deki` | Desain UI/UX di Figma (sinkron dengan Arla), diagram arsitektur & ERD, **Poster Karya** (`1080×1350 px` 4:5 + QR Code), produksi **Video Demonstrasi** & **Pitch Deck Final** |
| **Zaim** | **Product, Technical Writer & QA Lead** | `zaim` | **Proposal Teknis** (10 hal isi + daftar pustaka IEEE + lampiran), **Surat Pernyataan Orisinalitas** (deklarasi AI), **`README.md`** (9 poin wajib), **QA & Smoke Test (T1–T6)**, naskah video demo, & upload berkas H-1 |

---

## 2. Jadwal Mingguan (10 Des 2026 – 6 Jan 2027)

### Minggu 1 (10–16 Des 2026) — Fondasi & Alur Agen Inti
- [x] Setup monorepo `kawaldeal/` (Go + Echo & React + Vite) — *build verified*
- [x] Setup skema SQL (`001_init.sql` & `seed.sql`) dan dokumentasi `docs/`
- [ ] Isi seluruh API key di `backend/.env` dan jalankan SQL di Supabase
- [ ] Uji *end-to-end* alur **Brief → `get_rate_cards` → Approval Gate → PDF Quotation + Email Resend**
- [ ] Lengkapi penyimpanan `projects`, `milestones`, dan `invoices` nyata ke PostgreSQL saat *tool* disetujui

### Minggu 2 (17–23 Des 2026) — Integrasi Midtrans, Overdue & UI Lengkap
- [ ] Uji pembuatan *Payment Link* **Midtrans Sandbox** + terima *webhook* pembayaran → status invoice berubah jadi `paid`
- [ ] Tambahkan form **Edit Payload** di *Approval Inbox* (user bisa ubah nominal, email, atau teks pesan sebelum klik *Approve*)
- [ ] Tambahkan tab **Daftar Invoices** (dengan tombol *Unduh PDF* & *Buka Payment Link*) dan **Rate Cards** di Frontend
- [ ] Tampilkan tautan hasil eksekusi (`pdf_url`, `payment_url`, `email_id`) langsung pada kartu *Approval* yang sudah `executed`

### Minggu 3 (24–30 Des 2026) — Polish, Deploy & *Smoke Test*
- [ ] Deploy Backend Go (Docker) ke **Google Cloud Run** / **Railway** dan Frontend ke **Vercel**
- [ ] Daftarkan URL Webhook Midtrans produksi (`https://<backend-url>/api/webhooks/midtrans`)
- [ ] Lakukan uji *smoke test* lengkap pada URL *live deployment* (tanpa localhost)
- [ ] Tangani semua *edge case* (API timeout, input kosong, double-click approve → 409)

### Minggu 4 (31 Des 2026 – 6 Jan 2027) — Berkas Submission
- [ ] **31 Des – 2 Jan:** Susun **Proposal Teknis** (Times New Roman 12, spasi 1,5, margin 4-3-3-3, maks 10 hal isi, Daftar Pustaka IEEE maks 1 hal, Lampiran maks 5 hal berisi 3–6 screenshot + ERD + potongan kode maks 10 baris/blok)
- [ ] **2–3 Jan:** Desain **Poster Karya** (4:5, 1080×1350 px, JPG/PNG maks 5 MB, QR Code *preview* tanpa login aktif min. s.d. 19 Jan 2027)
- [ ] **4 Jan:** Rekam **Video Demonstrasi** (*one-take*, 90 detik – 3 menit, min. 720p, upload YouTube Unlisted / Google Drive public view) & tanda tangani **Surat Pernyataan Orisinalitas**
- [ ] **5 Jan (H-1):** Verifikasi ulang seluruh tautan di mode Incognito → **Upload semua berkas ke Dashboard Peserta (`league.gdgocipb.com`)**

---

## 3. Skenario Pengujian Wajib (*Smoke Test* Juri)

| # | Skenario | Hasil yang Diharapkan |
|---|----------|-----------------------|
| T1 | Buka URL live di browser Incognito | Dashboard langsung terbuka (Demo Mode) tanpa error; `GET /api/health` melaporkan database terhubung serta OpenAI, Midtrans, dan Resend siap |
| T2 | Jalankan preset *Brief Klien → Quotation* | *Live Agent Trace* mengalir real-time: `thought` → `get_rate_cards` → `approval_gate`. Tidak ada email terkirim sebelum disetujui |
| T3 | Edit nominal di *Approval Inbox* lalu klik **Approve** | PDF Quotation terbentuk, terunggah di Supabase Storage (`pdf_url` bisa dibuka), dan email terkirim via Resend |
| T4 | Klik **Approve** dua kali dengan cepat | Permintaan kedua ditolak (`409 Conflict`), tidak terjadi duplikasi invoice/email |
| T5 | Jalankan preset *Issue Invoice* → **Approve** | `payment_url` Midtrans Sandbox aktif & bisa dibuka; setelah dibayar di simulator Midtrans, status invoice berubah menjadi `paid` |
| T6 | Jalankan preset *Cek Overdue* → klik **Tolak** | Status approval menjadi `rejected`, tidak ada email *follow-up* yang terkirim |

---

## 4. Checklist Berkas Tech League 2026

| Berkas / Tautan | Format & Batas | Penamaan Wajib | Status |
|-----------------|----------------|----------------|--------|
| Proposal Teknis | PDF, maks 10 MB, maks 10 hal isi | `SoftDev_Nama Tim_Nama Ketua Tim_Proposal.pdf` | [ ] |
| Poster Karya | JPG/PNG, maks 5 MB, 1080×1350 px (4:5) | `SoftDev_Nama Tim_Nama Ketua Tim_Poster.png` | [ ] |
| Surat Orisinalitas | PDF, maks 2 MB (template resmi + deklarasi AI) | `SoftDev_Nama Tim_Nama Ketua Tim_Orisinalitas.pdf` | [ ] |
| Repositori Kode | URL GitHub/GitLab **Publik** + `README.md` (9 poin) | — | [ ] |
| Aplikasi Berjalan | URL Live Vercel + Backend aktif min. s.d. 19 Jan 2027 | — | [ ] |
| Video Demonstrasi | YouTube Unlisted / GDrive, 90 dtk–3 mnt, min. 720p | — | [ ] |
