import Notice from '../components/Notice';
import { displayPeriod, emptyResults, ResultsSummary } from '../components/DataControls';
import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import FatCowIcon from '../components/FatCowIcon';
import * as XLSX from 'xlsx';
import { hasActionPermission } from '../components/Layout';
import PdfButton from '../components/PdfButton';
import { type ClubReport, pdfMoney, pdfQuantity } from '../lib/clubReportPdf';
import { centsCurrency, toCents } from './treasury/pdfMoney';
import { useAuth } from '../context/AuthContext';
import { preferredWorkLocation } from '../lib/workLocation';
import { usePaymentOptions, type PaymentUse } from '../lib/paymentTypes';

const reportTypes = [
  { id: 'entries', label: 'Entradas' },
  { id: 'transfers', label: 'Transferências' },
  { id: 'stock', label: 'Estoque Atual' },
  { id: 'product-history', label: 'Histórico de Produto' },
  { id: 'employee-movements', label: 'Movimentações por Funcionário' },
  { id: 'adjustments', label: 'Divergências e Ajustes' },
  { id: 'consumption', label: 'Consumo Interno' },
  { id: 'sales', label: 'Vendas' },
  { id: 'command-recharges', label: 'Recargas de comandas' },
  { id: 'card-refunds', label: 'Estornos de saldo' },
  { id: 'inventories', label: 'Inventários físicos' },
];

const rechargePaymentMethods: Record<string, string> = { PIX: 'PIX', DINHEIRO: 'Dinheiro', CARTAO_DEBITO: 'Cartão de débito', CARTAO_CREDITO: 'Cartão de crédito', CHEQUE: 'Cheque' };
const numericColumnsByReport: Record<string, number[]> = {
  entries: [2], transfers: [2], stock: [5, 6], consumption: [4], sales: [5, 6, 7],
  'product-history': [4, 5, 6], 'employee-movements': [4, 5, 6], adjustments: [4, 5, 6],
  'command-recharges': [4, 5, 6], 'card-refunds': [4, 5, 6], inventories: [4, 5, 6, 7],
};
const productLabelReports = ['entries', 'transfers', 'product-history', 'stock', 'adjustments', 'consumption', 'sales'];
const locationReports = ['entries', 'stock', 'adjustments', 'consumption', 'sales', 'inventories'];
const operatorReports = ['employee-movements', 'adjustments', 'sales', 'command-recharges', 'card-refunds'];
const paymentReports: Record<string, PaymentUse> = { sales: 'sale', 'command-recharges': 'recharge', 'card-refunds': 'refund' };
const salePayments: Record<string, string> = { ...rechargePaymentMethods, COMANDA: 'Comanda RFID', OUTRO: 'Outro' };
const transferStatuses: Record<string, string> = { PENDENTE_APROVACAO: 'Aguardando aprovação', PENDENTE_CONFIRMACAO: 'Aguardando confirmação',
  CONCLUIDA: 'Concluída', ESTORNADA: 'Estornada', REJEITADA: 'Rejeitada' };

