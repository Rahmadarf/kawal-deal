-- Migrasi 002: Dual-Channel Notification (WhatsApp + Email) & Sistem Pencatatan Pemberitahuan
-- Jalankan file ini di Supabase SQL Editor setelah 001_init.sql

-- 1. Tambah nomor WhatsApp pada tabel clients (format 628xxx)
ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';

-- 2. Tabel Sistem Pencatatan Pemberitahuan (Email & WhatsApp)
CREATE TABLE IF NOT EXISTS notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  approval_request_id UUID REFERENCES approval_requests(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  provider_ref TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_user_created ON notification_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_logs_channel ON notification_logs(user_id, channel);
CREATE INDEX IF NOT EXISTS idx_notification_logs_invoice_id ON notification_logs(invoice_id);
