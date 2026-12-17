const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { makePrinting, physicalPrinters, automaticPrinter } = require('./app/printing.cjs');

for (const legacy of [true, false]) {
  test(`a fila selecionada prevalece sobre a padrão (legado: ${legacy})`, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'rpcc-print-test-'));
    try {
      let options;
      let printed = 0;
      let printers = [{ name: 'Microsoft Print to PDF', isDefault: true }, { name: 'Elgin', displayName: 'Elgin USB' }];
      const settingsFile = join(directory, 'printer.json');
      const printing = makePrinting({
        legacy, settingsFile, getPrinters: async () => printers,
        createPrintWindow: () => ({
          loadURL: async () => {}, destroy: () => {}, isDestroyed: () => false,
          webContents: {
            executeJavaScript: async () => 180,
            print: (input, callback) => { options = input; printed++; callback(true); },
          },
        }),
      });
      const [elgin] = await printing.list();
      assert.equal((await printing.list()).length, 1);
      assert.deepEqual(await printing.getSettings(), { printerId: null, label: 'Elgin USB', paper: 80, available: true, automatic: true });
      await printing.print();
      assert.equal(options.deviceName, 'Elgin');
      await printing.select(elgin.id, 58);
      await printing.print();
      assert.equal(options.deviceName, 'Elgin');
      assert.equal(options.silent, true);
      if (legacy) assert.equal(options.pageSize.width, 58_000);
      else assert.equal(options.usePrinterDefaultPageSize, true);
      printers = [{ name: 'Outra impressora', isDefault: true }];
      await assert.rejects(printing.print(), /Nenhum outro destino/);
      assert.equal(printed, 2);
      assert.equal((await printing.select('', 58)).label, 'Outra impressora');
      await printing.print();
      assert.equal(options.deviceName, 'Outra impressora');
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
}

test('reconhece térmica pelo driver, prioriza USB e não seleciona filas virtuais', () => {
  const queues = [{ name: 'Caixa' }, { name: 'HP' }, { name: 'PDF' }, { name: 'Impressora arquivo' }, { name: 'Epson TM-T20' }];
  const windows = [
    { Name: 'Caixa', DriverName: 'ELGIN i9', PortName: 'USB002' },
    { Name: 'HP', DriverName: 'HP LaserJet', Default: true, PortName: 'USB001' },
    { Name: 'Impressora arquivo', PortName: 'PORTPROMPT:' },
    { Name: 'Epson TM-T20', DriverName: 'Epson TM-T20', Default: true, PortName: 'IP_10.0.0.2' },
  ];
  const printers = physicalPrinters(queues, windows);
  assert.deepEqual(printers.map((printer) => printer.name), ['Caixa', 'HP', 'Epson TM-T20']);
  assert.equal(automaticPrinter(printers).name, 'Caixa');
  windows[0].WorkOffline = true;
  assert.equal(automaticPrinter(physicalPrinters(queues, windows)).name, 'Epson TM-T20');
  windows[3].PrinterStatus = 7;
  assert.equal(automaticPrinter(physicalPrinters(queues, windows)), null);
});

test('não escolhe uma fila arbitrária quando o destino automático é ambíguo', () => {
  const queues = [{ name: 'Elgin 1' }, { name: 'Elgin 2' }];
  assert.equal(automaticPrinter(physicalPrinters(queues)), null);
  assert.equal(automaticPrinter(physicalPrinters(queues, [{ Name: 'Elgin 2', Default: true }])).name, 'Elgin 2');
});

test('envia as duas vias da venda ao Windows em trabalhos separados', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rpcc-print-copies-'));
  try {
    const submitted = [];
    const printing = makePrinting({
      legacy: false, settingsFile: join(directory, 'printer.json'), getPrinters: async () => [{ name: 'Elgin' }],
      createPrintWindow: () => {
        let html;
        return { loadURL: async (url) => { html = decodeURIComponent(url); }, destroy() {}, isDestroyed: () => false,
          webContents: { print(options, done) { submitted.push({ html, options }); done(true); } } };
      },
    });
    await printing.print({ number: 42, status: 'CONCLUIDA', createdAt: '2026-12-01T12:00:00Z',
      location: { name: 'Bar' }, registeredBy: { name: 'Operador' }, subtotal: 6, totalAmount: 6, discount: 0, paymentMethod: 'PIX',
      items: [{ product: { name: 'Água' }, quantity: 1, unitPrice: 6, total: 6 }],
    });
    assert.equal(submitted.length, 2);
    assert.match(submitted[0].html, /1ª VIA/);
    assert.doesNotMatch(submitted[0].html, /2ª VIA/);
    assert.match(submitted[1].html, /2ª VIA/);
    assert.ok(submitted.every(({ options }) => options.copies === 1 && options.deviceName === 'Elgin'));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
