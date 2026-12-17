export interface DesktopPrinter {
  id: string;
  label: string;
}

export interface DesktopPrinterSettings {
  printerId: string | null;
  label: string | null;
  paper: 58 | 80;
  available: boolean;
  automatic?: boolean;
}

type NativeResult<T = undefined> = { ok: true; value: T } | { ok: false; message: string };
interface DesktopBridge {
  getPrinterSettings(): Promise<NativeResult<DesktopPrinterSettings>>;
  listPrinters(): Promise<NativeResult<DesktopPrinter[]>>;
  selectPrinter(printerId: string, paper: 58 | 80): Promise<NativeResult<DesktopPrinterSettings>>;
  testPrinter(): Promise<NativeResult>;
  printSale(saleId: string, reprint: boolean): Promise<NativeResult>;
  printRecharge?(movementId: string, reprint: boolean): Promise<NativeResult>;
  setSaleInProgress?(busy: boolean): Promise<NativeResult>;
  productionStatus?(): Promise<NativeResult<{ id: string; locationId: string } | null>>;
  pairProduction?(code: string): Promise<NativeResult<{ id: string; locationId: string }>>;
  unpairProduction?(): Promise<NativeResult>;
  productionPrinters?(): Promise<NativeResult<{ name: string; label: string; offline: boolean; network: boolean }[]>>;
  testProduction?(locationId: string, printerId: string): Promise<NativeResult>;
}

declare global {
  interface Window { rpccDesktop?: DesktopBridge }
}

export function isDesktop() { return Boolean(window.rpccDesktop); }

export async function nativePrintAction<T>(action: (bridge: DesktopBridge) => Promise<NativeResult<T>>) {
  if (!window.rpccDesktop) throw new Error('Disponível apenas no RPCC SYS Desktop.');
  const result = await action(window.rpccDesktop);
  if (!result.ok) throw new Error(result.message);
  return result.value;
}
