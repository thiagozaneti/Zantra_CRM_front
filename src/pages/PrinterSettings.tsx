import { useState } from 'react';
import { hasActionPermission } from '../components/Layout';
import Notice from '../components/Notice';
import PageHeader from '../components/PageHeader';
import DesktopPrinterPanel from '../components/DesktopPrinterPanel';
import ZantraAgentPanel from '../components/ZantraAgentPanel';
import { getPrintMode, savePrintMode, type PrintMode } from '../lib/printMode';
import { isDesktop } from '../lib/desktop';

export default function PrinterSettings() {
  const canManage = hasActionPermission('printer:manage');
  const desktop = isDesktop();
  const [mode, setMode] = useState(getPrintMode);
  const [feedback, setFeedback] = useState<'saved' | 'error' | null>(null);

  const changeMode = (next: PrintMode) => {
    try {
      savePrintMode(next);
      setMode(next);
      setFeedback('saved');
    } catch {
      setFeedback('error');
    }
  };

  return <div className="space-y-6">
    <PageHeader title="Impressão e terminais" description="Configure como este caixa imprime os comprovantes de venda."/>
    <section className="space-y-3 rounded-sm border border-surface-200 bg-white p-4 lg:p-5">
      <div>
        <label htmlFor="print-mode" className="block font-semibold">Modo de impressão deste caixa</label>
        <p id="print-mode-scope" className="mt-1 text-sm text-surface-600">A escolha fica salva neste navegador ou perfil e não altera os outros caixas.</p>
      </div>
      <select id="print-mode" className="w-full sm:max-w-md" value={mode} disabled={!canManage} aria-describedby="print-mode-scope"
        onChange={(event) => changeMode(event.target.value as PrintMode)}>
        <option value="agent">Zantra Agent</option>
        <option value="browser">Impressão direta / silenciosa pelo navegador</option>
        {desktop && <option value="native">Nativo — RPCC SYS Desktop</option>}
      </select>
      {mode === 'browser' && <Notice tone="info">Configure a bobina de 80 mm e a impressora padrão deste caixa. Sem a política de impressão silenciosa, o navegador poderá abrir a janela de impressão.</Notice>}
      {feedback === 'saved' && <Notice tone="success" compact>Modo salvo para este navegador.</Notice>}
      {feedback === 'error' && <Notice tone="error">O navegador não permitiu salvar a preferência. O modo anterior foi mantido.</Notice>}
    </section>
    {mode === 'native' && desktop && <DesktopPrinterPanel canManage={canManage}/>}
    {mode !== 'native' && <section className="space-y-3">
      <h2 className="text-lg font-semibold text-surface-900">Configuração do Zantra Agent</h2>
      <ZantraAgentPanel/>
    </section>}
  </div>;
}
