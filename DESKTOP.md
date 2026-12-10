# RPCC SYS Desktop

O ERP permanece disponível na web. O Desktop abre o mesmo Zantra em HTTPS e adiciona impressão nativa. A oferta de instalação PWA e o manifesto foram retirados; atalhos antigos já instalados podem ser desinstalados pelo navegador. O aviso de versão da web continua disponível: não há atualização forçada durante uma venda.

## Instalação e uso

1. No ERP Web, entre na sua conta e clique em **Baixar RPCC SYS Desktop**, junto ao seu perfil na barra lateral. O botão aparece após a publicação do instalador. O download e a consulta de disponibilidade exigem sessão ativa no backend.
2. Abra o instalador. Ele identifica o Windows e a arquitetura, instala apenas o pacote necessário e cria o atalho **RPCC SYS Desktop** na área de trabalho e em Iniciar. Não há seleção de versão nem pedido de elevação para a instalação por usuário.
3. Abra o Desktop, entre com a conta do ERP e confirme o seu local de trabalho. O modo **Nativo** vem ativo por padrão em novas instalações. O Desktop detecta as filas físicas com driver instalado no Windows e prioriza térmicas locais. Em **Administração → Impressora**, quem tem permissão de gerenciar pode ajustar a bobina, imprimir um teste ou escolher outra fila para este caixa.
4. O envio sai após salvar a venda, e **Vendas recentes → Reimprimir** usa a mesma política de seleção. Impressoras virtuais não entram na lista. Se houver várias candidatas igualmente adequadas, a padrão do Windows só desempata se estiver entre elas; sem um destino claro, a venda fica salva e o sistema avisa. Se houver escolha manual, não é usada outra fila sem autorização. O modo Nativo não usa a fila do Agent.

| Windows | Pacote escolhido pelo instalador |
| --- | --- |
| 7 SP1, 32 ou 64 bits | Electron 22.3.27, x86 ou x64 |
| 10/11 x64 ou ARM64 | Electron 45.6.2, de acordo com o processador |
| 7 sem SP1, 8/8.1 e Windows moderno de 32 bits | Instalação bloqueada com uma mensagem |

Windows 7 e Electron 22 estão fora de suporte. Use caixas dedicados, com acesso restrito e drivers com suporte ao equipamento. O instalador não atualiza certificados do sistema nem instala drivers de impressora. A disponibilidade e o corte do papel variam conforme fila, driver e modelo. O retorno de envio não confirma impressão física.

## Build e publicação

No repositório do frontend, em Windows com NSIS 3 e Windows SDK (SignTool):

```powershell
# Validação local não assinada
powershell.exe -File .\desktop\build.ps1 -MakeNsis 'C:\Program Files (x86)\NSIS\makensis.exe' -LocalTest

# Artefato compactado para assinar em outra máquina ou serviço
powershell.exe -File .\desktop\build.ps1 -MakeNsis 'C:\Program Files (x86)\NSIS\makensis.exe' -PrepareForSigning

# Artefato de distribuição; execute com o SignTool acessível e o certificado autorizado.
powershell.exe -File .\desktop\build.ps1 -MakeNsis 'C:\Program Files (x86)\NSIS\makensis.exe' -CertificateThumbprint '<impressao-digital>'
```

O build verifica o SHA-256 dos pacotes do Electron e gera um instalador único em `desktop/out`. O build de validação tem sufixo `-LOCAL` e não deve ser publicado. O certificado e a chave de assinatura não ficam no repositório.

Para assinatura externa, use o arquivo `-PENDENTE-ASSINATURA.exe`. Peça uma assinatura Authenticode SHA-256 com carimbo de tempo RFC 3161 usando a identidade do editor autorizada. No arquivo devolvido, execute `signtool verify /pa /tw /v <arquivo-assinado>`, confira a identidade do editor esperada e gere um novo SHA-256 para verificar a integridade na transferência. Só depois da validação, inclusive em um Windows 7 SP1 atualizado, renomeie para `RPCC-SYS-Desktop-Setup.exe` e publique.

Publique o backend antes do frontend. Reserve um diretório fora das raízes públicas, por exemplo `/opt/zantra/desktop-release`, com permissão de leitura pelo container. Coloque nele o instalador assinado com o nome `RPCC-SYS-Desktop-Setup.exe`. No Compose, acrescente `-f docker-compose.desktop.yml` à lista de arquivos **já utilizada** para a stack, sem retirar os overrides existentes. O override monta o diretório somente para leitura e configura `ZANTRA_DESKTOP_RELEASE_DIR`. Faça o deploy usar a mesma lista de arquivos para preservar a montagem nos próximos rebuilds. O diretório no host pode ser configurado com `ZANTRA_DESKTOP_HOST_DIR`. Sem Docker, use a variável `ZANTRA_DESKTOP_RELEASE_DIR` apontando para um diretório absoluto fora da raiz pública.

