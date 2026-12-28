-- Migrasi 004: Dynamic Telegram Account Pairing (menggantikan hardcode TELEGRAM_ALLOWED_CHAT_ID)
-- Jalankan file ini di Supabase SQL Editor setelah 003_scheduled_billings.sql

CREATE TABLE IF NOT EXISTS telegram_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  chat_id BIGINT NOT NULL UNIQUE,
  username TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL DEFAULT '',
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_telegram_connections_chat_id ON telegram_connections(chat_id);

CREATE TABLE IF NOT EXISTS telegram_pairing_codes (
  code TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_telegram_pairing_codes_user_id ON telegram_pairing_codes(user_id, created_at DESC);
