import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { navigation, visibleNavigation } from '../../lib/navigation';
import { formatDate, Settings, treasuryApi } from './treasuryApi';

export default function TreasuryHome({ configure = false }: { configure?: boolean }) {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [date, setDate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const pages = visibleNavigation(user?.permissions ?? []).find((group) => group.id === 'treasury')?.pages.filter((page) => page.path !== '/treasury') ?? [];
  const products = navigation.flatMap((group) => group.pages).find((page) => page.path === '/products');
  const load = () => {
    setError('');
    treasuryApi.settings().then((row) => { setSettings(row); setDate(row.lockedUntil?.slice(0, 10) || ''); })
      .catch((err) => setError(err.message));
  };
  useEffect(load, [configure]);

  const save = async (value: string | null) => {
    if (guard.current || !settings) return;
    guard.current = true;
    setBusy(true);
    try {
      const previous = settings.lockedUntil?.slice(0, 10);
      if (previous && (!value || value < previous)) {
        const accepted = await confirm({
          title: value ? 'Reabrir parte do período?' : 'Remover o bloqueio?',
          message: value ? 'Datas anteriormente bloqueadas ficarão liberadas.' : 'A restrição por data deixará de ser aplicada aos lançamentos.',
          confirmText: 'Confirmar', type: 'warning',
        });
        if (!accepted) return;
      }
      const row = await treasuryApi.saveSettings(value);
      setSettings(row); setDate(row.lockedUntil?.slice(0, 10) || '');
      showToast('success', 'Data de bloqueio atualizada.');
    } catch (err) { showToast('error', (err as Error).message); }
    finally { guard.current = false; setBusy(false); }
  };

  return <div className="mx-auto max-w-5xl space-y-5">
    <header><h1 className="text-2xl font-semibold">{configure ? 'Data de bloqueio' : 'Tesouraria'}</h1>
      {!configure && <p className="text-surface-600">Olá, {user?.name}. Escolha uma opção para começar.</p>}
    </header>
    {error && <p role="alert">{error} <button className="underline" onClick={load}>Tentar novamente</button></p>}
    {!settings && !error && <p role="status">Carregando situação do bloqueio...</p>}
    {settings && <section className="card p-5 space-y-3">
      <p>{settings.lockedUntil ? `Lançamentos até ${formatDate(settings.lockedUntil)} estão bloqueados.` : 'Não há bloqueio de lançamentos configurado.'}</p>
      {configure && <>
        {settings.updatedAt && <p className="text-sm text-surface-600">Última alteração: {settings.updatedBy?.name} em {new Date(settings.updatedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>}
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void save(date); }}>
          <label className="grid gap-1 text-sm">Bloquear até<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required disabled={busy}/></label>
          <button className="btn-primary" disabled={busy || !date}>Salvar</button>
          {settings.lockedUntil && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(null)}>Remover bloqueio</button>}
        </form>
      </>}
    </section>}
    {!configure && <div className="flex flex-wrap gap-3">
      {pages.map((page) => <Link key={page.path} className="btn-secondary" to={page.path}>{page.label}</Link>)}
      {products && user?.permissions.includes(products.permission) && <Link className="btn-secondary" to={products.path}>Cadastro de produtos</Link>}
    </div>}
  </div>;
}
