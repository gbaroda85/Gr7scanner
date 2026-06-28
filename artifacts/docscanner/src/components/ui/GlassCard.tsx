import React from 'react';
import { cn } from '@/lib/utils';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  hoverEffect?: boolean;
  asChild?: boolean;
}

export function GlassCard({ children, className, hoverEffect = false, asChild, ...props }: GlassCardProps) {
  const base = cn(
    "rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-[12px] text-card-foreground shadow-sm",
    hoverEffect && "transition-all duration-300 hover:scale-[1.02] hover:border-primary/50 hover:shadow-lg hover:shadow-primary/20",
    className
  );
  if (asChild && React.isValidElement(children)) {
    return React.cloneElement(children as React.ReactElement<React.HTMLAttributes<HTMLElement>>, {
      className: cn(base, (children as React.ReactElement<React.HTMLAttributes<HTMLElement>>).props.className),
    });
  }
  return (
    <div className={base} {...props}>
      {children}
    </div>
  );
}
