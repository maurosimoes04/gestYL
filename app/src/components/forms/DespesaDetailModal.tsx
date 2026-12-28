import { ReactNode } from 'react';
import { Paperclip, Receipt } from 'lucide-react';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge, SncBadge, estadoVariant } from '@/components/ui/Badge';
import { fmtData, fmtEuro } from '@/lib/format';
import { openProtected } from '@/lib/download';
import { useToast } from '@/contexts/ToastContext';
import type { Fatura } from '@/lib/types';

function Campo({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div>
      <div className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">{label}</div>
      <div className="text-ink mt-0.5 break-words">{children ?? '—'}</div>
    </div>
  );
}

/** Vista só-de-leitura de uma despesa (todos os dados, sem editar). */
export function DespesaDetailModal({ fatura: f, onClose }: { fatura: Fatura; onClose: () => void }) {
  const { promise } = useToast();
  const fornecedor = f.entidade?.nome || f.fornecedor;
  const nif = f.entidade?.nif || f.fornecedorNif;
  const processos = f.faturaEventos ?? [];

  const footer = (
    <>
      {f.anexo && (
        <Button variant="ghost" icon={<Paperclip className="w-4 h-4" />}
                onClick={() => promise(openProtected(`/faturas/${f.id}/anexo`), { loading: 'A abrir fatura…', success: 'Fatura aberta numa nova aba', error: (e) => e?.message || 'Não foi possível abrir' })}>
          Fatura
        </Button>
      )}
      {f.comprovativo && (
        <Button variant="ghost" icon={<Receipt className="w-4 h-4" />}
                onClick={() => promise(openProtected(`/faturas/${f.id}/comprovativo`), { loading: 'A abrir comprovativo…', success: 'Comprovativo aberto numa nova aba', error: (e) => e?.message || 'Não foi possível abrir' })}>
          Comprovativo
        </Button>
      )}
      <ModalCancelButton>Fechar</ModalCancelButton>
    </>
  );

  const title = (
    <div className="flex items-center gap-2 flex-wrap">
      <Badge variant="neutral">{f.tipo}</Badge>
      <span>{f.titulo}</span>
    </div>
  );

  return (
    <Modal open onClose={onClose} size="lg" title={title} footer={footer}>
      <div className="flex items-center justify-between mb-5">
        <div className="font-mono tabular text-2xl font-bold text-ink">{fmtEuro(f.valor)}</div>
        <Badge variant={estadoVariant(f.estado)}>{f.estado}</Badge>
      </div>

      <div className="bg-surface-page rounded-lg p-4 mb-5 grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
        <Campo label="Nº documento">{f.numero ? <span className="font-mono">{f.numero}</span> : '—'}</Campo>
        <Campo label="Data">{fmtData(f.data)}</Campo>
        <Campo label="Vencimento">{f.dataVencimento ? fmtData(f.dataVencimento) : '—'}</Campo>
        <Campo label="Fornecedor">{fornecedor || '—'}</Campo>
        <Campo label="NIF">{nif ? <span className="font-mono">{nif}</span> : '—'}</Campo>
        <Campo label="Departamento">{f.departamento || '—'}</Campo>
        <Campo label="Conta SNC">
          {f.contaSnc
            ? <span className="inline-flex items-center gap-1"><SncBadge codigo={f.contaSnc.codigo} /> <span className="text-xs text-ink-soft">{f.contaSnc.nome}</span></span>
            : <span className="text-bad-ink text-xs">por classificar</span>}
        </Campo>
        <Campo label="Tesouraria">{f.movimento?.conta || '—'}</Campo>
      </div>

      {f.descricao && (
        <div className="mb-5">
          <div className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider mb-1">Descrição / observações</div>
          <div className="text-sm text-ink bg-surface-alt rounded-lg p-3 whitespace-pre-wrap">{f.descricao}</div>
        </div>
      )}

      {processos.length > 0 && (
        <div className="mb-1">
          <div className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider mb-2">Processos associados</div>
          <div className="flex flex-wrap gap-2">
            {processos.map(pe => (
              <span key={pe.eventoId} className="inline-flex items-center gap-2 bg-white border border-line rounded-full px-3 py-1 text-sm">
                <span className="text-ink">{pe.evento?.nome || `Processo #${pe.eventoId}`}</span>
                <span className="font-mono font-semibold text-brand">{fmtEuro(pe.valor)}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
