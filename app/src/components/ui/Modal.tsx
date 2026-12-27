import { ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const sizes = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

export function Modal({ open, onClose, title, children, footer, size = 'md' }: Props) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = prevOverflow; };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-ink/40 backdrop-blur-md overflow-y-auto animate-overlay-in"
         onClick={onClose}>
      <div className={cn(
             'bg-white shadow-lg border border-line w-full flex flex-col',
             'rounded-t-2xl sm:rounded-2xl max-h-[92vh] sm:max-h-[90vh] sm:my-8',
             'animate-sheet-up sm:animate-modal-in',
             sizes[size],
           )}
           onClick={e => e.stopPropagation()}>
        {title && (
          <div className="flex justify-between items-center px-6 py-4 border-b border-line/80 bg-white/85 backdrop-blur-xl rounded-t-2xl sticky top-0 z-10">
            <h3 className="text-lg font-semibold text-ink">{title}</h3>
            <button onClick={onClose}
                    className="p-1.5 rounded-lg hover:bg-surface-alt text-ink-soft hover:text-ink transition-all duration-200 ease-spring active:scale-90">
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {children}
        </div>
        {footer && (
          <div className="px-6 py-4 border-t border-line/80 flex justify-end gap-2 bg-white/85 backdrop-blur-xl rounded-b-2xl sticky bottom-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
