-- Data Sintetis / Dummy untuk Akun Demo KawalDeal
-- Jalankan setelah 001_init.sql di Supabase SQL Editor

INSERT INTO users (id, name, email, business_name)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Raka Pratama (Demo)',
  'demo@kawaldeal.id',
  'KawalDeal Studio'
) ON CONFLICT (id) DO NOTHING;

-- Rate Cards
INSERT INTO rate_cards (user_id, service_name, unit, rate_idr, description) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Landing Page React / Vite', 'project', 3500000, 'Desain responsif, optimasi performa, form kontak'),
  ('00000000-0000-0000-0000-000000000001', 'Backend REST API (Go + PostgreSQL)', 'project', 5000000, 'Arsitektur REST API, autentikasi, dokumentasi'),
  ('00000000-0000-0000-0000-000000000001', 'Integrasi Payment Gateway (Midtrans)', 'module', 1500000, 'Snap payment link, webhook verifikasi otomatis'),
  ('00000000-0000-0000-0000-000000000001', 'Desain UI/UX Sistem Dashboard', 'project', 2500000, 'Wireframe hingga high-fidelity prototype Figma')
ON CONFLICT DO NOTHING;

-- Dummy Clients (100% data fiktif: Email + Nomor WhatsApp sintetis)
INSERT INTO clients (id, user_id, name, company, email, phone) VALUES
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000001', 'Budi Santoso', 'Kopi Nusantara (Demo)', 'budi.demo@example.com', '6281200000001'),
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000001', 'Siti Rahma', 'Batik Karya Digital (Demo)', 'siti.demo@example.com', '6281200000002')
ON CONFLICT (id) DO UPDATE SET phone = EXCLUDED.phone;

-- Dummy Projects
INSERT INTO projects (id, user_id, client_id, title, brief_summary, total_amount, status) VALUES
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000101', 'Website Pemesanan Kopi Nusantara', 'Landing page + integrasi Midtrans', 5000000, 'active'),
  ('00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000102', 'Redesign Katalog Batik Digital', 'UI/UX & Frontend Katalog', 6000000, 'active')
ON CONFLICT (id) DO NOTHING;

-- Dummy Invoices (1 Paid, 1 Unpaid, 1 Overdue untuk demo Follow-Up Agent)
INSERT INTO invoices (user_id, client_id, invoice_number, amount_idr, status, due_date, payment_url, paid_at) VALUES
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000101', 'INV-2026-001', 2500000, 'paid', CURRENT_DATE - INTERVAL '15 days', 'https://app.sandbox.midtrans.com/snap/v2/vtweb/demo-paid', NOW() - INTERVAL '14 days'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000102', 'INV-2026-002', 3000000, 'unpaid', CURRENT_DATE + INTERVAL '5 days', 'https://app.sandbox.midtrans.com/snap/v2/vtweb/demo-unpaid', NULL),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000101', 'INV-2026-003', 2500000, 'overdue', CURRENT_DATE - INTERVAL '5 days', 'https://app.sandbox.midtrans.com/snap/v2/vtweb/demo-overdue', NULL)
ON CONFLICT (invoice_number) DO NOTHING;
