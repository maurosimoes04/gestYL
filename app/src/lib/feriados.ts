// Feriados nacionais de Portugal + utilitários de dias úteis.

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Domingo de Páscoa (algoritmo de Gauss/computus) para um ano. */
export function domingoPascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31); // 3 = março, 4 = abril
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

/**
 * Feriados nacionais obrigatórios de Portugal (fixos + móveis da Páscoa),
 * como mapa 'YYYY-MM-DD' → nome. NÃO inclui municipais nem Carnaval (facultativo).
 */
export function feriadosNacionais(ano: number): Map<string, string> {
  const fixos: Array<[number, number, string]> = [
    [1, 1, 'Ano Novo'],
    [4, 25, 'Dia da Liberdade'],
    [5, 1, 'Dia do Trabalhador'],
    [6, 10, 'Dia de Portugal'],
    [8, 15, 'Assunção de Nossa Senhora'],
    [10, 5, 'Implantação da República'],
    [11, 1, 'Todos os Santos'],
    [12, 1, 'Restauração da Independência'],
    [12, 8, 'Imaculada Conceição'],
    [12, 25, 'Natal'],
  ];
  const map = new Map<string, string>();
  for (const [m, d, nome] of fixos) {
    map.set(`${ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, nome);
  }
  const pascoa = domingoPascoa(ano);
  const sextaSanta = new Date(pascoa); sextaSanta.setDate(pascoa.getDate() - 2);
  const corpoDeus = new Date(pascoa); corpoDeus.setDate(pascoa.getDate() + 60);
  map.set(ymd(pascoa), 'Páscoa');
  map.set(ymd(sextaSanta), 'Sexta-feira Santa');
  map.set(ymd(corpoDeus), 'Corpo de Deus');
  return map;
}

/** Nome do feriado nessa data ISO ('YYYY-MM-DD'), ou null. */
export function nomeFeriado(iso: string): string | null {
  const ano = Number(iso.slice(0, 4));
  if (!ano) return null;
  return feriadosNacionais(ano).get(iso) ?? null;
}

export type EstadoDia = 'completo' | 'incompleto' | 'falta' | 'falta_justificada' | 'feriado' | 'fechada' | 'fds' | 'futuro';

/**
 * Classifica um dia de assiduidade com a mesma prioridade usada no calendário.
 * Fonte única de verdade, partilhada entre o calendário e o recibo.
 */
export function estadoDoDia(opts: {
  iso: string; dow: number; temEntrada: boolean; temSaida: boolean;
  feriado: boolean; fechada: boolean; faltaJustificada: boolean; hojeISO: string;
}): EstadoDia {
  const { iso, dow, temEntrada, temSaida, feriado, fechada, faltaJustificada, hojeISO } = opts;
  if (temEntrada && temSaida) return 'completo';
  if (temEntrada) return 'incompleto';
  if (feriado) return 'feriado';
  if (dow === 0 || dow === 6) return 'fds';
  if (fechada) return 'fechada';
  if (faltaJustificada) return 'falta_justificada';
  if (iso > hojeISO) return 'futuro';
  return 'falta';
}

/**
 * Conta a assiduidade de um período com a mesma lógica do calendário.
 * `presentes` = dias com entrada; `fechadas` = sede fechada; `justificadas` = faltas justificadas.
 */
export function contarAssiduidade(
  inicioISO: string, fimISO: string,
  presentes: Set<string>, fechadas: Set<string>, justificadas: Set<string>, hojeISO: string,
): { presentes: number; faltas: number; faltasJustificadas: number; feriados: number; fechadas: number } {
  const vazio = { presentes: 0, faltas: 0, faltasJustificadas: 0, feriados: 0, fechadas: 0 };
  if (!inicioISO || !fimISO) return vazio;
  const start = new Date(inicioISO + 'T00:00:00');
  const end = new Date(fimISO + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return vazio;
  const feriadosSet = new Set<string>();
  for (let a = start.getFullYear(); a <= end.getFullYear(); a++) {
    feriadosNacionais(a).forEach((_, k) => feriadosSet.add(k));
  }
  let p = 0, f = 0, fj = 0, fer = 0, fec = 0;
  const d = new Date(start);
  while (d <= end) {
    const iso = ymd(d);
    const estado = estadoDoDia({
      iso, dow: d.getDay(), temEntrada: presentes.has(iso), temSaida: false,
      feriado: feriadosSet.has(iso), fechada: fechadas.has(iso), faltaJustificada: justificadas.has(iso), hojeISO,
    });
    if (estado === 'completo' || estado === 'incompleto') p++;
    else if (estado === 'falta') f++;
    else if (estado === 'falta_justificada') fj++;
    else if (estado === 'feriado') fer++;
    else if (estado === 'fechada') fec++;
    d.setDate(d.getDate() + 1);
  }
  return { presentes: p, faltas: f, faltasJustificadas: fj, feriados: fer, fechadas: fec };
}

/**
 * Conta dias úteis (seg–sex, excluindo feriados nacionais) entre duas datas ISO (inclusive).
 * `extraExcluidos` permite excluir dias adicionais (ex.: encerramentos da sede).
 */
export function contarDiasUteis(inicioISO: string, fimISO: string, extraExcluidos?: Set<string>): number {
  if (!inicioISO || !fimISO) return 0;
  const start = new Date(inicioISO + 'T00:00:00');
  const end = new Date(fimISO + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;
  const feriados = new Set<string>();
  for (let a = start.getFullYear(); a <= end.getFullYear(); a++) {
    feriadosNacionais(a).forEach((_, k) => feriados.add(k));
  }
  let n = 0;
  const d = new Date(start);
  while (d <= end) {
    const wd = d.getDay();
    const key = ymd(d);
    if (wd !== 0 && wd !== 6 && !feriados.has(key) && !extraExcluidos?.has(key)) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}
