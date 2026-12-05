import { useEffect, useState, useSyncExternalStore } from 'react';
import FatCowIcon from './FatCowIcon';
import { getInstallState, subscribeInstallPrompt, takeInstallPrompt } from '../lib/installPrompt';

const dismissalKey = 'zantra_install_banner_hidden';

export default function InstallBanner() {
  const { installed, prompt } = useSyncExternalStore(subscribeInstallPrompt, getInstallState);
  const [standalone, setStandalone] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches ?? false);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(dismissalKey) === 'true');
  const [help, setHelp] = useState(false);
  const [pending, setPending] = useState(false);
  const secure = window.isSecureContext;
  const desktopChrome = /Chrome\//.test(navigator.userAgent) && !/Mobile|OPR\//.test(navigator.userAgent);
  const desktopEdge = /Edg\//.test(navigator.userAgent);

  useEffect(() => {
    const mode = window.matchMedia?.('(display-mode: standalone)');
    if (!mode) return;
    const change = () => setStandalone(mode.matches);
    mode.addEventListener('change', change);
    return () => mode.removeEventListener('change', change);
  }, []);

  if (standalone || dismissed) return null;
  if (installed) return (
    <p role="status" className="pwa-banner mt-4 border-t pt-3 text-sm">
      RPCC SYS instalado. {desktopEdge ? 'Marque “Criar atalho na área de trabalho” nas opções do Edge.' :
        'Para criar um atalho no Chrome, abra chrome://apps, clique com o botão direito em RPCC SYS e selecione “Criar atalho”.'}
    </p>
  );
  const install = async () => {
    const event = takeInstallPrompt();
    if (!event) return setHelp(true);
    setPending(true);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === 'dismissed') setHelp(true);
    } catch {
      setHelp(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <section aria-label="Instalação do RPCC SYS" className="pwa-banner mt-4 border-t pt-3 text-sm">
      <div className="flex items-center gap-2 font-semibold"><FatCowIcon name="download" size={18} /> RPCC SYS na área de trabalho</div>
      <p className="mt-1">Abra o sistema pelo ícone do Windows.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="pwa-button rounded-sm border px-2.5 py-1.5 font-semibold"
          onClick={() => void install()} disabled={pending} aria-expanded={help}>
          {pending ? 'Aguardando confirmação…' : 'Instalar aplicativo'}
        </button>
        <button type="button" className="px-2 py-1.5 underline" onClick={() => {
          sessionStorage.setItem(dismissalKey, 'true');
          setDismissed(true);
        }}>Agora não</button>
      </div>
      {help && <div role="status" className="pwa-help mt-2 border-l-2 pl-2">
        {!secure && <p>Abra o endereço oficial do Zantra com HTTPS para instalar.</p>}
        {secure && desktopEdge && <p>No Edge, abra o menu <strong>… → Aplicativos → Instalar este site como aplicativo</strong>. Ao concluir, selecione <strong>Criar atalho na área de trabalho</strong>.</p>}
        {secure && !desktopEdge && desktopChrome && <p>No Chrome, abra <strong>⋮ → Transmitir, salvar e compartilhar → Instalar página como app</strong>. Para criar o atalho, digite <strong>chrome://apps</strong> na barra de endereços, clique com o botão direito em RPCC SYS e escolha <strong>Criar atalho</strong>.</p>}
        {secure && !prompt && !desktopEdge && !desktopChrome && <p>A instalação não está disponível neste navegador. No Windows, abra o Zantra com Chrome ou Microsoft Edge, ou continue usando o site normalmente.</p>}
      </div>}
    </section>
  );
}
