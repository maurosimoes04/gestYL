import { cn } from '@/lib/cn';
import { CSSProperties } from 'react';

export function Spinner({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg className={cn('animate-spin text-brand', className)} width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Monograma YL (recolorido via máscara CSS a partir do PNG branco oficial). */
function ylMarkStyle(color: string): CSSProperties {
  return {
    WebkitMaskImage: 'url(/app/yl-mark.png)',
    maskImage: 'url(/app/yl-mark.png)',
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    backgroundColor: color,
  };
}

/** Loader de marca: anel a rodar com o monograma YL ao centro (pulsar). */
export function BrandLoader({ size = 48, className }: { size?: number; className?: string }) {
  return (
    <div className={cn('relative shrink-0', className)} style={{ width: size, height: size }}>
      <svg className="animate-spin absolute inset-0 text-brand" width={size} height={size} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.5" opacity="0.15" />
        <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <div aria-hidden className="absolute animate-pulse" style={{ inset: size * 0.26, ...ylMarkStyle('#1e3a8a') }} />
    </div>
  );
}

/** Bloco de carregamento de página/secção, com identidade YL. */
export function LoadingBlock({ message = 'A carregar…' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-ink-soft">
      <BrandLoader />
      <span className="text-sm">{message}</span>
    </div>
  );
}
