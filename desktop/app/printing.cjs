const { createHash } = require('node:crypto');
const { readFile, writeFile, rename } = require('node:fs/promises');
const { receiptHtml } = require('./receipt.cjs');

const virtualPrinter = /pdf|xps|onenote|fax|document writer/i;
const makeId = (name) => createHash('sha256').update(name).digest('hex');

function physicalPrinters(printers) {
  return printers.filter((item) => typeof item.name === 'string' && item.name.trim()
    && !virtualPrinter.test(item.name) && !virtualPrinter.test(item.displayName || ''))
    .map((item) => ({ id: makeId(item.name), label: item.displayName || item.name, name: item.name, offline: Boolean(item.status & 128) }));
}

function makePrinting({ getPrinters, settingsFile, createPrintWindow, legacy }) {
  const list = async () => physicalPrinters(await getPrinters());
  const read = async () => {
    try {
      const value = JSON.parse(await readFile(settingsFile, 'utf8'));
      if (/^[a-f0-9]{64}$/.test(value.printerId) && [58, 80].includes(value.paper)) return value;
    } catch { /* sem preferência salva */ }
    return { printerId: null, label: null, paper: 80 };
  };
  const getSettings = async () => {
    const saved = await read();
    if (!saved.printerId) return { ...saved, available: false };
    const printer = (await list()).find((item) => item.id === saved.printerId);
    return { ...saved, label: printer?.label || saved.label, available: Boolean(printer && !printer.offline) };
  };
  const select = async (id, paper) => {
    if (typeof id !== 'string' || ![58, 80].includes(paper)) throw new Error('Selecione uma impressora e uma bobina válidas.');
    const printer = (await list()).find((item) => item.id === id);
    if (!printer) throw new Error('A impressora selecionada não está mais instalada.');
    const selected = { printerId: id, label: printer.label, paper };
    await writeFile(`${settingsFile}.tmp`, JSON.stringify(selected));
    await rename(`${settingsFile}.tmp`, settingsFile);
    return { ...selected, available: !printer.offline };
  };

  let busy = false;
  const print = async (sale, reprint) => {
    if (busy) throw new Error('Já existe uma impressão sendo enviada.');
    busy = true;
    let win;
    try {
      const saved = await read();
      if (!saved.printerId) throw new Error('Escolha a térmica em Administração → Impressora.');
      const printer = (await list()).find((item) => item.id === saved.printerId);
      if (!printer || printer.offline) throw new Error('A impressora deste caixa está indisponível. Nenhum outro destino foi usado.');
      win = createPrintWindow();
      const html = receiptHtml({ sale, reprint, paper: saved.paper, printer: printer.label });
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      const options = { silent: true, deviceName: printer.name, margins: { marginType: 'none' }, copies: 1 };
      if (legacy) {
        const height = await win.webContents.executeJavaScript('document.querySelector("main").getBoundingClientRect().height');
        options.pageSize = { width: saved.paper * 1000, height: Math.max(40_000, Math.ceil((height / 96 * 25.4 + 2) * 1000)) };
      } else options.usePrinterDefaultPageSize = true;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('O Windows não confirmou o envio. Confira o papel antes de reimprimir.')), 15_000);
        try {
          win.webContents.print(options, (success) => {
            clearTimeout(timer);
            if (success) resolve();
            else reject(new Error('O Windows não aceitou o envio. Confira a impressora e a bobina.'));
          });
        } catch (error) { clearTimeout(timer); reject(error); }
      });
    } finally {
      if (win && !win.isDestroyed()) win.destroy();
      busy = false;
    }
  };
  return { list, getSettings, select, print };
}

module.exports = { makePrinting, physicalPrinters };
