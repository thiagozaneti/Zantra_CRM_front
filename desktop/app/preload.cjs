const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rpccDesktop', {
  getPrinterSettings: () => ipcRenderer.invoke('rpcc:printer-settings'),
  listPrinters: () => ipcRenderer.invoke('rpcc:printers'),
  selectPrinter: (id, paper) => ipcRenderer.invoke('rpcc:select-printer', id, paper),
  testPrinter: () => ipcRenderer.invoke('rpcc:test-printer'),
  printSale: (id, reprint) => ipcRenderer.invoke('rpcc:print-sale', id, reprint),
  setSaleInProgress: (busy) => ipcRenderer.invoke('rpcc:sale-state', busy),
});
