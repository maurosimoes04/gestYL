import { useState, useEffect, FormEvent } from 'react';
import { Plus, Trash2, Sparkles, AlertTriangle } from 'lucide-react';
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
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { openProtected } from '@/lib/download';
import { fmtData } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { useCatalogos } from '@/hooks/useCatalogos';
import { useFormDraft, novoDraftId } from '@/hooks/useFormDraft';
import type { Fatura } from '@/lib/types';

interface Props {
  fatura: Fatura | null;
  draftId?: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export function FaturaFormModal({ fatura, draftId, onClose, onSaved }: Props) {
  const { toast, promise } = useToast();
  const { departamentos, entidades, reload: reloadCatalogos } = useCatalogos();
  const [saving, setSaving] = useState(false);
  const isNew = !fatura;
  const [draftKey] = useState(() => draftId || (isNew ? novoDraftId() : ''));
  const draft = useFormDraft<Record<string, any>>('despesa', {
    isNew,
    id: draftKey,
    isEmpty: (d) => !d.titulo && !d.numero && !d.valor && !d.descricao && !d.entidadeId
      && !(Array.isArray(d.processoRows) && d.processoRows.some((r: any) => r?.eventoId)),
  });
  const draftData = isNew ? draft.load() : null;

  // Para registos antigos sem entidadeId, tentamos matchar por NIF ou nome do fornecedor
  const entidadeIdInicial = (() => {
    if (draftData?.entidadeId) return draftData.entidadeId as number;
    if (fatura?.entidadeId) return fatura.entidadeId;
    if (fatura?.fornecedorNif) {
      const match = entidades.find(e => e.nif && e.nif.replace(/\s+/g, '').toUpperCase() === fatura.fornecedorNif!.replace(/\s+/g, '').toUpperCase());
      if (match) return match.id;
    }
    if (fatura?.fornecedor) {
      const nome = fatura.fornecedor.trim().toLowerCase();
      const match = entidades.find(e => e.nome.trim().toLowerCase() === nome);
      if (match) return match.id;
    }
    return null;
  })();

  const [titulo, setTitulo] = useState(draftData?.titulo || fatura?.titulo || '');
  const [tipo, setTipo] = useState(draftData?.tipo || fatura?.tipo || 'Fatura');
  const [numero, setNumero] = useState(draftData?.numero || fatura?.numero || '');
  const [departamento, setDepartamento] = useState(draftData?.departamento || fatura?.departamento || '');
  const [contaSncId, setContaSncId] = useState<number | ''>(draftData?.contaSncId || fatura?.contaSncId || '');
  const [entidadeId, setEntidadeId] = useState<number | null>(entidadeIdInicial);
  const [valor, setValor] = useState(draftData?.valor || (fatura?.valor ? String(fatura.valor) : ''));
  const [data, setData] = useState(draftData?.data || (fatura?.data ? String(fatura.data).slice(0, 10) : new Date().toISOString().slice(0, 10)));
  const [dataVencimento, setDataVencimento] = useState(draftData?.dataVencimento || (fatura?.dataVencimento ? String(fatura.dataVencimento).slice(0, 10) : ''));
  const [estado, setEstado] = useState(draftData?.estado || fatura?.estado || 'Pendente');
  const [conta, setConta] = useState<string>(draftData?.conta || fatura?.movimento?.conta || 'Banco');
  const [descricao, setDescricao] = useState(draftData?.descricao || fatura?.descricao || '');
  const [processoRows, setProcessoRows] = useState<{ eventoId: number | null; valor: string }[]>(() => {
    if (draftData?.processoRows) return draftData.processoRows as any[];
    const fes = fatura?.faturaEventos ?? [];
    if (fes.length > 0) return fes.map(fe => ({ eventoId: fe.eventoId, valor: String(fe.valor) }));
    return [{ eventoId: null, valor: '' }];
  });
  const [anexo, setAnexo] = useState<File | null>(null);
  const [removerAnexo, setRemoverAnexo] = useState(false);
  const [extraindo, setExtraindo] = useState(false);
  const [iaPreenchido, setIaPreenchido] = useState<string[]>([]);
  const [entidadeNova, setEntidadeNova] = useState<{ nome: string; nif: string | null } | null>(null);
  const [criandoEntidade, setCriandoEntidade] = useState(false);
  const [duplicados, setDuplicados] = useState<Array<{ id: number; titulo: string; data: string; numero?: string | null }>>([]);
  const [comprovativo, setComprovativo] = useState<File | null>(null);
  const [removerComprovativo, setRemoverComprovativo] = useState(false);

  useEffect(() => {
    draft.save({ titulo, tipo, numero, departamento, contaSncId, entidadeId, valor, data, dataVencimento, estado, conta, descricao, processoRows }, titulo);
  }, [titulo, tipo, numero, departamento, contaSncId, entidadeId, valor, data, dataVencimento, estado, conta, descricao, processoRows]);

  // Deteção de duplicados: mesmo valor + fornecedor + data próxima.
  useEffect(() => {
    if (!valor || !data || !entidadeId) { setDuplicados([]); return; }
    const t = setTimeout(async () => {
      try {
        const r = await apiGet<{ duplicados: any[] }>('/faturas/duplicados', {
          valor: String(parseFloat(valor)), data, entidadeId: String(entidadeId),
          ...(fatura ? { excludeId: String(fatura.id) } : {}),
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
      const { extraido } = await apiPost<{ extraido: any }>('/faturas/extrair', fd);
      const feitos: string[] = [];
      const hoje = new Date().toISOString().slice(0, 10);
      let entidadeNome: string | null = null;

      if (extraido?.valor != null && !valor) { setValor(String(extraido.valor)); feitos.push('valor'); }
      if (extraido?.data && (!data || data === hoje)) { setData(String(extraido.data).slice(0, 10)); feitos.push('data'); }
      if (extraido?.numero && !numero) { setNumero(String(extraido.numero)); feitos.push('nº'); }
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
        if (match) { setEntidadeId(match.id); entidadeNome = match.nome; feitos.push('fornecedor'); }
        else if (extraido?.fornecedor) {
          // Entidade automática: não existe → propor criar.
          setEntidadeNova({ nome: String(extraido.fornecedor), nif: extraido?.nif ? String(extraido.nif) : null });
        }
      }

      // Sugerir conta SNC (se ainda não escolhida), com base no que foi lido.
      if (!contaSncId) {
        try {
          const sug = await apiPost<any>('/ia-snc/sugerir-form', {
            tipo: 'fatura',
            titulo: titulo || extraido?.fornecedor || 'Despesa',
            valor: extraido?.valor ?? parseFloat(valor) ?? 0,
            data: extraido?.data || data,
            entidadeNome,
            departamento: departamento || null,
            numero: extraido?.numero || numero || null,
            descricao: descricao || null,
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
        tipos: ['fornecedor'],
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
    if (!titulo || !valor || !data || !departamento) { toast('Preenche título, valor, data e departamento', 'error'); return; }
    if (!contaSncId) { toast('Escolhe uma conta SNC', 'error'); return; }
    if (!entidadeId) { toast('Escolhe o fornecedor (entidade)', 'error'); return; }

    const fd = new FormData();
    fd.append('titulo', titulo);
    fd.append('valor', String(parseFloat(valor)));
    fd.append('data', data);
    fd.append('departamento', departamento);
    fd.append('tipo', tipo);
    fd.append('estado', estado);
    if (estado === 'Paga') fd.append('conta', conta);
    fd.append('contaSncId', String(contaSncId));
    fd.append('entidadeId', String(entidadeId));
    if (numero) fd.append('numero', numero);
    if (descricao) fd.append('descricao', descricao);
    if (dataVencimento) fd.append('dataVencimento', dataVencimento);
    if (anexo) fd.append('anexo', anexo);
    if (removerAnexo && !anexo) fd.append('removeAnexo', 'true');
    if (comprovativo) fd.append('comprovativo', comprovativo);
    if (removerComprovativo && !comprovativo) fd.append('removeComprovativo', 'true');
    const activeRows = processoRows.filter(r => r.eventoId);
    const totalVal = parseFloat(valor) || 0;
    if (activeRows.length === 1 && !activeRows[0].valor) {
      activeRows[0].valor = String(totalVal);
    }
    fd.append('eventos', JSON.stringify(activeRows.map(r => ({ eventoId: r.eventoId, valor: parseFloat(r.valor) || totalVal }))));

    setSaving(true);
    try {
      if (fatura) await apiPut(`/faturas/${fatura.id}`, fd);
      else await apiPost('/faturas', fd);
      draft.clear();
      toast(fatura ? 'Despesa atualizada' : 'Despesa criada', 'success');
      onSaved();
    } catch (e: any) {
      toast(e.message || 'Erro', 'error');
    } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} size="xl"
           title={fatura ? 'Editar despesa' : 'Nova despesa'}
           footer={<>
             <ModalCancelButton />
             <Button type="submit" form="faturaForm" loading={saving}>{saving ? 'A guardar…' : 'Guardar'}</Button>
           </>}>
      <form id="faturaForm" onSubmit={submit}>
        {duplicados.length > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-warn-soft text-warn-ink px-3 py-2.5 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Possível duplicado.</strong>{' '}
              {duplicados.length === 1
                ? <>Já existe a despesa #{duplicados[0].id} «{duplicados[0].titulo}» ({fmtData(duplicados[0].data)}{duplicados[0].numero ? `, nº ${duplicados[0].numero}` : ''}) com o mesmo valor e fornecedor em data próxima.</>
                : <>Já existem {duplicados.length} despesas com o mesmo valor e fornecedor em datas próximas (#{duplicados.map(d => d.id).join(', #')}).</>}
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
                <span>Anexa o documento e a <strong>IA preenche sozinha</strong> o valor, data, nº, fornecedor e conta SNC. Confirma antes de guardar.</span>
              </div>

              <FileDropzone
                value={anexo}
                onChange={(f) => { setAnexo(f); if (f) lerDocumento(f); }}
                hint="Fatura/recibo · PDF, JPG ou PNG · até 10 MB"
              />

              {(anexo || (fatura?.anexo?.originalName && !removerAnexo)) && (
                <DocumentPreview
                  file={anexo}
                  loading={extraindo}
                  loadingLabel="A ler documento com IA…"
                  current={fatura?.anexo?.originalName && !removerAnexo && !anexo ? {
                    name: fatura.anexo.originalName,
                    onOpen: () => promise(openProtected(`/faturas/${fatura.id}/anexo`), {
                      loading: 'A abrir documento…',
                      success: 'Documento aberto numa nova aba',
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
              {fatura?.anexo && !removerAnexo && !anexo && (
                <button type="button" onClick={() => setRemoverAnexo(true)}
                        className="text-xs text-bad-ink hover:underline mt-1.5">
                  Remover documento atual
                </button>
              )}
              {removerAnexo && (
                <p className="text-xs text-warn-ink mt-1.5">
                  Documento será removido ao guardar. <button type="button" onClick={() => setRemoverAnexo(false)} className="underline hover:text-ink">cancelar</button>
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-line">
                <div className="text-sm font-medium text-ink mb-2">Comprovativo de pagamento</div>
                <FileDropzone
                  value={comprovativo}
                  onChange={setComprovativo}
                  hint="Transferência, Multibanco, recibo · até 10 MB"
                  current={fatura?.comprovativo?.originalName && !removerComprovativo ? {
                    name: fatura.comprovativo.originalName,
                    onOpen: () => promise(openProtected(`/faturas/${fatura.id}/comprovativo`), {
                      loading: 'A abrir comprovativo…',
                      success: 'Comprovativo aberto numa nova aba',
                      error: (e) => e?.message || 'Não foi possível abrir',
                    }),
                  } : null}
                />
                {fatura?.comprovativo && !removerComprovativo && !comprovativo && (
                  <button type="button" onClick={() => setRemoverComprovativo(true)}
                          className="text-xs text-bad-ink hover:underline mt-1.5">
                    Remover comprovativo atual
                  </button>
                )}
                {removerComprovativo && (
                  <p className="text-xs text-warn-ink mt-1.5">
                    Comprovativo será removido ao guardar. <button type="button" onClick={() => setRemoverComprovativo(false)} className="underline hover:text-ink">cancelar</button>
                  </p>
                )}
              </div>
            </FormSection>
          </div>

          {/* ───────── Coluna direita: CAMPOS ───────── */}
          <div className="min-w-0">
            <FormSection title="Identificação">
              <FormGrid>
                <FormField label="Título" required className="md:col-span-2">
                  <Input value={titulo} onChange={e => setTitulo(e.target.value)} required placeholder="Descrição da despesa" />
                </FormField>
                <FormField label="Tipo"><Select value={tipo} onChange={e => setTipo(e.target.value)}>
                  <option>Fatura</option><option>Recibo</option><option>Recibo Verde</option><option>Nota de Crédito</option><option>Outro</option>
                </Select></FormField>
                <FormField label="Nº documento"><Input value={numero} onChange={e => setNumero(e.target.value)} placeholder="ex: FT 2026/001" /></FormField>
              </FormGrid>
            </FormSection>

            <FormSection title="Classificação SNC + Entidade" accent>
              <FormGrid>
                <FormField label="Conta SNC" required>
                  <SncRichSelect tipos={['gasto', 'ativo']} value={contaSncId} onChange={id => setContaSncId(id || '')} required />
                  <div className="mt-2">
                    <SugestaoSncButton
                      tipo="fatura"
                      registoId={fatura?.id ?? null}
                      formData={{ titulo, valor, data, entidadeNome: entidades.find(e => e.id === entidadeId)?.nome, departamento, numero, descricao }}
                      onAplicar={setContaSncId}
                    />
                  </div>
                </FormField>
                <FormField label="Entidade (fornecedor)" required>
                  <EntidadeSelect value={entidadeId} onChange={setEntidadeId} tipo="fornecedor" />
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
                <FormField label="Departamento" required>
                  <Select value={departamento} onChange={e => setDepartamento(e.target.value)} required>
                    <option value="">Selecionar…</option>
                    {departamentos.map(d => <option key={d} value={d}>{d}</option>)}
                  </Select>
                </FormField>
              </FormGrid>
              <div className="mt-3">
                <FormField label="Processo(s)" hint="Reparte a despesa por vários processos/subsídios (ex: 80% IEFP + 20% IPDJ).">
                  <div className="flex flex-col gap-2">
                    {processoRows.map((row, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className="flex-1">
                          <ProcessoSelect
                            value={row.eventoId}
                            onChange={eid => setProcessoRows(prev => prev.map((r, j) => j === i ? { ...r, eventoId: eid } : r))}
                            incluirFechados={!!row.eventoId}
                          />
                        </div>
                        {processoRows.filter(r => r.eventoId).length > 1 && (
                          <div className="w-28">
                            <Input
                              type="number" step="0.01" placeholder="Valor €"
                              value={row.valor}
                              onChange={e => setProcessoRows(prev => prev.map((r, j) => j === i ? { ...r, valor: e.target.value } : r))}
                            />
                          </div>
                        )}
                        {processoRows.length > 1 && (
                          <button type="button" onClick={() => setProcessoRows(prev => prev.filter((_, j) => j !== i))}
                                  className="p-1 text-ink-soft hover:text-bad-ink rounded shrink-0">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setProcessoRows(prev => [...prev, { eventoId: null, valor: '' }])}
                      className="flex items-center gap-1 text-xs text-brand hover:text-brand-strong font-medium mt-1"
                    >
                      <Plus className="w-3 h-3" /> Adicionar processo
                    </button>
                  </div>
                </FormField>
              </div>
            </FormSection>

            <FormSection title="Valores e datas">
              <FormGrid cols={3}>
                <FormField label="Valor (€)" required><Input type="number" step="0.01" value={valor} onChange={e => setValor(e.target.value)} required /></FormField>
                <FormField label="Data" required><Input type="date" value={data} onChange={e => setData(e.target.value)} required /></FormField>
                <FormField label="Vencimento"><Input type="date" value={dataVencimento} onChange={e => setDataVencimento(e.target.value)} /></FormField>
                <FormField label="Estado"><Select value={estado} onChange={e => setEstado(e.target.value)}>
                  <option>Pendente</option><option>Paga</option>
                </Select></FormField>
                {estado === 'Paga' && (
                  <FormField label="Pago por" hint="De onde saiu o dinheiro">
                    <Select value={conta} onChange={e => setConta(e.target.value)}>
                      <option>Banco</option><option>Numerário</option>
                    </Select>
                  </FormField>
                )}
              </FormGrid>
            </FormSection>

            <FormSection title="Observações" className="mb-0">
              <FormField label="Observações">
                <Textarea value={descricao} onChange={e => setDescricao(e.target.value)} rows={2} />
              </FormField>
            </FormSection>
          </div>
        </div>
      </form>
    </Modal>
  );
}
