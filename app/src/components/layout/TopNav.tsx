import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Receipt, TrendingUp, Calendar, Package, Wallet,
  FileText, Users, BriefcaseBusiness, Sparkles, LogOut, Settings, Share2,
  Menu, X, ChevronDown,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth } from '@/contexts/AuthContext';
import { useState, useRef, useEffect } from 'react';

type Item = { to: string; icon: any; label: string; end?: boolean };

const primary: Item[] = [
  { to: '/', icon: LayoutDashboard, label: 'Resumo', end: true },
  { to: '/despesas', icon: Receipt, label: 'Despesas' },
  { to: '/receitas', icon: TrendingUp, label: 'Receitas' },
  { to: '/processos', icon: Calendar, label: 'Processos' },
  { to: '/tesouraria', icon: Wallet, label: 'Tesouraria' },
  { to: '/inventario', icon: Package, label: 'Inventário' },
];
const dossie: Item[] = [
  { to: '/entidades', icon: Users, label: 'Entidades' },
  { to: '/rh', icon: BriefcaseBusiness, label: 'RH / Dossiês' },
];
const analise: Item[] = [
  { to: '/relatorios', icon: FileText, label: 'Relatórios' },
  { to: '/partilhas', icon: Share2, label: 'Partilhas' },
  { to: '/ia', icon: Sparkles, label: 'Verificação IA' },
];

/** Hook: fecha um painel ao clicar fora ou com Escape. */
function useDismiss(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [onClose]);
  return ref;
}

/** Pílula de navegação (barra escura) — marcador ativo a branco brilhante. */
function NavPill({ item, onClick }: { item: Item; onClick?: () => void }) {
  const { icon: Icon, label, to, end } = item;
  return (
    <NavLink to={to} end={end} onClick={onClick}
             className={({ isActive }) => cn(
               'group relative inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap',
               'transition-all duration-200 ease-spring active:scale-[.96]',
               isActive ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white',
             )}>
      {({ isActive }) => (
        <>
          <Icon className={cn('w-4 h-4 shrink-0 transition-colors', isActive && 'text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.65)]')} />
          <span>{label}</span>
          {isActive && <span className="absolute left-3 right-3 -bottom-[3px] h-0.5 rounded-full bg-white shadow-[0_0_8px_1px_rgba(255,255,255,0.8)]" />}
        </>
      )}
    </NavLink>
  );
}

