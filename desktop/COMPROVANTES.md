# Formas de pagamento e comprovantes do RPCC SYS

- Em **Administração → Formas de pagamento**, confira as formas iniciais e marque onde cada opção fica disponível: venda, recarga ou devolução. Uma forma padrão ou já utilizada deve ser inativada; os registros anteriores preservam o nome usado no lançamento. As permissões de consulta e gestão podem ser concedidas separadamente.
- Em **Comandas → Cartões**, o comprovante aparece após gravar uma recarga. Use **Imprimir** ou **Baixar PDF**. Para recuperar um comprovante, abra o cartão e escolha **Outras movimentações recentes → Ver comprovante**. O documento não é fiscal, não lança caução e mostra apenas parte do número do cartão.
- Em **Frente de Vendas → Vendas recentes**, o PDF contém as duas vias, cada uma em uma página. A primeira detalha o pagamento e o saldo da comanda no momento da venda, quando existir; a segunda destaca os produtos. No modo nativo, são dois trabalhos no Windows. No navegador, são páginas separadas; o corte da bobina depende do driver.
- Em **Malha de impressoras → Histórico**, use **Baixar via em PDF** para conferir um pedido. A via de produção usa o número do pedido, mostra apenas os itens roteados para aquele destino e não imprime valores.

## Publicação

Publique o backend com a migração `20261217100000_payment_types` antes do frontend. A versão desktop **1.4.0** precisa ser empacotada e publicada pelo processo habitual para usar os novos modelos na impressão nativa. Faça uma venda e uma recarga de conferência em uma bobina real.

O Zantra Agent legado continua recebendo o formato de fila v1 e imprimindo a via antiga. No modo Agent, use **Imprimir as duas vias pelo navegador** em Vendas recentes para obter os novos modelos sem modificar o Agent. A opção **Imprimir** da recarga nesse modo usa o navegador. Para impressões automáticas no novo formato, configure o modo nativo (Desktop 1.4.0) ou navegador, conforme a estação.
