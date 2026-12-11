# Malha de impressoras de produção

Abra **Administração → Malha de impressoras**. A malha é independente do comprovante não fiscal do caixa e de suas opções de Agent, navegador ou impressão nativa. Nenhuma malha nasce ativa.

## Configurar um local

1. Cadastre ou escolha o local de venda existente. Na aba **Locais**, gere um código para cada computador que poderá enviar vias. No RPCC SYS Desktop 1.3 ou posterior, entre com uma conta autorizada e escolha no login o mesmo local da estação. Digite o código em **Autorizar neste Desktop**. O código é de uso único e vale 10 minutos. O vínculo fica no perfil do Windows desse computador e pode ser revogado na malha.
2. Instale no Windows as filas de rede (TCP/IP ou compartilhadas) e as impressoras USB com seus drivers. Em **Impressoras**, use **Nova impressora** e selecione uma fila em **Impressoras reconhecidas pelo Windows → Impressoras de rede**. A seleção preenche o nome técnico automaticamente. Ajuste o nome visível e a bobina. Para uma impressora USB, indique o computador autorizado ao qual ela está ligada. Faça um teste no Desktop.
3. Em **Tipos de pedido**, crie os tipos, como Pastéis e Bebidas. Em **Produtos**, marque os itens e atribua um tipo, ou use o campo opcional no cadastro de cada produto.
4. Na aba **Malha**, adicione blocos de tipo e de impressora. Use **Conectar no diagrama** ou **Vincular impressora**. Arraste os blocos para organizar. Marque **Ativar** e salve. Remover um bloco não exclui seu cadastro. Para retirar um destino de uso, inative-o na aba Impressoras.

O Desktop lista apenas filas já reconhecidas pelo Windows. Não há varredura de rede, instalação automática de driver ou envio direto à porta 9100. Se duas estações devem alcançar a mesma impressora de rede, instale a mesma fila com nome técnico consistente em ambas. Um destino USB depende da estação cadastrada e não cai na impressora padrão.

## Operar e acompanhar

- Vendas feitas no Desktop autorizado com malha ativa geram vias de produção; vendas no navegador e no app mobile não geram vias adicionais. Sincronize o local de trabalho da sessão com o local da venda.
- O pedido é por venda e usa um número por local/turno (meia-noite e meio-dia, horário de São Paulo). A mesma impressora recebe uma única via por pedido. Produtos sem tipo não geram vias; os que têm tipo sem rota aparecem em **Histórico**.
- **Enviada ao Windows** não confirma que saiu papel. Se a estação perder a comunicação após iniciar o envio, a via fica **Envio sem confirmação**. Confirme com o setor antes de reimprimir. A reimpressão exige permissão, mantém o número e é identificada na via.
- O estorno cancela vias ainda não enviadas. Se uma via já tiver entrado em envio, o operador recebe um aviso para comunicar o setor. Não é emitida via de cancelamento.
- As vias aceitam observação por item; não há modificadores, preço ou cobrança de adicionais nesta entrega.

## Publicação e teste no clube

1. Publique o backend com a migração e depois o frontend.
2. Distribua o Desktop 1.3.0 usando os pacotes e o manifesto assinados com a mesma chave da versão publicada. Consulte [DESKTOP.md](DESKTOP.md). A atualização nativa não vem do CI/CD web.
3. Em um local piloto, faça uma impressão de teste em cada fila, em Windows 7 SP1 e Windows moderno. Valide bobinas de 58/80 mm, uma venda mista, dois caixas concorrendo pela mesma fila, falta de papel, impressora desligada, reimpressão e estorno. Veja também se um Desktop de outro local não recebe as vias.
