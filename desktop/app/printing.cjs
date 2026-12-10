const { createHash } = require('node:crypto');
const { readFile, writeFile, rename } = require('node:fs/promises');
const { receiptHtml } = require('./receipt.cjs');

const virtualPrinter = /pdf|xps|onenote|\bfax\b|document writer|print to file|image writer/i;
const virtualPort = /^(?:file|portprompt):$/i;
const thermalPrinter = /elgin|bematech|daruma|sweda|posiflex|gprinter|xprinter|bixolon|térmic|thermal|esc[ /-]?pos|\btm[- ]?[ut]\d|\bpos[- ]?\d|\b(?:58|80)\s*mm\b/i;
const makeId = (name) => createHash('sha256').update(name).digest('hex');

function physicalPrinters(printers, metadata = []) {
  const byName = new Map(metadata.filter((row) => typeof row?.Name === 'string').map((row) => [row.Name.toLowerCase(), row]));
  return printers.flatMap((item) => {
    if (typeof item.name !== 'string' || !item.name.trim()) return [];
    const windows = byName.get(item.name.toLowerCase());
    const model = [item.name, item.displayName, item.description, windows?.DriverName].filter(Boolean).join(' ');
    if (virtualPrinter.test(model) || virtualPort.test(windows?.PortName || '')) return [];
    const offline = Boolean(item.status & 128) || windows?.WorkOffline === true ||
      windows?.PrinterStatus === 7 || [4, 9].includes(windows?.DetectedErrorState);
    return [{
      id: makeId(item.name), label: item.displayName || item.name, name: item.name, offline,
      thermal: thermalPrinter.test(model), local: /^(?:USB\d+|DOT4(?:_?\d+)?|LPT\d+:?|COM\d+:?)$/i.test(windows?.PortName || ''),
      preferred: windows?.Default ?? item.isDefault === true,
    }];
  });
}

function automaticPrinter(printers) {
  const detectedThermal = printers.filter((item) => item.thermal);
  const available = (detectedThermal.length ? detectedThermal : printers).filter((item) => !item.offline);
  const thermal = detectedThermal.length ? available : [];
  const localThermal = thermal.filter((item) => item.local);
  const local = available.filter((item) => item.local);
  const candidates = [localThermal, thermal, local, available].find((group) => group.length) || [];
  if (candidates.length === 1) return candidates[0];
  return candidates.find((item) => item.preferred) || null;
}

function makePrinting({ getPrinters, getMetadata = async () => [], settingsFile, createPrintWindow, legacy }) {
  const list = async () => physicalPrinters(...await Promise.all([getPrinters(), getMetadata()]));
  const read = async () => {
    try {
      const value = JSON.parse(await readFile(settingsFile, 'utf8'));
      if ((value.printerId === null || /^[a-f0-9]{64}$/.test(value.printerId)) && [58, 80].includes(value.paper)) return value;
    } catch { /* sem preferência salva */ }
    return { printerId: null, label: null, paper: 80 };
  };
  const resolvePrinter = (saved, printers) => {
    if (saved.printerId) return printers.find((item) => item.id === saved.printerId) || null;
    return automaticPrinter(printers);
  };
  const settings = (saved, printers) => {
    const printer = resolvePrinter(saved, printers);
    return { ...saved, label: printer?.label || saved.label, available: Boolean(printer && !printer.offline), automatic: !saved.printerId };
  };
  const getSettings = async () => settings(await read(), await list());
  const select = async (id, paper) => {
    if (typeof id !== 'string' || ![58, 80].includes(paper)) throw new Error('Selecione uma impressora e uma bobina válidas.');
    const printers = await list();
    const printer = printers.find((item) => item.id === id);
    if (id && !printer) throw new Error('A impressora selecionada não está mais instalada.');
    const selected = { printerId: id || null, label: printer?.label || null, paper };
    await writeFile(`${settingsFile}.tmp`, JSON.stringify(selected));
    await rename(`${settingsFile}.tmp`, settingsFile);
    return settings(selected, printers);
  };

  let busy = false;
  const print = async (sale, reprint) => {
    if (busy) throw new Error('Já existe uma impressão sendo enviada.');
    busy = true;
    let win;
    try {
      const saved = await read();
      const printer = resolvePrinter(saved, await list());
      if (!printer || printer.offline) {
        if (saved.printerId) throw new Error('A impressora deste caixa está indisponível. Nenhum outro destino foi usado.');
        throw new Error('Nenhuma impressora física pôde ser escolhida. Confira o driver ou selecione a impressora em Administração.');
      }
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

module.exports = { makePrinting, physicalPrinters, automaticPrinter };