/** Menu suspenso de um grupo (ex.: Dossiê, Análise) — estilo glass iOS. */
function NavGroup({ label, items, onNavigate }: { label: string; items: Item[]; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const groupActive = items.some(i => pathname === i.to || pathname.startsWith(i.to + '/'));
  const ref = useDismiss(() => setOpen(false));

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap',
                'transition-all duration-200 ease-spring active:scale-[.96]',
                groupActive || open ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white',
              )}>
        {label}
        <ChevronDown className={cn('w-3.5 h-3.5 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute left-0 mt-2 min-w-[12rem] origin-top-left z-50
                        rounded-2xl border border-line bg-white/95 backdrop-blur-xl shadow-lg p-1.5 animate-pop-in">
          {items.map(i => (
            <NavLink key={i.to} to={i.to} onClick={() => { setOpen(false); onNavigate?.(); }}
                     className={({ isActive }) => cn(
                       'flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium',
                       'transition-all duration-150 active:scale-[.98]',
                       isActive ? 'bg-brand-soft text-brand' : 'text-ink hover:bg-surface-alt',
                     )}>
              <i.icon className="w-4 h-4 shrink-0" />
              {i.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

/** Menu do utilizador (avatar → email, role, terminar sessão). */
function UserMenu({ email, role, onSignOut }: { email?: string | null; role?: string | null; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(() => setOpen(false));
  const initials = (email || '?').slice(0, 2).toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)}
              className="w-9 h-9 rounded-full bg-white/15 text-white text-xs font-bold grid place-items-center
                         hover:bg-white/25 transition-all duration-200 ease-spring active:scale-90 ring-1 ring-white/20"
              title={email || undefined}>
        {initials}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-60 z-50 rounded-2xl border border-line bg-white/95 backdrop-blur-xl shadow-lg p-2 animate-pop-in">
          <div className="px-3 py-2">
            <div className="text-sm font-semibold text-ink truncate">{email}</div>
            {role && <div className="text-[0.65rem] uppercase tracking-wider text-ink-soft mt-0.5">{role}</div>}
          </div>
          <div className="h-px bg-line my-1" />
          <button onClick={() => { setOpen(false); onSignOut(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-bad-ink hover:bg-bad-soft transition-all duration-150 active:scale-[.98]">
            <LogOut className="w-4 h-4" /> Terminar sessão
          </button>
        </div>
      )}
    </div>
  );
}

export function TopNav() {
  const { email, role, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = role === 'admin';

  const allGroups: { label: string; items: Item[] }[] = [
    { label: 'Principal', items: primary },
    { label: 'Dossiê', items: dossie },
    { label: 'Análise', items: analise },
    ...(isAdmin ? [{ label: 'Admin', items: [{ to: '/admin', icon: Settings, label: 'Administração' }] as Item[] }] : []),
  ];

  return (
    <header className="relative z-40 shrink-0 bg-gradient-to-r from-brand to-brand-strong/95 backdrop-blur-xl
                       border-b border-white/10 text-white shadow-lg">
      <div className="mx-auto max-w-[1600px] px-4 md:px-6 h-16 flex items-center gap-3">
        {/* Logótipo */}
        <NavLink to="/" className="flex items-center shrink-0 active:scale-95 transition-transform duration-200">
          <img src="/app/logo-white.png" alt="Young-Link" className="h-12 w-auto object-contain" />
        </NavLink>

        {/* Navegação desktop */}
        <nav className="hidden lg:flex items-center gap-1 flex-1 min-w-0">
          {primary.map(i => <NavPill key={i.to} item={i} />)}
          <NavGroup label="Dossiê" items={dossie} />
          <NavGroup label="Análise" items={analise} />
          {isAdmin && <NavPill item={{ to: '/admin', icon: Settings, label: 'Admin' }} />}
        </nav>

        {/* Direita */}
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline text-[0.68rem] uppercase tracking-wider text-white/50 font-semibold">2026</span>
          <div className="hidden lg:block"><UserMenu email={email} role={role} onSignOut={signOut} /></div>
          {/* Hambúrguer (mobile/tablet) */}
          <button type="button" onClick={() => setMobileOpen(o => !o)}
                  className="lg:hidden p-2 rounded-xl text-white/80 hover:bg-white/10 hover:text-white transition-all duration-200 ease-spring active:scale-90"
                  title="Menu">
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Painel mobile/tablet */}
      {mobileOpen && (
        <>
          <div className="fixed inset-0 top-16 bg-black/30 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />
          <div className="lg:hidden absolute left-0 right-0 top-16 z-40 origin-top
                          bg-gradient-to-b from-brand to-brand-strong border-b border-white/10 shadow-lg
                          max-h-[75vh] overflow-y-auto animate-sheet-up">
            <div className="px-4 py-4 flex flex-col gap-4">
              {allGroups.map(g => (
                <div key={g.label}>
                  {g.label !== 'Principal' && (
                    <div className="px-2 pb-1.5 text-[0.68rem] uppercase tracking-wider text-white/40 font-semibold">{g.label}</div>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    {g.items.map(i => <NavPill key={i.to} item={i} onClick={() => setMobileOpen(false)} />)}
                  </div>
                </div>
              ))}
              <div className="h-px bg-white/10" />
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="min-w-0">
                  <div className="text-sm text-white font-medium truncate">{email}</div>
                  {role && <div className="text-[0.65rem] uppercase tracking-wider text-white/50">{role}</div>}
                </div>
                <button onClick={() => { setMobileOpen(false); signOut(); }}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-white/80 bg-white/10 hover:bg-white/20 border border-white/15 transition-all duration-200 ease-spring active:scale-95">
                  <LogOut className="w-4 h-4" /> Sair
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
