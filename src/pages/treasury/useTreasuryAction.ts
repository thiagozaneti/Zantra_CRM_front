import { useRef, useState } from 'react';
import { useToast } from '../../components/Toast';

export function useTreasuryAction() {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const run = async (action: () => Promise<void>) => {
    if (guard.current) return;
    guard.current = true; setBusy(true);
    try { await action(); } catch (err) { showToast('error', (err as Error).message); }
    finally { guard.current = false; setBusy(false); }
  };
  return { busy, run, showToast };
}
