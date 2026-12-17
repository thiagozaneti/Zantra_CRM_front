import { Suspense, useEffect, useState } from 'react';
import { Outlet, Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import icon from '../images/icon.png';
import rioDasPedrasLogo from '../images/LOGO-ACQUA-PARK-TOPO-SITE-300X300-1.png';
import { api } from '../lib/api';
import { activeNavigation, navigationPageIcon, visibleNavigation } from '../lib/navigation';
import FatCowIcon from './FatCowIcon';
import ScreenSearch from './ScreenSearch';
import TextSizeToggle from './TextSizeToggle';
import UpdateAvailable from './UpdateAvailable';
import DesktopDownload from './DesktopDownload';
import { useToast } from './Toast';

const modulePermissions: Record<string, string> = {
  'treasury-lock': 'treasury:lock', 'treasury-cash': 'treasury:cash-view', 'treasury-daily': 'treasury:daily-view',
  'treasury-statements': 'treasury:statements-view', 'treasury-receipts': 'treasury:receipts-view', 'treasury-meals': 'treasury:meals-view',
  contacts: 'contacts:view',
  dashboard: 'dashboard:view', products: 'products:view', locations: 'locations:view', entries: 'entries:view',
  transfers: 'transfers:view', stock: 'stock:view', consumption: 'consumption:view', reports: 'reports:view',
  materials: 'materials:view',
  users: 'users:manage', audit: 'audit:view', sales: 'sales:view',
  supplies: 'supplies:view',
  security: 'security:view',
  pending: 'pending:view',
  closing: 'closing:view',
  inventory: 'inventory:view',
  commands: 'commands:view',
  'card-refunds': 'card-refunds:view',
  printer: 'printer:view',
  'payment-types': 'payment-types:view',
  production: 'production:view',
  kiosks: 'kiosks:view',
};

export function hasPermission(module: string): boolean {
  const userStr = localStorage.getItem('zantra_user');
  if (!userStr) return false;
  try {
    const user = JSON.parse(userStr);
    return (user.permissions || []).includes(modulePermissions[module]);
  } catch {
    return false;
  }
}

export function hasActionPermission(action: string): boolean {
  const userStr = localStorage.getItem('zantra_user');
  if (!userStr) return false;
  try { return (JSON.parse(userStr).permissions || []).includes(action); } catch { return false; }
}

const roleLabels: Record<string, string> = {
  ADMINISTRADOR: 'Administrador',
  GERENTE: 'Gestor',
  RESPONSAVEL_CAMARA_FRIA: 'Resp. Câmara Fria',
  RESPONSAVEL_BAR: 'Resp. Bar',
  CADASTRO_PRODUTO: 'Cadastro de Produtos',
  SOMENTE_LEITURA: 'Consulta',
  FRENTE_VENDAS: 'Frente de Vendas',
};

const tileClass = 'h-16 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-sm border px-1 text-center text-xs font-semibold leading-tight transition-colors sm:w-32 sm:flex-row sm:gap-2 sm:px-2 sm:text-left';
const menuTileClass = `${tileClass} border-surface-300 bg-surface-100 text-surface-900 hover:bg-surface-200`;

export default function Layout() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const atCheckout = ['/sales', '/sales/'].includes(location.pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('zantra_sidebar_collapsed') === 'true');
  const [notifications, setNotifications] = useState<any>({ data: [], unread: 0 });
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    if (user?.mustChangePassword) return;
    const load = () => api.getNotifications().then(setNotifications).catch(() => undefined);
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [user?.mustChangePassword]);

  const toggleDesktopSidebar = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      localStorage.setItem('zantra_sidebar_collapsed', String(next));
      return next;
    });
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch {
      showToast('error', 'Não foi possível sair com segurança. Confira a conexão e tente novamente.');
    }
  };

  const userPerms = user?.permissions || [];
  const groups = visibleNavigation(userPerms);
  const activeGroup = activeNavigation(location.pathname);
  const activePages = groups.find((group) => group.id === activeGroup?.id)?.pages || [];
  useEffect(() => {
    if (!sidebarOpen || searchOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setSidebarOpen(false); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [sidebarOpen, searchOpen]);

  return (
    <div className={`h-screen overflow-hidden flex bg-surface-50 ${atCheckout ? 'pos-shell' : ''}`}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        id="sidebar"
        className={`
          fixed inset-y-0 left-0 z-50 h-screen w-64 bg-white border-r border-surface-200 flex flex-col overflow-hidden
          transform transition-[transform,width] duration-300 ease-in-out
          lg:translate-x-0 lg:static lg:z-auto lg:shrink-0
          ${sidebarCollapsed ? 'lg:hidden' : 'lg:w-64'}
          ${sidebarOpen ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible'}
        `}
      >
        {/* Marcas */}
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-surface-200 px-5">
          <img src={icon} alt="Zantra" className="h-10 w-10 shrink-0 object-contain" />
          <span aria-hidden="true" className="h-8 w-px shrink-0 bg-surface-200" />
          <img src={rioDasPedrasLogo} alt="Rio das Pedras Acqua Park" className="h-12 w-12 shrink-0 object-contain" />
          <button type="button" className="ml-auto rounded-sm p-2 hover:bg-surface-100 lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Fechar menu lateral" aria-controls="sidebar">
            <FatCowIcon name="arrow_left" size={24} />
          </button>
        </div>

        {/* Navigation */}
        <nav aria-label="Áreas do sistema" className="flex-1 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            {groups.map((item) => (
              <Link
                key={item.id}
                to={item.id === 'home' ? '/' : item.pages[0].path}
                onClick={() => setSidebarOpen(false)}
                title={item.label}
                aria-label={item.label}
                aria-current={activeGroup?.id === item.id ? 'page' : undefined}
                className={
                  `flex min-h-12 items-center gap-3 border-l-4 px-2 py-2 text-sm font-medium transition-colors ${
                    activeGroup?.id === item.id
                      ? 'border-brand-600 bg-brand-50 font-semibold text-brand-800'
                      : 'border-transparent text-surface-800 hover:bg-surface-100'
                  }`
                }
              >
                <FatCowIcon name={item.icon} size={24}/>
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
          <button type="button" aria-haspopup="dialog" onClick={() => setSearchOpen(true)} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-sm border border-surface-300 bg-white px-3 py-1 text-left text-sm font-semibold text-surface-800 hover:bg-surface-100">
            <FatCowIcon name="magnifier" />
            Encontrar tela
          </button>
        </nav>

        {/* User section */}
        <div className="shrink-0 border-t border-surface-200 bg-surface-50 p-4">
          {user && <DesktopDownload/>}
          <div className="flex items-center gap-3">
            <FatCowIcon name="user" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-surface-900 truncate">{user?.name}</div>
              <div className="text-xs text-surface-500 truncate">{roleLabels[user?.role || ''] || user?.role}</div>
            </div>
            <button
              onClick={handleLogout}
              className="btn-secondary shrink-0 px-2"
              title="Sair" aria-label="Sair da conta"
            >
              <FatCowIcon name="door_out" size={18} />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </aside>
      {searchOpen && <ScreenSearch groups={groups} onClose={() => setSearchOpen(false)} onSelect={() => {
        setSearchOpen(false);
        setSidebarOpen(false);
      }} />}

      {/* Main content */}
      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
        {/* Header */}
        <header className="sticky top-0 z-30 flex shrink-0 items-center gap-2 border-b border-surface-200 bg-white px-2 py-1.5 sm:px-4">
          <button
            type="button"
            className={`inline-flex lg:hidden ${menuTileClass}`}
            onClick={() => setSidebarOpen((value) => !value)}
            aria-label={sidebarOpen ? 'Fechar menu lateral' : 'Abrir menu lateral'} aria-expanded={sidebarOpen} aria-controls="sidebar"
          >
            <FatCowIcon name={sidebarOpen ? 'arrow_left' : 'arrow_right'} size={24} />
            <span>{sidebarOpen ? 'Fechar menu' : 'Abrir menu'}</span>
          </button>
          <button
            type="button"
            className={`hidden lg:inline-flex ${menuTileClass}`}
            onClick={toggleDesktopSidebar}
            title={sidebarCollapsed ? 'Abrir menu' : 'Fechar menu'}
            aria-label={sidebarCollapsed ? 'Abrir menu lateral' : 'Fechar menu lateral'}
            aria-expanded={!sidebarCollapsed}
            aria-controls="sidebar"
          >
            <FatCowIcon name={sidebarCollapsed ? 'arrow_right' : 'arrow_left'} size={24} />
            <span>{sidebarCollapsed ? 'Abrir menu' : 'Fechar menu'}</span>
          </button>
          {activeGroup && activePages.length > 0 && (
            <nav aria-label={`Páginas de ${activeGroup.label}`} className="flex min-w-0 gap-2 overflow-x-auto p-0.5">
              {activePages.map((page) => (
                <NavLink key={page.path} to={page.path} className={({ isActive }) => `inline-flex ${tileClass} ${isActive ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-surface-300 bg-white text-surface-800 hover:bg-surface-100'}`}>
                  <FatCowIcon name={navigationPageIcon(page.path)} size={22} />
                  <span>{page.label}</span>
                </NavLink>
              ))}
            </nav>
          )}
          <div className="flex-1" />
          <TextSizeToggle />
          <div className="relative mr-2"><button onClick={() => setNotificationsOpen((value) => !value)} className="relative rounded-sm p-2 text-surface-600 hover:bg-surface-100" aria-label={`Notificações${notifications.unread ? `, ${notifications.unread} não lidas` : ''}`} aria-expanded={notificationsOpen}><FatCowIcon name="bell" size={20}/>{notifications.unread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500"/>}</button>{notificationsOpen && <div className="absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-sm border bg-white "><div className="flex items-center justify-between border-b px-4 py-3"><p className="text-sm font-semibold">Notificações</p><button className="text-sm text-brand-700" onClick={async () => { try { await api.readAllNotifications(); setNotifications((current: any) => ({ ...current, unread: 0, data: current.data.map((item: any) => ({ ...item, readAt: new Date() })) })); } catch { showToast('error', 'Não foi possível atualizar as notificações. Tente novamente.'); } }}>Marcar como lidas</button></div><div className="max-h-80 divide-y overflow-auto">{notifications.data.map((item: any) => <button key={item.id} className={`block w-full p-4 text-left hover:bg-surface-50 ${!item.readAt ? 'bg-brand-50/50' : ''}`} onClick={async () => { try { await api.readNotification(item.id); setNotificationsOpen(false); if (item.link) navigate(item.link); } catch { showToast('error', 'Não foi possível abrir a notificação. Tente novamente.'); } }}><p className="text-sm font-medium">{item.title}</p><p className="mt-1 text-sm text-surface-600">{item.message}</p><p className="mt-1 text-xs text-surface-600">{new Date(item.createdAt).toLocaleString('pt-BR')}</p></button>)}{!notifications.data.length && <p className="p-6 text-center text-sm text-surface-600">Nenhuma notificação</p>}</div></div>}</div>
          <div className="hidden max-w-40 min-w-0 text-right text-sm text-surface-600 sm:block">
            <p className="truncate">{user?.name}</p>
            {user?.workLocation && <p className="truncate text-xs font-medium text-surface-700" title={user.workLocation.name}>{user.workLocation.name}</p>}
          </div>
        </header>
        <UpdateAvailable />

        {/* Page content */}
        <main className={atCheckout ? 'work-area flex-1 min-h-0 overflow-hidden bg-white p-2' : 'work-area flex-1 min-h-0 p-4 overflow-y-auto overflow-x-hidden overscroll-contain'}>
          <Suspense fallback={<div role="status" className="p-8 text-center text-surface-700">Carregando tela...</div>}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
}
