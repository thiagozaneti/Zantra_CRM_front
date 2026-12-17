const { app, BrowserWindow, dialog, ipcMain, Menu, net, safeStorage } = require('electron');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { makePrinting } = require('./printing.cjs');
const { makeWindowsPrinterMetadata } = require('./windows-printers.cjs');
const { makeUpdater, makeUpdateRequest } = require('./updater.cjs');
const { targetFor } = require('./update-protocol.cjs');
const { version } = require('./package.json');
const { makeProductionWorker, header: stationHeader } = require('./production.cjs');

const origin = 'https://zantraerp.com.br';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const legacy = process.versions.electron.startsWith('22.');
let mainWindow;
let updater;
let saleInProgress = false;
let printRequests = 0;
let quitState = 'idle';
const secureWebPreferences = { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true };
app.setName('RPCC SYS Desktop');
app.setAppUserModelId('br.com.zantraerp.rpcc');

function trustedUrl(url) {
  try { return new URL(url).origin === origin; } catch { return false; }
}

function requestJson(endpoint, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const request = net.request({ url: origin + endpoint, method: body ? 'POST' : 'GET', session: mainWindow.webContents.session, origin, credentials: 'include', redirect: 'error' });
    request.setHeader('Accept', 'application/json');
    request.setHeader('Cache-Control', 'no-cache');
    if (body) {
      request.setHeader('Origin', origin);
      request.setHeader('Content-Type', 'application/json');
    }
    for (const [key, value] of Object.entries(headers)) if (value) request.setHeader(key, value);
    const timer = setTimeout(() => request.abort(), 8_000);
    const stop = () => clearTimeout(timer);
    const networkError = () => { stop(); reject(new Error('Não foi possível consultar o Zantra. Confira a conexão.')); };
    request.on('error', networkError);
    request.on('abort', networkError);
    request.on('response', (response) => {
      const chunks = [];
      let length = 0;
      response.on('data', (chunk) => {
        length += chunk.length;
        if (length > 1024 * 1024) request.abort();
        else chunks.push(chunk);
      });
      response.on('error', networkError);
      response.on('end', () => {
        stop();
        if (response.statusCode === 204) return resolve(null);
        if ([401, 403].includes(response.statusCode)) return reject(new Error('Sessão sem acesso. Entre novamente no sistema.'));
        if (response.statusCode !== 200) {
          if (endpoint.startsWith('/api/production') && response.statusCode < 500) {
            try {
              const detail = JSON.parse(Buffer.concat(chunks).toString('utf8'));
              if (typeof detail.error === 'string') return reject(new Error(detail.error.slice(0, 180)));
            } catch { /* use generic error */ }
          }
          return reject(new Error('O registro não está disponível para impressão.'));
        }
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { networkError(); }
      });
    });
    request.end(body ? JSON.stringify(body) : undefined);
  });
}

function configurePrinting() {
  const printing = makePrinting({
    getPrinters: () => mainWindow.webContents.getPrintersAsync(),
    getMetadata: makeWindowsPrinterMetadata(),
    settingsFile: path.join(app.getPath('userData'), 'thermal-printer.json'),
    createPrintWindow: () => new BrowserWindow({ show: false, width: 400, height: 600,
      webPreferences: secureWebPreferences }),
    legacy,
  });
  const handle = (channel, handler) => ipcMain.handle(channel, async (event, ...args) => {
    const contents = mainWindow?.webContents;
    if (!contents || event.sender !== contents || !event.senderFrame ||
        event.senderFrame.routingId !== contents.mainFrame.routingId ||
        event.senderFrame.processId !== contents.mainFrame.processId || !trustedUrl(event.senderFrame.url)) {
      return { ok: false, message: 'Origem não autorizada.' };
    }
    try { return { ok: true, value: await handler(...args) }; }
    catch (error) {
      return { ok: false, message: typeof error?.message === 'string' && !error.code ? error.message.slice(0, 180) : 'Não foi possível concluir a impressão.' };
    }
  });
  const requireManage = async () => {
    const account = await requestJson('/api/auth/me');
    if (!account.active || account.mustChangePassword || !account.permissions?.includes('printer:manage')) {
      throw new Error('Você não tem permissão para configurar a impressora.');
    }
  };
  handle('rpcc:printer-settings', printing.getSettings);
  handle('rpcc:sale-state', (busy) => {
    if (typeof busy === 'boolean') saleInProgress = busy;
  });
  handle('rpcc:printers', async () => { await requireManage(); return (await printing.list()).map(({ id, label }) => ({ id, label })); });
  handle('rpcc:select-printer', async (id, paper) => { await requireManage(); return printing.select(id, paper); });
  const printAction = async (action) => {
    printRequests++;
    try { return await action(); } finally { printRequests--; }
  };
  const worker = makeProductionWorker({
    request: requestJson, printing, file: path.join(app.getPath('userData'), 'production-station.key'),
    protect: (value) => {
      if (!safeStorage.isEncryptionAvailable()) throw new Error('O Windows não disponibilizou o armazenamento protegido para esta estação.');
      return safeStorage.encryptString(value).toString('base64');
    },
    unprotect: (value) => safeStorage.decryptString(Buffer.from(value, 'base64')),
    busy: () => quitState !== 'idle' || saleInProgress || printRequests > 0, onWork: printAction,
  });
  const contents = mainWindow.webContents;
  contents.session.webRequest.onBeforeSendHeaders({ urls: [`${origin}/api/sales`] }, (details, callback) => {
    const headers = details.requestHeaders;
    const target = new URL(details.url);
    if (details.method === 'POST' && target.origin === origin && target.pathname === '/api/sales' && details.webContentsId === contents.id) {
      for (const key of Object.keys(headers)) if (key.toLowerCase() === stationHeader.toLowerCase()) delete headers[key];
      const secret = worker.header();
      if (secret) headers[stationHeader] = secret;
    }
    callback({ requestHeaders: headers });
  });
  handle('rpcc:production-status', () => worker.status());
  handle('rpcc:production-pair', (secret) => worker.pair(secret));
  handle('rpcc:production-unpair', () => worker.unpair());
  handle('rpcc:production-printers', async () => {
    const me = await requestJson('/api/auth/me');
    if (!me.permissions?.some((permission) => ['production:manage', 'production:test'].includes(permission))) throw new Error('Sem permissão para listar impressoras.');
    return (await printing.list()).map(({ name, label, offline, network }) => ({ name, label, offline, network }));
  });
  handle('rpcc:production-test', (locationId, printerId) => printAction(async () => {
    if (!uuid.test(locationId) || !uuid.test(printerId)) throw new Error('Impressora inválida.');
    const printer = await requestJson(`/api/production/locations/${locationId}/printers/${printerId}/test`);
    await printing.printProduction(printer.queue, { location: 'Teste da malha', printer: printer.name, paper: printer.paper, date: new Date() });
  }));
  const timer = setInterval(() => void worker.tick(), 3_000);
  contents.once('destroyed', () => clearInterval(timer));
  handle('rpcc:test-printer', () => printAction(async () => { await requireManage(); await printing.print(); }));
  handle('rpcc:print-recharge', (id, reprint) => printAction(async () => {
    if (typeof id !== 'string' || !uuid.test(id) || typeof reprint !== 'boolean') throw new Error('Recarga inválida.');
    const receipt = await requestJson(`/api/commands/recharges/${id}/receipt`);
    await printing.printRecharge(receipt, reprint);
  }));
  handle('rpcc:print-sale', async (id, reprint) => {
    if (typeof id !== 'string' || !uuid.test(id) || typeof reprint !== 'boolean') throw new Error('Venda inválida.');
    await printAction(async () => {
      const sale = await requestJson(`/api/sales/${id}`);
      if (sale.id !== id || !Array.isArray(sale.items) || !sale.items.length || sale.items.length > 100) throw new Error('Comprovante inválido.');
      await printing.print(sale, reprint);
    });
  });
}

