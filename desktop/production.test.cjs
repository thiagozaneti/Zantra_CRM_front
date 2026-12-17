const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { physicalPrinters } = require('./app/printing.cjs');
const { makeProductionWorker } = require('./app/production.cjs');

test('distingue rede compartilhada, TCP/IP e impressora USB sem listar PDF', () => {
  const shared = '\\\\server\\kitchen';
  const result = physicalPrinters([{ name: shared }, { name: 'IPCo' }, { name: 'USB' }, { name: 'Print to PDF' }], [
    { Name: 'IPCo', PortName: 'IP_10.0.0.8' }, { Name: 'USB', PortName: 'USB001' },
  ]);
  assert.deepEqual(result.map(({ network }) => network), [true, true, false]);
});

test('via de produção preserva nota escapada e não mostra valores', async () => {
  const { productionSlip, slipHtml } = await import('./app/slips.mjs');
  const html = slipHtml([productionSlip({ paper: 80, number: 42, date: '2026-12-10T15:00:00Z', location: 'Bar', printer: 'Cozinha', items: [{ name: 'Lanche', quantity: 2, unit: 'un', note: '<sem cebola>' }] }, true)]);
  assert.match(html, /PEDIDO Nº 0042/);
  assert.match(html, /REIMPRESSÃO/);
  assert.match(html, /&lt;sem cebola&gt;/);
  assert.doesNotMatch(html, /R\$/);
  assert.match(html, />zantra</);
});

test('pareia sem expor o token e registra envio incerto sem repetir o trabalho localmente', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'rpcc-production-'));
  try {
    const calls = [];
    const request = async (endpoint, { body, headers } = {}) => {
      calls.push({ endpoint, body, headers });
      if (endpoint.endsWith('/pair')) return { id: 'station', locationId: 'bar', secret: 's'.repeat(43) };
      if (endpoint.endsWith('/claim')) return { id: 'job', lease: 'lease', queue: 'Kitchen', ticket: {} };
    };
    const worker = makeProductionWorker({ request, printing: {
      list: async () => [{ name: 'Kitchen', offline: false }, { name: 'Unavailable', offline: true }],
      printProduction: async (queue) => { assert.equal(queue, 'Kitchen'); throw new Error('timeout'); },
    }, file: path.join(dir, 'station.key'), busy: () => false, onWork: (callback) => callback() });
    assert.deepEqual(await worker.pair('x'.repeat(43)), { id: 'station', locationId: 'bar' });
    await worker.tick();
    assert.deepEqual(calls[1].body.queues, ['Kitchen']);
    assert.deepEqual(calls.slice(2).map(({ body }) => body.action), ['start', 'uncertain']);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
