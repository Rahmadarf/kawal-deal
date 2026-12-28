-- Migrasi 005: Multi-User Authentication (bcrypt password_hash)
-- Jalankan file ini di Supabase SQL Editor setelah 004_telegram_pairing.sql

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';
