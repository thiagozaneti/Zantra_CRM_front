import { describe, expect, it } from 'vitest';
import { activeNavigation, navigation, searchNavigation, visibleNavigation } from '../lib/navigation';

describe('Navegação por áreas', () => {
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
  it('encontra telas sem exigir acentos e não inclui telas sem permissão', () => {
    const groups = visibleNavigation(['treasury:receipts-view', 'inventory:view']);
    expect(searchNavigation(groups, 'inventarios').map((page) => page.path)).toEqual(['/inventories']);
    expect(searchNavigation(groups, '  TESOURARIA ').map((page) => page.path)).toEqual(['/treasury/receipts']);
    expect(searchNavigation(groups, 'cofre')).toEqual([]);
    expect(searchNavigation(visibleNavigation([]), '').map((page) => page.path)).toEqual(['/']);
  });
});
