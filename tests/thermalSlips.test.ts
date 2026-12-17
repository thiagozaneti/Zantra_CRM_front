import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { productionSlip, rechargeSlip, saleSlips, slipHtml } from '../desktop/app/slips.mjs';
import { makeSlipPdf } from '../src/lib/thermalReceipt';

const createdAt = '2026-12-15T22:55:26Z';
const location = { name: 'Bar de demonstração' };
const operator = 'Operador de teste';
const sale = {
  number: 42, createdAt, status: 'CONCLUIDA', location, registeredBy: { name: operator }, paymentMethod: 'COMANDA',
  paymentLabel: 'Comanda RFID', receiptCard: '******1234', commandBalanceBefore: '32.00', commandBalanceAfter: '12.00',
  subtotal: 20, discount: 0, totalAmount: 20,
  items: [
    { product: { name: 'Porção de peixe com acompanhamentos', unit: 'un' }, quantity: 1, unitPrice: 14, total: 14 },
    { product: { name: 'Refrigerante', unit: 'un' }, quantity: 2, unitPrice: 3, total: 6 },
  ],
};
const recharge = { id: 'demo', createdAt, cardCode: '******1234', operator, previousBalance: 0, amount: 32, balance: 32, paymentLabel: 'Cartão de débito' };
const ticket = { number: 13, saleNumber: 42, date: createdAt, location: location.name, operator, card: '******1234', printer: 'Cozinha', items: [{ name: sale.items[0].product.name, quantity: 1, note: '<sem pimenta>' }] };

describe('Cupons térmicos do clube', () => {
  it('separa via detalhada e via de produtos e não consulta o saldo atual', async () => {
    const slips = saleSlips(sale, true);
    expect(slips[0].map(({ text }) => text)).toContain('1ª VIA · COMPROVANTE DE VENDA');
    expect(slips[1].map(({ text }) => text)).toContain('2ª VIA · PRODUTOS');
    expect(slips[0].find(({ text }) => text === 'Saldo anterior')?.value).toContain('32,00');
    expect(slips[0].find(({ text }) => text === 'Valor disponível')?.value).toContain('12,00');
    expect(slipHtml(slips).match(/<main>/g)).toHaveLength(2);
    expect((await makeSlipPdf(slips)).getNumberOfPages()).toBe(2);
  });

  it('gera recarga não fiscal e via de pedido sem preço, com rodapé zantra', async () => {
    const rechargeRows = rechargeSlip(recharge);
    expect(rechargeRows).toContainEqual({ text: 'F. Pgto.', value: 'Cartão de débito' });
    const kitchen = productionSlip(ticket);
    const html = slipHtml([kitchen], 58);
    expect(html).toContain('PEDIDO Nº 0013');
    expect(html).toContain('&lt;sem pimenta&gt;');
    expect(html).not.toContain('R$');
    expect(html).not.toMatch(/thrsoftware/i);
    expect(slipHtml([rechargeRows])).toContain('Não é documento fiscal.');
    expect([rechargeRows, kitchen].every((rows) => rows.at(-1)?.text === 'zantra')).toBe(true);
    const preview = process.env.ZANTRA_SLIP_PREVIEW_DIR;
    for (const [name, slips, paper] of [
      ['venda', saleSlips(sale), 80], ['recarga', [rechargeRows], 80], ['pedido', [kitchen], 58],
    ] as const) {
      const pdf = await makeSlipPdf(slips, paper);
      expect(pdf.output()).toContain('zantra');
      if (preview) writeFileSync(join(preview, `${name}.pdf`), Buffer.from(pdf.output('arraybuffer')));
    }
  });
});
