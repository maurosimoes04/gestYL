import { useState, useEffect, FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { FormField } from '@/components/ui/FormField';
import { AuthShell } from '@/components/ui/AuthShell';
import { useToast } from '@/contexts/ToastContext';
import { getSupabase } from '@/lib/supabase';

export function ResetPasswordPage() {
  const nav = useNavigate();
  const { toast } = useToast();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null); // null = a verificar
  const [error, setError] = useState<string | null>(null);

  // O link do email estabelece uma sessão de recuperação (detetada no URL).
  useEffect(() => {
    let active = true;
    let unsub: (() => void) | undefined;
    (async () => {
      const supabase = await getSupabase();
      const { data } = await supabase.auth.getSession();
      if (active && data.session) setReady(true);
      const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
        if (active && s) setReady(true);
      });
      unsub = () => sub.subscription.unsubscribe();
      // Dá margem ao cliente para processar o token do URL antes de concluir que falhou.
      setTimeout(() => { if (active) setReady(prev => (prev === null ? false : prev)); }, 1500);
    })();
    return () => { active = false; unsub?.(); };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) { setError('A password deve ter pelo menos 8 caracteres.'); return; }
    if (pw !== pw2) { setError('As passwords não coincidem.'); return; }
    setError(null);
    setLoading(true);
    try {
      const supabase = await getSupabase();
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
      toast('Password atualizada. Entra com a nova password.', 'success');
      nav('/login', { replace: true });
    } catch (err: any) {
      setError(err.message || 'Não foi possível atualizar a password. Pede um novo link.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell subtitle="Definir nova password">
      {ready === false ? (
        <div className="flex flex-col items-center gap-3 text-center animate-pop-in">
          <h1 className="text-lg font-bold text-ink">Link inválido ou expirado</h1>
          <p className="text-sm text-ink-soft">
            Abre esta página a partir do link mais recente do email de recuperação, ou pede um novo.
          </p>
          <Link to="/forgot-password" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-strong transition-colors mt-1">
            Pedir novo link
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-2 text-center mb-1">
            <div className="w-12 h-12 rounded-full bg-brand-soft text-brand grid place-items-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <p className="text-sm text-ink-soft">Escolhe uma nova password para a tua conta.</p>
          </div>
          <FormField label="Nova password" required hint="Mínimo 8 caracteres.">
            <PasswordInput value={pw} onChange={e => setPw(e.target.value)} required autoFocus placeholder="••••••••" />
          </FormField>
          <FormField label="Confirmar password" required>
            <PasswordInput value={pw2} onChange={e => setPw2(e.target.value)} required placeholder="••••••••" />
          </FormField>
          {error && (
            <div className="text-xs text-bad-ink bg-bad-soft border border-bad/20 rounded-xl px-3 py-2">{error}</div>
          )}
          <Button type="submit" loading={loading} className="w-full justify-center mt-1">
            {loading ? 'A atualizar…' : 'Guardar nova password'}
          </Button>
          <div className="flex justify-center text-xs text-ink-soft pt-1">
            <Link to="/login" className="inline-flex items-center gap-1 hover:text-brand transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao início de sessão
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
