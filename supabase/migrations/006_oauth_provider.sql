-- Migrasi 006: OAuth Provider Metadata (Google & GitHub)
-- Jalankan file ini di Supabase SQL Editor setelah 005_user_auth.sql (juga dijalankan otomatis saat server startup)

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';
