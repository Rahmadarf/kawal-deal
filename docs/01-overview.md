# 01 — Ringkasan Proyek

## 1. Tujuan

Membangun **KawalDeal**, aplikasi web berbasis AI Agent yang membantu **freelancer digital dan *micro-agency*** di Indonesia mengelola siklus administrasi proyek—mulai dari menerjemahkan brief klien yang tidak terstruktur menjadi *quotation* & *milestone*, menerbitkan invoice + tautan pembayaran aktif, hingga menindaklanjuti pembayaran yang jatuh tempo (*overdue*).

Hasil akhir yang diharapkan:
1. Memangkas waktu administrasi berulang (scoping, hitung harga, bikin PDF, kirim tagihan, dan *follow-up*) dari hitungan jam menjadi di bawah 2 menit.
2. Membuktikan kolaborasi **Human-AI** yang aman di sektor ekonomi digital: AI mengeksekusi pekerjaan berat secara otonom (*task decomposition* & *tool calling*), sementara manusia tetap memegang kendali akhir atas keputusan finansial dan komunikasi eksternal (*Human-in-the-Loop*).
3. Menghasilkan perangkat lunak utuh (*working software*) yang stabil untuk *smoke test* juri pada Tahap Preliminary (6 Jan 2027) dan *live demo* pada Tahap Final (17 Jan 2027).

## 2. Prinsip desain

- **Bukan sekadar chatbot (*Beyond Text Generation*).** Setiap sesi agen wajib memicu aksi nyata terprogram (query DB, generate PDF, panggil API payment gateway, kirim email).
- **Kendali manusia pada setiap aksi berisiko.** Agen tidak pernah diizinkan mengirim email ke klien, menerbitkan tautan pembayaran, atau mengunci harga tanpa persetujuan eksplisit di **Approval Gate**.
- **Transparan dan bisa diaudit.** Setiap proses berpikir agen dan argumen *tool* tersimpan di `agent_steps` serta tampil secara *real-time* di **Live Agent Trace**.
- **Idempoten dan tahan salah klik.** Tombol *Approve* yang ditekan dua kali atau webhook Midtrans yang terkirim ulang tidak boleh menerbitkan invoice ganda atau mengirim dua email.
- **Siap diuji juri tanpa friksi.** Tersedia **Demo Mode** dengan data sintetis yang realistis (rate card, proyek, invoice *paid*, *unpaid*, dan *overdue*) sehingga juri bisa menguji alur *end-to-end* langsung tanpa registrasi rumit.

## 3. Ruang lingkup

### Termasuk (Versi 1 — Target Submission 6 Jan 2027)

| Area | Fitur |
|------|-------|
| **Brief-to-Quotation Agent** | Input teks brief klien (termasuk Email & nomor WA) → agen membaca *rate card* di DB → memecah *deliverables* & *milestone* → menghitung estimasi biaya → *Approval Gate* → generate PDF Quotation (`maroto/v2`) → upload Supabase Storage → kirim **Email (Resend) + Notifikasi WA (Fonnte)** |
| **Auto-Invoicing & Payment Link** | Permintaan tagihan *milestone* → *Approval Gate* → terbitkan nomor invoice → panggil Midtrans Sandbox API untuk *payment link* aktif → generate PDF Invoice → kirim **Email resmi + Notifikasi WA** berisi tautan PDF & bayar |
| **Smart Overdue & Follow-Up** | Deteksi invoice mendekati/melewati jatuh tempo → penyusunan pesan adaptif (*friendly* / *professional* / *firm*) untuk Email & WA → *Approval Gate* (bisa edit pesan) → kirim Email + WA pengingat |
| **Sistem Pencatatan Notifikasi** | Tabel `notification_logs` mencatat setiap pengiriman Email & WhatsApp (`channel`, penerima, isi pesan, status `sent`/`failed`, timestamp) agar freelancer punya jejak audit komunikasi |
| **Webhook Pembayaran Otomatis** | Endpoint `POST /api/webhooks/midtrans` dengan verifikasi tanda tangan SHA-512 untuk memperbarui status invoice menjadi `paid` otomatis |
| **Live Agent Trace & Approval Inbox** | Streaming langkah agen secara *real-time* via SSE + kotak persetujuan (*Approve / Edit Payload / Reject*) + kartu ringkasan *cashflow* (*Paid, Pending, Overdue*) |
| **Master Data Ringkas** | Pengelolaan *Rate Card* dan daftar proyek/invoice agar demo bisa disesuaikan |

### Tidak termasuk (Versi 1)

- Akuntansi pajak/pembukuan penuh (e-Faktur, laporan laba rugi akuntansi).
- Bot chat interaktif 2 arah di WhatsApp (V1 fokus pada *outbound notification bridge* `Freelancer → KawalDeal → WA Client` + pencatatan di `notification_logs`; balasan 2 arah masuk *roadmap* pasca-kompetisi).
- Transaksi uang sungguhan (seluruh pembayaran memakai **Midtrans Sandbox**).
- Aplikasi mobile native (web responsif desktop + mobile sudah cukup).
- Multi-currency (fokus rupiah / IDR).

