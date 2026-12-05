import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { jsPDF } from 'jspdf';
import { expect, it } from 'vitest';
import { renderReceipt } from '../src/pages/treasury/documents';
import { mealTotals, renderMealPdf } from '../src/pages/treasury/mealPdf';
import { moneyInWords } from '../src/pages/treasury/pdfMoney';
import type { Meal, Receipt } from '../src/pages/treasury/records';

const receipt: Receipt = {
  id: 'demo', number: 1, contactName: 'Pessoa de Demonstração', document: '00000000000', kind: 'employee',
  date: '2026-11-10', description: 'Apoio à organização do evento, das 8h às 12h.',
  event: 'Evento de demonstração', paymentDate: '2026-11-09', paymentMethod: 'PIX',
  contactAddress: 'Rua de Demonstração, 100, Barretos - SP', contactPhone: '1700000000',
  amount: '120.25', cancelledAt: null, statement: null,
};
const meal: Meal = {
  id: 'demo', contactId: 'demo', contactName: 'Pessoa de Demonstração', jobTitle: 'Atendimento',
  date: '2026-11-10', quantity: 2, amount: '18.50', settlement: 'DESCONTAR',
  launchedBy: { name: 'Operador de Teste', createdAt: '2026-11-11T15:30:00Z' },
};
const options = { group: 'employee' as const, period: '01/11/2026 a 30/11/2026', employee: 'Todos os funcionários', mode: 'Tudo (a descontar e já pago)' };
const logo = new Uint8Array(readFileSync('src/images/LOGO-ACQUA-PARK-TOPO-SITE-300X300-1.png'));

function preview(file: string, doc: jsPDF) {
  if (process.env.ZANTRA_PDF_PREVIEW) writeFileSync(join(process.env.ZANTRA_PDF_PREVIEW, file), Buffer.from(doc.output('arraybuffer')));
}

it('redige o valor por extenso em português, com centavos', () => {
  expect(moneyInWords('0.25')).toBe('vinte e cinco centavos');
  expect(moneyInWords('1.01')).toBe('um real e um centavo');
  expect(moneyInWords('120.25')).toBe('cento e vinte reais e vinte e cinco centavos');
  expect(moneyInWords('1000.00')).toBe('mil reais');
  expect(moneyInWords('1000000')).toBe('um milhão de reais');
});

it('gera recibo numerado para assinatura física e não confirma pagamento', () => {
  const doc = new jsPDF();
  renderReceipt(doc, receipt, logo);
  const pdf = doc.output();
  expect(doc.getNumberOfPages()).toBe(1);
  expect(pdf).toContain('Recibo nº 1');
  expect(pdf).toContain('CNPJ: 47.061.015/');
  expect(pdf).toContain('Evento: Evento de demonstração');
  expect(pdf).toContain('Serviço prestado:');
  expect(pdf).toContain('Data do pagamento: 09/11/2026');
  expect(pdf).toContain('Forma de pagamento: PIX');
  expect(pdf).toContain('CPF: 000.000.000-00');
  expect(pdf).toContain('Endereço: Rua de Demonstração');
  expect(pdf).toContain('Telefone: 1700000000');
  expect(pdf).toContain('Espaço para carimbo físico');
  expect(pdf).not.toContain('(PAGO)');
  preview('recibo.pdf', doc);
  const cancelled = new jsPDF();
  renderReceipt(cancelled, { ...receipt, cancelledAt: '2026-12-01' }, logo);
  expect(cancelled.output()).toContain('RECIBO CANCELADO');
  expect(cancelled.output()).not.toContain('Assinatura do destinatário');
  preview('recibo-cancelado.pdf', cancelled);
  const unpaid = new jsPDF();
  renderReceipt(unpaid, { ...receipt, paymentDate: null, paymentMethod: null }, logo);
  expect(unpaid.output()).toContain('Data do pagamento: Não informada');
});

it('separa pago de desconto sem perda de centavos e pagina os grupos', () => {
  const paid = { ...meal, id: 'demo-2', amount: '0.25', settlement: 'PAGO' as const, launchedBy: null };
  expect(mealTotals([meal, paid])).toEqual({ meals: 4, amount: 1875n, deduct: 1850n, paid: 25n });
  const short = new jsPDF();
  renderMealPdf(short, [meal, paid], options, logo);
  expect(short.output()).toContain('Operador de Teste');
  expect(short.output()).toContain('Não registrado');
  expect(short.output()).toContain('R$ 18,75');
  preview('vale-funcionario.pdf', short);
  const long = new jsPDF();
  renderMealPdf(long, Array.from({ length: 26 }, (_, i) => ({ ...meal, id: String(i) })), options, logo);
  expect(long.getNumberOfPages()).toBeGreaterThan(1);
  expect(long.output()).toContain('Página 2 de');
  preview('vale-paginado.pdf', long);
});
