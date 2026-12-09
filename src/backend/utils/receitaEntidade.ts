/**
 * Nome da entidade de uma receita para agrupamentos e relatórios.
 * Receitas sem entidade (nem financiador) — ou com a própria associação como
 * "financiador" — são receitas próprias da Young-Link.
 */
export const RECEITAS_PROPRIAS = 'Receitas próprias';

const PROPRIA_RE = /^(associa[çc][aã]o\s+)?young[\s-]?link$/i;

export function entidadeReceita(r: { entidade?: { nome?: string | null } | null; financiador?: string | null }): string {
  const nome = (r.entidade?.nome || (r.financiador && String(r.financiador).trim()) || '').trim();
  if (!nome || PROPRIA_RE.test(nome)) return RECEITAS_PROPRIAS;
  return nome;
}
