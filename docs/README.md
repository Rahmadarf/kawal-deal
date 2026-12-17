# KawalDeal — Dokumentasi Proyek

Aplikasi web berbasis **AI Agent** untuk membantu freelancer dan *micro-agency* di ekonomi digital Indonesia mengotomatiskan penyusunan penawaran (*quotation*), penerbitan invoice + *payment link*, serta *follow-up* penagihan jatuh tempo dengan **Human-in-the-Loop Approval Gate**.

Dibangun untuk **Tech League 2026 — GDG on Campus IPB University** (Cabang Software Development) dengan tema *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

> **Status:** *Scaffold* proyek sudah dibuat (`backend/` Go + Echo dan `frontend/` React + Vite berhasil *build* tanpa error). Skema SQL (`supabase/migrations/001_init.sql` & `seed.sql`) siap dijalankan di Supabase. Bagian yang masih butuh keputusan tim ada di [`01-overview.md`](01-overview.md#8-keputusan-yang-masih-terbuka).

## Daftar dokumen

| # | File | Isi | Dibaca oleh |
|---|------|-----|-------------|
| 1 | [`01-overview.md`](01-overview.md) | Tujuan, prinsip desain, ruang lingkup, peran pengguna, alur utama, istilah, batasan | Semua |
| 2 | [`02-architecture.md`](02-architecture.md) | Stack, diagram komponen, alur data + *Approval Gate* (Mermaid), struktur repo | Developer |
| 3 | [`03-database.md`](03-database.md) | Skema 9 tabel PostgreSQL, ERD, indeks, constraint, dan data sintetis demo | Developer |
| 4 | [`04-api-and-agent-contracts.md`](04-api-and-agent-contracts.md) | Kontrak REST API, SSE *Live Agent Trace*, JSON Schema *Tool Calling* (Safe vs Critical), error code | Developer |
| 5 | [`05-security-and-guardrails.md`](05-security-and-guardrails.md) | *Human-in-the-Loop*, validasi payload, idempotensi, verifikasi webhook Midtrans, mitigasi risiko AI | Developer |
| 6 | [`06-ui-ux.md`](06-ui-ux.md) | Halaman, alur interaksi, *state UI*, panduan desain visual, dan skenario *live demo* 2–3 menit | Developer + Desainer |
| 6b | [`DESIGN.md`](DESIGN.md) | Sistem desain visual (*Deep Obsidian Dark Mode* + *Signal Orange* + *Electric Cobalt* + *Acid Lime*), token warna, kontras WCAG, tipografi, dan aturan komponen | Desainer + Developer |
| 7 | [`07-roadmap-and-testing.md`](07-roadmap-and-testing.md) | Jadwal pengerjaan (10 Des 2026 – 6 Jan 2027), pembagian peran tim, strategi uji, checklist berkas lomba | Semua |
| 8 | [`08-deployment.md`](08-deployment.md) | Deploy Backend Go (Docker → Cloud Run/Railway), Frontend (Vercel), Supabase, webhook Midtrans, *runbook* Final | Developer |
| 9 | [`09-git-workflow.md`](09-git-workflow.md) | SOP Git tim: 1 branch per orang, 1 commit per pekerjaan, `merge --no-ff` oleh Lead, `rebase` wajib + *cheat sheet* | Semua |

## Ringkasan keputusan arsitektur

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 + `shadcn/ui` + TanStack Query (SPA statis di Vercel).
- **Backend & AI Agent:** Go 1.24+ dengan Echo v4, `openai-go` (`gpt-4o-mini`), `maroto/v2` (PDF pure-Go), Midtrans Sandbox API, dan Resend Email SDK.
- **Database & Storage:** Supabase (PostgreSQL via `pgx/v5` + Supabase Storage bucket publik `documents`).
- **Tanpa Python / Redis terpisah.** Seluruh *Agentic Loop*, *Tool Registry*, dan *SSE streaming* berjalan di satu layanan Go agar arsitektur ringkas, minim *latency*, dan stabil saat *live demo*.
- **Pemisahan tegas Safe Tools vs Critical Tools.** Agen bebas membaca database dan membuat *draft*, tetapi **wajib berhenti di Approval Gate** sebelum membuat tagihan uang (*Midtrans*), mengirim *quotation*, atau mengirim email ke klien.
- **Transparansi penuh lewat Live Agent Trace.** Setiap langkah agen (*thought*, *tool_call*, *tool_result*, *approval_gate*) dicatat di PostgreSQL (`agent_steps`) dan dikirim *real-time* ke browser lewat **SSE**.
- **Demo Mode 1 klik tanpa hambatan login.** Sesuai ketentuan guidebook agar dewan juri dapat melakukan *smoke test* secara mandiri.

## Konvensi dokumen

- Uang disimpan sebagai **bilangan bulat rupiah** (`BIGINT`), tidak pernah desimal/float.
- Waktu disimpan sebagai `TIMESTAMPTZ` (UTC) dan ditampilkan dalam **WIB (UTC+7)**.
- Nama tabel, kolom, JSON field, dan nama *tool* memakai `snake_case` Inggris. Teks antarmuka dan respons agen memakai Bahasa Indonesia yang baik dan benar.
- Seluruh data klien, perusahaan, dan transaksi di repositori maupun demo menggunakan **data sintetis/fiktif** (sesuai ketentuan orisinalitas dan privasi Tech League 2026).
