import { useEffect, useMemo, useState } from 'react';
import { Plus, Paperclip, Pencil, Trash2, Search, Filter, Eye } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Table, THead, TBody, TH, TR, TD, Empty } from '@/components/ui/Table';
import { Badge, SncBadge, estadoVariant } from '@/components/ui/Badge';
import { LoadingBlock } from '@/components/ui/Spinner';
import { apiDel, apiGet } from '@/lib/api';
import { openProtected } from '@/lib/download';
import { fmtData, fmtEuro } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { useAuth } from '@/contexts/AuthContext';
import { useCatalogos } from '@/hooks/useCatalogos';
import type { Receita } from '@/lib/types';
import { ReceitaFormModal } from '@/components/forms/ReceitaFormModal';
import { ReceitaDetailModal } from '@/components/forms/ReceitaDetailModal';
import { NovoComRascunhos } from '@/components/ui/NovoComRascunhos';

// Só financiamentos (cofinanciamentos, subsídios, patrocínios, doações, SNC 75x/59/258)
// se mostram pela entidade. Bilhetes, vendas e serviços são receitas próprias.
function ehFinanciamento(r: Receita): boolean {
  const c = (r.categoria || '').toLowerCase();
  if (/cofinanc|subs[ií]d|patroc[ií]n|doa[çc]|donativ/.test(c)) return true;
  const cod = r.contaSnc?.codigo || '';
  return cod.startsWith('75') || cod.startsWith('59') || cod === '258';
}

