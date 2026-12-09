const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { makePrinting } = require('./app/printing.cjs');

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
      await assert.rejects(printing.print(), /Escolha a térmica/);
      await printing.select(elgin.id, 58);
      await printing.print();
      assert.equal(options.deviceName, 'Elgin');
      assert.equal(options.silent, true);
      if (legacy) assert.equal(options.pageSize.width, 58_000);
      else assert.equal(options.usePrinterDefaultPageSize, true);
      printers = [{ name: 'Outra impressora', isDefault: true }];
      await assert.rejects(printing.print(), /Nenhum outro destino/);
      assert.equal(printed, 1);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
}
