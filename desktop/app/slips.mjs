const club = 'RIO DAS PEDRAS COUNTRY CLUB';
const methods = {
  PIX: 'PIX', DINHEIRO: 'Dinheiro', CARTAO_DEBITO: 'Cartão de débito', CARTAO_CREDITO: 'Cartão de crédito',
  COMANDA: 'Comanda RFID', OUTRO: 'Outro', CHEQUE: 'Cheque',
};
const money = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const quantity = (value) => Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const date = (value) => new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const title = (text) => ({ text, style: 'title' });
const center = (text) => ({ text, style: 'center' });
const divider = { text: '', style: 'divider' };
const line = (text, value) => ({ text, value });
const finish = [center('Não é documento fiscal.'), center('zantra')];

export function saleSlips(sale, reprint = false) {
  const common = [
    title(club), title(`VENDA: ${sale.number}`),
    ...(reprint ? [center('REIMPRESSÃO')] : []),
    ...(sale.status === 'ESTORNADA' ? [center('VENDA ESTORNADA')] : []),
  ];
  const detailed = [
    ...common, center('1ª VIA · COMPROVANTE DE VENDA'),
    line('Data', date(sale.createdAt)),
    ...(sale.receiptCard ? [line('Comanda', sale.receiptCard)] : []),
    line('Responsável', sale.registeredBy.name),
    ...(sale.commandBalanceBefore != null ? [line('Saldo anterior', money(sale.commandBalanceBefore))] : []),
    divider, { text: 'Produtos', value: 'Qtde. / Total', style: 'strong' },
    ...sale.items.map((item) => line(`• ${item.product.name}`, `${quantity(item.quantity)} / ${money(item.total)}`)),
    divider, { ...line('Total dos produtos', money(sale.subtotal)), style: 'strong' },
    ...(Number(sale.discount) > 0 ? [line('Desconto', money(sale.discount)), line('Total da venda', money(sale.totalAmount))] : []),
    ...(sale.commandBalanceAfter != null ? [{ ...line('Valor disponível', money(sale.commandBalanceAfter)), style: 'strong' }] : []),
    line('F. Pgto.', sale.paymentLabel || methods[sale.paymentMethod] || sale.paymentMethod),
    line('Ponto de venda', sale.location.name),
    ...finish,
  ];
  const compact = [
    center(date(sale.createdAt)), ...common, title(sale.location.name), center('2ª VIA · PRODUTOS'), divider,
    ...sale.items.flatMap((item) => [
      title(item.product.name),
      center(`${quantity(item.quantity)} × ${money(item.unitPrice)} · ${money(item.total)}`),
    ]),
    divider, title(money(sale.totalAmount)), ...finish,
  ];
  return [detailed, compact];
}

export function rechargeSlip(recharge, reprint = false) {
  return [
    title(club), title('INSERÇÃO DE CRÉDITO'), center(date(recharge.createdAt)),
    ...(reprint ? [center('REIMPRESSÃO')] : []), divider,
    { ...line('Comanda', recharge.cardCode), style: 'strong' },
    line('Saldo anterior', money(recharge.previousBalance)), line('Valor', money(recharge.amount)),
    line('F. Pgto.', recharge.paymentLabel),
    { ...line('Saldo disponível', money(recharge.balance)), style: 'strong' },
    line('Usuário', recharge.operator), divider, title('ANTES DE IR EMBORA, RESGATE SUA COMANDA'),
    center('Guarde este comprovante. Em caso de perda, procure o atendimento para bloquear o cartão.'),
    center(`Recarga: ${recharge.id}`), ...finish,
  ];
}

export function productionSlip(ticket, reprint = false) {
  return [
    title(club), title(ticket.saleNumber ? `VENDA: ${ticket.saleNumber}` : 'TESTE DE PRODUÇÃO'),
    ...(reprint ? [center('REIMPRESSÃO')] : []),
    divider, line('Data', date(ticket.date)),
    ...(ticket.card ? [line('Comanda', ticket.card)] : []),
    ...(ticket.operator ? [line('Responsável', ticket.operator)] : []),
    ...(ticket.printer ? [line('Destino', ticket.printer)] : []),
    ...(ticket.number ? [{ text: `PEDIDO Nº ${String(ticket.number).padStart(4, '0')}`, style: 'order' }] : []),
    { text: 'Produtos', style: 'strong' }, divider,
    ...(ticket.items || []).flatMap((item) => [
      { text: `${quantity(item.quantity)} × ${item.name}`, style: 'strong' },
      ...(item.note ? [{ text: `Obs.: ${item.note}` }] : []),
    ]),
    divider, line('Ponto de venda', ticket.location), center('VIA DE PRODUÇÃO'), ...finish,
  ];
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function slipHtml(slips, paper = 80, heading = 'Comprovante térmico') {
  const width = paper === 58 ? 54 : 76;
  const bodies = slips.map((slip) => '<main>' + slip.map(({ text, value, style }) => {
    if (style === 'divider') return '<hr>';
    if (value !== undefined) return `<p class="line ${style === 'strong' ? 'strong' : ''}"><span>${escape(text)}</span><span>${escape(value)}</span></p>`;
    return `<p class="${style || ''}">${escape(text)}</p>`;
  }).join('') + '</main>').join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
    <title>${escape(heading)}</title><style>
    @page { margin: 0; } * { box-sizing: border-box; }
    html,body{margin:0;padding:0;color:#000;background:#fff}
    main{width:100%;max-width:${width}mm;padding:2mm;margin:auto;font:9pt/1.26 Arial,sans-serif;overflow-wrap:anywhere}
    main + main { break-before: page; page-break-before: always; }
    p{margin:0 0 1.2mm;break-inside:avoid;page-break-inside:avoid}
    .center,.title,.order{text-align:center}.title{font-size:11pt;font-weight:bold}
    .order{font-size:15pt;border:1px solid;padding:1.5mm;margin:2mm auto;font-weight:bold}
    .line{display:flex;justify-content:space-between;gap:2mm}.line span:last-child{text-align:right;max-width:60%}
    .strong{font-weight:bold}hr{border:0;border-top:1px dashed;margin:1.4mm 0}
    </style></head><body>${bodies}</body></html>`;
}