export default function Reports() {
  const { user } = useAuth();
  const canExport = hasActionPermission('reports:export');
  const [selectedReport, setSelectedReport] = useState('entries');
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState<string[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [productId, setProductId] = useState('');
  const [locationId, setLocationId] = useState(() => preferredWorkLocation(user?.workLocation));
  const [userId, setUserId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const allowsPeriod = selectedReport !== 'stock';
  const allowsProduct = productLabelReports.includes(selectedReport);
  const allowsLocation = locationReports.includes(selectedReport);
  const allowsOperator = operatorReports.includes(selectedReport);
  const allowsPayment = !!paymentReports[selectedReport];
  const paymentOptions = usePaymentOptions(paymentReports[selectedReport] || 'sale', true, allowsPayment);

  useEffect(() => { loadRefs(); }, []);

  const loadRefs = async () => {
    try {
      const [prods, locs, usrs] = await Promise.all([
        api.getReferenceProducts(),
        api.getReferenceLocations(),
        api.getReferenceUsers(),
      ]);
      setProducts(Array.isArray(prods) ? prods : (prods?.data || []));
      setLocations(Array.isArray(locs) ? locs : (locs?.data || []));
      setUsers(Array.isArray(usrs) ? usrs : (usrs?.data || []));
    } catch (err) { console.error(err); }
  };

  const loadReport = async () => {
    try {
      setLoading(true);
      setReportError('');
      const params = new URLSearchParams();
      if (allowsPeriod && startDate) params.set('startDate', startDate);
      if (allowsPeriod && endDate) params.set('endDate', endDate);
      if (allowsProduct && productId) params.set('productId', productId);
      if (allowsLocation && locationId) params.set('locationId', locationId);
      if (allowsOperator && userId) params.set('userId', userId);
      if (allowsPayment && paymentMethod) params.set('paymentMethod', paymentMethod);
      if (selectedReport === 'employee-movements') params.set('userId', userId);

      const result = await api.getReport(selectedReport, params.toString());
      setData(Array.isArray(result) ? result : []);
      setAppliedFilters([
        allowsPeriod && displayPeriod(startDate, endDate),
        params.has('productId') && `Produto: ${products.find((item) => item.id === productId)?.name || 'selecionado'}`,
        params.has('locationId') && `Local: ${locations.find((item) => item.id === locationId)?.name || 'selecionado'}`,
        userId && params.has('userId') && `Responsável: ${users.find((item) => item.id === userId)?.name || 'selecionado'}`,
        params.has('paymentMethod') && `Pagamento: ${paymentOptions.options.find(({ code }) => code === paymentMethod)?.name || paymentMethod}`,
      ].filter((filter): filter is string => typeof filter === 'string' && filter.length > 0));
      setHasLoaded(true);
    } catch (err: any) { console.error(err); setData([]); setReportError('Não foi possível carregar o relatório. Confira os filtros e tente novamente.'); }
    finally { setLoading(false); }
  };

  const getHeaders = (): string[] => {
    switch (selectedReport) {
      case 'entries': return ['Data', 'Produto', 'Qtd', 'Unidade', 'Local', 'Fornecedor', 'NF', 'Responsável'];
      case 'transfers': return ['Data', 'Produto', 'Qtd', 'Origem', 'Destino', 'Retirado por', 'Recebido por'];
      case 'consumption': return ['Data', 'Local', 'Tipo', 'Produto', 'Qtd', 'Unidade', 'Responsável', 'Motivo', 'Situação'];
      case 'sales': return ['Número', 'Data', 'Bar', 'Operador', 'Pagamento', 'Subtotal', 'Desconto', 'Total', 'Situação'];
      case 'command-recharges': return ['Data', 'Comanda', 'Responsável', 'Pagamento', 'Valor carregado', 'Saldo anterior', 'Saldo após', 'Motivo'];
      case 'card-refunds': return ['Data', 'Cartão', 'Operador', 'Forma de devolução', 'Valor devolvido', 'Saldo anterior', 'Saldo após', 'Motivo'];
      case 'stock': return ['Produto', 'SKU', 'Categoria', 'Local', 'Tipo', 'Qtd', 'Mín', 'Unidade'];
      case 'inventories': return ['Inventário', 'Data', 'Local', 'Produto', 'Esperado', 'Contado', 'Diferença', 'Impacto estimado', 'Situação'];
      case 'product-history':
      case 'employee-movements':
      case 'adjustments': return ['Data', 'Usuário', 'Operação', 'Produto', 'Qtd Anterior', 'Movimentado', 'Resultado', 'Notas'];
      default: return [];
    }
  };

  const getRows = (): any[][] => {
    return data.map((item: any) => {
      switch (selectedReport) {
        case 'entries':
          return [
            new Date(item.createdAt).toLocaleDateString('pt-BR'),
            productLabel(item.product, ''),
            item.quantity,
            item.unit,
            item.location?.name || '',
            item.supplier || '',
            item.invoiceNumber || '',
            item.receivedBy?.name || '',
          ];
        case 'transfers':
          return [
            new Date(item.createdAt).toLocaleDateString('pt-BR'),
            productLabel(item.product, ''),
            item.quantity,
            item.origin?.name || '',
            item.destination?.name || '',
            item.withdrawnBy?.name || '',
            item.receivedBy?.name || '',
          ];
        case 'consumption': {
          const labels: Record<string, string> = { NORMAL: 'Uso normal', PRODUCAO: 'Produção', PERDA: 'Perda', AVARIA: 'Avaria', CORTESIA: 'Cortesia', OUTRO: 'Outros' };
          return [new Date(item.createdAt).toLocaleDateString('pt-BR'), item.location?.name || '', labels[item.type] || item.type, productLabel(item.product, ''), item.quantity, item.product?.unit || '', item.registeredBy?.name || '', item.reason || '', item.reversedAt ? 'Estornado' : 'Efetivado'];
        }
        case 'sales':
          return [`#${item.number}`, new Date(item.createdAt).toLocaleString('pt-BR'), item.location?.name || '', item.registeredBy?.name || '', item.paymentLabel || salePayments[item.paymentMethod] || item.paymentMethod, Number(item.subtotal).toFixed(2), Number(item.discount).toFixed(2), Number(item.totalAmount).toFixed(2), item.status === 'CONCLUIDA' ? 'Concluída' : 'Estornada'];
        case 'command-recharges':
          return [new Date(item.createdAt).toLocaleString('pt-BR'), item.command?.cardCode || '', item.user?.name || '', item.paymentLabel || rechargePaymentMethods[item.paymentMethod] || item.paymentMethod || 'Não informado', Number(item.movedValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), Number(item.previousValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), Number(item.newValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), item.reason || ''];
        case 'card-refunds':
          return [new Date(item.createdAt).toLocaleString('pt-BR'), item.command?.cardCode || '', item.user?.name || '', item.paymentLabel || rechargePaymentMethods[item.paymentMethod] || item.paymentMethod || 'Não informado', Math.abs(Number(item.movedValue)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), Number(item.previousValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), Number(item.newValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), item.reason || ''];
        case 'stock':
          return [
            productLabel(item.product, ''),
            item.product?.sku || '',
            item.product?.category || '',
            item.location?.name || '',
            item.location?.type === 'CAMARA_FRIA' ? 'Câmara Fria' : item.location?.type === 'NAO_ATRIBUIDO' ? 'Sem destino' : item.location?.type === 'BAR' ? 'Bar' : 'Outro local',
            item.quantity,
            item.product?.minStock || 0,
            item.product?.unit || '',
          ];
        case 'inventories': {
          const inventoryLabels: Record<string, string> = { EM_CONTAGEM: 'Em contagem', PENDENTE_APROVACAO: 'Aguardando aprovação', RECONTAGEM_NECESSARIA: 'Recontagem', APLICADO: 'Aplicado', REJEITADO: 'Rejeitado' };
          return [`#${item.inventoryNumber}`, new Date(item.createdAt).toLocaleDateString('pt-BR'), item.location?.name || '', productLabel(item.product, ''), item.expectedQuantity ?? '', item.countedQuantity ?? '', item.difference ?? '', Number(item.financialDifference || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), inventoryLabels[item.status] || item.status];
        }
        default:
          return [
            new Date(item.createdAt).toLocaleDateString('pt-BR'),
            item.user?.name || '',
            item.operationType || '',
            productLabel(item.product, ''),
            item.quantityBefore || 0,
            item.quantityMoved || 0,
            item.quantityAfter || 0,
            item.notes || '',
          ];
      }
    });
  };

  const exportPDF = (): ClubReport => {
    const numeric = numericColumnsByReport[selectedReport] ?? [];
    const details = [`Registros: ${data.length}`, ...appliedFilters];
    const rows = getRows().map((row) => row.map((value, index) => {
      if (selectedReport === 'sales' && index === 4) return salePayments[value] || value;
      if (selectedReport === 'sales' && numeric.includes(index)) return pdfMoney(value);
      if (numeric.includes(index) && typeof value === 'number') return pdfQuantity(value);
      return value;
    }));
    const total = (records: any[], key: string) => centsCurrency(records.reduce((sum, row) => sum + toCents(String(row[key]).replace(/^-/, '')), 0n));
    if (selectedReport === 'sales') {
      const completed = data.filter((row) => row.status === 'CONCLUIDA');
      details.push(`Vendas concluídas: ${completed.length} | Total das vendas concluídas: ${total(completed, 'totalAmount')}`);
      if (appliedFilters.some((filter) => filter.startsWith('Produto:'))) details.push('O filtro seleciona vendas que contêm o produto. O total corresponde às vendas inteiras.');
    }
    if (selectedReport === 'command-recharges') details.push(`Total carregado: ${total(data, 'movedValue')}`);
    if (selectedReport === 'card-refunds') details.push(`Total devolvido: ${total(data, 'movedValue')}`);
    return {
      title: `Relatório - ${reportTypes.find((item) => item.id === selectedReport)?.label}`,
      module: 'Relatórios', fileName: `${selectedReport}-${new Date().toISOString().slice(0, 10)}`,
      details: appliedFilters.length ? details : [...details, 'Sem filtros adicionais.'], landscape: true,
      sections: [{ headers: selectedReport === 'transfers' ? [...getHeaders(), 'Situação'] : getHeaders(),
        rows: selectedReport === 'transfers' ? rows.map((row, index) => [...row, transferStatuses[data[index].status] || data[index].status || '-']) : rows, numeric }],
    };
  };

  const exportExcel = () => {
    if (data.length === 0) return;

    const headers = getHeaders();
    const rows = getRows();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, reportTypes.find(r => r.id === selectedReport)?.label || 'Dados');
    XLSX.writeFile(wb, `${selectedReport}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const renderTable = () => {
    if (data.length === 0) {
      return (
        <div className="text-center py-12">
          <FatCowIcon name="page_white_text" size={48} className="mx-auto text-surface-300 mb-4" />
          <p className="text-surface-600">{hasLoaded ? emptyResults(appliedFilters.length > 0) : 'Escolha os filtros e selecione “Carregar relatório”.'}</p>
        </div>
      );
    }

    const headers = getHeaders();
    const rows = getRows();
    const numericColumns = numericColumnsByReport[selectedReport] ?? [];

    return (
      <div className="sticky-table-scroll" role="region" aria-label="Resultados do relatório" tabIndex={0}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-200 bg-surface-50">
              {headers.map((h, i) => (
                <th key={i} scope="col" className={numericColumns.includes(i) ? 'numeric px-4 py-3' : 'px-4 py-3 text-left'}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-surface-100 hover:bg-surface-50">
                {row.map((cell: any, j: number) => (
                  <td key={j} className={`px-4 py-3 text-surface-700 ${numericColumns.includes(j) ? 'numeric' : ''}`}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h1 className="text-xl lg:text-2xl font-bold text-surface-900">Relatórios</h1>
        <p className="text-surface-500 mt-1 text-sm">Gere relatórios e exporte dados</p>
      </div>

      {/* Report type selector */}
      <div className="flex flex-wrap gap-2">
        {reportTypes.map((r) => (
          <button
            key={r.id}
            onClick={() => { setSelectedReport(r.id); setPaymentMethod(''); setData([]); setReportError(''); setHasLoaded(false); }}
            disabled={loading}
            aria-pressed={selectedReport === r.id}
            className={`px-4 py-2 rounded-sm text-sm font-medium transition-colors ${
              selectedReport === r.id
                ? 'bg-brand-600 text-white'
                : 'bg-white text-surface-600 border border-surface-200 hover:bg-surface-50'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="card">
        <div className="card-body">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            {allowsPeriod && <div>
              <label htmlFor="report-start" className="block text-xs font-medium text-surface-500 mb-1.5">Data inicial</label>
              <input id="report-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full" />
            </div>}
            {allowsPeriod && <div>
              <label htmlFor="report-end" className="block text-xs font-medium text-surface-500 mb-1.5">Data final</label>
              <input id="report-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full" />
            </div>}
            {allowsProduct && (
              <div>
                <label htmlFor="report-product" className="block text-xs font-medium text-surface-500 mb-1.5">Produto</label>
                <select id="report-product" value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full">
                  <option value="">Todos</option>
                  {products.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            )}
            {allowsLocation && (
              <div>
                <label htmlFor="report-location" className="block text-xs font-medium text-surface-500 mb-1.5">Local</label>
                <select id="report-location" value={locationId} onChange={(e) => setLocationId(e.target.value)} className="w-full">
                  <option value="">Todos</option>
                  {locations.map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
            )}
            {allowsOperator && (
              <div>
                <label htmlFor="report-user" className="block text-xs font-medium text-surface-500 mb-1.5">Funcionário</label>
                <select id="report-user" value={userId} onChange={(e) => setUserId(e.target.value)} className="w-full">
                  <option value="">Todos</option>
                  {users.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            )}
            {allowsPayment && (
              <div>
                <label htmlFor="report-payment" className="block text-xs font-medium text-surface-500 mb-1.5">Forma de pagamento</label>
                <select id="report-payment" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full">
                  <option value="">Todas</option>
                  {paymentOptions.options.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
                </select>
                {paymentOptions.error && <p className="mt-1 text-xs text-red-700">{paymentOptions.error}</p>}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-3 mt-4">
            <button onClick={loadReport} disabled={loading} className="btn-primary flex items-center gap-2 disabled:opacity-50">
              <FatCowIcon name="page_white_text" size={16} />
              {loading ? 'Carregando...' : 'Carregar Relatório'}
            </button>
            <button className="btn-secondary" disabled={loading} onClick={() => { setStartDate(''); setEndDate(''); setProductId(''); setLocationId(''); setUserId(''); setPaymentMethod(''); setData([]); setReportError(''); setHasLoaded(false); }}>Limpar filtros</button>
            {canExport && !loading && data.length > 0 && (
              <>
                <PdfButton label="Exportar PDF" report={exportPDF}/>
                <button onClick={exportExcel} className="btn-secondary flex items-center gap-2">
                  <FatCowIcon name="page_excel" size={16} />
                  Exportar Excel
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {reportError && <Notice tone="error">{reportError}</Notice>}
      {hasLoaded && !loading && !reportError && <ResultsSummary filters={appliedFilters} total={data.length} />}
      {/* Results */}
      {selectedReport === 'command-recharges' && data.length > 0 && <div className="grid gap-3 sm:grid-cols-2">
        <div className="card p-4"><p className="text-xs font-medium text-surface-500">Recargas encontradas</p><p className="mt-1 text-2xl font-semibold text-surface-900">{data.length}</p></div>
        <div className="card p-4"><p className="text-xs font-medium text-surface-500">Total carregado</p><p className="mt-1 text-2xl font-semibold text-emerald-700">{data.reduce((sum, item) => sum + Number(item.movedValue || 0), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p></div>
      </div>}
      <div className="card">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-surface-200 border-t-brand-600"></div>
          </div>
        ) : (
          renderTable()
        )}
      </div>
    </div>
  );
}
import { productLabel } from '../lib/productLabel';
