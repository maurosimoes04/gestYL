import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { useToast } from '@/contexts/ToastContext';
import { ylWatermarkStyle } from '@/lib/ylWatermark';

export function LoginPage() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="relative min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-soft via-surface-page to-accent-soft p-4 overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={ylWatermarkStyle(0.05)} />
      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center gap-3 mb-8">
          <img src="/app/logo-original.png" alt="Young-Link" className="w-72 h-36 object-contain" />
          <div className="text-center">
            <p className="text-sm text-ink-soft mt-1">Entra com a tua conta YL</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="bg-white rounded-lg border border-line shadow-card p-6 flex flex-col gap-4">
          <FormField label="Email" required>
            <Input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoFocus />
          </FormField>
          <FormField label="Password" required>
            <div className="relative">
              <Input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required className="pr-11" />
              <button type="button" onClick={() => setShowPassword(s => !s)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-ink-soft hover:text-brand hover:bg-brand-soft transition-all duration-150 ease-spring active:scale-90"
                      title={showPassword ? 'Ocultar password' : 'Mostrar password'}
                      aria-label={showPassword ? 'Ocultar password' : 'Mostrar password'}>
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </FormField>
          <Button type="submit" loading={loading} className="w-full justify-center mt-2">
            Entrar
          </Button>
          <div className="flex justify-center text-xs text-ink-soft pt-2">
            <a href="/forgot-password" className="hover:text-brand">Esqueci-me da password</a>
          </div>
        </form>
      </div>
    </div>
  );
}
