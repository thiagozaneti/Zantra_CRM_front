const methods = { PIX: 'PIX', DINHEIRO: 'Dinheiro', CARTAO_DEBITO: 'Cartão de débito', CARTAO_CREDITO: 'Cartão de crédito', COMANDA: 'Comanda RFID', OUTRO: 'Outro' };
const money = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function receiptHtml({ sale, reprint = false, paper, printer }) {
  const width = paper === 58 ? 54 : 76;
  const line = (label, value) => `<p class="line"><span>${escape(label)}</span><b>${escape(value)}</b></p>`;
  let content = `<h2>Teste de impressão</h2><p>${escape(printer)}</p><p>Bobina: ${paper} mm</p>`;
  if (sale) {
    const items = sale.items.map((item) => {
      const product = item.product;
      const description = [product.sku || product.barcode, product.name].filter(Boolean).join(' - ');
      const quantity = Number(item.quantity).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
      return `<div class="item"><strong>${escape(description)}</strong>${line(`${quantity} ${product.unit} × ${money(item.unitPrice)}`, money(item.total))}</div>`;
    }).join('');
    const date = new Date(sale.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const payment = Object.hasOwn(methods, sale.paymentMethod) ? methods[sale.paymentMethod] : sale.paymentMethod;
    content = `<h2>Comprovante de venda nº ${escape(sale.number)}</h2>
      ${reprint ? '<p><strong>REIMPRESSÃO</strong></p>' : ''}
      ${sale.status === 'ESTORNADA' ? '<p><strong>VENDA ESTORNADA</strong></p>' : ''}
      <p>${escape(date)}</p><p>Local: ${escape(sale.location.name)}</p>
      <p>Operador: ${escape(sale.registeredBy.name)}</p>
      ${sale.customerName ? `<p>Cliente: ${escape(sale.customerName)}</p>` : ''}
      <section>${items}</section>
      <section class="totals">${line('Subtotal', money(sale.subtotal))}${line('Desconto', money(sale.discount))}
      ${line('Total', money(sale.totalAmount))}<p>Pagamento: ${escape(payment)}</p></section>
      <footer>Não é documento fiscal.</footer>`;
  }
  return thermalHtml(width, content);
}

function thermalHtml(width, content) {
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
    <title>Comprovante RPCC SYS</title><style>
    @page{margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;color:#000;background:#fff}
    main{width:100%;max-width:${width}mm;padding:2mm;margin:auto;font:10pt/1.25 Arial,sans-serif;overflow-wrap:break-word}
    h1,h2,p{margin:0 0 1mm}h1{font-size:12pt;text-align:center}h2{font-size:10pt;text-align:center}
    section{margin:2mm 0;border-top:1px dashed #000;padding-top:1mm}.line{display:flex;justify-content:space-between;gap:2mm}
    .item,.totals,footer{break-inside:avoid}.item{padding:1mm 0}footer{text-align:center}b{white-space:nowrap}
    </style><body><main><h1>Rio das Pedras Country Club</h1>${content}</main></body></html>`;
}

function productionHtml(ticket, reprint) {
  const width = ticket.paper === 58 ? 54 : 76;
  const title = ticket.number ? `PEDIDO Nº ${String(ticket.number).padStart(4, '0')}` : 'TESTE DE PRODUÇÃO';
  const date = new Date(ticket.date).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const items = (ticket.items || []).map((item) => {
    const quantity = Number(item.quantity).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
    return `<div class="item"><strong>${escape(quantity)} ${escape(item.unit)} — ${escape(item.name)}</strong>
      ${item.note ? `<p>Obs.: ${escape(item.note)}</p>` : ''}</div>`;
  }).join('');
  return thermalHtml(width, `<h1>${escape(title)}</h1>${reprint ? '<h2>REIMPRESSÃO</h2>' : ''}
    <p>${escape(ticket.location)} · ${escape(ticket.printer)}</p><p>${escape(date)}</p>
    ${ticket.saleNumber ? `<p>Venda #${escape(ticket.saleNumber)} · ${escape(ticket.operator)}</p>` : ''}
    <section>${items}</section><footer>Via de produção · Não é documento fiscal</footer>`);
}

module.exports = { receiptHtml, productionHtml };
