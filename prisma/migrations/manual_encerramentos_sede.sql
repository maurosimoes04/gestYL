-- Dias de encerramento da sede (aplica-se a todos): pago, mas sem subsídio de refeição.
-- Aplicar ao Supabase ANTES do push. Seguro de reexecutar (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS encerramentos_sede (
  id         SERIAL PRIMARY KEY,
  data       DATE NOT NULL UNIQUE,
  descricao  TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
