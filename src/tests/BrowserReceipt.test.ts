import { expect, it, vi } from 'vitest';
import { printSaleReceipt, type ReceiptSale } from '../lib/saleReceipt';

it('imprime o comprovante térmico isoladamente, trata nomes como texto e remove o iframe', () => {
  const sale: ReceiptSale = {
    number: 12, createdAt: '2026-12-01T12:00:00Z', status: 'ESTORNADA', location: { name: 'Bar' },
    registeredBy: { name: 'Operador' }, paymentMethod: 'PIX', subtotal: 10, discount: 1, totalAmount: 9,
    items: [{ product: { name: '<img src=x onerror=alert(1)>', sku: '123', unit: 'un' }, quantity: 2, unitPrice: 5, total: 10 }],
  };
  const append = document.body.append.bind(document.body);
  const invokePrint = vi.fn();
  const spy = vi.spyOn(document.body, 'append').mockImplementationOnce((node) => {
    append(node);
    if (node instanceof HTMLIFrameElement && node.contentWindow) node.contentWindow.print = invokePrint;
  });
  try {
    printSaleReceipt(sale, true);
    const frame = document.querySelector<HTMLIFrameElement>('iframe[title="Comprovante térmico"]')!;
    const receipt = frame.contentDocument!;
    expect(invokePrint).toHaveBeenCalledOnce();
    expect(receipt.head.textContent).toContain('@page { margin: 0; }');
    expect(receipt.body.textContent).toContain('REIMPRESSÃO');
    expect(receipt.body.textContent).toContain('VENDA ESTORNADA');
    expect(receipt.querySelectorAll('main')).toHaveLength(2);
    expect(receipt.querySelector('main')?.textContent).toContain('1ª VIA');
    expect(receipt.querySelector('main + main')?.textContent).toContain('2ª VIA');
    expect(receipt.body.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(receipt.body.textContent).toContain('9,00');
    expect(receipt.querySelector('img')).toBeNull();
    frame.contentWindow?.dispatchEvent(new Event('afterprint'));
    expect(frame.isConnected).toBe(false);
  } finally {
    spy.mockRestore();
    document.querySelector('iframe[title="Comprovante térmico"]')?.remove();
  }
});
