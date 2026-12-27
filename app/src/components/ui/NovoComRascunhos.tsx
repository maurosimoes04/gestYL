import { useState, useRef, useEffect } from 'react';
import { Plus, ChevronDown, Trash2, FileClock } from 'lucide-react';
import { Button } from './Button';
import { useDrafts, deleteDraft } from '@/hooks/useFormDraft';
import { cn } from '@/lib/cn';

function quando(ts: number): string {
  try {
    return new Date(ts).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

/**
 * Botão "Novo…" com painel de rascunhos guardados (retomar / eliminar).
 * `onNew` abre em branco; `onResume(id)` abre a partir de um rascunho.
 */
export function NovoComRascunhos({ type, label, onNew, onResume }: {
  type: string;
  label: string;
  onNew: () => void;
  onResume: (id: string) => void;
}) {
  const drafts = useDrafts(type);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, []);

  return (
    <div className="relative inline-flex" ref={ref}>
      <Button icon={<Plus className="w-4 h-4" />} onClick={onNew} className="rounded-r-none">{label}</Button>
      <Button onClick={() => setOpen(o => !o)} aria-label="Rascunhos"
              className="rounded-l-none px-2.5 border-l border-white/25 gap-1">
        {drafts.length > 0 && (
          <span className="min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-white/25 text-[0.65rem] font-bold grid place-items-center">
            {drafts.length}
          </span>
        )}
        <ChevronDown className={cn('w-4 h-4 transition-transform duration-200', open && 'rotate-180')} />
      </Button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] z-50 rounded-2xl border border-line bg-white/95 backdrop-blur-xl shadow-lg p-1.5 animate-pop-in">
          <div className="flex items-center gap-2 px-3 py-1.5 text-[0.68rem] uppercase tracking-wider text-ink-soft font-semibold">
            <FileClock className="w-3.5 h-3.5" /> Rascunhos ({drafts.length})
          </div>
          {drafts.length === 0 ? (
            <div className="px-3 py-4 text-sm text-ink-soft text-center">Sem rascunhos guardados.</div>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto">
              {drafts.map(d => (
                <div key={d.id} className="group flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-surface-alt transition-colors">
                  <button type="button" onClick={() => { setOpen(false); onResume(d.id); }}
                          className="flex-1 min-w-0 text-left px-1 py-1 rounded-lg active:scale-[.99] transition-transform">
                    <div className="text-sm font-medium text-ink truncate">{d.title}</div>
                    <div className="text-xs text-ink-soft">{quando(d.ts)}</div>
                  </button>
                  <button type="button" onClick={() => deleteDraft(type, d.id)}
                          className="p-1.5 rounded-lg text-ink-soft hover:text-bad-ink hover:bg-bad-soft transition-all duration-150 ease-spring active:scale-90"
                          title="Eliminar rascunho" aria-label="Eliminar rascunho">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
