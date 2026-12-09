-- Migrasi opsional untuk menyimpan audit detail kondisi, catatan, dan denda pengembalian barang di Supabase.
-- Catatan: backend tetap berjalan normal tanpa migrasi ini (menggunakan fallback ke kolom inti bookings).

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS return_condition TEXT,
  ADD COLUMN IF NOT EXISTS return_note TEXT,
  ADD COLUMN IF NOT EXISTS return_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS late_fee INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS damage_fee INTEGER DEFAULT 0;
