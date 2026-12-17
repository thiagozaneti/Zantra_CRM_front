const { createHash } = require('node:crypto');
const { readFile, writeFile, rename } = require('node:fs/promises');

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
    const port = windows?.PortName || '';
    const network = windows?.Network === true || item.name.startsWith('\\\\') || port.startsWith('\\\\') ||
      /^(?:IP_|WSD[-_]|IPP[:_]|https?:\/\/|(?:\d{1,3}\.){3}\d{1,3}(?:$|[_:]))/i.test(port);
    return [{
      id: makeId(item.name), label: item.displayName || item.name, name: item.name, offline,
      thermal: thermalPrinter.test(model), local: /^(?:USB\d+|DOT4(?:_?\d+)?|LPT\d+:?|COM\d+:?)$/i.test(windows?.PortName || ''),
      preferred: windows?.Default ?? item.isDefault === true,
      network,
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

  let tail = Promise.resolve();
  const serialized = (work) => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };
  const spool = async (printer, paper, html) => {
    let win;
    let started = false;
    try {
      win = createPrintWindow();
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      const options = { silent: true, deviceName: printer.name, margins: { marginType: 'none' }, copies: 1 };
      if (legacy) {
        const height = await win.webContents.executeJavaScript('document.querySelector("main").getBoundingClientRect().height');
        options.pageSize = { width: paper * 1000, height: Math.max(40_000, Math.ceil((height / 96 * 25.4 + 2) * 1000)) };
      } else options.usePrinterDefaultPageSize = true;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('O Windows não confirmou o envio. Confira o papel antes de reimprimir.')), 15_000);
        try {
          started = true;
          win.webContents.print(options, (success) => {
            clearTimeout(timer);
            if (success) resolve();
            else {
              const error = new Error('O Windows não aceitou o envio. Confira a impressora e a bobina.');
              error.spoolRejected = true;
              reject(error);
            }
          });
        } catch (error) { clearTimeout(timer); reject(error); }
      });
    } catch (error) {
      if (!started) error.beforeSpool = true;
      throw error;
    } finally {
      if (win && !win.isDestroyed()) win.destroy();
    }
  };
  const localPrint = (render) => serialized(async () => {
    const saved = await read();
    const printer = resolvePrinter(saved, await list());
    if (!printer || printer.offline) {
      if (saved.printerId) throw new Error('A impressora deste caixa está indisponível. Nenhum outro destino foi usado.');
      throw new Error('Nenhuma impressora física pôde ser escolhida. Confira o driver ou selecione a impressora em Administração.');
    }
    const documents = await render(saved.paper, printer.label);
    for (const html of documents) await spool(printer, saved.paper, html);
  });
  const print = (sale, reprint) => localPrint(async (paper, printer) => {
    const { saleSlips, slipHtml } = await import('./slips.mjs');
    if (!sale) return [slipHtml([[{ text: 'RIO DAS PEDRAS COUNTRY CLUB', style: 'title' }, { text: 'Teste de impressão', style: 'center' }, { text: printer }, { text: `Bobina: ${paper} mm` }, { text: 'zantra', style: 'center' }]], paper)];
    return saleSlips(sale, reprint).map((slip) => slipHtml([slip], paper));
  });
  const printRecharge = (receipt, reprint) => localPrint(async (paper) => {
    const { rechargeSlip, slipHtml } = await import('./slips.mjs');
    return [slipHtml([rechargeSlip(receipt, reprint)], paper)];
  });
  const printProduction = (queue, ticket, reprint) => serialized(async () => {
    const printer = (await list()).find((item) => item.name === queue && !item.offline);
    if (!printer || ![58, 80].includes(ticket.paper)) {
      const error = new Error('Fila de produção indisponível neste computador. Nenhum outro destino foi usado.');
      error.beforeSpool = true;
      throw error;
    }
    const { productionSlip, slipHtml } = await import('./slips.mjs');
    return spool(printer, ticket.paper, slipHtml([productionSlip(ticket, reprint)], ticket.paper));
  });
  return { list, getSettings, select, print, printRecharge, printProduction };
}

module.exports = { makePrinting, physicalPrinters, automaticPrinter };
