# 08 — Panduan Deployment & Runbook Hari-H

Seluruh tautan deployment wajib aktif tanpa hambatan otorisasi **minimal hingga 19 Januari 2027 pukul 23.59 WIB** (dan diimbau tetap aktif hingga **Awarding 30 Januari 2027**).

---

## 1. Setup Supabase (Database + Storage)

1. Buat proyek baru di [supabase.com](https://supabase.com) (region **Singapore `ap-southeast-1`** untuk latensi terendah di Indonesia).
2. Buka **SQL Editor** → jalankan [`supabase/migrations/001_init.sql`](../supabase/migrations/001_init.sql).
3. Jalankan [`supabase/seed.sql`](../supabase/seed.sql) untuk mengisi akun demo dan data sintetis.
4. Buka **Storage** → buat bucket baru bernama **`documents`** dengan opsi **Public bucket = ON**.
5. Salin kredensial berikut untuk environment backend:
   - `DATABASE_URL`: *Project Settings → Database → Connection string (URI)* (pakai Session Pooler port `5432` atau Direct Connection).
   - `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`: *Project Settings → API*.

---

## 2. Deploy Backend Go + Echo (Docker)

File [`backend/Dockerfile`](../backend/Dockerfile) sudah menggunakan *multi-stage build* Alpine yang siap langsung dipakai.

### Opsi A — Google Cloud Run (Direkomendasikan)
```bash
cd backend
gcloud run deploy kawaldeal-backend \
  --source . \
  --region asia-southeast2 \
  --allow-unauthenticated \
  --port 8080
```
Atur seluruh environment variables (`OPENAI_API_KEY`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `FRONTEND_URL`) di panel **Cloud Run → Edit & Deploy New Revision → Variables & Secrets**.

### Opsi B — Railway
1. Hubungkan repositori GitHub ke Railway, set *Root Directory* ke `/backend`.
2. Railway otomatis mendeteksi `backend/Dockerfile`.
3. Masukkan seluruh environment variables di tab **Variables**, lalu aktifkan *Public Networking* (port `8080`).

### Verifikasi Backend
Buka `https://<url-backend>/api/health` dan pastikan respons menunjukkan:
```json
{
  "status": "ok",
  "database": "connected",
  "openai_ready": true,
  "midtrans_ready": true,
  "resend_ready": true
}
```

---

## 3. Konfigurasi Webhook Midtrans Sandbox

1. Login ke [Midtrans Sandbox Dashboard](https://dashboard.sandbox.midtrans.com).
2. Masuk ke **Settings → Configuration**.
3. Isi **Payment Notification URL** dengan:
   ```text
   https://<url-backend>/api/webhooks/midtrans
   ```
4. Simpan perubahan.

---

## 4. Deploy Frontend (React + Vite) ke Vercel

1. Import repositori GitHub di [vercel.com](https://vercel.com).
2. Set **Root Directory** ke `frontend` (Framework Preset: **Vite**).
3. Tambahkan Environment Variable:
   - `VITE_API_BASE_URL` = `https://<url-backend>/api`
4. Klik **Deploy**.
5. Setelah mendapat URL Vercel (mis. `https://kawaldeal-gdg.vercel.app`), perbarui `FRONTEND_URL` pada environment variable Backend agar CORS mengizinkan domain produksi tersebut.

---

## 5. Runbook Pembekuan Karya & Hari-H Final (17 Januari 2027)

Sesuai guidebook hal. 21–22, kode program **dikunci setelah 6 Januari 2027 pukul 23.59 WIB**. Hal yang **diperbolehkan** selama masa pembekuan:
- Mengisi ulang kuota/saldo API key OpenAI atau memperpanjang masa aktif hosting.
- Mereset data demo sintetis (menjalankan ulang `seed.sql` agar dashboard bersih saat *live demo*).
- Mere-deploy *commit* yang sama atau me-*restart* server bila diperlukan.

### Checklist H-1 Final (16 Januari 2027)
- [ ] Pastikan saldo/kuota OpenAI API cukup untuk sesi *live demo* + tanya jawab.
- [ ] Reset data demo sintetis dan uji 1 kali seluruh skenario T1–T6 di URL produksi.
- [ ] Siapkan **video demonstrasi cadangan** secara lokal (sesuai ketentuan: jika ada kendala teknis > 2 menit saat *live demo*, tim langsung beralih ke video cadangan).
- [ ] Unggah **Pitch Deck** (PDF, maks 20 MB, maks 15 slide) sebelum **16 Januari 2027 pukul 23.59 WIB**.
