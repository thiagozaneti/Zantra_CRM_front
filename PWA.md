# RPCC SYS na área de trabalho

## Manual para os funcionários

1. No Windows, abra [zantraerp.com.br](https://zantraerp.com.br/) no **Google Chrome** ou no **Microsoft Edge**, em uma janela normal.
2. Na tela de login, clique em **Instalar aplicativo** e confirme. Se o navegador não abrir a confirmação, o Zantra mostra o caminho pelo menu.
3. Abra o **RPCC SYS** pelo ícone. O aplicativo abre em uma janela própria, sem abas nem barra de endereços. Entre e saia da conta normalmente, especialmente em computadores compartilhados.

| Onde | Como criar o atalho |
| --- | --- |
| Chrome | Abra `chrome://apps`, clique com o botão direito em **RPCC SYS** e selecione **Criar atalho**. Escolha a área de trabalho, se oferecida. |
| Edge | Na tela de confirmação ou em `edge://apps` → **Detalhes** do **RPCC SYS**, selecione **Criar atalho na área de trabalho**, **Fixar em Iniciar** ou **Fixar na barra de tarefas**, conforme as opções disponíveis. |
| Windows | Procure **RPCC SYS** no menu **Iniciar** para abrir. Com o app aberto, clique com o botão direito no ícone na barra de tarefas para fixá-lo. |

Se não aparecer a instalação, no Chrome procure **Transmitir, salvar e compartilhar → Instalar página como app**. No Edge procure **Aplicativos → Instalar este site como aplicativo**. O nome das opções pode variar. Se o computador bloquear instalações, consulte o responsável de TI ou continue usando o site.

Quando aparecer **Nova versão disponível**, termine ou salve a operação e clique em **Atualizar aplicativo**. Também é possível fechar e abrir o aplicativo novamente; não precisa reinstalar. O Zantra precisa de conexão para operar.

Para desinstalar, use o menu da janela do **RPCC SYS** ou acesse `chrome://apps` / `edge://apps` e escolha **Desinstalar**. Isso não exclui os registros do ERP.

Referências: [Chrome — instalar e gerenciar apps](https://support.google.com/chrome/answer/9658361?hl=pt-BR) · [Edge — instalar e gerenciar apps no Windows](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps-chromium/ux).

## Entrega e hospedagem

- React/Vite continua com o mesmo Dockerfile e CI/CD. O manifesto está em `public/manifest.webmanifest`; o Vite copia o manifesto e os PNGs 192×192 e 512×512 para `dist`. Os PNGs foram derivados da logo Rio das Pedras usada no login.
- O banner captura `beforeinstallprompt` quando oferecido; quando o navegador não o emite, orienta a instalação pelo menu. **Agora não** vale para a sessão do navegador. O banner não aparece em modo standalone. As cores do banner acompanham a preferência claro/escuro do sistema operacional; o ERP não possui um tema escuro global.
- Não foi adicionado Service Worker nem cache offline. O Nginx do frontend entrega o HTML e `version.json` com `no-store`, revalida o manifesto e os ícones e permite cache prolongado apenas dos arquivos de build com hash em `/assets/`. Arquivos estáticos ausentes retornam 404, não o HTML da SPA.
- Cada build gera um identificador. Em uma janela autenticada, o frontend consulta `/version.json` sem credenciais ao abrir, ao voltar à aba e a cada cinco minutos visíveis. Uma mudança exibe o aviso de atualização, sem reiniciar a tela sozinho.
- A publicação deve manter o HTTPS com certificado válido, encaminhar `/manifest.webmanifest`, `/icons/`, `/assets/` e `/version.json` ao frontend e preservar os cabeçalhos de cache. Não habilite cache no proxy/CDN para `/api/` ou `/socket.io/`. Na EC2 em que o Nginx externo encaminha `/api/` diretamente ao backend, o cabeçalho configurado no Nginx do frontend não se aplica a esse caminho; verifique também o proxy externo. Não há mudança de autenticação, banco ou backend.

## Checklist de homologação no Windows

Use o ambiente homologado com HTTPS (ou localhost para o teste de instalação) e uma conta de teste. Repita nos dois navegadores.

- [ ] Instalar pelo banner quando houver prompt ou pelo menu do navegador.
- [ ] Criar o atalho na área de trabalho, abrir a janela independente e conferir as opções de fixação.
- [ ] Fazer login, abrir dois módulos e fazer logout. Confirmar que não há botão de instalação na janela instalada.
- [ ] Em janela normal, verificar o banner com o Windows em claro e escuro e usar **Agora não**.
- [ ] Deixar a janela aberta, publicar outro build em homologação, voltar à janela e conferir o aviso. Salvar o trabalho e atualizar. Fechar e reabrir pelo mesmo atalho.
- [ ] Desinstalar o aplicativo e confirmar que o site continua disponível.

Checagens HTTP após o deploy (PowerShell ou terminal com curl):

```powershell
curl.exe -I https://zantraerp.com.br/
curl.exe -I https://zantraerp.com.br/manifest.webmanifest
curl.exe -I https://zantraerp.com.br/icons/app-192.png
curl.exe -I https://zantraerp.com.br/icons/app-512.png
curl.exe -i https://zantraerp.com.br/version.json
```

Esperado: URLs em HTTPS sem aviso de certificado, HTTP 200, manifesto com `application/manifest+json`, ícones com `image/png` e HTML/versão com `Cache-Control: no-store`.

## Piloto de impressão sem o Zantra Agent

1. Publique o backend antes do frontend. Não há migração de banco nem atualização do Zantra Agent. O backend reconhece o modo direto e confirma que não criou um trabalho na fila.
2. No caixa piloto, instale a térmica no Windows, configure a bobina de 80 mm nas preferências do driver e imprima uma página de teste. Para o modo silencioso, defina a térmica como impressora padrão (não deixe **Salvar como PDF** como padrão).
3. No Edge 144 ou superior, a TI pode habilitar a [política de impressão silenciosa](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/SilentPrintingEnabled). Confira `SilentPrintingEnabled` em `edge://policy`. Sem a política, a impressão direta ainda pode abrir a caixa de diálogo do navegador.
4. No mesmo navegador/perfil em que será usado o PDV, abra **Administração → Impressora** com permissão de gerenciar impressoras e selecione **Impressão direta / silenciosa pelo navegador**. A mudança não afeta outros perfis, navegadores ou computadores.
5. Em homologação, conclua uma venda e reimprima em **Vendas recentes**. Verifique largura, corte, legibilidade, número de vias, impressora desconectada e retomada após reiniciar. O sistema não verifica se o papel saiu; confirme fisicamente no piloto.
6. Para voltar, selecione **Zantra Agent**. O modo direto não remove o pareamento nem altera trabalhos que já estavam na fila.
