import { useEffect, useState } from 'react';
import { Plus, FileText, Trash2, Pencil, ExternalLink, X, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Input';
import { apiDel, apiGet, apiPost, apiPut } from '@/lib/api';
import { fmtData, fmtEuro } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { openProtected } from '@/lib/download';
import type { Processo, ReciboBolsa } from '@/lib/types';

interface Props {
  entidadeId: number;
  processos: Processo[];
  readonly?: boolean;
}

const TSU_PATRONAL = 0.2230;
const TSU_TRABALHADOR = 0.11;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Domingo de Páscoa (algoritmo de Gauss/computus) para um ano. */
function domingoPascoa(ano: number): Date {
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
 * Feriados nacionais obrigatórios de Portugal (datas fixas + móveis da Páscoa).
 * NÃO inclui feriados municipais nem o Carnaval (facultativo) — esses ajustam-se à mão.
 */
function feriadosNacionais(ano: number): Set<string> {
  const fixos: Array<[number, number]> = [
    [1, 1],   // Ano Novo
    [4, 25],  // Dia da Liberdade
    [5, 1],   // Dia do Trabalhador
    [6, 10],  // Dia de Portugal
    [8, 15],  // Assunção de Nossa Senhora
    [10, 5],  // Implantação da República
    [11, 1],  // Todos os Santos
    [12, 1],  // Restauração da Independência
    [12, 8],  // Imaculada Conceição
    [12, 25], // Natal
  ];
  const set = new Set(fixos.map(([m, d]) => `${ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`));
  const pascoa = domingoPascoa(ano);
  const sextaSanta = new Date(pascoa); sextaSanta.setDate(pascoa.getDate() - 2); // Sexta-feira Santa
  const corpoDeus = new Date(pascoa); corpoDeus.setDate(pascoa.getDate() + 60);  // Corpo de Deus
  set.add(ymd(sextaSanta));
  set.add(ymd(corpoDeus));
  return set;
}

/** Conta dias úteis (seg–sex, excluindo feriados nacionais) entre duas datas ISO (inclusive). */
function contarDiasUteis(inicioISO: string, fimISO: string): number {
  if (!inicioISO || !fimISO) return 0;
  const start = new Date(inicioISO + 'T00:00:00');
  const end = new Date(fimISO + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;
  const feriados = new Set<string>();
  for (let a = start.getFullYear(); a <= end.getFullYear(); a++) {
    feriadosNacionais(a).forEach(f => feriados.add(f));
  }
  let n = 0;
  const d = new Date(start);
  while (d <= end) {
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6 && !feriados.has(ymd(d))) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

/** 'YYYY-MM' → { inicio: 'YYYY-MM-01', fim: 'YYYY-MM-últimodia' } */
function limitesDoMes(ym: string): { inicio: string; fim: string } {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return { inicio: '', fim: '' };
  const ultimo = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return { inicio: `${ym}-01`, fim: `${ym}-${String(ultimo).padStart(2, '0')}` };
}

function rotuloMes(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return '';
  return `${MESES[m - 1]} de ${y}`;
}

export function RecibosBolsaSection({ entidadeId, processos, readonly }: Props) {
  const { toast, promise } = useToast();
  const [recibos, setRecibos] = useState<ReciboBolsa[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ReciboBolsa | null>(null);

  async function reload() {
    setLoading(true);
    try { setRecibos(await apiGet<ReciboBolsa[]>(`/recibos-bolsa?entidadeId=${entidadeId}`)); }
    finally { setLoading(false); }
  }
  useEffect(() => { reload(); }, [entidadeId]);

  async function remover(r: ReciboBolsa) {
    if (!confirm(`Eliminar recibo ${r.numeroRecibo}? A despesa associada também será eliminada.`)) return;
    try { await apiDel(`/recibos-bolsa/${r.id}`); toast('Recibo e despesa eliminados', 'success'); reload(); }
    catch (e: any) { toast(e.message || 'Erro', 'error'); }
  }

  function estadoVariant(e: string) {
    if (e === 'Pago') return 'good' as const;
    if (e === 'Emitido') return 'warn' as const;
    return 'neutral' as const;
  }

  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-semibold text-ink-soft uppercase tracking-wider flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" /> Recibos de Bolsa ({recibos.length})
        </h4>
        {!readonly && (
          <Button size="sm" variant="subtle" icon={<Plus className="w-3 h-3" />} onClick={() => { setEditing(null); setShowForm(true); }}>
            Novo recibo
          </Button>
        )}
      </div>

      {loading ? (
        <p className="text-xs text-ink-soft italic py-1">A carregar...</p>
      ) : recibos.length === 0 ? (
        <p className="text-xs text-ink-soft italic py-2">Sem recibos de bolsa.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {recibos.map(r => (
            <div key={r.id} className="bg-white border border-line rounded-md px-3 py-2 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-ink">
                  Nº {r.numeroRecibo}
                  <span className="text-ink-soft font-normal"> — {fmtData(r.periodoInicio)} a {fmtData(r.periodoFim)}</span>
                </div>
                <div className="text-xs text-ink-soft flex flex-wrap gap-3 mt-0.5">
                  <span>Bolsa: {fmtEuro(r.bolsaMensal)}</span>
                  {Number(r.descontoFaltas) > 0 && <span className="text-red-600">-{fmtEuro(r.descontoFaltas)} faltas</span>}
                  <span className="font-mono">Bruta: {fmtEuro(r.bolsaBruta)}</span>
                  <span className="font-mono text-red-600">TSU: -{fmtEuro(r.valorTSUTrabalhador)}</span>
                  {Number(r.subsidioRefeicao) > 0 && <span className="font-mono">Sub.ref.: +{fmtEuro(r.subsidioRefeicao)}</span>}
                  <span className="font-mono font-semibold text-brand">Líq.: {fmtEuro(r.totalLiquido)}</span>
                </div>
                {r.reciboProcessos && r.reciboProcessos.length > 0 && (
                  <div className="text-[0.65rem] text-ink-soft mt-0.5 flex flex-wrap gap-1">
                    {r.reciboProcessos.map(rp => (
                      <span key={rp.eventoId} className="bg-surface-alt px-1.5 py-0.5 rounded">{rp.evento?.nome} ({fmtEuro(rp.valor)})</span>
                    ))}
                  </div>
                )}
              </div>
              <Badge variant={estadoVariant(r.estado)}>{r.estado}</Badge>
              <button type="button"
                onClick={() => promise(openProtected(`/recibos-bolsa/${r.id}/pdf`), { loading: 'A gerar PDF…', success: 'PDF aberto', error: (e: any) => e?.message || 'Erro' })}
                className="p-1 text-ink-soft hover:text-brand rounded" title="Abrir PDF">
                <ExternalLink className="w-4 h-4" />
              </button>
              {!readonly && (
                <>
                  <button onClick={() => { setEditing(r); setShowForm(true); }}
                          className="p-1 text-ink-soft hover:text-brand rounded"><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => remover(r)}
                          className="p-1 text-ink-soft hover:text-bad-ink rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <ReciboBolsaFormModal
          entidadeId={entidadeId}
          processos={processos}
          recibosAnteriores={recibos}
          editing={editing}
          onClose={() => { setShowForm(false); setEditing(null); }}
          onSaved={() => { setShowForm(false); setEditing(null); reload(); }}
        />
      )}
    </div>
  );
}

interface ProcessoLink { processoId: number; valor: number; cobreTSUPatronal: boolean; valorAuto?: boolean; }

function ReciboBolsaFormModal({ entidadeId, processos, recibosAnteriores, editing, onClose, onSaved }: {
  entidadeId: number;
  processos: Processo[];
  recibosAnteriores: ReciboBolsa[];
  editing: ReciboBolsa | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const isNew = !editing;

  // Mês de referência (YYYY-MM) — comanda as datas quando não se ajusta manualmente.
  const mesInicial = editing?.periodoInicio?.slice(0, 7) || new Date().toISOString().slice(0, 7);
  const [mesRef, setMesRef] = useState(mesInicial);
  const [ajustarDatas, setAjustarDatas] = useState(false);

  const [numeroRecibo, setNumeroRecibo] = useState(editing?.numeroRecibo || '');
  const limIni = limitesDoMes(mesInicial);
  const [periodoInicio, setPeriodoInicio] = useState(editing?.periodoInicio?.slice(0, 10) || limIni.inicio);
  const [periodoFim, setPeriodoFim] = useState(editing?.periodoFim?.slice(0, 10) || limIni.fim);
  const [diasFaltas, setDiasFaltas] = useState(editing?.diasFaltas?.toString() || '0');
  const [diasUteis, setDiasUteis] = useState(editing?.diasUteis?.toString() || '');
  const [diasUteisManual, setDiasUteisManual] = useState(!isNew); // em edição respeita o valor guardado
  const [faltasManual, setFaltasManual] = useState(!isNew); // idem para as faltas
  const [diasPresentes, setDiasPresentes] = useState<number | null>(null); // dias com registo de ponto no período
  const [pontoCarregado, setPontoCarregado] = useState(false);
  const [bolsaMensal, setBolsaMensal] = useState(editing ? String(Number(editing.bolsaMensal)) : '');
  const [subRefDia, setSubRefDia] = useState(editing ? String(Number(editing.subsidioRefeicaoDia)) : '');
  const [observacoes, setObservacoes] = useState(editing?.observacoes || '');
  const [estado, setEstado] = useState<'Rascunho' | 'Emitido' | 'Pago'>(editing?.estado || 'Rascunho');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [linkedProcessos, setLinkedProcessos] = useState<ProcessoLink[]>(
    editing?.reciboProcessos?.map(rp => ({ processoId: rp.eventoId, valor: Number(rp.valor), cobreTSUPatronal: !!rp.cobreTSUPatronal, valorAuto: false })) || []
  );
  const [addProcessoId, setAddProcessoId] = useState('');

  // Defaults do contrato (bolsa + sub. refeição) + nº recibo + auto-associar o subsídio da pessoa.
  useEffect(() => {
    if (isNew) {
      apiGet<{ numero: string }>('/recibos-bolsa/next-number').then(r => setNumeroRecibo(r.numero)).catch(() => {});
      apiGet<{ bolsaMensal: number | null; subsidioRefeicaoDia: number | null }>(`/recibos-bolsa/defaults/${entidadeId}`).then(d => {
        if (d.bolsaMensal && !bolsaMensal) setBolsaMensal(String(d.bolsaMensal));
        if (d.subsidioRefeicaoDia && !subRefDia) setSubRefDia(String(d.subsidioRefeicaoDia));
        setLoaded(true);
      }).catch(() => setLoaded(true));
      // Se a pessoa tem exatamente um subsídio, associa-o automaticamente.
      if (processos.length === 1) {
        const anterior = recibosAnteriores.flatMap(r => r.reciboProcessos || []).find(rp => rp.eventoId === processos[0].id);
        setLinkedProcessos([{ processoId: processos[0].id, valor: 0, cobreTSUPatronal: anterior?.cobreTSUPatronal ?? true, valorAuto: true }]);
      }
    } else {
      setLoaded(true);
    }
  }, []);

  // Mês → datas (enquanto não se ajusta manualmente).
  useEffect(() => {
    if (!ajustarDatas) {
      const { inicio, fim } = limitesDoMes(mesRef);
      if (inicio) { setPeriodoInicio(inicio); setPeriodoFim(fim); }
    }
  }, [mesRef, ajustarDatas]);

  // Faltas automáticas do registo de ponto: conta os dias com presença no período.
  useEffect(() => {
    if (!isNew || !periodoInicio || !periodoFim) return;
    const d = new Date(periodoInicio + 'T00:00:00');
    const mes = d.getMonth() + 1;
    const ano = d.getFullYear();
    let cancel = false;
    setPontoCarregado(false);
    apiGet<any[]>(`/ponto/registos?entidadeId=${entidadeId}&mes=${mes}&ano=${ano}`)
      .then(regs => {
        if (cancel) return;
        const presentes = (regs || []).filter(r => {
          if (!r.horaEntrada) return false;
          const dd = (typeof r.data === 'string' ? r.data : new Date(r.data).toISOString()).slice(0, 10);
          return dd >= periodoInicio && dd <= periodoFim;
        }).length;
        setDiasPresentes(presentes);
        setPontoCarregado(true);
      })
      .catch(() => { if (!cancel) { setDiasPresentes(null); setPontoCarregado(true); } });
    return () => { cancel = true; };
  }, [periodoInicio, periodoFim, entidadeId, isNew]);

  const faltas = Number(diasFaltas) || 0;
  const mensal = Number(bolsaMensal) || 0;
  const subRef = Number(subRefDia) || 0;

  const diasUteisPeriodo = contarDiasUteis(periodoInicio, periodoFim);

  // Faltas sugeridas pelo ponto: dias de semana do período − dias com presença.
  // Só sugere se houver registos de ponto no período (senão assume 0 e fica ao critério do utilizador).
  const temPonto = pontoCarregado && diasPresentes !== null && diasPresentes > 0;
  const faltasSugeridas = temPonto ? Math.max(0, diasUteisPeriodo - (diasPresentes as number)) : 0;
  useEffect(() => {
    if (isNew && !faltasManual && pontoCarregado) setDiasFaltas(String(faltasSugeridas));
  }, [faltasSugeridas, faltasManual, pontoCarregado, isNew]);

  // Dias úteis automáticos (dias de semana do período − faltas), a não ser que escrito à mão.
  const diasUteisSugerido = Math.max(0, diasUteisPeriodo - faltas);
  useEffect(() => {
    if (!diasUteisManual) setDiasUteis(String(diasUteisSugerido));
  }, [diasUteisSugerido, diasUteisManual]);

  const dias = Number(diasUteis) || 0;

  // Dias corridos do período (para bolsa proporcional).
  const diasPeriodo = periodoInicio && periodoFim
    ? Math.round((new Date(periodoFim).getTime() - new Date(periodoInicio).getTime()) / 86400000) + 1
    : 30;
  const mesCheio = diasPeriodo >= 28;
  const valorDia = +(mensal / 30).toFixed(4);
  // Mês inteiro paga a bolsa cheia; só meses parciais é que proporcionalizam por dias corridos.
  const bolsaProporcional = mesCheio ? mensal : +(valorDia * diasPeriodo).toFixed(2);
  const descontoFaltas = +(valorDia * faltas).toFixed(2);
  const bolsaBruta = +(bolsaProporcional - descontoFaltas).toFixed(2);
  const valorTSUPatronal = +(bolsaBruta * TSU_PATRONAL).toFixed(2);
  const valorTSUTrabalhador = +(bolsaBruta * TSU_TRABALHADOR).toFixed(2);
  const subsidioRefeicao = +(subRef * dias).toFixed(2);
  const totalLiquido = +(bolsaBruta - valorTSUTrabalhador + subsidioRefeicao).toFixed(2);
  const custoEntidade = +(bolsaBruta + valorTSUPatronal + subsidioRefeicao).toFixed(2);

  // Mantém o valor dos processos "automáticos" sincronizado com o custo da entidade.
  useEffect(() => {
    setLinkedProcessos(prev => {
      if (!prev.some(p => p.valorAuto)) return prev;
      return prev.map(p => p.valorAuto ? { ...p, valor: custoEntidade } : p);
    });
  }, [custoEntidade]);

  function addProcesso() {
    const pid = Number(addProcessoId);
    if (!pid || linkedProcessos.some(p => p.processoId === pid)) return;
    const anterior = recibosAnteriores.flatMap(r => r.reciboProcessos || []).find(rp => rp.eventoId === pid);
    setLinkedProcessos([...linkedProcessos, { processoId: pid, valor: custoEntidade, cobreTSUPatronal: !!anterior?.cobreTSUPatronal, valorAuto: true }]);
    setAddProcessoId('');
  }

  function removeProcesso(pid: number) {
    setLinkedProcessos(linkedProcessos.filter(p => p.processoId !== pid));
  }

  function updateProcessoValor(pid: number, val: number) {
    setLinkedProcessos(linkedProcessos.map(p => p.processoId === pid ? { ...p, valor: val, valorAuto: false } : p));
  }

  function toggleCobreTSU(pid: number, v: boolean) {
    setLinkedProcessos(linkedProcessos.map(p => p.processoId === pid ? { ...p, cobreTSUPatronal: v } : p));
  }

  const availableProcessos = processos.filter(p => !linkedProcessos.some(lp => lp.processoId === p.id));

  async function submit() {
    if (!numeroRecibo || !periodoInicio || !periodoFim || !diasUteis || !bolsaMensal) {
      toast('Preenche todos os campos obrigatórios', 'error');
      return;
    }
    setSaving(true);
    try {
      const body = {
        numeroRecibo, entidadeId,
        processos: linkedProcessos.map(p => ({ processoId: p.processoId, valor: p.valor, cobreTSUPatronal: p.cobreTSUPatronal })),
        periodoInicio, periodoFim,
        diasUteis: Number(diasUteis), diasFaltas: faltas,
        bolsaMensal: mensal,
        taxaTSUPatronal: TSU_PATRONAL, taxaTSUTrabalhador: TSU_TRABALHADOR,
        subsidioRefeicaoDia: subRef,
        observacoes: observacoes || null, estado,
        dataEmissao: estado !== 'Rascunho' ? new Date().toISOString() : null,
        dataPagamento: estado === 'Pago' ? new Date().toISOString() : null,
      };
      if (isNew) {
        await apiPost('/recibos-bolsa', body);
        toast('Recibo criado (despesa gerada automaticamente)', 'success');
      } else {
        await apiPut(`/recibos-bolsa/${editing!.id}`, body);
        toast('Recibo atualizado', 'success');
      }
      onSaved();
    } catch (e: any) { toast(e.message || 'Erro', 'error'); }
    finally { setSaving(false); }
  }

  const lblMes = rotuloMes(mesRef);

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo Recibo de Bolsa' : `Editar Recibo ${editing!.numeroRecibo}`} size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} disabled={saving}>{saving ? 'A guardar…' : isNew ? 'Criar recibo' : 'Guardar'}</Button>
        </div>
      }>
      {/* 1 — Mês + estado */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Mês do recibo *</label>
          <Input type="month" value={mesRef} onChange={e => { setMesRef(e.target.value); setAjustarDatas(false); }} />
          {lblMes && !ajustarDatas && (
            <p className="text-[0.7rem] text-ink-soft mt-1">
              {fmtData(periodoInicio)} a {fmtData(periodoFim)} ·{' '}
              <button type="button" className="text-brand hover:underline" onClick={() => setAjustarDatas(true)}>
                ajustar datas (mês parcial)
              </button>
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Estado</label>
          <Select value={estado} onChange={e => setEstado(e.target.value as 'Rascunho' | 'Emitido' | 'Pago')}>
            <option value="Rascunho">Rascunho</option>
            <option value="Emitido">Emitido</option>
            <option value="Pago">Pago</option>
          </Select>
        </div>

        {ajustarDatas && (
          <>
            <div>
              <label className="block text-xs font-medium text-ink-soft mb-1">Período início *</label>
              <Input type="date" value={periodoInicio} onChange={e => setPeriodoInicio(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-soft mb-1">Período fim *</label>
              <Input type="date" value={periodoFim} onChange={e => setPeriodoFim(e.target.value)} />
            </div>
            <div className="sm:col-span-2 -mt-2">
              <button type="button" className="text-[0.7rem] text-ink-soft hover:text-brand" onClick={() => setAjustarDatas(false)}>
                ← voltar ao mês inteiro
              </button>
            </div>
          </>
        )}
      </div>

      {/* 2 — Valores (do contrato) + assiduidade */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1 flex items-center gap-1">
            Bolsa mensal (€) * {!loaded && <span className="text-ink-soft italic">a carregar…</span>}
          </label>
          <Input type="number" step="0.01" min="0" value={bolsaMensal} onChange={e => setBolsaMensal(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Sub. refeição / dia (€)</label>
          <Input type="number" step="0.01" min="0" value={subRefDia} onChange={e => setSubRefDia(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Dias de falta</label>
          <Input type="number" min="0" value={diasFaltas}
            onChange={e => { setDiasFaltas(e.target.value); setFaltasManual(true); }} />
          {isNew && (
            !faltasManual ? (
              !pontoCarregado ? (
                <p className="text-[0.7rem] text-ink-soft mt-1 italic">a ler ponto…</p>
              ) : temPonto ? (
                <p className="text-[0.7rem] text-green-700 mt-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> do ponto ({diasUteisPeriodo} dias úteis − {diasPresentes} presentes)
                </p>
              ) : (
                <p className="text-[0.7rem] text-accent-ink mt-1">sem registos de ponto — confirma as faltas</p>
              )
            ) : pontoCarregado ? (
              <button type="button" className="text-[0.7rem] text-brand hover:underline mt-1"
                onClick={() => setFaltasManual(false)}>
                repor do ponto ({faltasSugeridas})
              </button>
            ) : null
          )}
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Dias úteis trabalhados *</label>
          <div className="relative">
            <Input type="number" min="0" value={diasUteis}
              onChange={e => { setDiasUteis(e.target.value); setDiasUteisManual(true); }} />
          </div>
          {!diasUteisManual ? (
            <p className="text-[0.7rem] text-green-700 mt-1 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> automático ({diasUteisPeriodo} dias úteis{faltas > 0 ? ` − ${faltas} falta${faltas > 1 ? 's' : ''}` : ''})
            </p>
          ) : (
            <button type="button" className="text-[0.7rem] text-brand hover:underline mt-1"
              onClick={() => setDiasUteisManual(false)}>
              repor automático ({diasUteisSugerido})
            </button>
          )}
        </div>
      </div>

      {/* 3 — Nº recibo + observações (secundário) */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Nº Recibo *</label>
          <Input value={numeroRecibo} onChange={e => setNumeroRecibo(e.target.value)} placeholder="1/2026" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-ink-soft mb-1">Observações</label>
          <Input value={observacoes} onChange={e => setObservacoes(e.target.value)} placeholder="(opcional)" />
        </div>
      </div>

      {/* 4 — Processos / Apoios */}
      <div className="mt-4">
        <label className="block text-xs font-semibold text-ink-soft uppercase tracking-wider mb-2">Processo / Apoio que financia</label>
        {linkedProcessos.length > 0 && (
          <div className="flex flex-col gap-1.5 mb-2">
            {linkedProcessos.map(lp => {
              const proc = processos.find(p => p.id === lp.processoId);
              return (
                <div key={lp.processoId} className="flex items-center gap-2 bg-surface-alt rounded px-2 py-1.5">
                  <span className="text-sm text-ink flex-1 truncate">{proc?.nome || `#${lp.processoId}`}</span>
                  <label className="flex items-center gap-1 text-xs text-ink-soft whitespace-nowrap cursor-pointer" title="Este apoio financia a TSU patronal">
                    <input type="checkbox" checked={lp.cobreTSUPatronal} onChange={e => toggleCobreTSU(lp.processoId, e.target.checked)} />
                    cobre TSU patronal
                  </label>
                  <Input type="number" step="0.01" min="0" className="w-28 text-right text-sm"
                    value={lp.valor} onChange={e => updateProcessoValor(lp.processoId, Number(e.target.value))} />
                  <span className="text-xs text-ink-soft">€</span>
                  <button onClick={() => removeProcesso(lp.processoId)} className="p-0.5 text-ink-soft hover:text-bad-ink rounded">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {linkedProcessos.length === 0 && (
          <p className="text-[0.7rem] text-ink-soft mb-1.5 italic">
            Sem apoio associado — a despesa fica sem processo. Associa abaixo se esta bolsa é paga por um subsídio.
          </p>
        )}
        {availableProcessos.length > 0 && (
          <div className="flex items-center gap-2">
            <Select value={addProcessoId} onChange={e => setAddProcessoId(e.target.value)} className="flex-1">
              <option value="">— Adicionar processo —</option>
              {availableProcessos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Select>
            <Button size="sm" variant="subtle" onClick={addProcesso} disabled={!addProcessoId}>Adicionar</Button>
          </div>
        )}
      </div>

      {/* Resumo de cálculos */}
      {mensal > 0 && (
        <div className="mt-5 bg-surface-page border border-line rounded-lg p-4">
          <h5 className="text-xs font-semibold text-ink-soft uppercase tracking-wider mb-3">Cálculo automático</h5>
          <div className="grid grid-cols-2 gap-y-2 gap-x-8 text-sm">
            <span className="text-ink-soft">Bolsa mensal (contrato)</span>
            <span className="text-right font-mono">{fmtEuro(mensal)}</span>

            {!mesCheio && (
              <>
                <span className="text-ink-soft">Proporcional {diasPeriodo} dias ({fmtEuro(valorDia)}/dia × {diasPeriodo}d)</span>
                <span className="text-right font-mono">{fmtEuro(bolsaProporcional)}</span>
              </>
            )}

            {faltas > 0 && (
              <>
                <span className="text-ink-soft">Desconto faltas ({faltas}d × {fmtEuro(valorDia)}/dia)</span>
                <span className="text-right font-mono text-red-600">- {fmtEuro(descontoFaltas)}</span>
              </>
            )}

            <span className="text-ink-soft font-semibold">Bolsa bruta</span>
            <span className="text-right font-mono font-semibold">{fmtEuro(bolsaBruta)}</span>

            <span className="text-ink-soft">TSU trabalhador ({(TSU_TRABALHADOR * 100).toFixed(0)}% retida)</span>
            <span className="text-right font-mono text-red-600">- {fmtEuro(valorTSUTrabalhador)}</span>

            {subsidioRefeicao > 0 && (
              <>
                <span className="text-ink-soft">Sub. refeição ({fmtEuro(subRef)} × {dias} dias) <span className="text-[0.65rem] text-green-700">isento</span></span>
                <span className="text-right font-mono text-green-700">+ {fmtEuro(subsidioRefeicao)}</span>
              </>
            )}

            <div className="col-span-2 border-t border-line my-1" />

            <span className="text-ink font-bold text-base">Líquido a receber</span>
            <span className="text-right font-mono font-bold text-base text-brand">{fmtEuro(totalLiquido)}</span>

            <div className="col-span-2 border-t border-line-soft my-1" />

            <span className="text-ink-soft text-xs">TSU patronal ({(TSU_PATRONAL * 100).toFixed(2)}%)</span>
            <span className="text-right font-mono text-xs text-ink-soft">{fmtEuro(valorTSUPatronal)}</span>

            <span className="text-ink-soft text-xs font-semibold">Custo total entidade (= despesa)</span>
            <span className="text-right font-mono text-xs font-semibold text-ink">{fmtEuro(custoEntidade)}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
