-- Localização do ponto (entrada/saída) + marcação manual.
-- Aplicar ao Supabase ANTES do push. Seguro de reexecutar (IF NOT EXISTS).

ALTER TABLE registos_ponto
  ADD COLUMN IF NOT EXISTS "entradaLat" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "entradaLng" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "saidaLat"   DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "saidaLng"   DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "manual"     BOOLEAN NOT NULL DEFAULT false;