## 4. Peran pengguna

| Peran | Siapa | Boleh | Tidak boleh |
|-------|-------|-------|-------------|
| `freelancer` (Demo User) | Freelancer / pemilik *micro-agency* (dan dewan juri saat *smoke test*) | Menjalankan AI Agent, melihat *Live Agent Trace*, mengelola *rate card*, menyetujui/mengedit/menolak aksi di *Approval Gate*, melihat *cashflow* & mengunduh PDF | Mengubah status pembayaran secara paksa tanpa transaksi/webhook (kecuali tombol simulasi demo berlabel jelas) |
| `client` (Eksternal) | Penerima email & *payment link* | Menerima email Quotation/Invoice PDF, membuka tautan Midtrans Sandbox untuk simulasi bayar | Masuk ke dashboard freelancer |

## 5. Alur utama singkat

1. **Masuk Dashboard (Demo Mode).** User langsung masuk sebagai `KawalDeal Studio` dengan data sintetis yang sudah terisi.
2. **Memberi Instruksi Tingkat Tinggi.** User menempel brief klien, meminta penerbitan invoice, atau menekan tombol *"Cek Invoice Overdue"*.
3. **Otonomi Agen (Safe Tools).** Backend Go memulai loop ke OpenAI. Agen memanggil *Safe Tools* (`get_rate_cards`, `list_overdue_invoices`, `draft_project_plan`) dan mengirim tiap langkah ke browser via SSE.
4. **Titik Henti (Approval Gate).** Saat agen memanggil *Critical Tool* (`send_quotation_to_client`, `issue_invoice_and_payment_link`, `send_overdue_followup`), sistem **menghentikan eksekusi** dan menyimpan rencana aksi ke `approval_requests`.
5. **Validasi Manusia.** User meninjau rincian harga, penerima, atau isi email di **Approval Inbox**, dapat mengeditnya, lalu klik **Approve & Eksekusi** (atau **Tolak**).
6. **Eksekusi Nyata.** Backend Go membuat PDF (`maroto/v2`), mengunggah ke Supabase Storage, membuat *payment link* Midtrans Sandbox, dan mengirim email lewat Resend.
7. **Pembaruan Status Pembayaran.** Saat klien menyelesaikan pembayaran di simulator Midtrans Sandbox, webhook memperbarui status invoice menjadi `paid` dan angka *cashflow* ikut berubah.

## 6. Istilah

| Istilah | Arti |
|---------|------|
| **Agent Run** | Satu sesi eksekusi AI Agent dari instruksi user hingga selesai atau berhenti di *Approval Gate* |
| **Safe Tool** | Fungsi yang hanya membaca data atau membuat *draft* internal; boleh dieksekusi agen tanpa izin manusia |
| **Critical Tool** | Fungsi yang mengirim komunikasi eksternal (email) atau menerbitkan kewajiban finansial (invoice + *payment link*); **wajib** melalui *Approval Gate* |
| **Approval Gate** | Mekanisme *Human-in-the-Loop* yang menahan eksekusi *Critical Tool* di database sampai manusia menyetujui atau menolak |
| **Live Agent Trace** | Tampilan langkah demi langkah proses *reasoning* dan *tool calling* agen secara *real-time* via SSE |
| **Rate Card** | Daftar layanan dan tarif acuan freelancer yang disimpan di database |
| **SSE** | *Server-Sent Events*, protokol satu arah HTTP untuk mendorong pembaruan langkah agen dari Go ke React |

## 7. Asumsi dan batasan

- Seluruh demo memakai **Midtrans Sandbox** dan **Resend free tier** (pada mode *onboarding* Resend tanpa domain kustom, email hanya dapat dikirim ke alamat email pemilik akun Resend—tim wajib menyiapkan alamat email demo yang terverifikasi atau domain terverifikasi sebelum *smoke test* juri).
- Skala beban kompetisi kecil (< 50 pengguna bersamaan saat penjurian & *Voting Juara Favorit* 11–19 Jan 2027). Prioritas utama adalah **keandalan alur *end-to-end*, kecepatan respons (< 5 detik per langkah), dan kejelasan UI**, bukan *high-throughput scaling*.
- Semua data klien, nama perusahaan, dan nominal di *seed* dan demo adalah **data sintetis/fiktif**.

## 8. Keputusan yang masih terbuka

Tim perlu menyepakati poin berikut di minggu pertama:

| # | Pertanyaan | Default yang diusulkan |
|---|------------|------------------------|
| 1 | Nama final produk & nama tim | Nama produk sementara: **KawalDeal** |
| 2 | Domain email pengirim Resend | Pakai domain terverifikasi milik anggota tim agar juri bisa tes kirim ke email juri sendiri (bukan hanya `onboarding@resend.dev`) |
| 3 | Hosting Backend Go | **Google Cloud Run** (Jakarta `asia-southeast2` / Singapore) atau **Railway** |
| 4 | Pembagian peran anggota tim | Backend/AI Agent (Go), Frontend/UI (React), Proposal/Poster/Video Demo |
