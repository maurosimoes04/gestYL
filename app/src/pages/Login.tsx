import { useState, FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { FormField } from '@/components/ui/FormField';
import { AuthShell } from '@/components/ui/AuthShell';
import { useToast } from '@/contexts/ToastContext';

export function LoginPage() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      nav('/', { replace: true });
    } catch (err: any) {
      toast(err.message || 'Email ou password inválidos.', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell subtitle="Entra com a tua conta YL">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormField label="Email" required>
          <Input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoFocus placeholder="nome@younglink.net" />
        </FormField>
        <FormField label="Password" required>
          <PasswordInput value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••" />
        </FormField>
        <Button type="submit" loading={loading} className="w-full justify-center mt-2">
          {loading ? 'A entrar…' : 'Entrar'}
        </Button>
        <div className="flex justify-center text-xs text-ink-soft pt-2">
          <Link to="/forgot-password" className="hover:text-brand transition-colors">Esqueci-me da password</Link>
        </div>
      </form>
    </AuthShell>
  );
}
