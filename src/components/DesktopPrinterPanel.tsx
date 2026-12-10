import { useEffect, useState } from 'react';
import { nativePrintAction, type DesktopPrinter, type DesktopPrinterSettings } from '../lib/desktop';
import Notice from './Notice';

export default function DesktopPrinterPanel({ canManage }: { canManage: boolean }) {
  const [printers, setPrinters] = useState<DesktopPrinter[]>([]);
  const [saved, setSaved] = useState<DesktopPrinterSettings | null>(null);
  const [selected, setSelected] = useState('');
  const [paper, setPaper] = useState<58 | 80>(80);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFeedback(null);
    try { await action(); }
    catch (error) { setFeedback({ error: true, message: error instanceof Error ? error.message : 'Não foi possível acessar a impressora.' }); }
    finally { setBusy(false); }
  };
  const load = () => run(async () => {
    const current = await nativePrintAction((desktop) => desktop.getPrinterSettings());
    setSaved(current);
    setSelected(current.printerId || '');
    setPaper(current.paper);
    if (canManage) setPrinters(await nativePrintAction((desktop) => desktop.listPrinters()));
  });
  useEffect(() => { void load(); }, [canManage]);

  return <section className="space-y-3 rounded-sm border border-surface-200 bg-white p-4 lg:p-5">
    <h2 className="font-semibold">Impressora nativa deste caixa</h2>
    <p className="text-sm text-surface-600">O Desktop procura uma impressora instalada no Windows. Não é preciso definir uma impressora padrão.</p>
    {saved?.automatic && <p className="text-sm font-medium">{saved.available ? `Detectada automaticamente: ${saved.label}` : 'Nenhuma impressora física detectada com segurança. Confira o driver ou escolha uma impressora abaixo.'}</p>}
    {saved && saved.automatic === undefined && <Notice tone="info">Atualize o RPCC SYS Desktop para habilitar a detecção automática.</Notice>}
    {saved?.printerId && !saved.available && <Notice tone="warning">A impressora salva está indisponível. Confira o cabo ou selecione outra impressora.</Notice>}
    {!canManage && <p className="text-sm">{saved?.label || 'Nenhuma impressora configurada.'}</p>}
    {canManage && <div className="flex flex-wrap items-end gap-3">
      <label className="block text-sm">Impressora<select className="mt-1 block" value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">{saved?.automatic === undefined ? 'Selecione uma impressora' : 'Detectar automaticamente'}</option>
        {selected && !printers.some((item) => item.id === selected) && <option value={selected}>{saved?.label || selected} (indisponível)</option>}
        {printers.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      <label className="block text-sm">Bobina<select className="mt-1 block" value={paper} onChange={(event) => setPaper(event.target.value === '58' ? 58 : 80)}>
        <option value="80">80 mm</option><option value="58">58 mm</option>
      </select></label>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => void load()}>Atualizar lista</button>
      <button type="button" className="btn-primary" disabled={busy || (selected ? !printers.some((item) => item.id === selected) : saved?.automatic === undefined)} onClick={() => void run(async () => {
        setSaved(await nativePrintAction((desktop) => desktop.selectPrinter(selected, paper)));
        setFeedback({ error: false, message: 'Impressora salva neste caixa.' });
      })}>Salvar impressora</button>
      <button type="button" className="btn-secondary" disabled={busy || !saved?.available} onClick={() => void run(async () => {
        await nativePrintAction((desktop) => desktop.testPrinter());
        setFeedback({ error: false, message: 'Teste enviado à impressora. Confira o papel na térmica.' });
      })}>Imprimir teste</button>
    </div>}
    {feedback && <Notice tone={feedback.error ? 'error' : 'success'}>{feedback.message}</Notice>}
  </section>;
}
