import { lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import { ConfirmProvider } from './components/ConfirmDialog';
import { hasPermission } from './components/Layout';
import FatCowIcon from './components/FatCowIcon';
import Login from './pages/Login';
import Layout from './components/Layout';
import Home from './pages/Home';
import ErrorBoundary from './components/ErrorBoundary';
import { canViewTreasuryContacts, treasuryContactsPath, visibleNavigation } from './lib/navigation';
const TreasuryLock = lazy(() => import('./pages/treasury/TreasuryLock'));
const TreasuryCash = lazy(() => import('./pages/treasury/TreasuryCash'));
const TreasuryDaily = lazy(() => import('./pages/treasury/TreasuryDaily'));
const Contacts = lazy(() => import('./pages/Contacts'));
const TreasuryStatements = lazy(() => import('./pages/treasury/TreasuryStatements'));
const TreasuryReceipts = lazy(() => import('./pages/treasury/TreasuryReceipts'));
const TreasuryMeals = lazy(() => import('./pages/treasury/TreasuryMeals'));

const Products = lazy(() => import('./pages/Products'));
const Locations = lazy(() => import('./pages/Locations'));
const Entries = lazy(() => import('./pages/Entries'));
const Transfers = lazy(() => import('./pages/Transfers'));
const Stock = lazy(() => import('./pages/Stock'));
const Materials = lazy(() => import('./pages/Materials'));
const Reports = lazy(() => import('./pages/Reports'));
const Users = lazy(() => import('./pages/Users'));
const Audit = lazy(() => import('./pages/Audit'));
const Consumption = lazy(() => import('./pages/Consumption'));
const Sales = lazy(() => import('./pages/Sales'));
const Supplies = lazy(() => import('./pages/Supplies'));
const Security = lazy(() => import('./pages/Security'));
const Pending = lazy(() => import('./pages/Pending'));
const Closings = lazy(() => import('./pages/Closings'));
const Inventories = lazy(() => import('./pages/Inventories'));
const Commands = lazy(() => import('./pages/Commands'));
const PrinterSettings = lazy(() => import('./pages/PrinterSettings'));
const PaymentTypes = lazy(() => import('./pages/PaymentTypes'));
const ProductionMesh = lazy(() => import('./pages/ProductionMesh'));
const Kiosks = lazy(() => import('./pages/Kiosks'));

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <div className="flex items-center justify-center h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-600"></div></div>;
  if (user?.mustChangePassword && pathname !== '/security') return <Navigate to="/security" replace />;
  if (!user || (!user.mustChangePassword && user.workLocationConfirmed === false)) {
    return <Navigate to="/login" state={{ returnTo: pathname }} replace />;
  }
  return <>{children}</>;
}

function ProtectedRoute({ module, allowed = true, children }: { module: string; allowed?: boolean; children: React.ReactNode }) {
  if (!allowed || (!hasPermission(module) && !(module === 'commands' && hasPermission('card-refunds')))) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <FatCowIcon name="shield" size={48} className="text-red-500" />
        <h2 className="text-xl font-semibold text-surface-900">Acesso Negado</h2>
        <p className="text-surface-500">Você não tem permissão para acessar este módulo.</p>
        <button onClick={() => window.history.back()} className="btn-primary">
          Voltar
        </button>
      </div>
    );
  }
  return <>{children}</>;
}

function TreasuryRedirect() {
  const { user } = useAuth();
  const firstPage = visibleNavigation(user?.permissions ?? []).find((group) => group.id === 'treasury')?.pages[0];
  return <Navigate to={firstPage?.path ?? '/'} replace />;
}