export function ReceitasPage() {
  const { toast, promise } = useToast();
  const { role } = useAuth();
  const { contas } = useCatalogos();
  const [items, setItems] = useState<Receita[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [sncId, setSncId] = useState<string>('');
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Receita | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Receita | null>(null);
  const readonly = role === 'fiscal';

  const contasReceita = useMemo(() => contas.filter(c => c.tipo === 'proveito' || c.tipo === 'passivo' || c.tipo === 'capital'), [contas]);

  async function reload() {
    setLoading(true);
    try { setItems(await apiGet<Receita[]>('/receitas')); }
    finally { setLoading(false); }
  }
  useEffect(() => { reload(); }, []);

  const filtradas = useMemo(() => {
    const query = q.trim().toLowerCase();
    return items.filter(r => {
      if (ano) {
        const y = new Date(r.data).getFullYear();
        if (y !== ano) return false;
      }
      if (estado && r.estado !== estado) return false;
      if (sncId === '__none__') { if (r.contaSncId) return false; }
      else if (sncId && r.contaSncId !== Number(sncId)) return false;
      if (query) {
        const hay = `${r.titulo} ${r.financiador || ''} ${r.entidade?.nome || ''} ${r.entidade?.nif || ''} ${r.contaSnc?.codigo || ''} ${r.contaSnc?.nome || ''} ${r.categoria || ''} ${r.estado || ''} ${r.observacoes || ''} ${r.receitaEventos?.map(re => re.evento?.nome).join(' ') || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [items, q, estado, sncId, ano]);

  const total = useMemo(() => filtradas.reduce((s, r) => s + Number(r.valor), 0), [filtradas]);
  const recebido = useMemo(() => filtradas.filter(r => r.estado === 'Recebido').reduce((s, r) => s + Number(r.valor), 0), [filtradas]);

  async function remover(r: Receita) {
    if (!confirm(`Eliminar a receita "${r.titulo}"?`)) return;
    try {
      await apiDel(`/receitas/${r.id}`);
      toast('Receita eliminada', 'success');
      reload();
    } catch (e: any) { toast(e.message || 'Erro', 'error'); }
  }

  return (
    <>
      <PageHeader
        title="Receitas"
        subtitle={`${filtradas.length} registo(s) · ${fmtEuro(total)} total · ${fmtEuro(recebido)} recebido`}
        actions={!readonly && (
          <NovoComRascunhos
            type="receita"
            label="Nova receita"
            onNew={() => { setEditing(null); setDraftId(null); setShowForm(true); }}
            onResume={(id) => { setEditing(null); setDraftId(id); setShowForm(true); }}
          />
        )}
      />

      <Card className="mb-5 p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-60">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Pesquisar em todos os campos…" className="pl-9" />
        </div>
        <Select value={estado} onChange={e => setEstado(e.target.value)} className="w-40">
          <option value="">Todos os estados</option>
          <option>Previsto</option>
          <option>Pendente</option>
          <option>Recebido</option>
        </Select>
        <Select value={ano} onChange={e => setAno(Number(e.target.value))} className="w-28">
          {[0, 1, 2, 3, 4].map(d => <option key={d} value={anoAtual - d}>{anoAtual - d}</option>)}
        </Select>
        <Select value={sncId} onChange={e => setSncId(e.target.value)} className="w-64">
          <option value="">Todas as contas SNC</option>
          <option value="__none__">— Sem classificação SNC</option>
          {Object.entries(contasReceita.reduce((acc: Record<string, typeof contasReceita>, c) => {
            (acc[c.familia] ||= []).push(c); return acc;
          }, {})).map(([fam, lista]) => (
            <optgroup key={fam} label={fam}>
              {lista.map(c => <option key={c.id} value={c.id}>{c.codigo} — {c.nome}</option>)}
            </optgroup>
          ))}
        </Select>
      </Card>

      {loading ? <LoadingBlock /> : filtradas.length === 0 ? (
        <Card><Empty icon={<Filter className="w-10 h-10" />}>Sem receitas no filtro atual.</Empty></Card>
      ) : (
        <Table>
          <THead>
            <TH>Data</TH>
            <TH>Título</TH>
            <TH>Financiador</TH>
            <TH>SNC</TH>
            <TH>Estado</TH>
            <TH align="right">Valor</TH>
            <TH />
          </THead>
          <TBody>
            {filtradas.map(r => (
              <TR key={r.id}>
                <TD mono>{fmtData(r.data)}</TD>
                <TD><div className="font-medium text-ink">{r.titulo}</div></TD>
                <TD>
                  {r.entidade && ehFinanciamento(r) ? (
                    <span>
                      {r.entidade.nome}
                      {r.entidade.nif && <span className="text-xs text-ink-muted ml-2 font-mono">{r.entidade.nif}</span>}
                    </span>
                  ) : ehFinanciamento(r) && r.financiador && !/^(associa[çc][aã]o\s+)?young[\s-]?link$/i.test(r.financiador.trim()) ? (
                    <span className="text-ink-muted italic">{r.financiador}</span>
                  ) : (
                    <span className="text-ink-muted italic">Receitas próprias</span>
                  )}
                </TD>
                <TD>{r.contaSnc ? <SncBadge codigo={r.contaSnc.codigo} /> : <span className="text-bad-ink text-xs">por classificar</span>}</TD>
                <TD><Badge variant={estadoVariant(r.estado)}>{r.estado}</Badge></TD>
                <TD align="right" mono className="font-semibold text-good">{fmtEuro(r.valor)}</TD>
                <TD>
                  <div className="flex gap-1 justify-end">
                    <button type="button" onClick={() => setViewing(r)}
                            className="p-1.5 text-ink-soft hover:text-brand hover:bg-brand-soft rounded-lg transition-all duration-150 ease-spring active:scale-90" title="Ver detalhes">
                      <Eye className="w-4 h-4" />
                    </button>
                    {r.anexo && (
                      <button type="button"
                         onClick={() => promise(openProtected(`/receitas/${r.id}/anexo`), {
                           loading: `A abrir anexo de "${r.titulo}"…`,
                           success: 'Anexo aberto numa nova aba',
                           error: (e) => e?.message || 'Não foi possível abrir o anexo',
                         })}
                         className="p-1.5 text-ink-soft hover:text-brand hover:bg-brand-soft rounded-lg transition-all duration-150 ease-spring active:scale-90" title="Ver anexo">
                        <Paperclip className="w-4 h-4" />
                      </button>
                    )}
                    {!readonly && (
                      <>
                        <button onClick={() => { setEditing(r); setDraftId(null); setShowForm(true); }}
                                className="p-1.5 text-ink-soft hover:text-brand hover:bg-brand-soft rounded-lg transition-all duration-150 ease-spring active:scale-90" title="Editar">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button onClick={() => remover(r)}
                                className="p-1.5 text-ink-soft hover:text-bad-ink hover:bg-bad-soft rounded-lg transition-all duration-150 ease-spring active:scale-90" title="Eliminar">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      {viewing && (
        <ReceitaDetailModal receita={viewing} onClose={() => setViewing(null)} />
      )}

      {showForm && (
        <ReceitaFormModal
          receita={editing}
          draftId={draftId}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); reload(); }}
        />
      )}
    </>
  );
}
