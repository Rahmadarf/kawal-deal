# AGENTS.md — Panduan Kerja Proyek KawalDeal

## Aturan Wajib Sebelum Mengerjakan Apa Pun

**WAJIB membaca dokumentasi di folder `docs/` terlebih dahulu sebelum menulis kode, mengubah skema database, menambah endpoint, atau merancang UI.**

Urutan baca yang diwajibkan:
1. Mulai dari [`docs/README.md`](docs/README.md) untuk memahami indeks dokumen, status proyek, dan ringkasan keputusan arsitektur.
2. Baca dokumen yang relevan dengan tugas Anda:
   - Konteks produk & ruang lingkup → [`docs/01-overview.md`](docs/01-overview.md)
   - Arsitektur, stack & alur *Human-in-the-Loop* → [`docs/02-architecture.md`](docs/02-architecture.md)
   - Skema tabel, ERD & data sintetis → [`docs/03-database.md`](docs/03-database.md)
   - Kontrak REST API, SSE & JSON Schema *Tools* → [`docs/04-api-and-agent-contracts.md`](docs/04-api-and-agent-contracts.md)
   - Keamanan, *guardrails* AI & idempotensi → [`docs/05-security-and-guardrails.md`](docs/05-security-and-guardrails.md)
   - Desain UI/UX, *state* antarmuka & alur demo → [`docs/06-ui-ux.md`](docs/06-ui-ux.md)
   - Sistem desain visual, token warna & tipografi → [`docs/DESIGN.md`](docs/DESIGN.md)
   - Jadwal, pembagian peran, skenario *smoke test* & checklist lomba → [`docs/07-roadmap-and-testing.md`](docs/07-roadmap-and-testing.md)
   - Panduan deployment & *runbook* Hari-H → [`docs/08-deployment.md`](docs/08-deployment.md)
   - SOP Git (`merge --no-ff`, `rebase`, konvensi commit) → [`docs/09-git-workflow.md`](docs/09-git-workflow.md)

Jika ada perubahan keputusan arsitektur, kontrak API, skema database, atau alur *tool calling*, **perbarui dokumen terkait di `docs/` bersamaan dengan perubahan kode** agar dokumentasi tetap menjadi *single source of truth*.

---

## Aturan Teknis & Batasan yang Tidak Boleh Dilanggar

1. **Tech Stack Terkunci:**
   - **Frontend:** React + Vite + TypeScript + Tailwind CSS + `shadcn/ui` + TanStack Query (`frontend/`).
   - **Backend & AI Agent:** Go + Echo + `openai-go` + `maroto/v2` + Midtrans Sandbox + Resend (`backend/`).
   - **Database & Storage:** PostgreSQL + Storage via Supabase (`supabase/`).
   - Jangan menambahkan layanan Python atau Redis terpisah tanpa persetujuan eksplisit tim.
2. **Human-in-the-Loop (*Hard Gate*):**
   - Seluruh *Critical Tools* (`send_quotation_to_client`, `issue_invoice_and_payment_link`, `send_overdue_followup`) **wajib berhenti di Approval Gate** (`approval_requests` dengan `status = 'pending'`) dan tidak boleh dieksekusi otomatis oleh LLM tanpa persetujuan eksplisit manusia.
3. **Konvensi Data:**
   - Nominal uang selalu disimpan dalam bilangan bulat Rupiah (`BIGINT`), tidak pernah desimal/float.
   - Waktu disimpan sebagai `TIMESTAMPTZ` (UTC) dan ditampilkan dalam WIB (UTC+7).
   - Identifier kode, tabel, kolom, dan *tool* memakai `snake_case` Inggris; teks antarmuka dan respons agen memakai Bahasa Indonesia yang baik dan benar.
4. **Privasi & Keamanan (Ketentuan Tech League 2026):**
   - Seluruh data klien, perusahaan, dan transaksi di *seed*, pengujian, dan demo wajib menggunakan **data sintetis/fiktif**.
   - Jangan pernah menaruh API key atau *secrets* di `frontend/` atau meng-commit `backend/.env` / `frontend/.env`.
5. **Verifikasi Sebelum Selesai:**
   - Perubahan di `backend/` wajib lulus `go build ./...`.
   - Perubahan di `frontend/` wajib lulus `npm run build`.

---

## Aturan Git, Branch & Commit

1. **Satu Branch per Orang (Nama Pemilik):**
   - Setiap anggota tim memiliki **1 branch pribadi** menggunakan nama masing-masing pemilik (huruf kecil):
     - `rahmad` — Rahmad (Backend Lead, AI Agent & DevOps)
     - `arla` — Arla (Frontend Engineer)
     - `deki` — Deki (UI/UX Designer & Visual Deliverables)
     - `zaim` — Zaim (Product, Technical Writer & QA Lead)
   - Dilarang melakukan *push* langsung ke branch `main`. Seluruh penggabungan ke `main` dilakukan lewat Pull Request (PR).
2. **Commit per Fitur/Pekerjaan (Wajib Cek Bug Dulu!):**
   - Karena tim mengerjakan bersama AI Agent, setiap **1 fitur/pekerjaan yang selesai langsung di-commit** ke branch masing-masing — hindari menumpuk banyak fitur dalam satu commit besar.
   - **WAJIB Pre-Commit Check (Developer + AI Agent):** Sebelum melakukan `git commit`, developer bersama AI Agent-nya **wajib memeriksa ulang** apakah masih ada bug, *edge case*, error runtime, atau ketidaksesuaian dengan `docs/`:
     1. Jalankan verifikasi build & static check (`go build ./...` & `go vet ./...` untuk backend; `npm run build` untuk frontend).
     2. Uji alur fitur yang baru dibuat secara nyata (jangan langsung commit kode hasil generate AI tanpa dicek).
     3. Periksa `git status` dan `git diff` untuk memastikan tidak ada file `.env`, *secret*, atau perubahan liar di luar tugas.
   - Gunakan pesan commit yang jelas dan deskriptif (disarankan format `tipe(scope): deskripsi singkat`):
     - `feat(backend): tambah endpoint CRUD rate cards`
     - `feat(frontend): tambah form edit payload di Approval Inbox`
     - `fix(agent): tangani error timeout saat memanggil Midtrans`
     - `docs: perbarui kontrak API di 04-api-and-agent-contracts.md`
3. **Sinkronisasi, Rebase & Penggabungan ke `main` (Detail di [`docs/09-git-workflow.md`](docs/09-git-workflow.md)):**
   - **Hanya Backend Lead / Pemilik Repo (Rahmad)** yang diperbolehkan melakukan *merge* ke branch `main` menggunakan **`git merge --no-ff`**. Anggota lain cukup membuat PR dan menunggu *review/merge*.
   - Setiap kali ada perubahan yang baru di-*merge* ke `main`, seluruh anggota lain **wajib melakukan `rebase`** di branch masing-masing lalu *push* dengan `--force-with-lease`:
     ```bash
     git fetch origin
     git rebase origin/main
     git push --force-with-lease origin <nama-branch>
     ```
   - **Jangan pernah `rebase` branch `main`**, dan pastikan *build* (`go build ./...` / `npm run build`) lulus tanpa error serta tidak ada `.env` yang ikut ter-stage.
