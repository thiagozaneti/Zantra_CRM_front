import { useEffect, useState } from 'react';
import FatCowIcon from './FatCowIcon';
import { request } from '../lib/api';
import { useToast } from './Toast';

export default function DesktopDownload() {
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(false);
  const { showToast } = useToast();
  useEffect(() => {
    const controller = new AbortController();
    request('/desktop/status', { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setAvailable(data.available === true);
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (!available) return null;
  return <button type="button" disabled={checking} className="btn-secondary mb-3 flex w-full justify-start gap-2 text-xs" onClick={async () => {
    setChecking(true);
    try {
      const status = await request('/desktop/status');
      if (!status.available) throw new Error('O instalador ainda não foi publicado.');
      window.location.assign('/api/desktop/download');
    } catch {
      showToast('warning', 'Não foi possível iniciar o download do aplicativo.');
    } finally { setChecking(false); }
  }}>
    <FatCowIcon name="download" size={16}/> Baixar RPCC SYS Desktop
  </button>;
}
