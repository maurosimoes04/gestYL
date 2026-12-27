import { useEffect, useState } from 'react';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { KPI } from '@/components/ui/Card';
import { Badge, SncBadge, estadoVariant } from '@/components/ui/Badge';
import { LoadingBlock } from '@/components/ui/Spinner';
import { Table, THead, TBody, TH, TR, TD, Empty } from '@/components/ui/Table';
import { apiGet } from '@/lib/api';
import { fmtData, fmtEuro } from '@/lib/format';
import { Download, Pencil, Share2, Trash2, FileText } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { Processo, Fatura, Receita } from '@/lib/types';
import { PartilharProcessoModal } from './PartilharProcessoModal';
import { openProtected } from '@/lib/download';
import { useToast } from '@/contexts/ToastContext';

interface Props {
  processoId: number;
  onClose: () => void;
  onEditar: (p: Processo) => void;
  onEliminar: (p: Processo) => void;
}

interface ProcRef { id: number; nome: string; tipo: string; estado?: string }
interface Details {
  evento: Processo;
  faturas: Array<Fatura & { valorEvento: number }>;
  receitas: Array<Receita & { valorEvento: number }>;
  distribuicao: Array<{ id: number; destinoId: number; valor: number; destino: ProcRef; gastoReal: number; receitaReal: number }>;
  financiadoPor: Array<{ id: number; origemId: number; valor: number; origem: ProcRef }>;
  resumo: { totalDespesas: number; totalReceitas: number; saldo: number; totalDistribuido: number; totalFinanciado: number; totalGastoDestinos: number };
}

