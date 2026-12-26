import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'gold' | 'secondary' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-pitch text-white hover:bg-[#15803D] shadow-sm shadow-black/30',
  gold: 'bg-gold text-gold-foreground hover:bg-[#FBD36A] font-semibold shadow-sm shadow-black/30',
  secondary: 'bg-surface text-foreground border border-border hover:bg-[#1B2C42]',
  ghost: 'text-muted-foreground hover:text-foreground hover:bg-surface/80',
};

export function Button({ className, variant = 'primary', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
