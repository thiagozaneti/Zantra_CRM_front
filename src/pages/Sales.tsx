import Notice from '../components/Notice';
import PageHeader from '../components/PageHeader';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import FatCowIcon from '../components/FatCowIcon';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { preferredWorkLocation } from '../lib/workLocation';
import { hasActionPermission } from '../components/Layout';
import { isDiscreteUnit, quantityStep } from '../lib/quantity';
import { useConfirm } from '../components/ConfirmDialog';
import RFIDCommandPanel, { IdentifiedCommand } from '../components/RFIDCommandPanel';
import { createUuid } from '../lib/uuid';
import { downloadSaleReceipt, printSaleReceipt } from '../lib/saleReceipt';
import { getPrintMode, PRINT_MODE_KEY } from '../lib/printMode';
import { nativePrintAction, type DesktopPrinterSettings } from '../lib/desktop';
import { usePaymentOptions } from '../lib/paymentTypes';

type Product = { id: string; name: string; unit: string; sku?: string; barcode?: string; salePrice: number | null; availableQuantity: number; productionTypeId?: string | null };
type CartItem = Product & { quantity: number; unitPrice: number; productionNote?: string };

type PaymentMethod = string;

const money = (value: number | string) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const normalizeSearch = (value = '') => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

export default function Sales() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const route = pathname.replace(/\/$/, '');
  const showProducts = route === '/sales/products';
  const { showToast } = useToast();
  const { prompt } = useConfirm();
  const canCreate = hasActionPermission('sales:create');
  const paymentOptions = usePaymentOptions('sale', false, canCreate);
  const paymentMethods = paymentOptions.options.map(({ code, name }) => [code, name] as const);
  const defaultPayment = paymentMethods.find(([code]) => code !== 'COMANDA')?.[0] || paymentMethods[0]?.[0] || '';
  const commandPaymentAvailable = paymentOptions.options.some(({ code }) => code === 'COMANDA');
  const canReverse = hasActionPermission('sales:reverse');
  const canOverridePrice = user?.role === 'ADMINISTRADOR' || user?.role === 'GERENTE';
  const locationId = preferredWorkLocation(user?.workLocation, 'allowsSale');
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState('');
  const [saleDescription, setSaleDescription] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('');
  const [sales, setSales] = useState<any[]>([]);
  const [summary, setSummary] = useState({ completedSales: 0, totalAmount: 0 });
  const [saving, setSaving] = useState(false);
  const [productsLoading, setProductsLoading] = useState(!!locationId);
  const [error, setError] = useState('');
  const [selectedCommand, setSelectedCommand] = useState<IdentifiedCommand | null>(null);
  const [checkingCard, setCheckingCard] = useState(false);
  const [operationStatus, setOperationStatus] = useState('');
  const [printingSaleId, setPrintingSaleId] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState(getPrintMode);
  const [nativePrinter, setNativePrinter] = useState<DesktopPrinterSettings | null>(null);
  const [workstation, setWorkstation] = useState<any>({ bound: false, terminal: null });
  const [salesOpen, setSalesOpen] = useState(false);
  const [pendingProduct, setPendingProduct] = useState<Product | null>(null);
  const [pendingQuantity, setPendingQuantity] = useState('1');
  const [searchIndex, setSearchIndex] = useState<number | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const paymentRef = useRef<HTMLSelectElement>(null);
  const cardInputRef = useRef<HTMLInputElement>(null);
  const finishRef = useRef<HTMLButtonElement>(null);
  const reprinting = useRef(false);
  const waitingForCard = useRef(false);
  const paymentShortcut = useRef<{ previous: PaymentMethod; at: number } | null>(null);
  const savingRef = useRef(false);
  const completeAfterQuantity = useRef(false);
  const pendingFocus = useRef<'payment' | 'finish' | 'card' | 'code' | null>(null);
  useEffect(() => {
    if (!paymentOptions.loading && !paymentOptions.options.some(({ code }) => code === paymentMethod)) setPaymentMethod(defaultPayment);
  }, [paymentMethod, paymentOptions.loading, paymentOptions.options, defaultPayment]);

  const selectCommand = (command: IdentifiedCommand | null) => {
    if (command && !paymentOptions.loading && !commandPaymentAvailable) {
      setError('O pagamento por comanda não está disponível.');
      return;
    }
    if (!command) { waitingForCard.current = false; pendingFocus.current = 'card'; }
    else if (cart.length && (waitingForCard.current || document.activeElement === paymentRef.current)) pendingFocus.current = 'finish';
    else pendingFocus.current = 'code';
    setSelectedCommand(command);
    setPaymentMethod(command ? 'COMANDA' : defaultPayment);
    setOperationStatus(command ? 'Comanda identificada e pronta para consumo' : '');
  };

  useEffect(() => {
    if (!selectedCommand || !waitingForCard.current) return;
    waitingForCard.current = false;
    if (cart.length && !pendingProduct && !salesOpen) finishRef.current?.focus();
  }, [selectedCommand, cart.length, pendingProduct, salesOpen]);

  useEffect(() => {
    if (pendingProduct) { quantityRef.current?.focus(); quantityRef.current?.select(); }
  }, [pendingProduct]);

  useEffect(() => {
    if (saving || pendingProduct || !pendingFocus.current) return;
    if (pendingFocus.current === 'payment') paymentRef.current?.focus();
    if (pendingFocus.current === 'finish') finishRef.current?.focus();
    if (pendingFocus.current === 'card') cardInputRef.current?.focus();
    if (pendingFocus.current === 'code') codeRef.current?.focus();
    pendingFocus.current = null;
  }, [cart, pendingProduct, saving, selectedCommand]);

  const loadSales = async () => {
    try {
      const params = new URLSearchParams();
      if (locationId) params.set('locationId', locationId);
      params.set('limit', '20');
      const result = await api.getSales(params.toString());
      setSales(result.data); setSummary(result.summary);
    } catch (err: any) { setError(err.message); }
  };

  const loadWorkstation = async () => {
    try {
      let status = await api.getWorkstationStatus();
      const lastRenewal = Number(localStorage.getItem('zantra_workstation_renewed_at') || 0);
      if (status.bound && Date.now() - lastRenewal > 24 * 60 * 60_000) {
        status = await api.renewWorkstation();
        localStorage.setItem('zantra_workstation_renewed_at', String(Date.now()));
      }
      setWorkstation(status);
    } catch { setWorkstation({ bound: false, terminal: null }); }
  };

  const watchPrintJob = async (jobId: string) => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      if (getPrintMode() !== 'agent') return;
      try {
        const job = await api.getPrintJob(jobId);
        if (getPrintMode() !== 'agent') return;
        if (job.status === 'IMPRESSO') { setOperationStatus('Venda concluída e comprovante impresso'); void loadSales(); return showToast('success', 'Comprovante impresso.'); }
        if (job.status === 'FALHOU') { setOperationStatus('Venda concluída; a impressão requer atenção'); void loadSales(); return showToast('warning', job.errorMessage || 'A impressão não foi concluída.'); }
      } catch { return; }
    }
    setOperationStatus('Venda concluída; impressão permanece na fila');
  };

  useEffect(() => {
    if (showProducts || !canCreate || !locationId) return;
    if (selectedCommand) codeRef.current?.focus();
    else cardInputRef.current?.focus();
  }, [showProducts, canCreate, locationId]);

  useEffect(() => {
    const syncPrintMode = (event: StorageEvent) => {
      if (event.key === PRINT_MODE_KEY || event.key === null) {
        setPrintMode(getPrintMode());
        setOperationStatus('');
      }
    };
    window.addEventListener('storage', syncPrintMode);
    return () => window.removeEventListener('storage', syncPrintMode);
  }, []);

  useEffect(() => {
    if (printMode !== 'agent') return;
    void loadWorkstation();
    const timer = setInterval(() => void loadWorkstation(), 30_000);
    return () => clearInterval(timer);
  }, [printMode]);

  useEffect(() => {
    if (printMode !== 'native') return;
    let current = true;
    const refresh = () => {
      void nativePrintAction((desktop) => desktop.getPrinterSettings()).then((settings) => {
        if (current) setNativePrinter(settings);
      }).catch(() => { if (current) setNativePrinter(null); });
    };
    refresh();
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 30_000);
    return () => { current = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [printMode]);

  useEffect(() => {
    let current = true;
    setCart([]); setProducts([]); setPendingProduct(null); setSearchIndex(null); setSaleDescription('');
    setSelectedCommand(null); setPaymentMethod(defaultPayment);
    setProductsLoading(!!locationId);
    if (locationId) api.getSaleProducts(locationId).then((rows) => { if (current) setProducts(rows); })
      .catch((err: Error) => { if (current) setError(err.message); })
      .finally(() => { if (current) setProductsLoading(false); });
    void loadSales();
    return () => { current = false; };
  }, [locationId]);

  const index = useMemo(() => products.map((product) => ({
    product, name: normalizeSearch(product.name), codes: [product.sku, product.barcode].filter(Boolean).map((value) => normalizeSearch(value)),
  })), [products]);
  const term = normalizeSearch(search);
  const filteredProducts = useMemo(() => {
    if (!term) return [];
    const words = term.split(/\s+/);
    return index.filter(({ name, codes }) => codes.some((code) => code.includes(term)) || words.every((word) => name.includes(word)))
      .map(({ product }) => product);
  }, [index, term]);

  const total = cart.reduce((sum, item) => sum + Math.round(item.quantity * Math.round(item.unitPrice * 100)), 0) / 100;
  const quantityInCart = (productId: string) => cart.find((item) => item.id === productId)?.quantity || 0;
  const printerReady = Boolean(workstation.bound && workstation.terminal?.online && workstation.terminal?.printerAvailable && workstation.terminal?.activePrinterName && (!locationId || workstation.terminal.locationId === locationId));
  const canReprint = printMode !== 'agent' || workstation.bound;

  const beginProduct = (product: Product) => {
    if (product.salePrice === null) { setError(`Cadastre o preço de venda de ${product.name}`); return; }
    const remaining = Number((product.availableQuantity - quantityInCart(product.id)).toFixed(3));
    if (remaining <= 0) { setError(`Não há mais estoque disponível de ${product.name} neste local`); return; }
    setError(''); setSearchIndex(null);
    setPendingProduct(product);
    setPendingQuantity(String(Math.min(1, remaining)));
  };

  const chooseSearchedProduct = () => {
    if (!term) { setError('Informe o código ou nome do produto.'); return; }
    const exactCode = filteredProducts.filter((product) => [product.sku, product.barcode].some((value) => normalizeSearch(value) === term));
    const exact = exactCode.length ? exactCode : filteredProducts.filter((product) => normalizeSearch(product.name).replace(/\s+/g, ' ') === term.replace(/\s+/g, ' '));
    let product: Product | undefined;
    if (searchIndex !== null) product = filteredProducts[searchIndex];
    else if (exact.length === 1) product = exact[0];
    else if (!exact.length && filteredProducts.length === 1) product = filteredProducts[0];
    if (!product) {
      setError(filteredProducts.length ? 'Há mais de um resultado. Escolha com as setas e pressione Enter.' : 'Nenhum produto encontrado neste local.');
      return;
    }
    beginProduct(product);
  };

  const confirmPendingProduct = (returnToSearch = false, finishAfterAdd = false) => {
    if (!pendingProduct) return;
    const quantity = Number(pendingQuantity.replace(',', '.'));
    const remaining = Number((pendingProduct.availableQuantity - quantityInCart(pendingProduct.id)).toFixed(3));
    if (!Number.isFinite(quantity) || quantity <= 0 || (isDiscreteUnit(pendingProduct.unit) && !Number.isInteger(quantity)) || Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-7) {
      setError(isDiscreteUnit(pendingProduct.unit) ? 'Informe uma quantidade inteira maior que zero.' : 'Informe uma quantidade maior que zero com até três casas decimais.');
      return;
    }
    if (quantity > remaining) { setError(`Estoque insuficiente. Disponível: ${remaining.toLocaleString('pt-BR')} ${pendingProduct.unit}.`); return; }
    completeAfterQuantity.current = finishAfterAdd && !!selectedCommand;
    const product = pendingProduct;
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      if (existing) return current.map((item) => item.id === product.id ? { ...item, quantity: Number((item.quantity + quantity).toFixed(3)) } : item);
      return [...current, { ...product, quantity, unitPrice: Number(product.salePrice) }];
    });
    if (returnToSearch) pendingFocus.current = 'code';
    else if (selectedCommand) pendingFocus.current = 'finish';
    else pendingFocus.current = 'payment';
    setPendingProduct(null); setSearch(''); setSearchIndex(null); setError('');
  };

  const setQuantity = (id: string, quantity: number) => setCart((current) => current
    .map((item) => item.id === id ? { ...item, quantity: Math.max(0, Math.min(item.availableQuantity, quantity)) } : item)
    .filter((item) => item.quantity > 0));

  const finishSale = async () => {
    if (savingRef.current || checkingCard) return;
    if (pendingProduct) { setError('Confirme ou cancele o produto em edição antes de concluir a venda.'); quantityRef.current?.focus(); return; }
    if (!locationId || !cart.length) return setError('A venda exige um local de trabalho habilitado e ao menos um produto.');
    if (!paymentOptions.options.some(({ code }) => code === (selectedCommand ? 'COMANDA' : paymentMethod))) {
      setError('Selecione uma forma de pagamento disponível.');
      return;
    }
    if (paymentMethod === 'COMANDA' && !selectedCommand) { setError('Identifique a comanda antes de concluir a venda.'); cardInputRef.current?.focus(); return; }
    if (selectedCommand && total > Number(selectedCommand.valorTotal)) return setError(`Saldo insuficiente na comanda. Disponível: ${money(selectedCommand.valorTotal)}`);
    const mode = getPrintMode();
    const direct = mode !== 'agent';
    savingRef.current = true;
    setSaving(true); setError(''); setOperationStatus('Registrando venda');
    try {
      if (window.rpccDesktop?.setSaleInProgress) await window.rpccDesktop.setSaleInProgress(true).catch(() => {});
      const sale = await api.createSale({
        locationId, paymentMethod: selectedCommand ? 'COMANDA' : paymentMethod, customerName: null, notes: saleDescription.trim() || null,
        comandaId: selectedCommand?.comandaId || null, requestId: createUuid(), printReceipt: !direct,
        ...(direct ? { printMode: mode } : {}),
        ...(window.rpccDesktop?.productionStatus ? { productionDesktop: true } : {}),
        items: cart.map((item) => ({ productId: item.id, quantity: item.quantity, ...(item.productionNote ? { productionNote: item.productionNote } : {}), ...(canOverridePrice ? { unitPrice: item.unitPrice } : {}) })),
      });
      showToast('success', `Venda #${sale.number} concluída — ${money(sale.totalAmount)}`);
      if (sale.productionWarning) showToast('warning', sale.productionWarning);
      pendingFocus.current = 'card';
      setCart([]); setSaleDescription('');
      setSelectedCommand(null); setPaymentMethod(defaultPayment); waitingForCard.current = false;
      if (direct) {
        setOperationStatus('Venda concluída');
        if (sale.idempotent) {
          showToast('warning', 'Venda já registrada. Use Reimprimir se precisar de outra via.');
        } else if (sale.printMode !== mode || sale.printJob) {
          showToast('warning', 'O servidor não confirmou o modo direto. Confira Vendas recentes antes de reimprimir.');
        } else {
          try {
            if (mode === 'native') {
              await nativePrintAction((desktop) => desktop.printSale(sale.id, false));
              setOperationStatus('Venda concluída; comprovante enviado à impressora');
            } else printSaleReceipt(sale);
          } catch (error) {
            if (mode === 'native') {
              void nativePrintAction((desktop) => desktop.getPrinterSettings()).then(setNativePrinter).catch(() => setNativePrinter(null));
            }
            const detail = mode === 'native' && error instanceof Error ? `${error.message} ` : '';
            showToast('warning', `Venda concluída, mas não foi possível acionar a impressão. ${detail}Use Reimprimir em Vendas recentes.`);
          }
        }
      } else if (sale.printWarning) { setOperationStatus(sale.printWarning.message); showToast('warning', sale.printWarning.message); }
      else if (sale.printJob) {
        setOperationStatus(workstation.terminal?.online ? 'Venda concluída e impressão enviada' : 'Venda concluída; impressão aguardando o terminal');
        void watchPrintJob(sale.printJob.id);
      } else setOperationStatus('Venda concluída sem impressão');
      try { setProducts(await api.getSaleProducts(locationId)); } catch { setProducts([]); showToast('warning', 'Venda concluída, mas não foi possível atualizar o estoque. Reabra o PDV para tentar novamente.'); }
      void loadSales();
    } catch (err: any) { setError(err.message); showToast('error', err.message); }
    finally {
      void window.rpccDesktop?.setSaleInProgress?.(false).catch(() => {});
      savingRef.current = false; setSaving(false);
    }
  };

  useEffect(() => {
    if (!completeAfterQuantity.current || pendingProduct || !cart.length) return;
    completeAfterQuantity.current = false;
    void finishSale();
  }, [cart, pendingProduct]);

  const reprintSale = async (sale: any) => {
    if (reprinting.current) return;
    reprinting.current = true;
    setPrintingSaleId(sale.id); setOperationStatus('Enviando reimpressão');
    try {
      const mode = getPrintMode();
      if (mode === 'native') {
        await nativePrintAction((desktop) => desktop.printSale(sale.id, true));
        setOperationStatus('Reimpressão enviada à impressora');
        return;
      }
      if (mode === 'browser') {
        printSaleReceipt(sale, true);
        setOperationStatus('');
        return;
      }
      const result = await api.printSale(sale.id);
      showToast('success', `Reimpressão da venda #${sale.number} enfileirada`);
      setOperationStatus('Reimpressão enfileirada');
      void watchPrintJob(result.job.id);
    }
    catch (error: any) { showToast('error', error.message); setOperationStatus('Falha de impressão'); }
    finally { reprinting.current = false; setPrintingSaleId(null); }
  };

  const reverseSale = async (sale: any) => {
    const reason = await prompt({ title: `Estornar venda #${sale.number}`, message: `Esta ação devolverá os itens ao estoque e cancelará o valor de ${money(sale.totalAmount)}.`, label: 'Justificativa do estorno', placeholder: 'Informe o motivo do estorno', confirmText: 'Estornar venda', type: 'danger' });
    if (!reason) return;
    try {
      const reversed = await api.reverseSale(sale.id, reason);
      showToast('success', `Venda #${sale.number} estornada`);
      if (reversed?.productionWarning) showToast('warning', reversed.productionWarning);
      loadSales(); if (locationId) setProducts(await api.getSaleProducts(locationId));
    }
    catch (err: any) { showToast('error', err.message); }
  };

  const searchKeys = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (pendingProduct) {
      if (event.key === 'Enter') { event.preventDefault(); quantityRef.current?.focus(); }
      return;
    }
    if (productsLoading) return;
    if (event.key === 'Enter') { event.preventDefault(); chooseSearchedProduct(); return; }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (!filteredProducts.length) return;
    const step = event.key === 'ArrowDown' ? 1 : -1;
    setSearchIndex((current) => {
      if (current === null) return step === 1 ? 0 : filteredProducts.length - 1;
      return Math.min(filteredProducts.length - 1, Math.max(0, current + step));
    });
  };
  const changePayment = (method: PaymentMethod) => {
    setPaymentMethod(method);
    waitingForCard.current = method === 'COMANDA';
    setError('');
  };
  const checkCard = (checking: boolean) => {
    if (checking && paymentShortcut.current && document.activeElement === paymentRef.current) {
      changePayment(paymentShortcut.current.previous);
    }
    paymentShortcut.current = null;
    setCheckingCard(checking);
  };
  const paymentKeys = (event: React.KeyboardEvent<HTMLSelectElement>) => {
    if (!paymentMethods.length) return;
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    if (checkingCard) { event.preventDefault(); return; }
    let step = 0;
    if (['ArrowDown', 'ArrowRight'].includes(event.key)) step = 1;
    if (['ArrowUp', 'ArrowLeft'].includes(event.key)) step = -1;
    if (step) {
      event.preventDefault();
      paymentShortcut.current = null;
      const current = paymentMethods.findIndex(([value]) => value === paymentMethod);
      const next = Math.min(paymentMethods.length - 1, Math.max(0, current + step));
      changePayment(paymentMethods[next][0]);
      return;
    }
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      const option = paymentMethods[Number(event.key) - 1];
      const now = performance.now();
      const last = paymentShortcut.current;
      paymentShortcut.current = { previous: last && now - last.at <= 80 ? last.previous : paymentMethod, at: now };
      if (option && Number(event.key) <= 6) changePayment(option[0]);
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    paymentShortcut.current = null;
    if (event.repeat) return;
    if (paymentMethod === 'COMANDA') { waitingForCard.current = true; cardInputRef.current?.focus(); }
    else finishRef.current?.focus();
  };
  useEffect(() => {
    if (searchIndex !== null) document.getElementById(`sale-match-${searchIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [searchIndex]);

  if (route !== '/sales' && !showProducts) return <Navigate to="/sales" replace/>;
  if (showProducts) {
    const words = normalizeSearch(catalogSearch).split(/\s+/);
    const rows = index.filter(({ name, codes }) => words.every((word) => [name, ...codes].some((value) => value.includes(word))));
    return <div className="space-y-4">
      <PageHeader title="Consulta de produtos" context={user?.workLocation?.name}
        actions={<Link to="/sales" replace className="btn-primary"><FatCowIcon name="arrow_left" size={16}/> Voltar ao PDV</Link>}/>
      {!locationId && <Notice tone="warning">O local de trabalho da sessão não está habilitado para vendas.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <label className="grid max-w-lg gap-1 text-sm font-semibold">Nome ou código do produto
        <input autoFocus type="search" value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} placeholder="Ex.: água sem gás"/>
      </label>
      <div className="border border-surface-200 bg-white">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-surface-100"><tr>
            <th scope="col" className="w-[52%] p-2">Produto</th><th scope="col" className="p-2 text-right">Saldo</th><th scope="col" className="p-2 text-right">Preço</th>
          </tr></thead>
          <tbody>{rows.map(({ product }) => <tr key={product.id} className="border-t border-surface-200">
            <td className="break-words p-2 font-semibold">{product.name}<small className="block break-all font-normal text-surface-600">{[product.sku, product.barcode].filter(Boolean).join(' · ')}</small></td>
            <td className="break-words p-2 text-right">{product.availableQuantity.toLocaleString('pt-BR')} {product.unit}</td>
            <td className="break-words p-2 text-right">{product.salePrice === null ? '—' : money(product.salePrice)}</td>
          </tr>)}</tbody>
        </table>
        {productsLoading && <p role="status" className="p-4 text-sm text-surface-600">Carregando produtos...</p>}
        {!productsLoading && !rows.length && <p className="p-4 text-sm text-surface-600">Nenhum produto encontrado neste local.</p>}
      </div>
    </div>;
  }

  return <div className="pos-screen grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto]" onKeyDown={(event) => {
    if (salesOpen || saving || event.ctrlKey || event.altKey || event.metaKey || !canCreate) return;
    if (event.key === 'Escape' && pendingProduct && event.target !== descriptionRef.current) { event.preventDefault(); pendingFocus.current = 'code'; setPendingProduct(null); setError(''); return; }
    if (!['F2', 'F4', 'F6'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'F2') { codeRef.current?.focus(); codeRef.current?.select(); }
    if (event.key === 'F4') { descriptionRef.current?.focus(); descriptionRef.current?.select(); }
    if (event.key === 'F6') {
      if (pendingProduct) { setError('Confirme a quantidade ou pressione Esc para cancelar o item.'); quantityRef.current?.focus(); return; }
      if (selectedCommand) { finishRef.current?.focus(); return; }
      waitingForCard.current = true; setPaymentMethod('COMANDA'); cardInputRef.current?.focus();
    }
  }}>
    <PageHeader compact title="Frente de Vendas" context={user?.workLocation?.name} actions={<>
      {locationId && !saving && <Link to="/sales/products" className="btn-secondary"><FatCowIcon name="magnifier" size={16}/> Consultar produtos</Link>}
      <button type="button" className="btn-secondary" onClick={() => setSalesOpen(true)}><FatCowIcon name="clock_history_frame" size={16}/> Vendas recentes <span className="border-l border-surface-300 pl-2 text-xs tabular-nums">{summary.completedSales}</span></button>
    </>}/>

    <div className="pos-body min-h-0 min-w-0 overflow-y-auto overflow-x-hidden">
      {error && <Notice tone="error" className="mt-2">{error}</Notice>}
      {canCreate && !locationId && <Notice tone="warning" className="mt-2">Este local de trabalho não está habilitado para vendas. Entre novamente e selecione um local de vendas no login.</Notice>}
      {canCreate && locationId && <div className="pos-workbench">
        <div className="pos-card min-w-0"><RFIDCommandPanel enabled={!salesOpen} busy={saving || !!pendingProduct} selected={selectedCommand}
          onSelect={selectCommand} onChecking={checkCard} readerTargetRef={paymentRef} cardInputRef={cardInputRef}/></div>
        <div className="pos-balance flex min-w-0 flex-wrap items-center justify-between gap-x-2 px-3 py-2">
          <span className="text-sm font-semibold text-surface-700">Saldo disponível</span>
          <strong className="pos-value break-words font-bold tabular-nums text-surface-900">{selectedCommand ? money(selectedCommand.valorTotal) : '—'}</strong>
        </div>
        <section className="pos-items flex min-w-0 flex-col">
          <div className="pos-fields grid min-w-0 gap-2 border-b border-surface-200 px-3 py-2">
            <label className="grid min-w-0 gap-1 text-xs font-semibold">Código (F2)
              <input ref={codeRef} className="min-w-0 w-full" placeholder="SKU, barras ou nome" value={pendingProduct?.sku || pendingProduct?.barcode || search}
                readOnly={!!pendingProduct} disabled={saving} onKeyDown={searchKeys} onChange={(event) => {
                  setSearch(event.target.value); setSearchIndex(null); setError('');
                }}/>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold">Quantidade
              <input ref={quantityRef} aria-label={pendingProduct ? `Quantidade (${pendingProduct.unit})` : 'Quantidade'} className="min-w-0 w-full"
                type="text" inputMode="decimal" disabled={saving || !pendingProduct} value={pendingProduct ? pendingQuantity : ''}
                onChange={(event) => setPendingQuantity(event.target.value)} onKeyDown={(event) => {
                  if (event.key === 'Enter') { event.preventDefault(); if (!event.repeat) confirmPendingProduct(event.shiftKey, !event.shiftKey); }
                }}/>
            </label>
            <label className="pos-description grid min-w-0 gap-1 text-xs font-semibold">Descrição da venda (F4)
              <input ref={descriptionRef} className="min-w-0 w-full" placeholder="Descrição opcional da venda"
                maxLength={500} value={saleDescription} disabled={saving}
                onChange={(event) => setSaleDescription(event.target.value)}/>
            </label>
          </div>
          {pendingProduct && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-200 px-3 py-2 text-xs">
            <p><strong>Produto selecionado:</strong> {pendingProduct.name} · Disponível: {Number((pendingProduct.availableQuantity - quantityInCart(pendingProduct.id)).toFixed(3)).toLocaleString('pt-BR')} {pendingProduct.unit}</p>
            <div className="flex gap-2">
              <button type="button" className="btn-primary" onClick={() => confirmPendingProduct()}>Adicionar</button>
              <button type="button" className="btn-secondary" onClick={() => { pendingFocus.current = 'code'; setPendingProduct(null); setError(''); }}>Cancelar</button>
            </div>
          </div>}
          {!pendingProduct && term && <section aria-label="Resultados da busca" className="border-b border-surface-200 px-3 py-1.5">
            <div className="pos-search-results overflow-y-auto">
              {filteredProducts.map((product, row) => <button key={product.id} id={`sale-match-${row}`} type="button"
                onClick={() => beginProduct(product)}
                className={`block w-full break-words border-b border-surface-100 px-2 py-1 text-left text-xs hover:bg-brand-50 disabled:opacity-50 ${row === searchIndex ? 'bg-brand-100' : 'bg-white'}`}
                disabled={saving || product.salePrice === null || quantityInCart(product.id) >= product.availableQuantity}>
                <strong>{product.name}</strong>{product.sku?.trim() && <span> · SKU: {product.sku.trim()}</span>}
                {product.barcode?.trim() && <span> · Barras: {product.barcode.trim()}</span>}
                {' · '}{product.salePrice === null ? 'Sem preço' : money(product.salePrice)} · {Number((product.availableQuantity - quantityInCart(product.id)).toFixed(3)).toLocaleString('pt-BR')} {product.unit}
              </button>)}
              {productsLoading && <p role="status" className="py-1 text-xs text-surface-600">Carregando produtos...</p>}
              {!productsLoading && !filteredProducts.length && <p className="py-1 text-xs text-surface-600">Nenhum produto encontrado neste local.</p>}
            </div>
          </section>}
          <div className="pos-cart min-w-0">
            <h2 className="border-b border-surface-200 px-3 py-2 text-sm font-semibold">Itens da venda ({cart.length})</h2>
            <table className="pos-table w-full table-fixed text-left text-sm">
              <thead className="bg-surface-100 text-xs text-surface-700"><tr>
                <th scope="col" className="pos-item-code">Código</th><th scope="col">Descrição</th><th scope="col" className="pos-item-qty">Qtd.</th>
                <th scope="col" className="pos-item-price text-right">Unitário</th>
                <th scope="col" className="pos-item-total text-right">Total</th><th scope="col" className="pos-item-remove"><span className="sr-only">Remover</span></th>
              </tr></thead>
              <tbody>{cart.map((item) => <tr key={item.id} className="border-b border-surface-100 align-top">
                <td className="pos-item-code break-all text-xs">{item.sku || item.barcode || '—'}</td>
                <td className="break-words">
                  <p className="font-semibold">{item.name}</p>
                  <small className="pos-inline-code break-all text-surface-600">{item.sku || item.barcode}</small>
                  <p className="text-xs text-surface-600">Disponível após venda: {Number((item.availableQuantity - item.quantity).toFixed(3)).toLocaleString('pt-BR')} {item.unit}</p>
                  {item.productionTypeId && window.rpccDesktop?.productionStatus && <input aria-label={`Observação de produção de ${item.name}`} value={item.productionNote || ''} maxLength={200} placeholder="Obs. para produção" className="mt-1 w-full min-w-0 py-1 text-xs" onChange={(event) => setCart((current) => current.map((row) => row.id === item.id ? { ...row, productionNote: event.target.value } : row))}/>}
                </td>
                <td><div className="pos-qty-controls grid gap-1">
                  <button type="button" aria-label={`Diminuir quantidade de ${item.name}`} className="grid place-items-center rounded border p-1" disabled={saving} onClick={() => setQuantity(item.id, item.quantity - quantityStep(item.unit))}><FatCowIcon name="delete" size={13}/></button>
                  <input aria-label={`Quantidade de ${item.name}`} className="min-w-0 w-full px-1 py-1 text-center" type="number" min={quantityStep(item.unit)} max={item.availableQuantity} step={quantityStep(item.unit)} value={item.quantity} disabled={saving} onChange={(event) => setQuantity(item.id, Number(event.target.value))}/>
                  <button type="button" aria-label={`Aumentar quantidade de ${item.name}`} className="grid place-items-center rounded border p-1" disabled={saving} onClick={() => setQuantity(item.id, item.quantity + quantityStep(item.unit))}><FatCowIcon name="add" size={13}/></button>
                </div></td>
                <td className="text-right">{canOverridePrice ? <input aria-label={`Preço unitário de ${item.name}`} className="min-w-0 w-full px-1 py-1 text-right" type="number" min="0" step="0.01" value={item.unitPrice} disabled={saving} onChange={(event) => setCart((current) => current.map((row) => row.id === item.id ? { ...row, unitPrice: Number(event.target.value) } : row))}/> : money(item.unitPrice)}</td>
                <td className="text-right font-semibold">{money(item.quantity * item.unitPrice)}</td>
                <td><button type="button" aria-label={`Remover ${item.name}`} onClick={() => setCart((current) => current.filter((row) => row.id !== item.id))} disabled={saving} className="p-1 text-red-600"><FatCowIcon name="bin" size={16}/></button></td>
              </tr>)}</tbody>
            </table>
            {!cart.length && <p className="p-4 text-center text-sm text-surface-500">Nenhum item na venda. Use o código ou o nome para adicionar.</p>}
          </div>
        </section>
      </div>}
    </div>

    <footer className="pos-footer grid min-w-0 gap-2 border-t border-surface-300 bg-white px-3 py-2">
      <div className="min-w-0 self-end">
        {canCreate && locationId && <p className="pos-shortcuts mb-1 text-xs text-surface-600">
          {selectedCommand ? 'Enter na quantidade conclui com a comanda' : 'Enter na quantidade abre o pagamento'} · Shift+Enter adiciona outro item · F6 comanda
        </p>}
        {operationStatus && <p role="status" className="mb-1 text-xs font-medium text-brand-800">{operationStatus}</p>}
        {printMode === 'native' && <Notice tone={nativePrinter?.available ? 'info' : 'warning'} compact>Impressão nativa · {nativePrinter?.available ? nativePrinter.label : 'Confira a impressora em Administração'}</Notice>}
        {printMode === 'browser' && <Notice tone="info" compact>Impressão pelo navegador · impressora padrão</Notice>}
        {printMode === 'agent' && <Notice tone={printerReady ? 'success' : 'warning'} compact>
          {workstation.bound && locationId && workstation.terminal?.locationId !== locationId ? 'Impressora vinculada a outro local' : printerReady ? 'Impressora conectada' : 'Impressora desconectada'}
        </Notice>}
      </div>
      {canCreate && locationId && <div className="pos-finalize min-w-0">
        <div className="pos-checkout-values grid min-w-0 items-end gap-2">
          {selectedCommand ? <p className="text-xs font-medium text-brand-800">Pagamento com saldo da comanda</p> : <label className="grid min-w-0 gap-1 text-xs font-semibold">Forma de pagamento
            <select ref={paymentRef} aria-label="Forma de pagamento" aria-describedby="sale-payment-keys" className="min-w-0 w-full font-normal"
              value={paymentMethod} disabled={saving || !paymentMethods.length} onChange={(event) => {
                if (checkingCard) return;
                paymentShortcut.current = null;
                const method = event.target.value as PaymentMethod;
                changePayment(method);
                if (method === 'COMANDA') cardInputRef.current?.focus();
              }}
              onKeyDown={paymentKeys}>{!paymentMethods.length && <option value="">{paymentOptions.loading ? 'Carregando…' : 'Nenhuma forma disponível'}</option>}{paymentMethods.map(([value, label], i) => <option key={value} value={value}>{i < 6 && `${i + 1} · `}{label}</option>)}</select>
            <span id="sale-payment-keys" className="font-normal text-surface-600">{paymentOptions.error || (paymentMethods.length > 0 && `Use as setas ou 1 a ${Math.min(6, paymentMethods.length)}.`)}</span>
          </label>}
          <div className="min-w-0 text-right">
            <p className="text-xs font-semibold text-surface-700">Total dos produtos</p>
            <strong className="pos-value break-words font-bold tabular-nums text-surface-900">{money(total)}</strong>
          </div>
        </div>
        <button ref={finishRef} type="button" className="btn-primary mt-1 w-full" disabled={saving || checkingCard || !cart.length || !!pendingProduct || !paymentMethod || (selectedCommand ? !commandPaymentAvailable : paymentMethod === 'COMANDA')}
          onKeyDown={(event) => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); }} onClick={finishSale}>{saving ? 'Processando...' : 'Concluir venda'}</button>
      </div>}
    </footer>

    {salesOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-surface-950/50 p-3 " onMouseDown={(event) => event.target === event.currentTarget && setSalesOpen(false)}><section className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-sm bg-white "><div className="card-header flex shrink-0 items-center justify-between gap-3"><div><h2 className="font-semibold">Vendas recentes</h2><p className="text-xs text-surface-500">{summary.completedSales} vendas • {money(summary.totalAmount)}</p></div><button className="rounded-sm p-2 text-surface-500 hover:bg-surface-100" title="Fechar" onClick={() => setSalesOpen(false)}><FatCowIcon name="cross" size={19}/></button></div><div className="min-h-0 overflow-y-auto">
      <div className="divide-y md:hidden">{sales.map((sale) => <div key={sale.id} className="p-4"><div className="flex justify-between"><div><p className="font-semibold">Venda #{sale.number}</p><p className="text-xs text-surface-400">{sale.location.name} · {sale.registeredBy.name}{sale.command && ' · RFID'}</p><PrintStatus status={sale.printJobs?.[0]?.status}/></div><p className="font-semibold">{money(sale.totalAmount)}</p></div><div className="mt-3 flex items-center justify-between text-xs"><span className={sale.status === 'CONCLUIDA' ? 'text-emerald-600' : 'text-red-600'}>{sale.status === 'CONCLUIDA' ? 'Concluída' : 'Estornada'}</span><span className="text-surface-400">{new Date(sale.createdAt).toLocaleString('pt-BR')}</span><SaleActions sale={sale} canReverse={canReverse} printing={printingSaleId === sale.id} canReprint={canReprint} onReprint={reprintSale} onReverse={reverseSale}/></div></div>)}</div>
      <div className="hidden overflow-x-auto md:block"><table className="w-full text-sm"><thead><tr className="bg-surface-50 border-b">{['Número','Data','Bar','Operador','Itens','Pagamento','Total','Situação',''].map((heading) => <th key={heading} className={['Itens', 'Total'].includes(heading) ? 'numeric px-4 py-3' : 'px-4 py-3 text-left'}>{heading}</th>)}</tr></thead>
      <tbody>{sales.map((sale) => <tr key={sale.id} className="border-b border-surface-100"><td className="px-4 py-3 font-semibold">#{sale.number}{sale.command && <span className="ml-1 text-xs text-brand-600">RFID</span>}<PrintStatus status={sale.printJobs?.[0]?.status}/></td><td className="px-4 py-3">{new Date(sale.createdAt).toLocaleString('pt-BR')}</td><td className="px-4 py-3">{sale.location.name}</td><td className="px-4 py-3">{sale.registeredBy.name}</td><td className="numeric px-4 py-3">{sale.items.length}</td><td className="px-4 py-3">{sale.paymentLabel || paymentMethods.find(([value]) => value === sale.paymentMethod)?.[1] || sale.paymentMethod}</td><td className="numeric px-4 py-3 font-semibold">{money(sale.totalAmount)}</td><td className="px-4 py-3">{sale.status === 'CONCLUIDA' ? <span className="text-emerald-600">Concluída</span> : <span className="text-red-600">Estornada</span>}</td><td className="px-4 py-3"><SaleActions sale={sale} canReverse={canReverse} printing={printingSaleId === sale.id} canReprint={canReprint} onReprint={reprintSale} onReverse={reverseSale}/></td></tr>)}</tbody></table></div>
      {!sales.length && <p className="p-8 text-center text-surface-400">Nenhuma venda registrada</p>}
    </div></section></div>}
  </div>;
}

function SaleActions({ sale, canReverse, printing, canReprint, onReprint, onReverse }: { sale: any; canReverse: boolean; printing: boolean; canReprint: boolean; onReprint: (sale: any) => Promise<void>; onReverse: (sale: any) => Promise<void> }) {
  const { showToast } = useToast();
  return <span className="flex flex-wrap gap-1.5">
    <button type="button" aria-label={`Baixar PDF da venda ${sale.number}`} className="btn-secondary px-2 py-1" onClick={() => void downloadSaleReceipt(sale).catch(() => showToast('error', 'Não foi possível gerar o comprovante.'))}><FatCowIcon name="page_white_get" size={16}/>Baixar PDF</button>
    {getPrintMode() === 'agent' && <button type="button" className="btn-secondary px-2 py-1" onClick={() => {
      try { printSaleReceipt(sale, true); }
      catch { showToast('error', 'Não foi possível abrir a impressão pelo navegador.'); }
    }}>Imprimir as duas vias pelo navegador</button>}
    <button type="button" disabled={printing || !canReprint} aria-label={`Reimprimir venda ${sale.number}`} className="btn-secondary px-2 py-1" onClick={() => void onReprint(sale)}><FatCowIcon name="printer" size={16}/>Reimprimir</button>
    {canReverse && sale.status === 'CONCLUIDA' && <button type="button" aria-label={`Estornar venda ${sale.number}`} className="btn-secondary px-2 py-1 text-red-700" onClick={() => void onReverse(sale)}><FatCowIcon name="arrow_undo" size={16}/>Estornar</button>}
  </span>;
}

function PrintStatus({ status }: { status?: string }) {
  if (!status) return null;
  const label: Record<string, string> = { PENDENTE: 'Impressão pendente', PROCESSANDO: 'Imprimindo', IMPRESSO: 'Impresso', FALHOU: 'Falha na impressão', CANCELADO: 'Impressão cancelada' };
  const tone = status === 'IMPRESSO' ? 'text-emerald-600' : status === 'FALHOU' ? 'text-red-600' : 'text-amber-600';
  return <span className={`mt-1 flex items-center gap-1 text-[10px] font-medium ${tone}`}>{status === 'IMPRESSO' && <FatCowIcon name="tick_button" size={11}/>} {label[status] || status}</span>;
}