Se o download do Desktop já estiver ativo e a sessão por local ainda não tiver sido publicada, publique o frontend atualizado antes do backend que exige essa confirmação. O frontend mantém o login compatível até o novo backend entrar no ar. A atualização do backend aplica a migration de local por sessão. Peça que os caixas recarreguem a página e confirmem o local após o deploy.

A rota autenticada envia o arquivo como anexo, sem cache. Não exponha o diretório por alias estático no Nginx. A troca apenas do instalador não exige migração de banco.

## Atualizações

- **ERP Web:** novos builds chegam ao Desktop pelo mesmo domínio, ao recarregar ou reabrir. Preserve o alvo de compatibilidade com o Chromium 108 e valide o frontend nos dois motores antes de publicar.
- **Desktop/integração nativa:** a partir do instalador 1.2.0, a atualização é automática. Quem estiver no piloto anterior instala a 1.2.0 manualmente uma última vez, sobre a instalação existente. Abra pelo atalho atualizado. Se um atalho antigo estiver fixado na barra de tarefas e continuar abrindo a versão antiga, retire-o e fixe o novo.
- O Desktop verifica o feed protegido com a sessão do ERP e baixa só o pacote da sua arquitetura. A verificação é refeita a cada cinco minutos enquanto o app estiver aberto. A instalação começa quando o operador fecha o Desktop depois de o download terminar; uma venda sendo gravada ou uma impressão nativa em processamento continua antes do fechamento. Reabra pelo mesmo atalho. Se a instalação falhar, o atalho continua apontando para a versão anterior.
- A atualização não instala um serviço, não eleva privilégios, não modifica o driver e preserva a configuração de impressora. O Windows ainda pode bloquear executáveis não assinados de acordo com suas políticas. A assinatura do manifesto não substitui Authenticode.

### Preparar e publicar os pacotes

Na estação de release, sob a conta Windows responsável, inicialize a chave **uma única vez**:

```powershell
powershell.exe -File .\desktop\init-update-key.ps1
```

A chave pública entra no aplicativo. A privada fica em `%LOCALAPPDATA%\RPCCReleaseSigning`, protegida pelo Windows para a conta que a gerou. Planeje a recuperação da chave em custódia antes de distribuir. Perder acesso à chave exige reinstalar manualmente um instalador que tenha outra chave pública. Nunca coloque a chave privada no Git, na EC2 ou nos arquivos de release.

Incremente `desktop/app/package.json` a cada release. Gere o instalador e os quatro pacotes de atualização na mesma estação:

```powershell
powershell.exe -File .\desktop\build.ps1 -MakeNsis 'C:\Program Files (x86)\NSIS\makensis.exe' -CertificateThumbprint '<impressao-digital>' -IncludeUpdatePackages
```

Para preparar um piloto sem Authenticode, substitua `-CertificateThumbprint ...` por `-PrepareForSigning`. Nesse caso, o manifesto ainda é assinado e autentica o tamanho e o SHA-256 de cada pacote. Não modifique os pacotes depois de gerar o manifesto, inclusive com assinatura externa; gere outro manifesto a partir dos artefatos finais, ou assine durante o build.

No diretório montado na EC2, coloque os quatro arquivos de `desktop/out/release-<versão>/updates/` em `updates/`. Só quando todos os pacotes estiverem completos e conferidos, publique `update-manifest.json` por renomeação no mesmo filesystem. Não sobrescreva um pacote com o mesmo nome de versão. O download manual segue no nome `RPCC-SYS-Desktop-Setup.exe`. Os endpoints autenticados são `GET /api/desktop/update/manifest` e `GET /api/desktop/update/packages/:name`; as respostas não são armazenadas em cache.

## Validação antes de distribuir

- Abrir o ERP, autenticar e navegar no Windows 7 SP1 e no Windows moderno; confirmar a detecção da arquitetura e os atalhos.
- Testar a detecção sem seleção manual, inclusive com outra impressora como padrão do Windows. Conferir impressão de teste, escolha manual, retorno ao modo automático, venda, reimpressão, largura, corte, falta de papel e desconexão. Não cadastrar uma venda real só para testar a reimpressão.
- Validar que o Agent continua funcionando quando selecionado e que a página de login não oferece instalação PWA.
- Conferir que uma sessão encerrada não consegue baixar o instalador. Validar a assinatura na máquina de destino, especialmente nos caixas Windows 7.
- Instalar a primeira versão com o atualizador, autenticar, publicar uma versão superior e confirmar: baixar o destino correto; não atualizar com a venda em processamento; só ativar ao fechar; abrir a nova versão pelo atalho; preservar a impressão. Repetir com rede interrompida e pacote adulterado. Homologar em Windows 7 SP1 (x86/x64) e no Windows moderno antes de liberar a atualização para todos.
