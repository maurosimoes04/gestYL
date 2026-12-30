import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Trash2, Building2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { apiDel, apiGet, apiPost } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { estadoDoDia, feriadosNacionais, nomeFeriado, ymd } from '@/lib/feriados';

interface Registo {
  id: number;
  data: string;
  horaEntrada: string | null;
  horaSaida: string | null;
  observacoes: string | null;
  entradaLat?: number | null;
  entradaLng?: number | null;
  saidaLat?: number | null;
  saidaLng?: number | null;
  manual?: boolean;
  faltaJustificada?: boolean;
}

interface Encerramento { id: number; data: string; descricao: string | null; }

const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function hhmm(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}
function minutosDe(r: Registo): number {
  if (!r.horaEntrada || !r.horaSaida) return 0;
  return Math.max(0, Math.round((new Date(r.horaSaida).getTime() - new Date(r.horaEntrada).getTime()) / 60000));
}
function fmtHoras(min: number): string {
  if (min <= 0) return '';
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

type EstadoDia = 'completo' | 'incompleto' | 'falta' | 'falta_justificada' | 'feriado' | 'fechada' | 'fds' | 'futuro' | 'vazio';

export function AssiduidadeCalendario({ entidadeId, readonly }: { entidadeId: number; readonly?: boolean }) {
  const { toast } = useToast();
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth() + 1); // 1-12
  const [registos, setRegistos] = useState<Registo[]>([]);
  const [encerramentos, setEncerramentos] = useState<Encerramento[]>([]);
  const [loading, setLoading] = useState(true);
  const [editDia, setEditDia] = useState<{ iso: string; registo: Registo | null; encerramento: Encerramento | null } | null>(null);

  async function reload() {
    setLoading(true);
    try {
      const [regs, enc] = await Promise.all([
        apiGet<Registo[]>(`/ponto/registos?entidadeId=${entidadeId}&mes=${mes}&ano=${ano}`),
        apiGet<Encerramento[]>(`/encerramentos?mes=${mes}&ano=${ano}`).catch(() => []),
      ]);
      setRegistos(regs);
      setEncerramentos(enc);
    } catch { setRegistos([]); setEncerramentos([]); }
    finally { setLoading(false); }
  }
  useEffect(() => { reload(); }, [entidadeId, mes, ano]);

  const hojeIso = ymd(hoje);
  const feriados = useMemo(() => feriadosNacionais(ano), [ano]);
  const porDia = useMemo(() => {
    const m = new Map<string, Registo>();
    for (const r of registos) m.set(String(r.data).slice(0, 10), r);
    return m;
  }, [registos]);
  const fechadasPorDia = useMemo(() => {
    const m = new Map<string, Encerramento>();
    for (const e of encerramentos) m.set(String(e.data).slice(0, 10), e);
    return m;
  }, [encerramentos]);

  const diasNoMes = new Date(ano, mes, 0).getDate();
  const primeiroDiaSemana = (new Date(ano, mes - 1, 1).getDay() + 6) % 7; // 0 = segunda

  const celulas = useMemo(() => {
    const arr: Array<{ iso: string; dia: number; estado: EstadoDia; registo: Registo | null; encerramento: Encerramento | null } | null> = [];
    for (let i = 0; i < primeiroDiaSemana; i++) arr.push(null);
    for (let dia = 1; dia <= diasNoMes; dia++) {
      const iso = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
      const dow = new Date(ano, mes - 1, dia).getDay(); // 0=dom
      const reg = porDia.get(iso) || null;
      const fechada = fechadasPorDia.get(iso) || null;
      const estado: EstadoDia = estadoDoDia({
        iso, dow, temEntrada: !!reg?.horaEntrada, temSaida: !!reg?.horaSaida,
        feriado: feriados.has(iso), fechada: !!fechada, faltaJustificada: !!reg?.faltaJustificada, hojeISO: hojeIso,
      });
      arr.push({ iso, dia, estado, registo: reg, encerramento: fechada });
    }
    return arr;
  }, [primeiroDiaSemana, diasNoMes, ano, mes, porDia, fechadasPorDia, feriados, hojeIso]);

  const resumo = useMemo(() => {
    let presentes = 0, faltas = 0, faltasJust = 0, feriadosUteis = 0, fechadas = 0, totalMin = 0;
    for (const c of celulas) {
      if (!c) continue;
      if (c.estado === 'completo' || c.estado === 'incompleto') { presentes++; totalMin += c.registo ? minutosDe(c.registo) : 0; }
      else if (c.estado === 'falta') faltas++;
      else if (c.estado === 'falta_justificada') faltasJust++;
      else if (c.estado === 'feriado') feriadosUteis++;
      else if (c.estado === 'fechada') fechadas++;
    }
    return { presentes, faltas, faltasJust, feriadosUteis, fechadas, totalMin };
  }, [celulas]);

  function mudarMes(delta: number) {
    let nm = mes + delta, na = ano;
    if (nm < 1) { nm = 12; na--; } else if (nm > 12) { nm = 1; na++; }
    setMes(nm); setAno(na);
  }

  const estiloEstado: Record<EstadoDia, string> = {
    completo: 'bg-good-soft text-good-ink border-good/30',
    incompleto: 'bg-accent-soft text-accent-ink border-accent/30',
    falta: 'bg-bad-soft text-bad-ink border-bad/30',
    falta_justificada: 'bg-white text-bad-ink border-bad/40 border-dashed',
    feriado: 'bg-brand-soft text-brand border-brand/20',
    fechada: 'bg-info-soft text-info-ink border-info/30',
    fds: 'bg-surface-alt text-ink-muted border-transparent',
    futuro: 'bg-white text-ink-muted border-line',
    vazio: '',
  };

  return (
    <div className="mb-3">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-semibold text-ink-soft uppercase tracking-wider flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> Assiduidade
        </h4>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => mudarMes(-1)}
            className="p-1 text-ink-soft hover:text-brand hover:bg-brand-soft rounded-lg transition-all active:scale-90" title="Mês anterior">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold text-ink min-w-[8.5rem] text-center">{MESES[mes - 1]} {ano}</span>
          <button type="button" onClick={() => mudarMes(1)}
            className="p-1 text-ink-soft hover:text-brand hover:bg-brand-soft rounded-lg transition-all active:scale-90" title="Mês seguinte">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-ink-soft italic py-2">A carregar…</p>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1">
            {DIAS_SEMANA.map(d => (
              <div key={d} className="text-center text-[0.65rem] font-semibold text-ink-muted uppercase tracking-wider pb-0.5">{d}</div>
            ))}
            {celulas.map((c, i) => {
              if (!c) return <div key={`e${i}`} />;
              const feriadoNome = c.estado === 'feriado' ? (nomeFeriado(c.iso) || 'Feriado') : null;
              const mins = c.registo ? minutosDe(c.registo) : 0;
              const temLoc = !!(c.registo?.entradaLat || c.registo?.saidaLat);
              const clicavel = !readonly && c.estado !== 'fds';
              return (
                <button key={c.iso} type="button" disabled={!clicavel}
                  onClick={() => clicavel && setEditDia({ iso: c.iso, registo: c.registo, encerramento: c.encerramento })}
                  title={feriadoNome || c.encerramento?.descricao || (c.registo?.observacoes || undefined) || (clicavel ? 'Marcar / editar' : undefined)}
                  className={`relative aspect-square rounded-lg border p-1 flex flex-col items-center justify-center text-center overflow-hidden transition-all
                    ${estiloEstado[c.estado]} ${clicavel ? 'hover:brightness-95 hover:shadow-sm cursor-pointer active:scale-95' : 'cursor-default'}`}>
                  <span className="text-xs font-semibold leading-none">{c.dia}</span>
                  {c.estado === 'completo' && <span className="font-mono text-[0.6rem] leading-tight mt-0.5">{fmtHoras(mins)}</span>}
                  {c.estado === 'incompleto' && <span className="text-[0.55rem] leading-tight mt-0.5">entrada</span>}
                  {c.estado === 'falta' && <span className="text-[0.55rem] leading-tight mt-0.5">falta</span>}
                  {c.estado === 'falta_justificada' && <span className="text-[0.5rem] leading-tight mt-0.5">falta justif.</span>}
                  {c.estado === 'fechada' && <span className="text-[0.5rem] leading-tight mt-0.5">sede fechada</span>}
                  {feriadoNome && <span className="text-[0.5rem] leading-tight mt-0.5 line-clamp-2">{feriadoNome}</span>}
                  <span className="absolute top-0.5 right-0.5 flex gap-0.5">
                    {c.registo?.manual && <Pencil className="w-2.5 h-2.5 opacity-60" />}
                    {temLoc && <MapPin className="w-2.5 h-2.5 opacity-70" />}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Legenda */}
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[0.65rem] text-ink-soft">
            <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-good-soft border border-good/30 inline-block" /> presente</span>
            <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-accent-soft border border-accent/30 inline-block" /> sem saída</span>
            <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-bad-soft border border-bad/30 inline-block" /> falta</span>
            <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-white border border-dashed border-bad/40 inline-block" /> falta justificada</span>
            <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-brand-soft border border-brand/20 inline-block" /> feriado</span>
            <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-info-soft border border-info/30 inline-block" /> sede fechada</span>
            <span className="flex items-center gap-1"><MapPin className="w-2.5 h-2.5" /> com localização</span>
            <span className="flex items-center gap-1"><Pencil className="w-2.5 h-2.5" /> manual</span>
          </div>

          {/* Resumo */}
          <div className="flex flex-wrap gap-4 text-xs font-semibold border-t border-line-soft pt-2 mt-2">
            <span className="text-good-ink">{resumo.presentes} presente(s)</span>
            {resumo.faltas > 0 && <span className="text-bad-ink">{resumo.faltas} falta(s)</span>}
            {resumo.faltasJust > 0 && <span className="text-bad-ink/70">{resumo.faltasJust} justificada(s)</span>}
            {resumo.feriadosUteis > 0 && <span className="text-brand">{resumo.feriadosUteis} feriado(s)</span>}
            {resumo.fechadas > 0 && <span className="text-info-ink">{resumo.fechadas} sede fechada</span>}
            <span className="text-ink font-mono ml-auto">{fmtHoras(resumo.totalMin) || '0h00'}</span>
          </div>
        </>
      )}

      {editDia && (
        <EditarDiaModal
          entidadeId={entidadeId}
          iso={editDia.iso}
          registo={editDia.registo}
          encerramento={editDia.encerramento}
          onClose={() => setEditDia(null)}
          onSaved={() => { setEditDia(null); reload(); }}
          onError={(m) => toast(m, 'error')}
        />
      )}
    </div>
  );
}

function mapsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

function EditarDiaModal({ entidadeId, iso, registo, encerramento, onClose, onSaved, onError }: {
  entidadeId: number;
  iso: string;
  registo: Registo | null;
  encerramento: Encerramento | null;
  onClose: () => void;
  onSaved: () => void;
  onError: (m: string) => void;
}) {
  const [entrada, setEntrada] = useState(registo?.horaEntrada ? hhmm(registo.horaEntrada) : '09:00');
  const [saida, setSaida] = useState(registo?.horaSaida ? hhmm(registo.horaSaida) : '17:00');
  const [obs, setObs] = useState(registo?.observacoes || '');
  const [saving, setSaving] = useState(false);

  const dataLabel = new Date(iso + 'T00:00:00').toLocaleDateString('pt-PT', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

  function isoDe(hm: string): string | null {
    if (!hm) return null;
    return new Date(`${iso}T${hm}:00`).toISOString();
  }

  async function guardar() {
    setSaving(true);
    try {
      await apiPost('/ponto/registos', {
        entidadeId, data: iso,
        horaEntrada: isoDe(entrada),
        horaSaida: isoDe(saida),
        observacoes: obs || null,
      });
      onSaved();
    } catch (e: any) { onError(e.message || 'Erro ao guardar'); }
    finally { setSaving(false); }
  }

  async function remover() {
    if (!registo) return;
    if (!confirm('Remover o registo deste dia?')) return;
    setSaving(true);
    try { await apiDel(`/ponto/registos/${registo.id}`); onSaved(); }
    catch (e: any) { onError(e.message || 'Erro ao remover'); }
    finally { setSaving(false); }
  }

  async function marcarFechada() {
    setSaving(true);
    try { await apiPost('/encerramentos', { data: iso }); onSaved(); }
    catch (e: any) { onError(e.message || 'Erro ao marcar'); }
    finally { setSaving(false); }
  }

  async function reabrir() {
    if (!encerramento) return;
    setSaving(true);
    try { await apiDel(`/encerramentos/${encerramento.id}`); onSaved(); }
    catch (e: any) { onError(e.message || 'Erro ao reabrir'); }
    finally { setSaving(false); }
  }

  async function marcarJustificada() {
    setSaving(true);
    try { await apiPost('/ponto/registos', { entidadeId, data: iso, faltaJustificada: true, observacoes: obs || null }); onSaved(); }
    catch (e: any) { onError(e.message || 'Erro ao marcar'); }
    finally { setSaving(false); }
  }

  async function limparRegisto() {
    if (!registo) return;
    setSaving(true);
    try { await apiDel(`/ponto/registos/${registo.id}`); onSaved(); }
    catch (e: any) { onError(e.message || 'Erro'); }
    finally { setSaving(false); }
  }

  const semPresenca = !registo?.horaEntrada;
  const ehJustificada = semPresenca && !!registo?.faltaJustificada;

  // Dia de sede fechada: vista dedicada (pago, sem subsídio de refeição; aplica-se a todos).
  if (encerramento) {
    return (
      <Modal open onClose={onClose} size="sm" title={<span className="capitalize">{dataLabel}</span>}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Fechar</Button>
            <Button onClick={reabrir} disabled={saving} className="text-bad-ink">{saving ? '…' : 'Reabrir (remover)'}</Button>
          </div>
        }>
        <div className="flex items-start gap-2 rounded-xl bg-info-soft text-info-ink px-3 py-2 text-sm">
          <Building2 className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Sede fechada neste dia</p>
            <p className="text-xs mt-0.5">Conta como dia pago (não é falta), mas sem subsídio de refeição. Aplica-se a todas as pessoas.</p>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} size="sm" title={<span className="capitalize">{dataLabel}</span>}
      footer={
        <div className="flex justify-between items-center gap-2 w-full">
          {registo ? (
            <Button variant="ghost" onClick={remover} disabled={saving} icon={<Trash2 className="w-4 h-4" />} className="text-bad-ink">Remover</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button onClick={guardar} disabled={saving}>{saving ? 'A guardar…' : 'Guardar'}</Button>
          </div>
        </div>
      }>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Hora de entrada</label>
          <Input type="time" value={entrada} onChange={e => setEntrada(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1">Hora de saída</label>
          <Input type="time" value={saida} onChange={e => setSaida(e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-ink-soft mb-1">Observações</label>
          <Input value={obs} onChange={e => setObs(e.target.value)} placeholder="ex.: esqueceu-se de picar" />
        </div>
      </div>

      {semPresenca && (
        <div className="mt-4 pt-3 border-t border-line-soft space-y-2">
          {ehJustificada ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-bad-ink">Falta justificada — recebe a bolsa, sem subsídio de refeição.</span>
              <button type="button" onClick={limparRegisto} disabled={saving}
                className="text-[0.7rem] text-brand hover:underline disabled:opacity-50 shrink-0">
                tornar injustificada
              </button>
            </div>
          ) : (
            <div>
              <button type="button" onClick={marcarJustificada} disabled={saving}
                className="flex items-center gap-1.5 text-xs text-bad-ink hover:underline disabled:opacity-50">
                Marcar falta como justificada
              </button>
              <p className="text-[0.7rem] text-ink-soft mt-1">Recebe a bolsa do dia; só não recebe o subsídio de refeição.</p>
            </div>
          )}
          <button type="button" onClick={marcarFechada} disabled={saving}
            className="flex items-center gap-1.5 text-xs text-info-ink hover:underline disabled:opacity-50">
            <Building2 className="w-3.5 h-3.5" /> Marcar como sede fechada (aplica-se a todos)
          </button>
        </div>
      )}

      {registo && (registo.entradaLat || registo.saidaLat) && (
        <div className="mt-4 text-xs text-ink-soft space-y-1">
          <div className="font-semibold text-ink-muted uppercase tracking-wider text-[0.65rem]">Localização registada</div>
          {registo.entradaLat != null && registo.entradaLng != null && (
            <div className="flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Entrada:{' '}
              <a className="text-brand hover:underline" href={mapsUrl(registo.entradaLat, registo.entradaLng)} target="_blank" rel="noreferrer">ver no mapa</a>
            </div>
          )}
          {registo.saidaLat != null && registo.saidaLng != null && (
            <div className="flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Saída:{' '}
              <a className="text-brand hover:underline" href={mapsUrl(registo.saidaLat, registo.saidaLng)} target="_blank" rel="noreferrer">ver no mapa</a>
            </div>
          )}
        </div>
      )}

      {registo?.manual && <p className="mt-3 text-[0.7rem] text-accent-ink">Registo introduzido manualmente.</p>}
    </Modal>
  );
}
