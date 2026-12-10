import { describe, expect, it } from 'vitest';
import { activeNavigation, canViewTreasuryContacts, navigation, navigationPageIcon, searchNavigation, visibleNavigation } from '../lib/navigation';

describe('Navegação por áreas', () => {
  it('mantém cadastros nas duas áreas para quem tem acesso à Tesouraria e ao cadastro', () => {
    const groups = visibleNavigation(['treasury:cash-view', 'contacts:view']);
    const paths = (group: string) => groups.find(({ id }) => id === group)?.pages.map(({ path }) => path);
    expect(paths('treasury')).toEqual(['/treasury/cash', '/treasury/contacts']);
    expect(paths('admin')).toEqual(['/contacts']);
    expect(activeNavigation('/treasury/contacts')?.id).toBe('treasury');
    expect(activeNavigation('/contacts')?.id).toBe('admin');
    expect(navigationPageIcon('/treasury/contacts')).toBe(navigationPageIcon('/contacts'));
    expect(searchNavigation(groups, 'cadastros compartilhados').map(({ area }) => area)).toEqual(['Tesouraria', 'Administração']);
  });

  it('não libera a aba sem permissão de cadastro nem cria acesso à Tesouraria só com cadastro', () => {
    expect(canViewTreasuryContacts(['treasury:view', 'contacts:view'])).toBe(true);
    expect(canViewTreasuryContacts(['treasury:cash-view'])).toBe(false);
    expect(canViewTreasuryContacts(['contacts:manage', 'treasury:view'])).toBe(false);
    expect(visibleNavigation(['contacts:view']).map(({ id }) => id)).toEqual(['home', 'admin']);
  });

  it('abre a Tesouraria na primeira funcionalidade permitida, sem aba de início', () => {
    const pages = (permissions: string[]) => visibleNavigation(permissions).find((group) => group.id === 'treasury')?.pages ?? [];
    expect(pages(['treasury:view', 'treasury:cash-view', 'treasury:receipts-view']).map((page) => page.path)).toEqual(['/treasury/cash', '/treasury/receipts']);
    expect(pages(['treasury:view', 'treasury:daily-view', 'treasury:lock'])[0]?.path).toBe('/treasury/daily');
    expect(pages(['treasury:view', 'treasury:lock'])[0]?.path).toBe('/treasury/lock');
    expect(pages(['treasury:view'])).toEqual([]);
  });
  it('mostra apenas páginas autorizadas e mantém o início acessível', () => {
    const groups = visibleNavigation(['sales:view', 'security:view']);
    expect(groups.map((group) => group.id)).toEqual(['home', 'sales', 'admin']);
    expect(groups.flatMap((group) => group.pages).map((page) => page.path)).toEqual(['/sales', '/security']);
    expect(visibleNavigation([]).map((group) => group.id)).toEqual(['home']);
    expect(visibleNavigation(['card-refunds:view']).flatMap((group) => group.pages.map((page) => page.path))).toEqual(['/commands']);
  });
  it('reconhece as URLs existentes, inclusive acessos diretos', () => {
    expect(activeNavigation('/')?.id).toBe('home');
    expect(activeNavigation('/commands')?.id).toBe('sales');
    expect(activeNavigation('/inventories')?.id).toBe('stock');
    expect(activeNavigation('/kiosks')?.id).toBe('club');
    const paths = navigation.flatMap((group) => group.pages.map((page) => page.path));
    expect(new Set(paths).size).toBe(paths.length);
    expect(activeNavigation('/treasury/lock')?.id).toBe('treasury');
  });
  it('mantém os locais na Administração e separa a navegação de materiais do estoque de venda', () => {
    expect(activeNavigation('/locations')?.id).toBe('admin');
    expect(visibleNavigation(['stock:view', 'locations:view']).find(({ id }) => id === 'stock')?.pages.map(({ path }) => path)).toEqual(['/stock']);
    expect(visibleNavigation(['stock:view']).some(({ id }) => id === 'materials')).toBe(false);
    const modules = visibleNavigation(['materials:view']);
    expect(modules.map(({ id }) => id)).toEqual(['home', 'materials']);
    expect(modules[1].pages.map(({ path }) => path)).toEqual(['/materials/stock', '/materials/catalog', '/materials/transfers']);
  });
  it('encontra telas sem exigir acentos e não inclui telas sem permissão', () => {
    const groups = visibleNavigation(['treasury:receipts-view', 'inventory:view']);
    expect(searchNavigation(groups, 'inventarios').map((page) => page.path)).toEqual(['/inventories']);
    expect(searchNavigation(groups, '  TESOURARIA ').map((page) => page.path)).toEqual(['/treasury/receipts']);
    expect(searchNavigation(groups, 'cofre')).toEqual([]);
    expect(searchNavigation(visibleNavigation([]), '').map((page) => page.path)).toEqual(['/']);
  });
});
