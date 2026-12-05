import type { ReactNode } from 'react';
import FatCowIcon, { type FatCowName } from './FatCowIcon';

export type NoticeTone = 'success' | 'error' | 'warning' | 'info';

const appearance: Record<NoticeTone, { label: string; icon: FatCowName; color: string }> = {
  success: { label: 'Concluído', icon: 'tick_button', color: 'border-emerald-300 bg-emerald-50 text-emerald-950' },
  error: { label: 'Erro', icon: 'cancel', color: 'border-red-300 bg-red-50 text-red-950' },
  warning: { label: 'Atenção', icon: 'error', color: 'border-amber-300 bg-amber-50 text-amber-950' },
  info: { label: 'Informação', icon: 'information', color: 'border-brand-200 bg-brand-50 text-brand-900' },
};

export default function Notice({ tone, children, compact = false, action, className = '' }: {
  tone: NoticeTone; children: ReactNode; compact?: boolean; action?: ReactNode; className?: string;
}) {
  const { label, icon, color } = appearance[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'}
      className={`${compact ? 'inline-flex items-center gap-1.5 px-2 py-0.5 text-xs' : 'flex items-start gap-2 px-3 py-2 text-sm'} rounded-sm border ${color} ${className}`}>
      <FatCowIcon name={icon} size={compact ? 14 : 18} />
      <div className="min-w-0 flex-1 break-words">
        <strong>{label}:</strong>{' '}{children}
      </div>
      {action}
    </div>
  );
}
