# 05 — Keamanan, Guardrails AI & Idempotensi

Dokumen ini menjelaskan bagaimana KawalDeal menjaga keamanan data, mencegah kesalahan eksekusi otonom oleh AI, dan melindungi transaksi dari aksi ganda.

## 1. Guardrails AI (*Human-in-the-Loop*)

Risiko terbesar aplikasi berbasis AI Agent di ekonomi digital adalah **halusinasi nominal harga**, **salah alamat email klien**, atau **nada penagihan yang terlalu kasar**. Mitigasi yang diterapkan pada level arsitektur (bukan sekadar *prompting*):

1. **Hard Gate di Kode Go (`CriticalTools` Map):**
   Penentuan apakah sebuah *tool* butuh persetujuan manusia dilakukan secara deterministik di `backend/internal/agent/tools.go`, bukan diserahkan ke keputusan LLM. LLM **secara teknis tidak mungkin** mengeksekusi `send_quotation_to_client`, `issue_invoice_and_payment_link`, atau `send_overdue_followup` tanpa melewati tabel `approval_requests`.
2. **Batas Iterasi Loop (`maxIterations = 6`):**
   Mencegah *infinite loop* dan pemborosan token OpenAI bila model gagal menyelesaikan *tool calling*.
3. **Human Override (`edited_payload`):**
   Di *Approval Inbox*, manusia dapat mengubah nominal, rincian item, email tujuan, atau teks pesan sebelum menekan **Approve & Eksekusi**. Backend menggunakan `edited_payload` yang sudah divalidasi sebagai sumber kebenaran final.
4. **Grounding Harga ke Database:**
   Agen diarahkan untuk selalu memanggil `get_rate_cards` terlebih dahulu sebelum menghitung estimasi proyek agar angka berdasar pada data nyata di PostgreSQL, bukan tebakan acak.

## 2. Idempotensi & Pencegahan Eksekusi Ganda

- **Approval Gate:** Sebelum mengeksekusi *Critical Tool*, endpoint `POST /api/approvals/:id/approve` memeriksa apakah `status == 'pending'`. Jika status sudah `executed` atau `rejected`, backend menolak dengan **`409 Conflict`**. Tombol di frontend juga dinonaktifkan (`disabled`) selama mutasi berjalan.
- **Midtrans Webhook:** Pembaruan status `invoices.status = 'paid'` bersifat idempoten; notifikasi ulang dari Midtrans untuk `order_id` yang sama tidak akan menggandakan nominal *cashflow*.
- **Nomor Invoice Unik:** Kolom `invoices.invoice_number` memiliki constraint `UNIQUE` di PostgreSQL.

## 3. Verifikasi Webhook Midtrans

Endpoint `POST /api/webhooks/midtrans` bersifat publik agar dapat dipanggil server Midtrans. Untuk mencegah pemalsuan status pembayaran (*spoofing*):
- Backend menghitung ulang hash **SHA-512** dari `order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY`.
- Jika hasil hash tidak identik dengan `signature_key` dari header/body Midtrans, permintaan langsung ditolak dengan **`401 Unauthorized`**.

## 4. Manajemen Rahasia (*Secrets*) & CORS

- Seluruh kredensial sensitif (`OPENAI_API_KEY`, `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MIDTRANS_SERVER_KEY`, `RESEND_API_KEY`) **hanya berada di sisi server Go** (`backend/.env` untuk lokal, Environment Variables/Secret Manager untuk produksi) dan masuk ke `.gitignore`.
- Frontend (`frontend/.env`) **tidak pernah** menyimpan API key pihak ketiga apa pun—hanya `VITE_API_BASE_URL`.
- Middleware CORS Echo membatasi `AllowOrigins` ke `FRONTEND_URL` produksi dan `http://localhost:5173`.

## 5. Privasi & Kepatuhan Data Sintetis (Tech League 2026)

Sesuai Syarat & Ketentuan Karya (hal. 13 guidebook):
- Seluruh data klien, perusahaan, dan invoice pada `seed.sql`, video demonstrasi, tangkapan layar Proposal Teknis, dan Poster menggunakan **100% data sintetis/fiktif** (`@example.com`, `@kopisenja.demo`, nama fiktif).
- Penggunaan layanan AI (OpenAI API pada produk, serta alat bantu AI pada pengembangan) dideklarasikan secara terbuka pada **Surat Pernyataan Orisinalitas** dan **Pitch Deck Final**.
