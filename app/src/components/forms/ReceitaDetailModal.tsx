import { ReactNode } from 'react';
import { Paperclip } from 'lucide-react';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge, SncBadge, estadoVariant } from '@/components/ui/Badge';
import { fmtData, fmtEuro } from '@/lib/format';
import { openProtected } from '@/lib/download';
import { useToast } from '@/contexts/ToastContext';
import type { Receita } from '@/lib/types';

function Campo({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div>
      <div className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider">{label}</div>
      <div className="text-ink mt-0.5 break-words">{children ?? '—'}</div>
    </div>
  );
}

/** Vista só-de-leitura de uma receita (todos os dados, sem editar). */
export function ReceitaDetailModal({ receita: r, onClose }: { receita: Receita; onClose: () => void }) {
  const { promise } = useToast();
  const financiador = r.entidade?.nome || r.financiador;
  const nif = r.entidade?.nif;
  const processos = r.receitaEventos ?? [];

  const footer = (
    <>
      {r.anexo && (
        <Button variant="ghost" icon={<Paperclip className="w-4 h-4" />}
                onClick={() => promise(openProtected(`/receitas/${r.id}/anexo`), { loading: 'A abrir documento…', success: 'Documento aberto numa nova aba', error: (e) => e?.message || 'Não foi possível abrir' })}>
          Documento
        </Button>
      )}
      <ModalCancelButton>Fechar</ModalCancelButton>
    </>
  );

  const title = (
    <div className="flex items-center gap-2 flex-wrap">
      <Badge variant="neutral">Receita</Badge>
      <span>{r.titulo}</span>
    </div>
  );

  return (
    <Modal open onClose={onClose} size="lg" title={title} footer={footer}>
      <div className="flex items-center justify-between mb-5">
        <div className="font-mono tabular text-2xl font-bold text-ink">{fmtEuro(r.valor)}</div>
        <Badge variant={estadoVariant(r.estado)}>{r.estado}</Badge>
      </div>

      <div className="bg-surface-page rounded-lg p-4 mb-5 grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
        <Campo label="Data">{fmtData(r.data)}</Campo>
        <Campo label="Financiador / origem">{financiador || '—'}</Campo>
        <Campo label="NIF">{nif ? <span className="font-mono">{nif}</span> : '—'}</Campo>
        <Campo label="Categoria">{r.categoria || '—'}</Campo>
        <Campo label="Conta SNC">
          {r.contaSnc
            ? <span className="inline-flex items-center gap-1"><SncBadge codigo={r.contaSnc.codigo} /> <span className="text-xs text-ink-soft">{r.contaSnc.nome}</span></span>
            : <span className="text-bad-ink text-xs">por classificar</span>}
        </Campo>
        <Campo label="Tesouraria">{r.movimento?.conta || '—'}</Campo>
      </div>

      {r.observacoes && (
        <div className="mb-5">
          <div className="text-ink-muted uppercase text-[0.68rem] font-semibold tracking-wider mb-1">Observações</div>
          <div className="text-sm text-ink bg-surface-alt rounded-lg p-3 whitespace-pre-wrap">{r.observacoes}</div>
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
