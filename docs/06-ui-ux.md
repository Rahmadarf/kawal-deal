# 06 — Desain UI/UX & Alur Demonstrasi

## 1. Arah Visual & Prinsip Antarmuka

- **Gaya visual:** *Light Mode* bersih berbasis **Putih (`#FFFFFF`) + Warm Stone (`#1C1917`, `#F5F3F0`, `#ECE8E4`) + 1 warna identitas Deep Cobalt (`#1D4ED8`)** — detail token warna, kontras WCAG, dan tipografi (`Geist UI`) mengacu penuh pada [`DESIGN.md`](DESIGN.md) dan [`/DESIGN.md`](../DESIGN.md).
- **Satu layar kerja utama (*Single-Screen Command Center*):** Untuk keperluan *smoke test* juri dan *live demo* 2–3 menit, seluruh alur inti (*Cashflow Summary*, *Agent Runner*, *Live Agent Trace*, dan *Approval Gate Inbox*) dapat terlihat jelas pada satu halaman tanpa berpindah banyak tab.
- **Angka keuangan selalu rapi:** Format Rupiah Indonesia (`Rp2.500.000`) menggunakan `Intl.NumberFormat('id-ID')` dan *tabular numerals* (`tabular-nums`).

## 2. Daftar Halaman & Komponen Utama

| Bagian / Halaman | Fungsi | Elemen Kunci |
|------------------|--------|--------------|
| **Sidebar & Header** | Identitas produk + navigasi antarhalaman | Logo KawalDeal, menu (*Command Center*, *Proyek & Termin*, *Invoice & Pembayaran*, *Rate Card & Klien*, *Log Notifikasi*), profil akun. Status integrasi **tidak** ditampilkan di antarmuka; kesiapan integrasi dicek lewat `GET /api/health` (lihat [`08-deployment.md`](08-deployment.md)) |
| **Cashflow Summary (4 Kartu)** | Gambaran kesehatan keuangan freelancer | *Total Paid*, *Menunggu Bayar*, *Overdue*, *Approval Gate Pending* |
| **Agent Command Box** | Input instruksi tingkat tinggi untuk AI Agent | 3 tombol *preset prompt* demo (Brief→Quotation, Invoice+Midtrans, Cek Overdue), textarea prompt, tombol **Jalankan Agen** |
| **Live Agent Trace** | Bukti visual *reasoning* & *tool calling* secara *real-time* | Daftar langkah berurutan (`thought`, `tool_call`, `tool_result`, `approval_gate`) dengan badge warna & blok JSON yang dapat dibaca |
| **Approval Gate Inbox** | Pusat kendali *Human-in-the-Loop* | Kartu ber-aksen kuning/amber berisi detail aksi, form edit cepat (nominal/email/subject), tombol **Approve & Eksekusi** + **Tolak**, serta hasil eksekusi (tautan **Unduh PDF** & **Buka Payment Link Midtrans**) |
| **Tab/Drawer Master Data** *(Minggu 2)* | Manajemen data pendukung | Tabel *Rate Card*, daftar *Projects*, dan tabel *Invoices* (lengkap dengan status `paid`/`unpaid`/`overdue` + tombol unduh PDF) |

## 3. State UI yang Wajib Ditangani

| State | Tampilan yang Diharapkan |
|-------|--------------------------|
| **Idle (awal)** | *Empty state* informatif di *Live Agent Trace* dan *Approval Inbox* agar juri langsung tahu tombol mana yang harus diklik |
| **Streaming SSE** | Tombol *Jalankan Agen* menjadi `disabled` dengan label *"Agen Bekerja..."*; tiap langkah baru langsung muncul di *Live Agent Trace* tanpa *refresh* |
| **Waiting Approval** | Muncul langkah `approval_gate` di trace; *Approval Inbox* otomatis ter-refresh (via TanStack Query invalidation) dan menyorot kartu *pending* baru |
| **Executed (Sukses)** | Kartu approval menampilkan toast/panel sukses dengan tautan langsung ke **PDF Supabase Storage** dan **Midtrans Sandbox Payment URL** |
| **Error** | Pesan error ramah (bukan *crash* layar putih), misal saat API key belum diisi atau jaringan terputus |

## 4. Naskah Alur Video Demonstrasi (Target 2 Menit 15 Detik, *One-Take*)

Sesuai guidebook hal. 18 (durasi wajib **90 detik – 3 menit**, min. 720p, *one-take*):

1. **00:00 – 00:20 (Konteks & Ringkasan Awal):** Tunjukkan dashboard KawalDeal, menu sidebar, dan ringkasan *cashflow* awal.
2. **00:20 – 00:55 (Alur 1 — Brief ke Quotation + Approval Gate):** Klik preset *Brief Klien → Quotation* → klik **Jalankan Agen** → sorot *Live Agent Trace* saat agen memanggil `get_rate_cards` lalu berhenti di *Approval Gate* → edit sedikit harga/email → klik **Approve & Eksekusi** → buka PDF Quotation hasil `maroto/v2`.
3. **00:55 – 01:40 (Alur 2 — Auto-Invoice + Midtrans Sandbox):** Klik preset *Terbitkan Invoice + Payment Link* → agen berhenti di *Approval Gate* → klik **Approve** → klik **Payment Link Midtrans** yang langsung terbuka di tab baru + tunjukkan PDF Invoice & email masuk.
4. **01:40 – 02:15 (Alur 3 — Overdue Follow-Up):** Klik preset *Cek Invoice Overdue* → agen membaca `INV-2026-003` yang telat 5 hari → menyusun email nada *professional* → berhenti di *Approval Gate* → klik **Approve** → selesai.