function configureUpdates(contents) {
  let publicKey;
  try { publicKey = readFileSync(path.join(__dirname, 'update-public.pem')); } catch { return; }
  const installRoot = path.join(path.dirname(process.execPath), '..', '..');
  updater = makeUpdater({
    request: makeUpdateRequest(net, contents.session, origin),
    publicKey, version, target: targetFor(process.versions.electron, process.arch), installRoot,
    cache: path.join(installRoot, 'updates'),
  });
  mainWindow.setAppDetails({
    appId: 'br.com.zantraerp.rpcc', appIconPath: path.join(installRoot, 'RPCC-Launcher.exe'),
    relaunchCommand: `"${path.join(installRoot, 'RPCC-Launcher.exe')}"`, relaunchDisplayName: 'RPCC SYS Desktop',
  });
  const check = () => { if (quitState === 'idle') void updater.check().catch((error) => console.warn('[RPCC update]', error.message)); };
  contents.on('did-finish-load', check);
  const timer = setInterval(check, 5 * 60 * 1000);
  contents.once('destroyed', () => clearInterval(timer));
}

function allowClose(event) {
  if (quitState === 'done') return;
  if (quitState === 'installing') { event.preventDefault(); return; }
  if (!updater?.isReady()) return;
  if (saleInProgress || printRequests) {
    event.preventDefault();
    dialog.showMessageBox(mainWindow, { type: 'info', message: 'Aguarde a venda ou impressão em andamento antes de fechar.' }).catch(() => {});
    return;
  }
  event.preventDefault();
  quitState = 'installing';
  mainWindow.hide();
  void updater.apply().catch((error) => {
    console.warn('[RPCC update]', error.message);
    return dialog.showMessageBox({ type: 'warning', message: 'Não foi possível atualizar. Na próxima abertura, o sistema continuará na versão anterior.' }).catch(() => {});
  }).finally(() => { quitState = 'done'; app.quit(); });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!mainWindow || quitState !== 'idle') return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Aplicativo', submenu: [
      { label: 'Recarregar ERP', accelerator: 'Ctrl+R', click: () => mainWindow?.webContents.reload() },
      { role: 'quit', label: 'Sair' },
    ] }]));
    mainWindow = new BrowserWindow({
      width: 1280, height: 820, minWidth: 640, minHeight: 500, title: 'RPCC SYS Desktop',
      icon: path.join(__dirname, 'app.png'), autoHideMenuBar: true,
      webPreferences: { ...secureWebPreferences, preload: path.join(__dirname, 'preload.cjs') },
    });
    const contents = mainWindow.webContents;
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event, url) => { if (!trustedUrl(event.url || url)) event.preventDefault(); });
    contents.on('will-redirect', (event, url, _inPlace, isMainFrame) => {
      if ((event.isMainFrame ?? isMainFrame) !== false && !trustedUrl(event.url || url)) event.preventDefault();
    });
    contents.session.setPermissionRequestHandler((_view, _permission, callback) => callback(false));
    contents.session.setPermissionCheckHandler(() => false);
    configurePrinting();
    configureUpdates(contents);
    mainWindow.on('close', allowClose);
    app.on('before-quit', allowClose);
    try { await mainWindow.loadURL(origin); }
    catch { dialog.showErrorBox('RPCC SYS Desktop', 'Não foi possível abrir o Zantra. Confira a internet e tente novamente.'); }
  });
  app.on('window-all-closed', () => app.quit());
}
