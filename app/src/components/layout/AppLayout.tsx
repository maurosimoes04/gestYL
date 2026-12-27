import { Outlet } from 'react-router-dom';
import { TopNav } from './TopNav';
import { useAuth } from '@/contexts/AuthContext';
import { ylWatermarkStyle } from '@/lib/ylWatermark';

export function AppLayout() {
  const { role } = useAuth();

  return (
    <div className="h-full flex flex-col bg-surface-page">
      <TopNav />

      <div className="relative flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Marca d'água YL (camada por trás do conteúdo) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 z-0" style={ylWatermarkStyle()} />

        {role === 'fiscal' && (
          <div className="relative z-10 px-6 py-2 bg-warn-soft text-warn-ink text-xs font-medium border-b border-warn/20">
            Acesso de visualização (Conselho Fiscal). Alterações estão bloqueadas.
          </div>
        )}

        <main className="relative z-10 flex-1 overflow-y-auto">
          <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-6 md:py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
