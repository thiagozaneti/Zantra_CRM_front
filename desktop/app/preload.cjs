const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rpccDesktop', {
  getPrinterSettings: () => ipcRenderer.invoke('rpcc:printer-settings'),
  listPrinters: () => ipcRenderer.invoke('rpcc:printers'),
  selectPrinter: (id, paper) => ipcRenderer.invoke('rpcc:select-printer', id, paper),
  testPrinter: () => ipcRenderer.invoke('rpcc:test-printer'),
  printSale: (id, reprint) => ipcRenderer.invoke('rpcc:print-sale', id, reprint),
  printRecharge: (id, reprint) => ipcRenderer.invoke('rpcc:print-recharge', id, reprint),
  setSaleInProgress: (busy) => ipcRenderer.invoke('rpcc:sale-state', busy),
  productionStatus: () => ipcRenderer.invoke('rpcc:production-status'),
  pairProduction: (code) => ipcRenderer.invoke('rpcc:production-pair', code),
  unpairProduction: () => ipcRenderer.invoke('rpcc:production-unpair'),
  productionPrinters: () => ipcRenderer.invoke('rpcc:production-printers'),
  testProduction: (location, printer) => ipcRenderer.invoke('rpcc:production-test', location, printer),
});
