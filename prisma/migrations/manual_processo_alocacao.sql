-- Manual migration: distribuição orçamental entre processos (processo -> processo)
-- Aditiva e segura: cria apenas uma tabela nova; não altera dados existentes.
CREATE TABLE IF NOT EXISTS "processo_alocacoes" (
  "id" SERIAL PRIMARY KEY,
  "origemId" INTEGER NOT NULL,
  "destinoId" INTEGER NOT NULL,
  "valor" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "processo_alocacoes_origemId_fkey"  FOREIGN KEY ("origemId")  REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "processo_alocacoes_destinoId_fkey" FOREIGN KEY ("destinoId") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "processo_alocacoes_origemId_destinoId_key" ON "processo_alocacoes" ("origemId", "destinoId");
CREATE INDEX IF NOT EXISTS "processo_alocacoes_origemId_idx"  ON "processo_alocacoes" ("origemId");
CREATE INDEX IF NOT EXISTS "processo_alocacoes_destinoId_idx" ON "processo_alocacoes" ("destinoId");
