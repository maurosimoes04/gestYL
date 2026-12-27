import { useMemo, useState } from 'react';
import { Plus, Calendar, Filter } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Empty } from '@/components/ui/Table';
import { LoadingBlock } from '@/components/ui/Spinner';
import { useCatalogos } from '@/hooks/useCatalogos';
import { useAuth } from '@/contexts/AuthContext';
import { fmtData, fmtEuro } from '@/lib/format';
import type { Processo } from '@/lib/types';
import { ProcessoFormModal } from '@/components/forms/ProcessoFormModal';
import { ProcessoDetailModal } from '@/components/forms/ProcessoDetailModal';
import { apiDel } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';

export function ProcessosPage() {
  const { role } = useAuth();
  const { processos, loaded, reload } = useCatalogos();
  const { toast } = useToast();
  const anoAtual = new Date().getFullYear();
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('');
  const [ano, setAno] = useState<string>(String(anoAtual));
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Processo | null>(null);
  const [detalheId, setDetalheId] = useState<number | null>(null);
  const readonly = role === 'fiscal';

  async function eliminarProcesso(p: Processo) {
    if (!confirm(`Eliminar o processo "${p.nome}"? Receitas e despesas associadas ficam, mas perdem a associação.`)) return;
    try {
      await apiDel(`/eventos/${p.id}`);
      toast('Processo eliminado', 'success');
      setDetalheId(null);
      await reload();
    } catch (e: any) { toast(e.message || 'Erro', 'error'); }
  }

  const anosDisponiveis = useMemo(() => {
    const anos = new Set<number>();
    processos.forEach(p => {
      if (p.data_inicio) anos.add(new Date(p.data_inicio).getFullYear());
      if (p.data_fim) anos.add(new Date(p.data_fim).getFullYear());
    });
    anos.add(anoAtual);
    return Array.from(anos).sort((a, b) => b - a);
  }, [processos, anoAtual]);

  const filtrados = useMemo(() => processos.filter(p => {
    if (tipo && p.tipo !== tipo) return false;
    if (estado && p.estado !== estado) return false;
    if (ano) {
      const alvo = Number(ano);
      // "Em curso" aparece sempre — é trabalho que continua vivo em qualquer ano.
      if (p.estado === 'Em curso') return true;
      const yi = p.data_inicio ? new Date(p.data_inicio).getFullYear() : null;
      const yf = p.data_fim ? new Date(p.data_fim).getFullYear() : null;
      if (yi === alvo || yf === alvo) return true;
      // Sem data e não "em curso" — mostra apenas se "Todos" (ano = '')
      if (yi === null && yf === null) return false;
      return false;
    }
    return true;
  }), [processos, tipo, estado, ano]);

  // Resumo global dos subsídios visíveis: quanto já entrou e quanto falta entrar.
  const resumoSubsidios = useMemo(() => {
    const subs = filtrados.filter(p => p.tipo === 'Subsídio' && p.valorAprovado != null);
    let aprovado = 0, recebido = 0;
    subs.forEach(p => {
      const ap = Number(p.valorAprovado) || 0;
      aprovado += ap;
      recebido += Math.min(Number(p.recebido) || 0, ap); // não conta recebido acima do aprovado
    });
    const falta = Math.max(0, aprovado - recebido);
    const pct = aprovado > 0 ? Math.round((recebido / aprovado) * 100) : 0;
    return { count: subs.length, aprovado, recebido, falta, pct };
  }, [filtrados]);

  const badgeVariant = (t: string) => t === 'Subsídio' ? 'subsidio' : t === 'Investimento' ? 'investimento' : t === 'Projeto Anual' ? 'projeto' : 'neutral';

  return (
    <>
      <PageHeader
        title="Processos"
        subtitle="Eventos, projetos anuais, investimentos e subsídios"
        actions={!readonly && <Button icon={<Plus className="w-4 h-4" />} onClick={() => { setEditing(null); setShowForm(true); }}>Novo processo</Button>}
      />

      <Card className="mb-5 p-4 flex flex-wrap gap-3 items-center">
        <Select value={ano} onChange={e => setAno(e.target.value)} className="w-44" title="Ano do processo">
          <option value="">Todos os anos</option>
          {anosDisponiveis.map(a => (
            <option key={a} value={String(a)}>{a === anoAtual ? `${a} (atual)` : a}</option>
          ))}
        </Select>
        <Select value={tipo} onChange={e => setTipo(e.target.value)} className="w-56">
          <option value="">Todos os tipos</option>
          <option>Evento</option>
          <option>Projeto Anual</option>
          <option>Investimento</option>
          <option>Subsídio</option>
        </Select>
        <Select value={estado} onChange={e => setEstado(e.target.value)} className="w-48">
          <option value="">Todos os estados</option>
          <option>Em curso</option>
          <option>Concluído</option>
          <option>Cancelado</option>
        </Select>
        <span className="ml-auto text-sm text-ink-soft">{filtrados.length} de {processos.length}</span>
      </Card>
      {ano && (
        <p className="text-xs text-ink-soft -mt-3 mb-4 px-1">
          A mostrar processos de {ano} + tudo o que está "Em curso" (continua vivo entre anos).
          <button onClick={() => setAno('')} className="ml-2 text-brand hover:underline">Ver todos os anos</button>
        </p>
      )}

      {resumoSubsidios.count > 0 && (
        <Card className="mb-5 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-ink">
              Resumo dos subsídios <span className="text-ink-soft font-normal">({resumoSubsidios.count})</span>
            </h3>
            <span className="text-xs text-ink-soft">{resumoSubsidios.pct}% recebido</span>
          </div>
          <div className="grid grid-cols-3 gap-4 mb-3">
            <div>
              <div className="text-[0.68rem] uppercase tracking-wider text-ink-muted">Aprovado</div>
              <div className="font-mono tabular text-lg font-bold text-brand">{fmtEuro(resumoSubsidios.aprovado)}</div>
            </div>
            <div>
              <div className="text-[0.68rem] uppercase tracking-wider text-ink-muted">Já entrou</div>
              <div className="font-mono tabular text-lg font-bold text-good-ink">{fmtEuro(resumoSubsidios.recebido)}</div>
            </div>
            <div>
              <div className="text-[0.68rem] uppercase tracking-wider text-ink-muted">Falta entrar</div>
              <div className="font-mono tabular text-lg font-bold text-accent-ink">{fmtEuro(resumoSubsidios.falta)}</div>
            </div>
          </div>
          <div className="h-2.5 bg-line rounded-full overflow-hidden">
            <div className="h-full bg-good transition-all duration-500 ease-spring" style={{ width: `${resumoSubsidios.pct}%` }} />
          </div>
        </Card>
      )}

      {!loaded ? <LoadingBlock /> : filtrados.length === 0 ? (
        <Card><Empty icon={<Filter className="w-10 h-10" />}>Sem processos.</Empty></Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtrados.map(p => (
            <div key={p.id} onClick={() => setDetalheId(p.id)}
                 className="bg-white border border-line rounded-lg shadow-soft p-4 cursor-pointer hover:-translate-y-0.5 hover:shadow-card hover:border-ink-muted transition-all">
              <div className="flex items-start justify-between gap-2 mb-2">
                <Badge variant={badgeVariant(p.tipo) as any}>{p.tipo}</Badge>
                <Badge variant={p.estado === 'Concluído' ? 'good' : p.estado === 'Cancelado' ? 'bad' : 'neutral'}>{p.estado}</Badge>
              </div>
              <h3 className="font-semibold text-ink text-sm leading-tight mb-1">{p.nome}</h3>
              {p.departamento && <div className="text-xs text-ink-muted">{p.departamento}</div>}
              <div className="flex items-center gap-1 text-xs text-ink-soft mt-2">
                <Calendar className="w-3 h-3" />
                <span>{fmtData(p.data_inicio) || '—'} → {fmtData(p.data_fim) || '—'}</span>
              </div>
              {p.tipo === 'Subsídio' && (
                <div className="mt-3 pt-3 border-t border-line-soft text-xs space-y-1.5">
                  {p.numeroProcesso && <div className="text-ink-soft">Processo nº <span className="font-mono text-ink">{p.numeroProcesso}</span></div>}
                  {p.valorAprovado != null ? (() => {
                    const ap = Number(p.valorAprovado) || 0;
                    const rec = Math.min(Number(p.recebido) || 0, ap);
                    const falta = Math.max(0, ap - rec);
                    const pct = ap > 0 ? Math.round((rec / ap) * 100) : 0;
                    return (
                      <>
                        <div className="flex items-center justify-between font-mono tabular">
                          <span className="font-semibold text-good-ink">{fmtEuro(rec)}</span>
                          <span className="text-ink-soft">de {fmtEuro(ap)}</span>
                        </div>
                        <div className="h-1.5 bg-line rounded-full overflow-hidden">
                          <div className="h-full bg-good" style={{ width: `${pct}%` }} />
                        </div>
                        <div className={falta > 0 ? 'text-accent-ink font-medium' : 'text-good-ink font-medium'}>
                          {falta > 0 ? `Falta entrar ${fmtEuro(falta)}` : 'Totalmente recebido ✓'}
                        </div>
                      </>
                    );
                  })() : (
                    (p.recebido ?? 0) > 0 && <div className="font-mono tabular text-good-ink">{fmtEuro(p.recebido)} recebido</div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <ProcessoFormModal processo={editing} onClose={() => setShowForm(false)}
                           onSaved={() => { setShowForm(false); reload(); }} />
      )}

      {detalheId && (
        <ProcessoDetailModal
          processoId={detalheId}
          onClose={() => setDetalheId(null)}
          onEditar={(p) => { setDetalheId(null); setEditing(p); setShowForm(true); }}
          onEliminar={eliminarProcesso}
        />
      )}
    </>
  );
}