/** Barra de execução orçamental: gasto real vs orçamento (vermelho se exceder). */
function ExecBar({ gasto, orcamento }: { gasto: number; orcamento: number }) {
  const pct = orcamento > 0 ? Math.min(100, (gasto / orcamento) * 100) : 0;
  const over = gasto - orcamento > 0.005;
  return (
    <div className="h-1.5 bg-surface-alt rounded-full overflow-hidden">
      <div className={`h-full ${over ? 'bg-bad' : 'bg-brand'}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ProcessoDetailModal({ processoId, onClose, onEditar, onEliminar }: Props) {
  const { role } = useAuth();
  const { toast, promise } = useToast();
  const [data, setData] = useState<Details | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPartilhar, setShowPartilhar] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const readonly = role === 'fiscal';

  async function baixarPdf() {
    setPdfLoading(true);
    try {
      await promise(openProtected(`/eventos/${processoId}/pdf`), {
        loading: 'A gerar PDF do processo…',
        success: 'PDF aberto numa nova aba',
        error: (e) => e?.message || 'Erro ao gerar PDF',
      });
    } catch { /* promise já notificou */ }
    finally { setPdfLoading(false); }
  }

  useEffect(() => {
    apiGet<Details>(`/eventos/${processoId}/details`).then(setData).finally(() => setLoading(false));
  }, [processoId]);

  const p = data?.evento;
  const tipoBadge = p?.tipo === 'Subsídio' ? 'subsidio' : p?.tipo === 'Investimento' ? 'investimento' : p?.tipo === 'Projeto Anual' ? 'projeto' : 'neutral';

  // Resumo financeiro — lente diferente consoante o tipo de processo.
  const r = data?.resumo;
  const isSub = p?.tipo === 'Subsídio';
  const aprovado = Number(p?.valorAprovado) || 0;
  // Num subsídio, o "gasto" é o que foi aplicado: despesas diretas + gasto nas atividades financiadas.
  const gastoSubsidio = r ? r.totalDespesas + r.totalGastoDestinos : 0;
  const porAplicar = aprovado - gastoSubsidio;
  const temFinanciamento = (r?.totalFinanciado ?? 0) > 0.005;
  // Saldo de gestão: inclui o financiamento atribuído por subsídios, para reconciliar.
  const saldoGestao = r ? r.totalReceitas + r.totalFinanciado - r.totalDespesas : 0;
  const pctAprov = (v: number) => (aprovado > 0 ? Math.round((v / aprovado) * 100) : 0);

  const title = p ? (
    <div className="flex items-center gap-2 flex-wrap">
      <Badge variant={tipoBadge as any}>{p.tipo}</Badge>
      <span>{p.nome}</span>
    </div>
  ) : 'Processo';

  const footer = p && (
    <>
      {!readonly && (
        <>
          <Button variant="ghost" icon={<Share2 className="w-4 h-4" />} onClick={() => setShowPartilhar(true)}>Partilhar</Button>
          <Button variant="ghost" icon={<Pencil className="w-4 h-4" />} onClick={() => onEditar(p)}>Editar</Button>
          <Button variant="danger" icon={<Trash2 className="w-4 h-4" />} onClick={() => onEliminar(p)}>Eliminar</Button>
        </>
      )}
      <Button variant="ghost" icon={<Download className="w-4 h-4" />} loading={pdfLoading} onClick={baixarPdf}>PDF</Button>
      <ModalCancelButton>Fechar</ModalCancelButton>
    </>
  );

  return (
    <>
      <Modal open onClose={onClose} size="xl" title={title} footer={footer}>
        {loading && <LoadingBlock />}
        {data && p && (
          <>
            {/* Metadados */}
            <div className="bg-surface-page rounded-lg p-4 mb-5 flex flex-wrap gap-6 text-sm">
              {p.descricao && <div className="w-full"><span className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">Descrição</span><div className="text-ink mt-1">{p.descricao}</div></div>}
              {p.departamento && <div><span className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">Departamento</span><div className="text-ink mt-1">{p.departamento}</div></div>}
              <div><span className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">Período</span><div className="text-ink mt-1">{fmtData(p.data_inicio)} → {fmtData(p.data_fim)}</div></div>
              <div><span className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">Estado</span><div className="text-ink mt-1"><Badge variant={estadoVariant(p.estado)}>{p.estado}</Badge></div></div>
              {p.tipo === 'Subsídio' && (
                <>
                  {p.numeroProcesso && <div><span className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">Processo nº</span><div className="text-ink mt-1 font-mono">{p.numeroProcesso}</div></div>}
                  {p.valorAprovado != null && <div><span className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">Valor aprovado</span><div className="text-ink mt-1 font-mono font-semibold">{fmtEuro(p.valorAprovado)}</div></div>}
                </>
              )}
            </div>

            {/* Financiado por (este processo recebe orçamento de subsídios/projetos) */}
            {data.financiadoPor.length > 0 && (
              <div className="mb-5 rounded-lg border border-brand/20 bg-brand-soft/50 p-3">
                <div className="text-[0.68rem] uppercase tracking-wider text-brand-strong font-semibold mb-2">Financiado por</div>
                <div className="flex flex-wrap gap-2">
                  {data.financiadoPor.map(f => (
                    <span key={f.id} className="inline-flex items-center gap-2 bg-white border border-line rounded-full px-3 py-1 text-sm">
                      <span className="text-ink">{f.origem.nome}</span>
                      <span className="text-ink-muted text-xs">{f.origem.tipo}</span>
                      <span className="font-mono font-semibold text-brand">{fmtEuro(f.valor)}</span>
                    </span>
                  ))}
                </div>
                {data.resumo.totalFinanciado > 0 && (
                  <div className="mt-3 pt-2 border-t border-brand/15">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-ink-soft">Execução orçamental (gasto vs. orçamento atribuído)</span>
                      <span className={`font-mono ${data.resumo.totalDespesas - data.resumo.totalFinanciado > 0.005 ? 'text-bad-ink font-semibold' : 'text-ink'}`}>
                        {fmtEuro(data.resumo.totalDespesas)} / {fmtEuro(data.resumo.totalFinanciado)}
                      </span>
                    </div>
                    <ExecBar gasto={data.resumo.totalDespesas} orcamento={data.resumo.totalFinanciado} />
                  </div>
                )}
              </div>
            )}

            {/* Resumo financeiro — vista adaptada ao tipo de processo */}
            {isSub ? (
              <>
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <KPI label="Aprovado" value={fmtEuro(aprovado)} accent="brand" hint={aprovado > 0 ? (p.numeroProcesso ? `Proc. ${p.numeroProcesso}` : undefined) : 'sem valor aprovado'} />
                  <KPI label="Recebido" value={fmtEuro(data.resumo.totalReceitas)} accent="good" hint={aprovado > 0 ? `${pctAprov(data.resumo.totalReceitas)}% do aprovado` : `${data.receitas.length} registo(s)`} />
                  <KPI label="Gasto / aplicado" value={fmtEuro(gastoSubsidio)} accent="bad" hint={aprovado > 0 ? `${pctAprov(gastoSubsidio)}% do aprovado` : 'direto + atividades'} />
                </div>
                {aprovado > 0 && (
                  <>
                    <div className="h-2 bg-surface-alt rounded-full overflow-hidden mb-1">
                      <div className="h-full bg-gradient-to-r from-brand to-brand-hover" style={{ width: `${Math.min(100, pctAprov(data.resumo.totalReceitas))}%` }} />
                    </div>
                    <div className="flex justify-between text-xs text-ink-soft mb-4">
                      <span>Recebido vs aprovado</span>
                      <span className="font-mono">{fmtEuro(data.resumo.totalReceitas)} / {fmtEuro(aprovado)}</span>
                    </div>
                    <div className="mb-6 rounded-xl border border-line bg-surface-page px-4 py-3 flex items-center justify-between">
                      <span className="text-sm text-ink-soft">{porAplicar >= -0.005 ? 'Por aplicar / justificar' : 'Gasto acima do aprovado'}</span>
                      <span className={`font-mono font-semibold ${porAplicar >= -0.005 ? 'text-brand' : 'text-bad-ink'}`}>
                        {porAplicar >= -0.005 ? fmtEuro(porAplicar) : `+${fmtEuro(Math.abs(porAplicar))}`}
                      </span>
                    </div>
                  </>
                )}
              </>
            ) : temFinanciamento ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                <KPI label="Receitas próprias" value={fmtEuro(data.resumo.totalReceitas)} accent="good" hint={`${data.receitas.length} registo(s)`} />
                <KPI label="Financiamento" value={fmtEuro(data.resumo.totalFinanciado)} accent="info" hint="de subsídios" />
                <KPI label="Despesas" value={fmtEuro(data.resumo.totalDespesas)} accent="bad" hint={`${data.faturas.length} registo(s)`} />
                <KPI label="Saldo" value={fmtEuro(saldoGestao)} accent={saldoGestao >= -0.005 ? 'good' : 'bad'} hint={saldoGestao >= -0.005 ? 'Resultado positivo' : 'Resultado negativo'} />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 mb-6">
                <KPI label="Receitas" value={fmtEuro(data.resumo.totalReceitas)} accent="good" hint={`${data.receitas.length} registo(s)`} />
                <KPI label="Despesas" value={fmtEuro(data.resumo.totalDespesas)} accent="bad" hint={`${data.faturas.length} registo(s)`} />
                <KPI label="Saldo" value={fmtEuro(saldoGestao)} accent={saldoGestao >= -0.005 ? 'good' : 'bad'} hint={saldoGestao >= -0.005 ? 'Resultado positivo' : 'Resultado negativo'} />
              </div>
            )}

            {/* Distribuição orçamental por processos */}
            {data.distribuicao.length > 0 && (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-brand">Execução orçamental por atividade ({data.distribuicao.length})</h4>
                  <span className="text-xs text-ink-soft font-mono">
                    Orç. {fmtEuro(data.resumo.totalDistribuido)} · Gasto {fmtEuro(data.resumo.totalGastoDestinos)}
                  </span>
                </div>
                <Table>
                  <THead><TH>Atividade</TH><TH align="right">Orçamento</TH><TH align="right">Gasto real</TH><TH>Execução</TH></THead>
                  <TBody>
                    {data.distribuicao.map(a => {
                      const pct = a.valor > 0 ? (a.gastoReal / a.valor) * 100 : 0;
                      const over = a.gastoReal - a.valor > 0.005;
                      return (
                        <TR key={a.id}>
                          <TD>
                            {a.destino.nome}
                            <div className="text-xs text-ink-muted">{a.destino.tipo}</div>
                          </TD>
                          <TD align="right" mono className="font-semibold text-brand">{fmtEuro(a.valor)}</TD>
                          <TD align="right" mono className={over ? 'text-bad-ink font-semibold' : ''}>{fmtEuro(a.gastoReal)}</TD>
                          <TD>
                            <div className="flex items-center gap-2 min-w-[7rem]">
                              <div className="flex-1"><ExecBar gasto={a.gastoReal} orcamento={a.valor} /></div>
                              <span className={`text-xs font-mono shrink-0 ${over ? 'text-bad-ink font-semibold' : 'text-ink-soft'}`}>{Math.round(pct)}%</span>
                            </div>
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </Table>
              </div>
            )}

            {/* Receitas */}
            {data.receitas.length > 0 && (
              <div className="mb-5">
                <h4 className="text-sm font-semibold text-good mb-2">Receitas associadas ({data.receitas.length})</h4>
                <Table>
                  <THead><TH>Data</TH><TH>Título</TH><TH>Financiador</TH><TH>SNC</TH><TH>Estado</TH><TH align="right">Valor</TH></THead>
                  <TBody>
                    {data.receitas.map(r => (
                      <TR key={r.id}>
                        <TD mono>{fmtData(r.data)}</TD>
                        <TD>{r.titulo}</TD>
                        <TD>{r.entidade?.nome || r.financiador || '—'}</TD>
                        <TD>{r.contaSnc && <SncBadge codigo={r.contaSnc.codigo} />}</TD>
                        <TD><Badge variant={estadoVariant(r.estado)}>{r.estado}</Badge></TD>
                        <TD align="right" mono className="font-semibold text-good">{fmtEuro(r.valorEvento)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}

            {/* Despesas */}
            {data.faturas.length > 0 && (
              <div className="mb-2">
                <h4 className="text-sm font-semibold text-bad mb-2">Despesas associadas ({data.faturas.length})</h4>
                <Table>
                  <THead><TH>Data</TH><TH>Documento</TH><TH>Fornecedor</TH><TH>SNC</TH><TH>Estado</TH><TH align="right">Valor</TH></THead>
                  <TBody>
                    {data.faturas.map(f => (
                      <TR key={f.id}>
                        <TD mono>{fmtData(f.data)}</TD>
                        <TD>{f.titulo}{f.numero && <div className="text-xs text-ink-muted">{f.numero}</div>}</TD>
                        <TD>{f.entidade?.nome || f.fornecedor || '—'}</TD>
                        <TD>{f.contaSnc && <SncBadge codigo={f.contaSnc.codigo} />}</TD>
                        <TD><Badge variant={estadoVariant(f.estado)}>{f.estado}</Badge></TD>
                        <TD align="right" mono className="font-semibold">{fmtEuro(f.valorEvento)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}

            {data.receitas.length === 0 && data.faturas.length === 0 && (
              <Empty icon={<FileText className="w-10 h-10" />}>Sem receitas nem despesas associadas a este processo.</Empty>
            )}
          </>
        )}
      </Modal>

      {p && showPartilhar && (
        <PartilharProcessoModal processo={p} onClose={() => setShowPartilhar(false)} />
      )}
    </>
  );
}
