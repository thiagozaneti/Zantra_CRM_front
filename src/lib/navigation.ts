import type { FatCowName } from '../components/FatCowIcon';

export type NavigationPage = { path: string; label: string; permission: string; description: string };
export type NavigationGroup = { id: string; label: string; icon: FatCowName; pages: NavigationPage[] };

const sharedContacts: NavigationPage = {
  path: '/contacts',
  label: 'Cadastros compartilhados',
  permission: 'contacts:view',
  description: 'Consultar funcionários, fornecedores e arrendatários',
};
export const treasuryContactsPath = '/treasury/contacts';

const pageIcons: Partial<Record<string, FatCowName>> = {
  '/': 'house',
  '/stock': 'box', '/products': 'package', '/inventories': 'application_view_list', '/locations': 'map',
  '/materials/stock': 'box', '/materials/catalog': 'package', '/materials/transfers': 'arrow_switch',
  '/entries': 'arrow_in', '/transfers': 'arrow_switch', '/supplies': 'lorry', '/consumption': 'basket',
  '/sales': 'cart', '/commands': 'creditcards', '/kiosks': 'umbrella', '/pending': 'text_list_bullets',
  '/closings': 'calendar', '/reports': 'chart_bar', '/audit': 'folder', '/contacts': 'group',
  [treasuryContactsPath]: 'group',
  '/users': 'user', '/printer': 'printer', '/security': 'shield', '/payment-types': 'creditcards',
  '/production-printing': 'printer',
  '/treasury/cash': 'safe', '/treasury/statements': 'table_money', '/treasury/receipts': 'receipt',
  '/treasury/meals': 'basket', '/treasury/reports': 'report', '/treasury/daily': 'coins', '/treasury/lock': 'lock',
};

export const navigationPageIcon = (path: string): FatCowName => pageIcons[path] ?? 'application_view_list';

