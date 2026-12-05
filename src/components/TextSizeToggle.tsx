import { useEffect, useState } from 'react';

const key = 'zantra_large_text';

export default function TextSizeToggle() {
  const [large, setLarge] = useState(() => localStorage.getItem(key) === 'true');

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', large);
    localStorage.setItem(key, String(large));
    return () => document.documentElement.classList.remove('large-text');
  }, [large]);

  return (
    <button type="button" className={`btn-secondary shrink-0 px-2 ${large ? 'border-brand-600 bg-brand-50 text-brand-800' : ''}`}
      aria-label="Letra maior" aria-pressed={large} title={large ? 'Voltar à letra padrão' : 'Aumentar a letra'}
      onClick={() => setLarge((current) => !current)}>
      <span aria-hidden="true">{large ? 'A+' : 'A'}</span>
    </button>
  );
}
