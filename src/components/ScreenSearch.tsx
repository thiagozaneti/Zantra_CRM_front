import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { navigationPageIcon, searchNavigation, type NavigationGroup } from '../lib/navigation';
import FatCowIcon from './FatCowIcon';

export default function ScreenSearch({ groups, onClose, onSelect }: {
  groups: NavigationGroup[];
  onClose: () => void;
  onSelect: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const results = searchNavigation(groups, query);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    inputRef.current?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      id="screen-search"
      aria-labelledby="screen-search-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-xl border border-surface-200 bg-white p-0 text-surface-900 shadow-xl backdrop:bg-black/50"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="flex max-h-[min(36rem,85dvh)] flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="screen-search-title" className="text-lg font-semibold">Encontrar tela</h2>
          <button type="button" aria-label="Fechar pesquisa" onClick={onClose} className="rounded-lg p-2 hover:bg-surface-100">
            <FatCowIcon name="cancel" size={20} />
          </button>
        </div>
        <div className="relative">
          <label htmlFor="find-page" className="sr-only">Nome da tela</label>
          <FatCowIcon name="magnifier" size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input id="find-page" ref={inputRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Digite o nome de uma tela" className="w-full py-2 pl-10 pr-3" />
        </div>
        <ul aria-label="Telas disponíveis" className="min-h-0 divide-y divide-surface-100 overflow-y-auto">
          {results.map((page) => (
            <li key={page.path}>
              <Link to={page.path} onClick={onSelect} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-brand-50">
                <FatCowIcon name={navigationPageIcon(page.path)} size={24} />
                <span>
                  <span className="block text-sm font-semibold">{page.label}</span>
                  <span className="block text-xs text-surface-600">{page.area ? `${page.area} · ` : ''}{page.description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {!results.length && <p role="status" className="text-sm text-surface-600">Nenhuma tela encontrada entre seus acessos.</p>}
        <footer className="border-t border-surface-200 pt-2 text-xs text-surface-600">
          <a href="https://www.fatcow.com/free-icons" target="_blank" rel="noreferrer" className="underline">Créditos dos ícones: FatCow</a>
        </footer>
      </div>
    </dialog>
  );
}