function TreasuryContacts() {
  const { user } = useAuth();
  return <ProtectedRoute module="contacts" allowed={canViewTreasuryContacts(user?.permissions ?? [])}><Contacts /></ProtectedRoute>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route index element={<Home />} />
        <Route path="products" element={<ProtectedRoute module="products"><Products /></ProtectedRoute>} />
        <Route path="locations" element={<ProtectedRoute module="locations"><Locations /></ProtectedRoute>} />
        <Route path="entries" element={<ProtectedRoute module="entries"><Entries /></ProtectedRoute>} />
        <Route path="transfers" element={<ProtectedRoute module="transfers"><Transfers /></ProtectedRoute>} />
        <Route path="supplies" element={<ProtectedRoute module="supplies"><Supplies /></ProtectedRoute>} />
        <Route path="stock" element={<ProtectedRoute module="stock"><Stock /></ProtectedRoute>} />
        <Route path="materials" element={<Navigate to="/materials/stock" replace />} />
        <Route path="materials/stock" element={<ProtectedRoute module="materials"><Materials key="stock" section="stock" /></ProtectedRoute>} />
        <Route path="materials/catalog" element={<ProtectedRoute module="materials"><Materials key="catalog" section="catalog" /></ProtectedRoute>} />
        <Route path="materials/transfers" element={<ProtectedRoute module="materials"><Materials key="transfers" section="transfers" /></ProtectedRoute>} />
        <Route path="consumption" element={<ProtectedRoute module="consumption"><Consumption /></ProtectedRoute>} />
        <Route path="sales/*" element={<ProtectedRoute module="sales"><Sales /></ProtectedRoute>} />
        <Route path="commands" element={<ProtectedRoute module="commands"><Commands /></ProtectedRoute>} />
        <Route path="card-refunds" element={<ProtectedRoute module="card-refunds"><Navigate to="/commands?tab=refund" replace /></ProtectedRoute>} />
        <Route path="reports" element={<ProtectedRoute module="reports"><Reports /></ProtectedRoute>} />
        <Route path="users" element={<ProtectedRoute module="users"><Users /></ProtectedRoute>} />
        <Route path="audit" element={<ProtectedRoute module="audit"><Audit /></ProtectedRoute>} />
        <Route path="security" element={<ProtectedRoute module="security"><Security /></ProtectedRoute>} />
        <Route path="pending" element={<ProtectedRoute module="pending"><Pending /></ProtectedRoute>} />
        <Route path="closings" element={<ProtectedRoute module="closing"><Closings /></ProtectedRoute>} />
        <Route path="treasury" element={<TreasuryRedirect />} />
        <Route path="contacts" element={<ProtectedRoute module="contacts"><Contacts /></ProtectedRoute>} />
        <Route path={treasuryContactsPath} element={<TreasuryContacts />} />
        <Route path="treasury/statements" element={<ProtectedRoute module="treasury-statements"><TreasuryStatements /></ProtectedRoute>} />
        <Route path="treasury/receipts" element={<ProtectedRoute module="treasury-receipts"><TreasuryReceipts /></ProtectedRoute>} />
        <Route path="treasury/meals" element={<ProtectedRoute module="treasury-meals"><TreasuryMeals key="meals" /></ProtectedRoute>} />
        <Route path="treasury/reports" element={<ProtectedRoute module="treasury-meals"><TreasuryMeals key="reports" report /></ProtectedRoute>} />
        <Route path="treasury/cash" element={<ProtectedRoute module="treasury-cash"><TreasuryCash /></ProtectedRoute>} />
        <Route path="treasury/daily" element={<ProtectedRoute module="treasury-daily"><TreasuryDaily /></ProtectedRoute>} />
        <Route path="treasury/lock" element={<ProtectedRoute module="treasury-lock"><TreasuryLock /></ProtectedRoute>} />
        <Route path="inventories" element={<ProtectedRoute module="inventory"><Inventories /></ProtectedRoute>} />
        <Route path="printer" element={<ProtectedRoute module="printer"><PrinterSettings /></ProtectedRoute>} />
        <Route path="payment-types" element={<ProtectedRoute module="payment-types"><PaymentTypes /></ProtectedRoute>} />
        <Route path="production-printing" element={<ProtectedRoute module="production"><ProductionMesh /></ProtectedRoute>} />
        <Route path="kiosks" element={<ProtectedRoute module="kiosks"><Kiosks /></ProtectedRoute>} />
      </Route>
    </Routes>
  );
}

export default function App() {
  useEffect(() => {
    const preventNumberWheel = (event: WheelEvent) => {
      const target = event.target as HTMLInputElement;
      if (target?.type === 'number' && document.activeElement === target) {
        event.preventDefault();
        target.blur();
      }
    };
    document.addEventListener('wheel', preventNumberWheel, { passive: false, capture: true });
    return () => document.removeEventListener('wheel', preventNumberWheel, { capture: true });
  }, []);
  return (
    <AuthProvider>
      <ToastProvider>
        <ConfirmProvider>
          <ErrorBoundary>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </ErrorBoundary>
        </ConfirmProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
