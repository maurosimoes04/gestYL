import { useState, useEffect, useMemo, FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { FormField, FormGrid, FormSection } from '@/components/ui/FormField';
import { SncRichSelect } from '@/components/ui/SncRichSelect';
import { SugestaoSncButton } from '@/components/ui/SugestaoSncButton';
import { EntidadeSelect } from '@/components/ui/EntidadeSelect';
import { ProcessoSelect } from '@/components/ui/ProcessoSelect';
import { FileDropzone } from '@/components/ui/FileDropzone';
import { apiPost, apiPut } from '@/lib/api';
import { openProtected } from '@/lib/download';
import { useToast } from '@/contexts/ToastContext';
import { useCatalogos } from '@/hooks/useCatalogos';
import { useFormDraft } from '@/hooks/useFormDraft';
import { fmtEuro } from '@/lib/format';
import type { Receita } from '@/lib/types';

type Alocacao = { eventoId: number | null; valor: string };

interface Props {
  receita: Receita | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ReceitaFormModal({ receita, onClose, onSaved }: Props) {
  const { toast, promise } = useToast();
  const { contas, entidades } = useCatalogos();
  const [saving, setSaving] = useState(false);
  const isNew = !receita;
  const draft = useFormDraft<Record<string, any>>('receita', isNew);
  const draftData = isNew ? draft.load() : null;

  // Para registos antigos sem entidadeId, tentamos matchar por nome do financiador
  const entidadeIdInicial = (() => {
    if (draftData?.entidadeId) return draftData.entidadeId as number;
    if (receita?.entidadeId) return receita.entidadeId;
    if (receita?.financiador) {
      const nome = receita.financiador.trim().toLowerCase();
      const match = entidades.find(e => e.nome.trim().toLowerCase() === nome);
      if (match) return match.id;
    }
    return null;
  })();

  const [titulo, setTitulo] = useState(draftData?.titulo || receita?.titulo || '');
  const [contaSncId, setContaSncId] = useState<number | ''>(draftData?.contaSncId || receita?.contaSncId || '');
  const [entidadeId, setEntidadeId] = useState<number | null>(entidadeIdInicial);
  const [valor, setValor] = useState(draftData?.valor || (receita?.valor ? String(receita.valor) : ''));
  const [data, setData] = useState(draftData?.data || (receita?.data ? String(receita.data).slice(0, 10) : new Date().toISOString().slice(0, 10)));
  const [estado, setEstado] = useState(draftData?.estado || receita?.estado || 'Previsto');
  const [observacoes, setObservacoes] = useState(draftData?.observacoes || receita?.observacoes || '');
  const [alocacoes, setAlocacoes] = useState<Alocacao[]>(
    draftData?.alocacoes
    ?? receita?.receitaEventos?.map(re => ({ eventoId: re.eventoId, valor: String(re.valor) }))
    ?? [],
  );
  const [anexo, setAnexo] = useState<File | null>(null);
  const [removerAnexo, setRemoverAnexo] = useState(false);

  const valorNum = parseFloat(valor) || 0;
  const totalAlocado = useMemo(
    () => alocacoes.reduce((s, a) => s + (parseFloat(a.valor) || 0), 0),
    [alocacoes],
  );
  const restante = valorNum - totalAlocado;

  function setAlocacao(i: number, patch: Partial<Alocacao>) {
    setAlocacoes(prev => prev.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  }
  function addAlocacao() {
    const r = Math.max(0, valorNum - totalAlocado);
    setAlocacoes(prev => [...prev, { eventoId: null, valor: r ? r.toFixed(2) : '' }]);
  }
  function removeAlocacao(i: number) {
    setAlocacoes(prev => prev.filter((_, j) => j !== i));
  }

  useEffect(() => {
    draft.save({ titulo, contaSncId, entidadeId, valor, data, estado, observacoes, alocacoes });
  }, [titulo, contaSncId, entidadeId, valor, data, estado, observacoes, alocacoes]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!titulo || !valor || !data) { toast('Preenche título, valor e data', 'error'); return; }
    if (!contaSncId) { toast('Escolhe uma conta SNC', 'error'); return; }
    if (!entidadeId) { toast('Escolhe o financiador (entidade)', 'error'); return; }

    // Distribuição por processos: cada parcela precisa de processo + valor
    if (alocacoes.some(a => (a.eventoId != null) !== (a.valor !== '' && !isNaN(parseFloat(a.valor))))) {
      toast('Cada processo da distribuição precisa de um valor (e vice-versa)', 'error'); return;
    }
    const alocValidas = alocacoes
      .filter(a => a.eventoId != null && a.valor !== '' && !isNaN(parseFloat(a.valor)))
      .map(a => ({ eventoId: a.eventoId as number, valor: parseFloat(a.valor) }));
    const ids = alocValidas.map(a => a.eventoId);
    if (new Set(ids).size !== ids.length) { toast('Há um processo repetido na distribuição', 'error'); return; }
    if (alocValidas.reduce((s, a) => s + a.valor, 0) - parseFloat(valor) > 0.005) {
      toast('A distribuição pelos processos excede o valor da receita', 'error'); return;
    }

    // Mapear SNC → categoria legada (para compatibilidade com dashboards antigos)
    const c = contas.find(x => x.id === contaSncId);
    const categoria = c?.codigo === '72' ? 'Vendas/Serviços'
                   : c?.codigo === '75' ? 'Cofinanciamentos'
                   : c?.codigo === '76' ? 'Quotas'
                   : 'Outros';
    const financiador = entidades.find(x => x.id === entidadeId)?.nome || '';

    const fd = new FormData();
    fd.append('titulo', titulo);
    fd.append('valor', String(parseFloat(valor)));
    fd.append('data', data);
    fd.append('estado', estado);
    fd.append('categoria', categoria);
    fd.append('contaSncId', String(contaSncId));
    fd.append('entidadeId', String(entidadeId));
    fd.append('financiador', financiador);
    if (observacoes) fd.append('observacoes', observacoes);
    if (anexo) fd.append('anexo', anexo);
    if (removerAnexo && !anexo) fd.append('removeAnexo', 'true');
    fd.append('eventos', JSON.stringify(alocValidas));

    setSaving(true);
    try {
      if (receita) await apiPut(`/receitas/${receita.id}`, fd);
      else await apiPost('/receitas', fd);
      draft.clear();
      toast(receita ? 'Receita atualizada' : 'Receita criada', 'success');
      onSaved();
    } catch (e: any) {
      toast(e.message || 'Erro', 'error');
    } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} size="lg"
           title={receita ? 'Editar receita' : 'Nova receita'}
           footer={<>
             <Button variant="ghost" onClick={onClose}>Cancelar</Button>
             <Button type="submit" form="receitaForm" loading={saving}>Guardar</Button>
           </>}>
      <form id="receitaForm" onSubmit={submit}>
        <FormSection title="Identificação">
          <FormField label="Título" required>
            <Input value={titulo} onChange={e => setTitulo(e.target.value)} required placeholder="Descrição da receita" />
          </FormField>
        </FormSection>

        <FormSection title="Classificação SNC + Entidade" accent>
          <FormGrid>
            <FormField label="Conta SNC" required>
              <SncRichSelect tipos={['proveito', 'passivo', 'capital']} value={contaSncId} onChange={id => setContaSncId(id || '')} required />
              <div className="mt-2">
                <SugestaoSncButton
                  tipo="receita"
                  registoId={receita?.id ?? null}
                  formData={{ titulo, valor, data, entidadeNome: entidades.find(e => e.id === entidadeId)?.nome, descricao: observacoes }}
                  onAplicar={setContaSncId}
                />
              </div>
            </FormField>
            <FormField label="Entidade (financiador)" required>
              <EntidadeSelect value={entidadeId} onChange={setEntidadeId} tipo="financiador" placeholder="IPDJ, Câmara, Junta…" />
            </FormField>
          </FormGrid>
        </FormSection>

        <FormSection title="Valores e datas">
          <FormGrid cols={3}>
            <FormField label="Valor (€)" required><Input type="number" step="0.01" value={valor} onChange={e => setValor(e.target.value)} required /></FormField>
            <FormField label="Data" required><Input type="date" value={data} onChange={e => setData(e.target.value)} required /></FormField>
            <FormField label="Estado"><Select value={estado} onChange={e => setEstado(e.target.value)}>
              <option>Previsto</option><option>Pendente</option><option>Recebido</option>
            </Select></FormField>
          </FormGrid>
        </FormSection>

        <FormSection title="Distribuição por processos" accent>
          <p className="text-xs text-ink-muted mb-3">
            Divide esta receita por um ou mais processos (eventos, projetos, subsídios). Ex.: uma entrada do PAAJ repartida por vários eventos.
            Deixa vazio se for uma receita geral — o valor por distribuir fica como receita própria/geral.
          </p>
          <div className="space-y-2">
            {alocacoes.map((a, i) => (
              <div key={i} className="flex gap-2 items-start">
                <div className="flex-1 min-w-0">
                  <ProcessoSelect
                    value={a.eventoId}
                    onChange={v => setAlocacao(i, { eventoId: v })}
                    incluirFechados={!!a.eventoId}
                    placeholder="— escolher processo —"
                  />
                </div>
                <div className="w-36 shrink-0">
                  <Input type="number" step="0.01" placeholder="Valor (€)" value={a.valor}
                         onChange={e => setAlocacao(i, { valor: e.target.value })} />
                </div>
                <button type="button" onClick={() => removeAlocacao(i)}
                        className="p-2 mt-0.5 text-ink-soft hover:text-bad-ink hover:bg-bad-soft rounded shrink-0" title="Remover processo">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <button type="button" onClick={addAlocacao}
                  className="mt-2 inline-flex items-center gap-1.5 text-sm text-brand hover:underline">
            <Plus className="w-4 h-4" /> Adicionar processo
          </button>
          {alocacoes.length > 0 && (
            <div className="mt-3 flex justify-between text-sm border-t border-line pt-2">
              <span className="text-ink-muted">
                Distribuído <span className="font-mono text-ink">{fmtEuro(totalAlocado)}</span> de <span className="font-mono">{fmtEuro(valorNum)}</span>
              </span>
              <span className={restante < -0.005 ? 'text-bad-ink font-medium' : 'text-ink-muted'}>
                {restante < -0.005 ? `Excede em ${fmtEuro(-restante)}` : `Por distribuir: ${fmtEuro(restante)}`}
              </span>
            </div>
          )}
        </FormSection>

        <FormSection title="Observações e anexo">
          <FormField label="Observações" className="mb-3">
            <Textarea value={observacoes} onChange={e => setObservacoes(e.target.value)} rows={2} />
          </FormField>
          <FormField label={receita?.anexo && !removerAnexo ? 'Substituir anexo' : 'Anexo (PDF/JPG/PNG)'}>
            <FileDropzone
              value={anexo}
              onChange={setAnexo}
              current={receita?.anexo?.originalName && !removerAnexo ? {
                name: receita.anexo.originalName,
                onOpen: () => promise(openProtected(`/receitas/${receita.id}/anexo`), {
                  loading: 'A abrir anexo…',
                  success: 'Anexo aberto numa nova aba',
                  error: (e) => e?.message || 'Não foi possível abrir',
                }),
              } : null}
            />
          </FormField>
          {receita?.anexo && !removerAnexo && (
            <button type="button" onClick={() => setRemoverAnexo(true)}
                    className="text-xs text-bad-ink hover:underline mt-1 self-start">
              Remover anexo atual
            </button>
          )}
          {removerAnexo && (
            <p className="text-xs text-warn-ink mt-1">
              Anexo será removido ao guardar. <button type="button" onClick={() => setRemoverAnexo(false)} className="underline hover:text-ink">cancelar</button>
            </p>
          )}
        </FormSection>
      </form>
    </Modal>
  );
}
