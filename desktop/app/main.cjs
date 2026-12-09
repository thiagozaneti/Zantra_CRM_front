const { app, BrowserWindow, dialog, ipcMain, Menu, net } = require('electron');
const path = require('node:path');
const { makePrinting } = require('./printing.cjs');

const origin = 'https://zantraerp.com.br';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const legacy = process.versions.electron.startsWith('22.');
let mainWindow;
const secureWebPreferences = { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true };
app.setName('RPCC SYS Desktop');
app.setAppUserModelId('br.com.zantraerp.rpcc');

function trustedUrl(url) {
  try { return new URL(url).origin === origin; } catch { return false; }
}

function requestJson(endpoint) {
  return new Promise((resolve, reject) => {
    const request = net.request({ url: origin + endpoint, session: mainWindow.webContents.session, origin, credentials: 'include', redirect: 'error' });
    request.setHeader('Accept', 'application/json');
    request.setHeader('Cache-Control', 'no-cache');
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
        if ([401, 403].includes(response.statusCode)) return reject(new Error('Sessão sem acesso. Entre novamente no sistema.'));
        if (response.statusCode !== 200) return reject(new Error('O registro não está disponível para impressão.'));
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { networkError(); }
      });
    });
    request.end();
  });
}

function configurePrinting() {
  const printing = makePrinting({
    getPrinters: () => mainWindow.webContents.getPrintersAsync(),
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
  handle('rpcc:printers', async () => { await requireManage(); return (await printing.list()).map(({ id, label }) => ({ id, label })); });
  handle('rpcc:select-printer', async (id, paper) => { await requireManage(); return printing.select(id, paper); });
  handle('rpcc:test-printer', async () => { await requireManage(); await printing.print(); });
  handle('rpcc:print-sale', async (id, reprint) => {
    if (typeof id !== 'string' || !uuid.test(id) || typeof reprint !== 'boolean') throw new Error('Venda inválida.');
    const sale = await requestJson(`/api/sales/${id}`);
    if (sale.id !== id || !Array.isArray(sale.items) || !sale.items.length || sale.items.length > 100) throw new Error('Comprovante inválido.');
    await printing.print(sale, reprint);
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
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
    try { await mainWindow.loadURL(origin); }
    catch { dialog.showErrorBox('RPCC SYS Desktop', 'Não foi possível abrir o Zantra. Confira a internet e tente novamente.'); }
  });
  app.on('window-all-closed', () => app.quit());
}
