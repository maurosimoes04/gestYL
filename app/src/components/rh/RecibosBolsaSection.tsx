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
import { contarAssiduidade, contarDiasUteis, ymd } from '@/lib/feriados';
import type { Processo, ReciboBolsa } from '@/lib/types';

interface Props {
  entidadeId: number;
  processos: Processo[];
  readonly?: boolean;
}

const TSU_PATRONAL = 0.2230;
const TSU_TRABALHADOR = 0.11;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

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
                    {(() => {
                      const base = (Number(r.bolsaBruta) || 0) + (Number(r.subsidioRefeicao) || 0);
                      const tsu = Number(r.valorTSUPatronal) || 0;
                      const nCob = r.reciboProcessos!.filter(x => x.cobreTSUPatronal).length;
                      return r.reciboProcessos!.map(rp => {
                        const sh = rp.cobreTSUPatronal && nCob > 0 ? tsu / nCob : 0;
                        const pct = base > 0 ? Math.round((Number(rp.valor) - sh) / base * 100) : null;
                        return (
                          <span key={rp.eventoId} className="bg-surface-alt px-1.5 py-0.5 rounded">
                            {rp.evento?.nome} ({pct !== null ? `${pct}% · ` : ''}{fmtEuro(rp.valor)})
                          </span>
                        );
                      });
                    })()}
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

