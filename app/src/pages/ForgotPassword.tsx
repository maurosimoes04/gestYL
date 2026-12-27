import { useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { AuthShell } from '@/components/ui/AuthShell';
import { useToast } from '@/contexts/ToastContext';
import { getSupabase } from '@/lib/supabase';

export function ForgotPasswordPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const supabase = await getSupabase();
      const redirectTo = `${window.location.origin}/app/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) throw error;
      setSent(true);
    } catch (err: any) {
      toast(err.message || 'Não foi possível enviar o email de recuperação.', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell subtitle="Recuperar acesso">
      {sent ? (
        <div className="flex flex-col items-center gap-3 text-center animate-pop-in">
          <div className="w-12 h-12 rounded-full bg-good-soft text-good-ink grid place-items-center">
            <MailCheck className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-ink">Email enviado</h1>
          <p className="text-sm text-ink-soft">
            Se existir uma conta associada a <strong>{email}</strong>, vais receber um link para definir uma nova password.
            Verifica também a pasta de spam.
          </p>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-strong transition-colors mt-1">
            <ArrowLeft className="w-4 h-4" /> Voltar ao início de sessão
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <p className="text-sm text-ink-soft">
            Indica o teu email e enviamos-te um link para redefinires a password.
          </p>
          <FormField label="Email" required>
            <Input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoFocus placeholder="nome@younglink.net" />
          </FormField>
          <Button type="submit" loading={loading} className="w-full justify-center mt-1">
            {loading ? 'A enviar…' : 'Enviar link de recuperação'}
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
