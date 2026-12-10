import Notice from '../components/Notice';
import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { WorkLocation } from '../lib/workLocation';
import FatCowIcon from '../components/FatCowIcon';
import rioDasPedrasLogo from '../images/LOGO-ACQUA-PARK-TOPO-SITE-300X300-1.png';

export default function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, logout, user, confirmWorkLocation, loading: checkingSession } = useAuth();
  const [locations, setLocations] = useState<WorkLocation[] | null>(null);
  const [selectedLocation, setSelectedLocation] = useState('');
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [retry, setRetry] = useState(0);
  const chooseLocation = user?.workLocationConfirmed === false && !user.mustChangePassword;
  const returnTo = useLocation().state?.returnTo;
  const destination = typeof returnTo === 'string' && /^\/(?!\/)/.test(returnTo) && returnTo !== '/login' ? returnTo : '/';

  useEffect(() => {
    if (!chooseLocation) return;
    const controller = new AbortController();
    setLoadingLocations(true);
    setLocations(null);
    setError('');
    api.getWorkLocations(controller.signal).then(({ locations }: { locations: WorkLocation[] }) => {
      if (controller.signal.aborted) return;
      setLocations(locations);
      setSelectedLocation(locations.length === 1 ? locations[0].id : '');
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingLocations(false);
    });
    return () => controller.abort();
  }, [chooseLocation, retry, user?.id]);

  if (checkingSession) return <main className="p-6 text-center" role="status">Verificando acesso...</main>;
  if (user?.mustChangePassword) return <Navigate to="/security" replace />;
  if (user && !chooseLocation) return <Navigate to={destination} replace />;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (chooseLocation) {
        if (!locations || (locations.length && !selectedLocation)) return;
        await confirmWorkLocation(selectedLocation || null);
      } else {
        await login(identifier.trim(), password);
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return <main className="flex min-h-screen items-center justify-center bg-surface-50 px-4 py-6">
    <section className="w-full max-w-md rounded-sm border border-surface-200 bg-white p-6 sm:p-8">
      <div className="w-full">
        <div className="mb-5 flex justify-center"><img src={rioDasPedrasLogo} alt="Rio das Pedras Acqua Park" className="h-24 w-24 object-contain"/></div>

        <div className="mb-6 2xl:mb-8">
          <h2 className="text-center text-2xl font-bold tracking-tight text-surface-900">{chooseLocation ? 'Seu local de trabalho' : 'Acesse sua conta'}</h2>
        </div>

        <section aria-label="Ambientes" className="mb-4 flex items-center justify-between gap-3 border border-surface-200 bg-surface-50 px-3 py-2 text-sm">
          <span className="text-surface-600">Ambiente</span><strong className="text-surface-900">RPCC SYS</strong>
        </section>
        {error && <Notice tone="error" className="mb-5">{error}</Notice>}

        <form onSubmit={handleSubmit} className="space-y-4 2xl:space-y-5">
          {chooseLocation ? <>
            {loadingLocations && <p role="status" className="text-sm">Carregando locais...</p>}
            {locations && locations.length > 0 && <div>
              <label htmlFor="login-work-location" className="mb-2 block text-sm font-medium">Em qual local você está trabalhando?</label>
              <select id="login-work-location" autoFocus required className="w-full" value={selectedLocation} onChange={(event) => setSelectedLocation(event.target.value)}>
                <option value="">Selecione o local</option>
                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
              <p className="mt-2 text-sm text-surface-600">Este local será usado como padrão durante o seu acesso.</p>
            </div>}
            {locations?.length === 0 && <Notice tone="info">Sua conta não tem um local ativo disponível. Você pode continuar sem local. Se precisar de um vínculo, fale com o administrador.</Notice>}
            {locations && <button type="submit" disabled={loading || (locations.length > 0 && !selectedLocation)} className="btn-primary w-full">
              {loading ? 'Confirmando...' : locations.length > 0 ? 'Confirmar local e entrar' : 'Continuar sem local'}
            </button>}
            <div className="flex flex-wrap gap-2">
              {error && <button type="button" disabled={loading} className="btn-secondary" onClick={() => setRetry((n) => n + 1)}>Atualizar locais</button>}
              <button type="button" disabled={loading} className="btn-secondary" onClick={() => void logout().catch((err: Error) => setError(err.message))}>Sair</button>
            </div>
          </> : <>
          <div>
            <label htmlFor="identifier" className="mb-2 block text-sm font-medium text-surface-700">E-mail ou usuário</label>
            <div className="relative">
              <FatCowIcon name="email" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" size={18}/>
              <input id="identifier" type="text" autoComplete="username" autoCapitalize="none" autoFocus value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="w-full rounded-sm border-surface-300 py-3 pl-11 pr-4" placeholder="Digite seu e-mail ou usuário" required/>
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-surface-700">Senha</label>
            <div className="relative">
              <FatCowIcon name="lock" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" size={18}/>
              <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-sm border-surface-300 py-3 pl-11 pr-12" placeholder="Digite sua senha" required/>
              <button type="button" onClick={() => setShowPassword((current) => !current)} className="compact-control absolute right-3 top-1/2 -translate-y-1/2 rounded-sm p-1.5 text-surface-400 hover:bg-surface-100 hover:text-surface-700" aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}>{showPassword ? <FatCowIcon name="eye_close" size={18}/> : <FatCowIcon name="eye" size={18}/>}</button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary flex w-full items-center justify-center gap-2 rounded-sm py-3 text-sm 2xl:text-base disabled:cursor-not-allowed disabled:opacity-60">
            {loading && <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white"/>}
            {loading ? 'Entrando...' : 'Entrar no Zantra'}
          </button>
          </>}
        </form>

        <div className="mt-6 2xl:mt-8 border-t border-surface-200 pt-4 2xl:pt-6 text-center">
          <p className="text-xs leading-relaxed text-surface-400">O acesso é restrito a usuários autorizados.<br/>© {new Date().getFullYear()} Zantra. Todos os direitos reservados.</p>
        </div>
      </div>
    </section>
  </main>;
}
