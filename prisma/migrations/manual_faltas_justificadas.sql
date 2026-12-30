-- Faltas justificadas vs injustificadas.
-- Justificada: recebe a bolsa do dia, só perde o subsídio de refeição.
-- Injustificada: desconta tudo (bolsa + refeição) — é a "falta" normal.
-- Aplicar ao Supabase ANTES do push. Seguro de reexecutar (IF NOT EXISTS).

ALTER TABLE registos_ponto
  ADD COLUMN IF NOT EXISTS "faltaJustificada" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE recibos_bolsa
  ADD COLUMN IF NOT EXISTS "diasFaltasJustificadas" INTEGER NOT NULL DEFAULT 0;
