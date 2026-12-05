import type { ReactNode } from 'react';

export default function PageHeader({ title, context, description, actions, compact = false }: {
  title: string; context?: string; description?: ReactNode; actions?: ReactNode; compact?: boolean;
}) {
  return (
    <header className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-surface-200 ${compact ? 'shrink-0 pb-1.5' : 'pb-3'}`}>
      <div className="min-w-0">
        <h1 className={`font-bold text-surface-900 ${compact ? 'text-xl' : 'text-2xl'}`}>
          {title}{context && <span className="font-semibold text-surface-600"> — {context}</span>}
        </h1>
        {description && <div className={`mt-0.5 text-surface-600 ${compact ? 'text-xs' : 'text-sm'}`}>{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