export const navigation: NavigationGroup[] = [
  { id: 'home', label: 'Início', icon: 'house', pages: [] },
  { id: 'stock', label: 'Produtos e estoque', icon: 'box', pages: [
    { path: '/stock', label: 'Estoque', permission: 'stock:view', description: 'Consultar quantidades por local' },
    { path: '/products', label: 'Produtos', permission: 'products:view', description: 'Consultar e cadastrar produtos' },
    { path: '/inventories', label: 'Inventários', permission: 'inventory:view', description: 'Contar e conferir produtos' },
  ] },
  { id: 'materials', label: 'Materiais de Uso e Consumo', icon: 'basket', pages: [
    { path: '/materials/stock', label: 'Estoque de materiais', permission: 'materials:view', description: 'Consultar saldos e registrar entradas e baixas de materiais' },
    { path: '/materials/catalog', label: 'Cadastro de materiais', permission: 'materials:view', description: 'Consultar e cadastrar materiais de uso e consumo' },
    { path: '/materials/transfers', label: 'Transferências de materiais', permission: 'materials:view', description: 'Enviar materiais a locais cadastrados ou destinos informados' },
  ] },
  { id: 'movements', label: 'Movimentações', icon: 'arrow_switch', pages: [
    { path: '/entries', label: 'Entradas', permission: 'entries:view', description: 'Receber produtos' },
    { path: '/transfers', label: 'Transferências', permission: 'transfers:view', description: 'Mover produtos entre locais' },
    { path: '/supplies', label: 'Abastecimento', permission: 'supplies:view', description: 'Solicitar e atender pedidos' },
    { path: '/consumption', label: 'Consumo interno', permission: 'consumption:view', description: 'Registrar uso, perdas e produção' },
  ] },
  { id: 'sales', label: 'Vendas e cartões', icon: 'cart', pages: [
    { path: '/sales', label: 'Frente de vendas', permission: 'sales:view', description: 'Registrar uma venda' },
    { path: '/commands', label: 'Comandas', permission: 'commands:view', description: 'Cadastrar e recarregar cartões' },
  ] },
  { id: 'treasury', label: 'Tesouraria', icon: 'money', pages: [
    { path: '/treasury/cash', label: 'Cofre', permission: 'treasury:cash-view', description: 'Conferir entradas, saídas e saldo do cofre' },
    { path: '/treasury/statements', label: 'Prestação de contas', permission: 'treasury:statements-view', description: 'Conferir os valores do arrendamento' },
    { path: '/treasury/receipts', label: 'Recibos', permission: 'treasury:receipts-view', description: 'Emitir, consultar e reimprimir recibos' },
    { path: '/treasury/meals', label: 'Vale-refeição', permission: 'treasury:meals-view', description: 'Lançar refeições de funcionários' },
    { path: '/treasury/reports', label: 'Relatórios', permission: 'treasury:meals-view', description: 'Agrupar e imprimir vales-refeição' },
    { path: '/treasury/daily', label: 'Valores diários', permission: 'treasury:daily-view', description: 'Registrar e conferir totais por ponto e bandeira' },
    { ...sharedContacts, path: treasuryContactsPath },
    { path: '/treasury/lock', label: 'Data de bloqueio', permission: 'treasury:lock', description: 'Configurar o bloqueio dos lançamentos' },
  ] },
  { id: 'club', label: 'Clube', icon: 'umbrella', pages: [
    { path: '/kiosks', label: 'Quiosques e reservas', permission: 'kiosks:view', description: 'Administrar quiosques e reservas' },
  ] },
  { id: 'tracking', label: 'Acompanhamento', icon: 'report', pages: [
    { path: '/pending', label: 'Pendências', permission: 'pending:view', description: 'Consultar o que precisa de atenção' },
    { path: '/closings', label: 'Fechamentos', permission: 'closing:view', description: 'Conferir períodos de operação' },
    { path: '/reports', label: 'Relatórios', permission: 'reports:view', description: 'Consultar e exportar relatórios' },
    { path: '/audit', label: 'Auditoria', permission: 'audit:view', description: 'Consultar o histórico de operações' },
  ] },
  { id: 'admin', label: 'Administração', icon: 'cog', pages: [
    sharedContacts,
    { path: '/locations', label: 'Locais', permission: 'locations:view', description: 'Consultar e administrar locais de trabalho' },
    { path: '/users', label: 'Usuários', permission: 'users:manage', description: 'Gerenciar acessos e permissões' },
    { path: '/printer', label: 'Impressora', permission: 'printer:view', description: 'Configurar impressoras e estações' },
    { path: '/payment-types', label: 'Formas de pagamento', permission: 'payment-types:view', description: 'Configurar pagamentos de vendas, recargas e devoluções' },
    { path: '/production-printing', label: 'Malha de impressoras', permission: 'production:view', description: 'Distribuir pedidos de produção por local e setor' },
    { path: '/security', label: 'Segurança', permission: 'security:view', description: 'Gerenciar senha e sessões' },
  ] },
];

export function canViewTreasuryContacts(permissions: string[]): boolean {
  if (!permissions.includes(sharedContacts.permission)) return false;
  if (permissions.includes('treasury:view')) return true;
  const treasury = navigation.find((group) => group.id === 'treasury');
  return treasury?.pages.some((page) => page.path !== treasuryContactsPath && permissions.includes(page.permission)) ?? false;
}

export function visibleNavigation(permissions: string[]): NavigationGroup[] {
  return navigation.map((group) => ({ ...group, pages: group.pages.filter((page) => {
    if (page.path === treasuryContactsPath) return canViewTreasuryContacts(permissions);
    return permissions.includes(page.permission) || (page.path === '/commands' && permissions.includes('card-refunds:view'));
  }) }))
    .filter((group) => group.id === 'home' || group.pages.length > 0);
}

export function searchNavigation(groups: NavigationGroup[], query: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  const term = normalize(query);
  const pages = groups.flatMap((group) => {
    if (group.id === 'home') return [{ path: '/', label: group.label, description: 'Página inicial', area: '' }];
    return group.pages.map((page) => ({ ...page, area: group.label }));
  });
  return pages.filter((page) => normalize(`${page.label} ${page.description} ${page.area}`).includes(term));
}

export function activeNavigation(pathname: string): NavigationGroup | undefined {
  if (pathname === '/') return navigation[0];
  return navigation.find((group) => group.pages.some((page) => pathname === page.path || pathname.startsWith(`${page.path}/`)));
}
