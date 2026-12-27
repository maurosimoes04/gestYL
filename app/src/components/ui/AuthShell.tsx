import { ReactNode } from 'react';
import { ylWatermarkStyle } from '@/lib/ylWatermark';
import { cn } from '@/lib/cn';

/** Moldura das páginas públicas/autenticação (login, recuperar password, partilha). */
export function AuthShell({ children, subtitle, width = 'sm' }: {
  children: ReactNode;
  subtitle?: ReactNode;
  width?: 'sm' | 'md';
}) {
  return (
    <div className="relative min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-soft via-surface-page to-accent-soft p-4 overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={ylWatermarkStyle(0.05)} />
      <div className={cn('relative w-full animate-modal-in', width === 'md' ? 'max-w-md' : 'max-w-sm')}>
        <div className="flex flex-col items-center gap-2 mb-6">
          <img src="/app/logo-original.png" alt="Young-Link" className="w-64 h-32 object-contain" />
          {subtitle && <p className="text-sm text-ink-soft text-center">{subtitle}</p>}
        </div>
        <div className="bg-white/90 backdrop-blur-xl rounded-2xl border border-line shadow-lg p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
