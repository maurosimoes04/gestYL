/**
 * Nome da entidade de uma receita para agrupamentos e relatórios.
 *
 * Só os FINANCIAMENTOS (cofinanciamentos, subsídios, patrocínios, doações —
 * ou SNC 75x / 59 / 258) se agrupam pela entidade financiadora.
 *
 * Tudo o resto — bilhetes, vendas, serviços (tipicamente SNC 72) — é receita
 * própria da associação, mesmo quando a receita tem uma entidade associada
 * (ex.: o comprador do bilhete). Quem nos compra algo não é um "financiador".
 */
export const RECEITAS_PROPRIAS = 'Receitas próprias';

const PROPRIA_RE = /^(associa[çc][aã]o\s+)?young[\s-]?link$/i;

type ReceitaLike = {
  categoria?: string | null;
  contaSnc?: { codigo?: string | null } | null;
  entidade?: { nome?: string | null } | null;
  financiador?: string | null;
};

export function isReceitaFinanciamento(r: ReceitaLike): boolean {
  const c = (r.categoria || '').toLowerCase();
  if (/cofinanc|subs[ií]d|patroc[ií]n|doa[çc]|donativ/.test(c)) return true;
  const cod = r.contaSnc?.codigo || '';
  return cod.startsWith('75') || cod.startsWith('59') || cod === '258';
}

export function entidadeReceita(r: ReceitaLike): string {
  if (!isReceitaFinanciamento(r)) return RECEITAS_PROPRIAS;
  const nome = (r.entidade?.nome || (r.financiador && String(r.financiador).trim()) || '').trim();
  if (!nome || PROPRIA_RE.test(nome)) return RECEITAS_PROPRIAS;
  return nome;
}
