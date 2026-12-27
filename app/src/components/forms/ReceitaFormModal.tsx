import { useState, useEffect, FormEvent } from 'react';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { FormField, FormGrid, FormSection } from '@/components/ui/FormField';
import { SncRichSelect } from '@/components/ui/SncRichSelect';
import { SugestaoSncButton } from '@/components/ui/SugestaoSncButton';
import { EntidadeSelect } from '@/components/ui/EntidadeSelect';
import { ProcessoSelect } from '@/components/ui/ProcessoSelect';
import { FileDropzone } from '@/components/ui/FileDropzone';
import { DocumentPreview } from '@/components/ui/DocumentPreview';
import { Sparkles, AlertTriangle } from 'lucide-react';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { fmtData } from '@/lib/format';
import { openProtected } from '@/lib/download';
import { useToast } from '@/contexts/ToastContext';
import { useCatalogos } from '@/hooks/useCatalogos';
import { useFormDraft, novoDraftId } from '@/hooks/useFormDraft';
import type { Receita } from '@/lib/types';

interface Props {
  receita: Receita | null;
  draftId?: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ReceitaFormModal({ receita, draftId, onClose, onSaved }: Props) {
  const { toast, promise } = useToast();
  const { contas, entidades, reload: reloadCatalogos } = useCatalogos();
  const [saving, setSaving] = useState(false);
  const isNew = !receita;
  const [draftKey] = useState(() => draftId || (isNew ? novoDraftId() : ''));
  const draft = useFormDraft<Record<string, any>>('receita', {
    isNew,
    id: draftKey,
    isEmpty: (d) => !d.titulo && !d.valor && !d.descricao && !d.observacoes && !d.entidadeId && !d.eventoId,
  });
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
  const [conta, setConta] = useState<string>(draftData?.conta || receita?.movimento?.conta || 'Banco');
  const [observacoes, setObservacoes] = useState(draftData?.observacoes || receita?.observacoes || '');
  const [eventoId, setEventoId] = useState<number | null>(draftData?.eventoId ?? receita?.receitaEventos?.[0]?.eventoId ?? null);
  const [anexo, setAnexo] = useState<File | null>(null);
  const [removerAnexo, setRemoverAnexo] = useState(false);
  const [extraindo, setExtraindo] = useState(false);
  const [iaPreenchido, setIaPreenchido] = useState<string[]>([]);
  const [entidadeNova, setEntidadeNova] = useState<{ nome: string; nif: string | null } | null>(null);
  const [criandoEntidade, setCriandoEntidade] = useState(false);
  const [duplicados, setDuplicados] = useState<Array<{ id: number; titulo: string; data: string }>>([]);

  useEffect(() => {
    draft.save({ titulo, contaSncId, entidadeId, valor, data, estado, conta, observacoes, eventoId }, titulo);
  }, [titulo, contaSncId, entidadeId, valor, data, estado, conta, observacoes, eventoId]);

  // Deteção de duplicados: mesmo valor + financiador + data próxima.
  useEffect(() => {
    if (!valor || !data || !entidadeId) { setDuplicados([]); return; }
    const t = setTimeout(async () => {
      try {
        const r = await apiGet<{ duplicados: any[] }>('/receitas/duplicados', {
          valor: String(parseFloat(valor)), data, entidadeId: String(entidadeId),
          ...(receita ? { excludeId: String(receita.id) } : {}),
        });
        setDuplicados(r.duplicados || []);
      } catch { setDuplicados([]); }
    }, 500);
    return () => clearTimeout(t);
  }, [valor, data, entidadeId]);

  // Autocomplete: lê o documento anexado e pré-preenche os campos ainda vazios.
  async function lerDocumento(file: File) {
    setExtraindo(true);
    setIaPreenchido([]);
    try {
      const fd = new FormData();
      fd.append('anexo', file);
      const { extraido } = await apiPost<{ extraido: any }>('/receitas/extrair', fd);
      const feitos: string[] = [];
      const hoje = new Date().toISOString().slice(0, 10);
      let entidadeNome: string | null = null;

      if (extraido?.valor != null && !valor) { setValor(String(extraido.valor)); feitos.push('valor'); }
      if (extraido?.data && (!data || data === hoje)) { setData(String(extraido.data).slice(0, 10)); feitos.push('data'); }
      const tituloSugerido = extraido?.descricao || extraido?.fornecedor;
      if (tituloSugerido && !titulo) { setTitulo(String(tituloSugerido)); feitos.push('título'); }

      // Associar a entidade JÁ EXISTENTE por NIF ou nome (não cria novas).
      if (!entidadeId) {
        let match = extraido?.nif
          ? entidades.find(e => e.nif && e.nif.replace(/\s+/g, '').toUpperCase() === String(extraido.nif).replace(/\s+/g, '').toUpperCase())
          : undefined;
        if (!match && extraido?.fornecedor) {
          const n = String(extraido.fornecedor).trim().toLowerCase();
          match = entidades.find(e => { const en = e.nome.trim().toLowerCase(); return en.includes(n) || n.includes(en); });
        }
        if (match) { setEntidadeId(match.id); entidadeNome = match.nome; feitos.push('financiador'); }
        else if (extraido?.fornecedor) {
          // Entidade automática: não existe → propor criar.
          setEntidadeNova({ nome: String(extraido.fornecedor), nif: extraido?.nif ? String(extraido.nif) : null });
        }
      }

      // Sugerir conta SNC (se ainda não escolhida), com base no que foi lido.
      if (!contaSncId) {
        try {
          const sug = await apiPost<any>('/ia-snc/sugerir-form', {
            tipo: 'receita',
            titulo: titulo || extraido?.fornecedor || 'Receita',
            valor: extraido?.valor ?? parseFloat(valor) ?? 0,
            data: extraido?.data || data,
            entidadeNome,
            descricao: observacoes || null,
          });
          if (sug?.sugerida?.id) { setContaSncId(sug.sugerida.id); feitos.push('conta SNC'); }
        } catch { /* SNC é best-effort */ }
      }

      setIaPreenchido(feitos);
      toast(feitos.length ? `IA preencheu: ${feitos.join(', ')}. Confirma antes de guardar.` : 'A IA não encontrou campos neste documento', feitos.length ? 'success' : 'info');
    } catch (e: any) {
      toast(e.message || 'Não foi possível ler o documento', 'error');
    } finally { setExtraindo(false); }
  }

  // Entidade automática: cria a entidade sugerida pela IA e associa-a.
  async function criarEntidade() {
    if (!entidadeNova) return;
    setCriandoEntidade(true);
    try {
      const criada = await apiPost<any>('/entidades', {
        nome: entidadeNova.nome,
        nif: entidadeNova.nif || undefined,
        tipos: ['financiador'],
      });
      await reloadCatalogos();
      setEntidadeId(criada.id);
      setEntidadeNova(null);
      toast(`Entidade «${criada.nome}» criada e associada`, 'success');
    } catch (e: any) {
      toast(e.message || 'Erro ao criar entidade', 'error');
    } finally { setCriandoEntidade(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!titulo || !valor || !data) { toast('Preenche título, valor e data', 'error'); return; }
    if (!contaSncId) { toast('Escolhe uma conta SNC', 'error'); return; }
    if (!entidadeId) { toast('Escolhe o financiador (entidade)', 'error'); return; }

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
    if (estado === 'Recebido') fd.append('conta', conta);
    fd.append('categoria', categoria);
    fd.append('contaSncId', String(contaSncId));
    fd.append('entidadeId', String(entidadeId));
    fd.append('financiador', financiador);
    if (observacoes) fd.append('observacoes', observacoes);
    if (anexo) fd.append('anexo', anexo);
    if (removerAnexo && !anexo) fd.append('removeAnexo', 'true');
    fd.append('eventoId', eventoId ? String(eventoId) : '');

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
    <Modal open onClose={onClose} size="xl"
           title={receita ? 'Editar receita' : 'Nova receita'}
           footer={<>
             <ModalCancelButton />
             <Button type="submit" form="receitaForm" loading={saving}>{saving ? 'A guardar…' : 'Guardar'}</Button>
           </>}>
      <form id="receitaForm" onSubmit={submit}>
        {duplicados.length > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-warn-soft text-warn-ink px-3 py-2.5 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Possível duplicado.</strong>{' '}
              {duplicados.length === 1
                ? <>Já existe a receita #{duplicados[0].id} «{duplicados[0].titulo}» ({fmtData(duplicados[0].data)}) com o mesmo valor e financiador em data próxima.</>
                : <>Já existem {duplicados.length} receitas com o mesmo valor e financiador em datas próximas (#{duplicados.map(d => d.id).join(', #')}).</>}
              {' '}Confirma antes de guardar.
            </span>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-[minmax(0,340px)_1fr]">
          {/* ───────── Coluna esquerda: DOCUMENTO (sempre visível) ───────── */}
          <div className="md:sticky md:top-2 md:self-start">
            <FormSection title="Documento" accent className="mb-0">
              <div className="mb-3 flex items-start gap-2 rounded-xl bg-accent-soft text-accent-ink px-3 py-2 text-xs">
                <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>Anexa o documento e a <strong>IA preenche sozinha</strong> o valor, data, financiador e conta SNC. Confirma antes de guardar.</span>
              </div>

              <FileDropzone
                value={anexo}
                onChange={(f) => { setAnexo(f); if (f) lerDocumento(f); }}
                hint="Recibo/comprovativo · PDF, JPG ou PNG · até 10 MB"
              />

              {(anexo || (receita?.anexo?.originalName && !removerAnexo)) && (
                <DocumentPreview
                  file={anexo}
                  loading={extraindo}
                  loadingLabel="A ler documento com IA…"
                  current={receita?.anexo?.originalName && !removerAnexo && !anexo ? {
                    name: receita.anexo.originalName,
                    onOpen: () => promise(openProtected(`/receitas/${receita.id}/anexo`), {
                      loading: 'A abrir anexo…',
                      success: 'Anexo aberto numa nova aba',
                      error: (e) => e?.message || 'Não foi possível abrir',
                    }),
                  } : null}
                  className="mt-3"
                />
              )}

              {!extraindo && iaPreenchido.length > 0 && (
                <div className="mt-2 flex items-start gap-2 text-xs text-good">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" /> Preenchido pela IA: {iaPreenchido.join(', ')}. Confirma os valores.
                </div>
              )}
              {receita?.anexo && !removerAnexo && !anexo && (
                <button type="button" onClick={() => setRemoverAnexo(true)}
                        className="text-xs text-bad-ink hover:underline mt-1.5">
                  Remover anexo atual
                </button>
              )}
              {removerAnexo && (
                <p className="text-xs text-warn-ink mt-1.5">
                  Anexo será removido ao guardar. <button type="button" onClick={() => setRemoverAnexo(false)} className="underline hover:text-ink">cancelar</button>
                </p>
              )}
            </FormSection>
          </div>

          {/* ───────── Coluna direita: CAMPOS ───────── */}
          <div className="min-w-0">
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
                  {entidadeNova && !entidadeId && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-xl bg-brand-soft text-brand-strong px-2.5 py-1.5 text-xs">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>«{entidadeNova.nome}»{entidadeNova.nif ? ` (NIF ${entidadeNova.nif})` : ''} ainda não está registado.</span>
                      <button type="button" onClick={criarEntidade} disabled={criandoEntidade}
                              className="font-semibold underline hover:text-brand disabled:opacity-60">
                        {criandoEntidade ? 'A criar…' : 'Criar entidade'}
                      </button>
                    </div>
                  )}
                </FormField>
                <FormField label="Processo" hint="Evento, projeto, investimento ou subsídio a que esta receita pertence (opcional).">
                  <ProcessoSelect value={eventoId} onChange={setEventoId} incluirFechados={!!eventoId} />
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
                {estado === 'Recebido' && (
                  <FormField label="Recebido em" hint="Para onde entrou o dinheiro">
                    <Select value={conta} onChange={e => setConta(e.target.value)}>
                      <option>Banco</option><option>Numerário</option>
                    </Select>
                  </FormField>
                )}
              </FormGrid>
            </FormSection>

            <FormSection title="Observações" className="mb-0">
              <FormField label="Observações">
                <Textarea value={observacoes} onChange={e => setObservacoes(e.target.value)} rows={2} />
              </FormField>
            </FormSection>
          </div>
        </div>
      </form>
    </Modal>
  );
}
