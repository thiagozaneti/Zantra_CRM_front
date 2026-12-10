import FatCowIcon from './FatCowIcon';
import { ReactNode } from 'react';

export function ResultsSummary({ filters, total, singular = 'registro', plural = 'registros', className = '' }: {
  filters?: string[]; total: number; singular?: string; plural?: string; className?: string;
}) {
  const count = `${total.toLocaleString('pt-BR')} ${total === 1 ? singular : plural}`;
  return <p className={`break-words text-sm text-surface-700 ${className}`}>
    <strong>Exibindo:</strong> {filters?.length ? `${filters.join(' · ')} · ` : ''}{count}
  </p>;
}

export function emptyResults(hasFilters: boolean, empty = 'Ainda não há lançamentos.') {
  return hasFilters ? 'Nenhum resultado para os filtros selecionados.' : empty;
}

export function displayPeriod(from: string, to: string) {
  const date = (value: string) => value.split('-').reverse().join('/');
  if (from && to && from !== to) return `${date(from)} a ${date(to)}`;
  if (from && to) return date(from);
  if (from) return `Desde ${date(from)}`;
  if (to) return `Até ${date(to)}`;
  return '';
}

export function FilterBar({ children, onClear, hasFilters = false }: { children: ReactNode; onClear?: () => void; hasFilters?: boolean }) {
  return <div className="rounded-sm border border-surface-200 bg-white p-3"><div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">{children}{onClear && <button type="button" onClick={onClear} disabled={!hasFilters} className="btn-secondary flex items-center justify-center gap-2 disabled:opacity-40"><FatCowIcon name="filter_clear" size={15}/>Limpar</button>}</div></div>;
}

export function Pagination({ page, pages, total, onChange }: { page: number; pages: number; total?: number; onChange: (page: number) => void }) {
  if (pages <= 1) return total !== undefined ? <p className="text-right text-sm text-surface-600">{total} registro(s)</p> : null;
  const visible = Array.from(new Set([1, pages, page - 1, page, page + 1])).filter((item) => item >= 1 && item <= pages).sort((a, b) => a - b);
  return <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-surface-600">{total !== undefined ? `${total} registro(s) · ` : ''}Página {page} de {pages}</p><div className="flex items-center gap-1"><button aria-label="Página anterior" className="h-10 w-10 rounded border bg-white disabled:opacity-40" disabled={page === 1} onClick={() => onChange(page - 1)}><FatCowIcon name="arrow_left" size={17} className="mx-auto"/></button>{visible.map((item, index) => <span key={item} className="flex items-center gap-1">{index > 0 && item - visible[index - 1] > 1 && <span className="px-1 text-surface-600">…</span>}<button aria-label={`Página ${item}`} aria-current={item === page ? 'page' : undefined} onClick={() => onChange(item)} className={`h-10 min-w-10 rounded px-3 text-sm font-medium ${item === page ? 'bg-brand-600 text-white' : 'border bg-white text-surface-700'}`}>{item}</button></span>)}<button aria-label="Próxima página" className="h-10 w-10 rounded border bg-white disabled:opacity-40" disabled={page === pages} onClick={() => onChange(page + 1)}><FatCowIcon name="arrow_right" size={17} className="mx-auto"/></button></div></nav>;
}
