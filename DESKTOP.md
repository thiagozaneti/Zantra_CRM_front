# RPCC SYS Desktop

O ERP permanece disponível na web. O Desktop abre o mesmo Zantra em HTTPS e adiciona impressão nativa. A oferta de instalação PWA e o manifesto foram retirados; atalhos antigos já instalados podem ser desinstalados pelo navegador. O aviso de versão da web continua disponível: não há atualização forçada durante uma venda.

## Instalação e uso

1. No ERP Web, entre na sua conta e clique em **Baixar RPCC SYS Desktop**, junto ao seu perfil na barra lateral. O botão aparece após a publicação do instalador. O download e a consulta de disponibilidade exigem sessão ativa no backend.
2. Abra o instalador. Ele identifica o Windows e a arquitetura, instala apenas o pacote necessário e cria o atalho **RPCC SYS Desktop** na área de trabalho e em Iniciar. Não há seleção de versão nem pedido de elevação para a instalação por usuário.
3. Abra o Desktop e entre com a conta do ERP. Em **Administração → Impressora**, selecione **Nativo**, escolha a térmica instalada e a bobina, salve e imprima um teste. Só quem tem permissão de gerenciar impressoras pode selecionar ou testar. Em máquinas modernas, ajuste também o formulário de papel do driver para a bobina utilizada.
4. O comprovante sai após salvar a venda, e **Vendas recentes → Reimprimir** usa a mesma impressora. Se ela não estiver disponível, a venda fica salva. Não há troca automática para a padrão do Windows. O modo Nativo não usa a fila do Agent.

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

# Artefato de distribuição; execute com o SignTool acessível e o certificado autorizado.
powershell.exe -File .\desktop\build.ps1 -MakeNsis 'C:\Program Files (x86)\NSIS\makensis.exe' -CertificateThumbprint '<impressao-digital>'
```

O build verifica o SHA-256 dos pacotes do Electron e gera um instalador único em `desktop/out`. O build de validação tem sufixo `-LOCAL` e não deve ser publicado. O certificado e a chave de assinatura não ficam no repositório.

Publique o backend antes do frontend. Reserve um diretório fora das raízes públicas, por exemplo `/opt/zantra/desktop-release`, com permissão de leitura pelo container. Coloque nele o instalador assinado com o nome `RPCC-SYS-Desktop-Setup.exe`. No Compose, acrescente `-f docker-compose.desktop.yml` à lista de arquivos **já utilizada** para a stack, sem retirar os overrides existentes. O override monta o diretório somente para leitura e configura `ZANTRA_DESKTOP_RELEASE_DIR`. Faça o deploy usar a mesma lista de arquivos para preservar a montagem nos próximos rebuilds. O diretório no host pode ser configurado com `ZANTRA_DESKTOP_HOST_DIR`. Sem Docker, use a variável `ZANTRA_DESKTOP_RELEASE_DIR` apontando para um diretório absoluto fora da raiz pública.

A rota autenticada envia o arquivo como anexo, sem cache. Não exponha o diretório por alias estático no Nginx. Não é necessário migrar o banco.

## Atualizações

- **ERP Web:** novos builds chegam ao Desktop pelo mesmo domínio, ao recarregar ou reabrir. Preserve o alvo de compatibilidade com o Chromium 108 e valide o frontend nos dois motores antes de publicar.
- **Desktop/integração nativa:** incremente `desktop/app/package.json`, gere e publique um novo instalador assinado. Rode o mesmo instalador para atualizar; ele escolhe novamente o pacote correto e preserva a configuração local. Nesta entrega, a distribuição é autenticada, mas a instalação da nova versão do executável ainda é manual.

## Validação antes de distribuir

- Abrir o ERP, autenticar e navegar no Windows 7 SP1 e no Windows moderno; confirmar a detecção da arquitetura e os atalhos.
- Testar a térmica com outra impressora como padrão do Windows. Conferir venda, reimpressão, largura, corte, falta de papel e desconexão. Não cadastrar uma venda real só para testar a reimpressão.
- Validar que o Agent continua funcionando quando selecionado e que a página de login não oferece instalação PWA.
- Conferir que uma sessão encerrada não consegue baixar o instalador. Validar a assinatura na máquina de destino, especialmente nos caixas Windows 7.
