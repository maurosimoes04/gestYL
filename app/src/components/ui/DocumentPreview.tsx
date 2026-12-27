import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, Paperclip, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/cn';

interface Props {
  /** Ficheiro recém-selecionado (ainda não guardado) — pré-visualizado localmente. */
  file?: File | null;
  /** Ficheiro já guardado no servidor (atrás de autenticação): só nome + abrir. */
  current?: { name: string; onOpen?: () => void } | null;
  className?: string;
}

/**
 * Pré-visualização do documento anexado.
 * - Imagem (JPG/PNG): <img> via object URL.
 * - PDF: <iframe> via object URL (primeira página).
 * - Ficheiro já guardado no servidor: cartão com nome + "Abrir" (não é possível
 *   embeber inline por estar protegido por autenticação).
 */
export function DocumentPreview({ file, current, className }: Props) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const box = cn(
    'rounded-xl border border-line bg-surface-alt overflow-hidden flex items-center justify-center',
    'aspect-[3/4] w-full',
    className,
  );

  // 1) Ficheiro novo com pré-visualização
  if (file && url) {
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';
    if (isImage) {
      return (
        <div className={box}>
          <img src={url} alt={file.name} className="w-full h-full object-contain bg-white" />
        </div>
      );
    }
    if (isPdf) {
      return (
        <div className={cn(box, 'bg-white')}>
          <iframe title={file.name} src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="w-full h-full" />
        </div>
      );
    }
    // Outro tipo de ficheiro novo
    return (
      <div className={cn(box, 'flex-col gap-2 text-ink-soft')}>
        <Paperclip className="w-8 h-8" />
        <span className="text-xs px-3 text-center truncate max-w-full">{file.name}</span>
      </div>
    );
  }

  // 2) Ficheiro já guardado no servidor
  if (current) {
    return (
      <button
        type="button"
        onClick={current.onOpen}
        disabled={!current.onOpen}
        className={cn(box, 'flex-col gap-2 text-ink-soft transition-all duration-200 ease-spring hover:border-brand/60 hover:bg-brand-soft/30 active:scale-[.99] disabled:cursor-default')}
      >
        <FileText className="w-8 h-8 text-brand" />
        <span className="text-xs px-3 text-center truncate max-w-full text-ink font-medium">{current.name}</span>
        {current.onOpen && (
          <span className="inline-flex items-center gap-1 text-xs text-brand font-medium"><ExternalLink className="w-3 h-3" /> Abrir</span>
        )}
      </button>
    );
  }

  // 3) Vazio (sem documento)
  return (
    <div className={cn(box, 'flex-col gap-2 text-ink-muted border-dashed')}>
      <ImageIcon className="w-8 h-8" />
      <span className="text-xs px-3 text-center">Sem documento anexado</span>
    </div>
  );
}