interface ProcessoLink { processoId: number; pct: number; cobreTSUPatronal: boolean; }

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
  const [presentesSet, setPresentesSet] = useState<Set<string>>(new Set()); // dias com entrada no período
  const [justificadasSet, setJustificadasSet] = useState<Set<string>>(new Set()); // faltas justificadas
  const [pontoCarregado, setPontoCarregado] = useState(false);
  const [encerramentos, setEncerramentos] = useState<Set<string>>(new Set()); // dias de sede fechada no período
  const [bolsaMensal, setBolsaMensal] = useState(editing ? String(Number(editing.bolsaMensal)) : '');
  const [subRefDia, setSubRefDia] = useState(editing ? String(Number(editing.subsidioRefeicaoDia)) : '');
  const [observacoes, setObservacoes] = useState(editing?.observacoes || '');
  const [estado, setEstado] = useState<'Rascunho' | 'Emitido' | 'Pago'>(editing?.estado || 'Rascunho');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [linkedProcessos, setLinkedProcessos] = useState<ProcessoLink[]>(() => {
    // A % é sobre a bolsa sem TSU patronal (bolsa bruta + subsídio de refeição).
    // A TSU patronal foi injetada no euro dos apoios que a cobrem, por isso retira-se para reconverter.
    const rows = editing?.reciboProcessos || [];
    const base = (Number(editing?.bolsaBruta) || 0) + (Number(editing?.subsidioRefeicao) || 0);
    const tsu = Number(editing?.valorTSUPatronal) || 0;
    const nCobrem = rows.filter(rp => rp.cobreTSUPatronal).length;
    return rows.map(rp => {
      const shareTSU = rp.cobreTSUPatronal && nCobrem > 0 ? tsu / nCobrem : 0;
      return {
        processoId: rp.eventoId,
        pct: base > 0 ? +(((Number(rp.valor) - shareTSU) / base) * 100).toFixed(2) : 100,
        cobreTSUPatronal: !!rp.cobreTSUPatronal,
      };
    });
  });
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
        setLinkedProcessos([{ processoId: processos[0].id, pct: 100, cobreTSUPatronal: anterior?.cobreTSUPatronal ?? true }]);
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
        const set = new Set<string>();
        const just = new Set<string>();
        for (const r of regs || []) {
          const dd = (typeof r.data === 'string' ? r.data : new Date(r.data).toISOString()).slice(0, 10);
          if (dd < periodoInicio || dd > periodoFim) continue;
          if (r.horaEntrada) set.add(dd);
          else if (r.faltaJustificada) just.add(dd);
        }
        setPresentesSet(set);
        setJustificadasSet(just);
        setPontoCarregado(true);
      })
      .catch(() => { if (!cancel) { setPresentesSet(new Set()); setJustificadasSet(new Set()); setPontoCarregado(true); } });
    return () => { cancel = true; };
  }, [periodoInicio, periodoFim, entidadeId, isNew]);

  // Dias de sede fechada no período (pagos, mas sem subsídio de refeição — como feriados).
  useEffect(() => {
    if (!periodoInicio || !periodoFim) return;
    let cancel = false;
    apiGet<Array<{ data: string }>>(`/encerramentos?inicio=${periodoInicio}&fim=${periodoFim}`)
      .then(list => { if (!cancel) setEncerramentos(new Set((list || []).map(e => String(e.data).slice(0, 10)))); })
      .catch(() => { if (!cancel) setEncerramentos(new Set()); });
    return () => { cancel = true; };
  }, [periodoInicio, periodoFim]);

  const faltas = Number(diasFaltas) || 0;
  const mensal = Number(bolsaMensal) || 0;
  const subRef = Number(subRefDia) || 0;

  const diasUteisPeriodo = contarDiasUteis(periodoInicio, periodoFim, encerramentos);
  const encerramentosUteis = contarDiasUteis(periodoInicio, periodoFim) - diasUteisPeriodo;

  // Contagem com a MESMA lógica do calendário (ignora dias futuros, feriados e sede fechada).
  const hojeISO = ymd(new Date());
  const assid = contarAssiduidade(periodoInicio, periodoFim, presentesSet, encerramentos, justificadasSet, hojeISO);
  const temPonto = pontoCarregado && (presentesSet.size > 0 || justificadasSet.size > 0);
  // Faltas justificadas: recebem a bolsa, só perdem a alimentação (não entram no desconto).
  const faltasJustificadas = assid.faltasJustificadas;

  // Faltas (injustificadas) sugeridas = faltas do calendário. Só sugere se houver ponto no período.
  const faltasSugeridas = temPonto ? assid.faltas : 0;
  useEffect(() => {
    if (isNew && !faltasManual && pontoCarregado) setDiasFaltas(String(faltasSugeridas));
  }, [faltasSugeridas, faltasManual, pontoCarregado, isNew]);

  // Dias úteis trabalhados (subsídio de refeição) = dias presentes do calendário;
  // sem ponto, cai para dias úteis do período − faltas (editável).
  const diasUteisSugerido = temPonto ? assid.presentes : Math.max(0, diasUteisPeriodo - faltas);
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

  // A percentagem é sobre a bolsa SEM TSU patronal (bolsa bruta + subsídio de refeição).
  const baseProcessos = +(bolsaBruta + subsidioRefeicao).toFixed(2);
  // A TSU patronal fica por fora: reparte-se por igual pelos apoios que a cobrem (tipicamente um só a 100%).
  const nCobrem = linkedProcessos.filter(p => p.cobreTSUPatronal).length;
  const shareTSU = (p: ProcessoLink) => p.cobreTSUPatronal && nCobrem > 0 ? +(valorTSUPatronal / nCobrem).toFixed(2) : 0;
  const valorDoProcesso = (p: ProcessoLink) => +((p.pct / 100) * baseProcessos + shareTSU(p)).toFixed(2);

  function addProcesso() {
    const pid = Number(addProcessoId);
    if (!pid || linkedProcessos.some(p => p.processoId === pid)) return;
    const anterior = recibosAnteriores.flatMap(r => r.reciboProcessos || []).find(rp => rp.eventoId === pid);
    // 1º apoio assume 100%; os seguintes entram a 0% para o utilizador repartir.
    const pct = linkedProcessos.length === 0 ? 100 : 0;
    setLinkedProcessos([...linkedProcessos, { processoId: pid, pct, cobreTSUPatronal: !!anterior?.cobreTSUPatronal }]);
    setAddProcessoId('');
  }

  function removeProcesso(pid: number) {
    setLinkedProcessos(linkedProcessos.filter(p => p.processoId !== pid));
  }

  function updateProcessoPct(pid: number, pct: number) {
    setLinkedProcessos(linkedProcessos.map(p => p.processoId === pid ? { ...p, pct } : p));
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
        processos: linkedProcessos.map(p => ({ processoId: p.processoId, valor: valorDoProcesso(p), cobreTSUPatronal: p.cobreTSUPatronal })),
        periodoInicio, periodoFim,
        diasUteis: Number(diasUteis), diasFaltas: faltas, diasFaltasJustificadas: faltasJustificadas,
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
          <label className="block text-xs font-medium text-ink-soft mb-1">Faltas injustificadas</label>
          <Input type="number" min="0" value={diasFaltas}
            onChange={e => { setDiasFaltas(e.target.value); setFaltasManual(true); }} />
          {isNew && (
            !faltasManual ? (
              !pontoCarregado ? (
                <p className="text-[0.7rem] text-ink-soft mt-1 italic">a ler ponto…</p>
              ) : temPonto ? (
                <p className="text-[0.7rem] text-green-700 mt-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> do calendário ({assid.presentes} presente(s), {assid.faltas} falta(s))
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
          {faltasJustificadas > 0 && (
            <p className="text-[0.7rem] text-ink-soft mt-1">
              + {faltasJustificadas} justificada(s): recebe bolsa, sem subsídio de refeição
            </p>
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
          {encerramentosUteis > 0 && (
            <p className="text-[0.7rem] text-info-ink mt-1">
              exclui {encerramentosUteis} dia(s) de sede fechada (sem subsídio de refeição)
            </p>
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
                  <Input type="number" step="1" min="0" max="100" className="w-16 text-right text-sm"
                    value={lp.pct} onChange={e => updateProcessoPct(lp.processoId, Number(e.target.value))} />
                  <span className="text-xs text-ink-soft">%</span>
                  <span className="text-xs text-ink-soft font-mono w-20 text-right" title={shareTSU(lp) > 0 ? `inclui ${fmtEuro(shareTSU(lp))} de TSU patronal` : undefined}>
                    {fmtEuro(valorDoProcesso(lp))}{shareTSU(lp) > 0 ? '*' : ''}
                  </span>
                  <button onClick={() => removeProcesso(lp.processoId)} className="p-0.5 text-ink-soft hover:text-bad-ink rounded">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
            {(() => {
              const somaPct = linkedProcessos.reduce((s, p) => s + (Number(p.pct) || 0), 0);
              const okTotal = Math.abs(somaPct - 100) < 0.01;
              const tsuSemCobertura = valorTSUPatronal > 0 && nCobrem === 0;
              return (
                <div className="flex flex-col gap-0.5 px-2 text-xs">
                  {linkedProcessos.length > 1 && (
                    <div className={`flex items-center justify-end gap-2 ${okTotal ? 'text-ink-soft' : 'text-bad-ink'}`}>
                      <span>Total: {somaPct.toFixed(0)}% da bolsa</span>
                      <span className="font-mono">{fmtEuro(linkedProcessos.reduce((s, p) => s + valorDoProcesso(p), 0))}</span>
                      {!okTotal && <span>(não soma 100%)</span>}
                    </div>
                  )}
                  {tsuSemCobertura && (
                    <div className="text-bad-ink text-right">Nenhum apoio cobre a TSU patronal ({fmtEuro(valorTSUPatronal)}) — marca o visto num deles.</div>
                  )}
                  {shareTSU(linkedProcessos.find(p => p.cobreTSUPatronal) || { pct: 0, cobreTSUPatronal: false, processoId: 0 }) > 0 && (
                    <div className="text-ink-soft text-right">* inclui a TSU patronal ({fmtEuro(valorTSUPatronal)}).</div>
                  )}
                </div>
              );
            })()}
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
