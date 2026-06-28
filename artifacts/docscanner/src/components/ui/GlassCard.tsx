import React from 'react';
import { cn } from '@/lib/utils';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  hoverEffect?: boolean;
}

export function GlassCard({ children, className, hoverEffect = false, ...props }: GlassCardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-[12px] text-card-foreground shadow-sm",
        hoverEffect && "transition-all duration-300 hover:scale-[1.02] hover:border-primary/50 hover:shadow-lg hover:shadow-primary/20",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
