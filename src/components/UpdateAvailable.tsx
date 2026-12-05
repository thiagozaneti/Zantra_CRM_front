import { useEffect, useState } from 'react';
import FatCowIcon from './FatCowIcon';

export default function UpdateAvailable() {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!__ZANTRA_BUILD_ID__ || available) return;
    const controller = new AbortController();
    let checking = false;
    const check = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const response = await fetch('/version.json', {
          cache: 'no-store', credentials: 'omit', signal: controller.signal,
        });
        if (!response.ok) return;
        const { version } = await response.json();
        if (!controller.signal.aborted && typeof version === 'string' && version && version !== __ZANTRA_BUILD_ID__) {
          setAvailable(true);
        }
      } catch {
        // Uma indisponibilidade temporária não deve interromper o trabalho.
      } finally {
        checking = false;
      }
    };
    void check();
    const timer = window.setInterval(check, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [available]);

  if (!available) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-brand-200 bg-brand-50 px-3 py-1.5 text-sm text-brand-900" role="status">
      <span>Nova versão disponível. Salve o que estiver fazendo antes de atualizar.</span>
      <button type="button" className="btn-secondary px-2 py-1" onClick={() => window.location.reload()}>
        <FatCowIcon name="arrow_refresh" size={16} /> Atualizar aplicativo
      </button>
    </div>
  );
}
