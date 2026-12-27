-- Migrasi 003: Jadwal Tagihan Otomatis (Scheduled Billings)
-- Jalankan file ini di Supabase SQL Editor setelah 002_whatsapp_notifications.sql

CREATE TABLE IF NOT EXISTS scheduled_billings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT NOT NULL DEFAULT '',
  order_item TEXT NOT NULL,
  quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_idr BIGINT NOT NULL CHECK (unit_price_idr >= 0),
  total_idr BIGINT NOT NULL CHECK (total_idr >= 0),
  billing_date DATE NOT NULL,
  due_date DATE NOT NULL,
  auto_wa_on_paid BOOLEAN NOT NULL DEFAULT TRUE,
  pre_approved BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'sent', 'paid', 'cancelled')),
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_billings_user_status ON scheduled_billings(user_id, status);
CREATE INDEX IF NOT EXISTS idx_scheduled_billings_due_run ON scheduled_billings(status, billing_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_billings_invoice_id ON scheduled_billings(invoice_id);
