import { forwardRef, InputHTMLAttributes, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from './Input';
import { cn } from '@/lib/cn';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** Campo de password com botão de mostrar/ocultar (olho), estilo iOS. */
export const PasswordInput = forwardRef<HTMLInputElement, Props>(function PasswordInput({ className, ...rest }, ref) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={show ? 'text' : 'password'} className={cn('pr-11', className)} {...rest} />
      <button type="button" onClick={() => setShow(s => !s)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-ink-soft hover:text-brand hover:bg-brand-soft transition-all duration-150 ease-spring active:scale-90"
              title={show ? 'Ocultar password' : 'Mostrar password'}
              aria-label={show ? 'Ocultar password' : 'Mostrar password'}>
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
});
