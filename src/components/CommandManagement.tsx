import Notice from './Notice';
import { useEffect, useRef, useState } from 'react';
import FatCowIcon from './FatCowIcon';
import { api } from '../lib/api';
import { useToast } from './Toast';
import { hasActionPermission } from './Layout';
import { emptyResults, Pagination, ResultsSummary } from './DataControls';
import { useRFIDReader } from '../hooks/useRFIDReader';
import PdfButton from './PdfButton';
import { commandMovements as movementLabels, commandPayments as paymentMethodLabels, commandStatementPdf, commandStatuses as statusLabels } from '../lib/operationPdfs';
import { usePaymentOptions } from '../lib/paymentTypes';
import { rechargeSlip, type RechargeReceipt } from '../../desktop/app/slips.mjs';
import { downloadSlips, printSlips } from '../lib/thermalReceipt';
import { getPrintMode } from '../lib/printMode';
import { nativePrintAction } from '../lib/desktop';

const money = (value: number | string) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function CommandManagement() {
  const { showToast } = useToast();
  const canCreate = hasActionPermission('commands:create');
  const canUpdate = hasActionPermission('commands:update');
  const payments = usePaymentOptions('recharge', false, canCreate || canUpdate);
  const paymentMethods = payments.options.map(({ code, name }) => [code, name]);
  const defaultPayment = paymentMethods[0]?.[0] || '';
  const [receipt, setReceipt] = useState<RechargeReceipt>();
  const [commands, setCommands] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statementFrom, setStatementFrom] = useState('');
  const [statementTo, setStatementTo] = useState('');
  const [purchasePage, setPurchasePage] = useState(1);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [purchasePages, setPurchasePages] = useState(1);
  const [purchaseTotal, setPurchaseTotal] = useState(0);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [purchaseError, setPurchaseError] = useState('');
  const [cardCode, setCardCode] = useState('');
  const [initialValue, setInitialValue] = useState(0);
  const [initialPaymentMethod, setInitialPaymentMethod] = useState('PIX');
  const [editing, setEditing] = useState<{ id: string; operation: 'SET' | 'ADD'; label: string } | null>(null);
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const initialMethod = payments.options.some(({ code }) => code === initialPaymentMethod) ? initialPaymentMethod : defaultPayment;
  const rechargeMethod = payments.options.some(({ code }) => code === paymentMethod) ? paymentMethod : defaultPayment;
  const print = async (value: RechargeReceipt, reprint = true) => {
    try {
      if (getPrintMode() === 'native' && window.rpccDesktop?.printRecharge) {
        await nativePrintAction((bridge) => bridge.printRecharge!(value.id, reprint));
      } else {
        printSlips([rechargeSlip(value, reprint)], 'Comprovante de recarga');
      }
    } catch {
      showToast('warning', 'A recarga foi registrada. Não foi possível enviar o comprovante para impressão; use a opção de PDF ou tente novamente.');
    }
  };
  const showReceipt = (value?: RechargeReceipt) => {
    if (!value) return;
    setReceipt(value);
    const mode = getPrintMode();
    if (mode === 'browser' || (mode === 'native' && window.rpccDesktop?.printRecharge)) void print(value, false);
  };
  useRFIDReader({
    enabled: !busy && !editing,
    preventDefaultWhenActive: true,
    onRead: (code) => { setSearch(code); setPage(1); },
  });
  const filteredCommands = commands.filter((command) => command.cardCode.toLowerCase().includes(search.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(filteredCommands.length / 10));
  const visibleCommands = filteredCommands.slice((page - 1) * 10, page * 10);
  const load = async () => { try { setLoading(true); setLoadError(false); setCommands(await api.getCommands()); } catch (error: any) { setLoadError(true); showToast('error', error.message); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, []);
  useEffect(() => { searchRef.current?.focus(); }, []);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setPurchaseLoading(true);
    setPurchaseError('');
    setPurchases([]);
    api.getCommandPurchases(selectedId, purchasePage).then((result) => {
      if (!active) return;
      setPurchases(result.data);
      setPurchasePages(result.pagination.pages);
      setPurchaseTotal(result.pagination.total);
    }).catch(() => { if (active) setPurchaseError('Não foi possível carregar as compras deste cartão.'); })
      .finally(() => { if (active) setPurchaseLoading(false); });
    return () => { active = false; };
  }, [selectedId, purchasePage]);

  const create = async () => {
    if (operation.current) return;
    if (!/^[0-9]{4,64}$/.test(cardCode)) return showToast('warning', 'Informe um código numérico entre 4 e 64 caracteres');
    operation.current = true; setBusy(true);
    try {
      if (initialValue > 0 && !initialMethod) { showToast('warning', 'Selecione uma forma disponível para recarga.'); return; }
      const result = await api.createCommand(cardCode, initialValue, initialValue > 0 ? initialMethod : undefined);
      showReceipt(result?.rechargeReceipt);
      setCardCode(''); setInitialValue(0); setInitialPaymentMethod(''); await load(); showToast('success', 'Comanda cadastrada');
    }
    catch (error: any) { showToast('error', error.message); }
    finally { operation.current = false; setBusy(false); }
  };
  const saveValue = async () => {
    if (operation.current) return;
    if (!editing || amount < 0 || (editing.operation === 'ADD' && amount <= 0) || reason.trim().length < 3) return showToast('warning', 'Informe valor e motivo válidos');
    operation.current = true; setBusy(true);
    try {
      const wasRecharge = editing.operation === 'ADD';
      if (wasRecharge && !rechargeMethod) { showToast('warning', 'Selecione uma forma disponível para recarga.'); return; }
      const result = await api.updateCommandValue(editing.id, editing.operation, amount, reason, wasRecharge ? rechargeMethod : undefined);
      showReceipt(result?.rechargeReceipt);
      setEditing(null); setAmount(0); setReason(''); setPaymentMethod(''); await load(); showToast('success', wasRecharge ? 'Recarga realizada' : 'Saldo ajustado');
    }
    catch (error: any) { showToast('error', error.message); }
    finally { operation.current = false; setBusy(false); }
  };
  const updateStatus = async (id: string, status: string) => { try { await api.updateCommandStatus(id, status); await load(); } catch (error: any) { showToast('error', error.message); } };

  return <div className="space-y-5">
    {payments.error && <Notice tone="error">{payments.error}</Notice>}
    {receipt && <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
      <div><h2 className="font-semibold">Comprovante de recarga</h2><p className="text-sm">Cartão {receipt.cardCode} · Crédito {money(receipt.amount)} · Saldo {money(receipt.balance)}</p></div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" onClick={() => void print(receipt)}>Imprimir</button>
        <button className="btn-secondary" onClick={() => void downloadSlips([rechargeSlip(receipt)], `recarga-${receipt.id}`).catch(() => showToast('error', 'Não foi possível gerar o comprovante.'))}>Baixar PDF</button>
        <button className="btn-secondary" onClick={() => setReceipt(undefined)}>Fechar</button>
      </div>
    </section>}
    {canCreate && <section className="card p-5">
      <div className="mb-4 flex items-center gap-2"><FatCowIcon name="creditcards" size={20} className="text-brand-600"/><h2 className="font-semibold">Cadastrar nova comanda</h2></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_180px_220px_auto]"><div><label htmlFor="command-field-1" className="mb-1 block text-xs">Código RFID</label><input id="command-field-1" className="w-full" value={cardCode} onChange={(event) => setCardCode(event.target.value)} placeholder="Aproxime ou digite o código"/></div><div><label htmlFor="command-field-2" className="mb-1 block text-xs">Carga inicial</label><input id="command-field-2" className="w-full" type="number" min="0" step="0.01" value={initialValue || ''} onChange={(event) => setInitialValue(Number(event.target.value))}/></div><div><label htmlFor="command-field-3" className="mb-1 block text-xs">Forma de pagamento</label><select id="command-field-3" className="w-full" value={initialMethod} onChange={(event) => setInitialPaymentMethod(event.target.value)} disabled={initialValue <= 0}>{!paymentMethods.length && <option value="">Nenhuma forma disponível</option>}{paymentMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><button className="btn-primary self-end disabled:opacity-50" disabled={busy} onClick={create}><span className="flex items-center gap-2"><FatCowIcon name="add" size={17}/> Cadastrar</span></button></div>
    </section>}

    {canUpdate && editing && <section className="card border-brand-200 p-5"><h2 className="font-semibold">{editing.operation === 'ADD' ? 'Adicionar crédito' : 'Definir saldo'} · {editing.label}</h2><div className={`mt-3 grid gap-3 ${editing.operation === 'ADD' ? 'md:grid-cols-[160px_210px_1fr_auto]' : 'md:grid-cols-[180px_1fr_auto]'}`}><input aria-label="Valor" type="number" min="0" step="0.01" value={amount || ''} onChange={(event) => setAmount(Number(event.target.value))} placeholder="Valor"/>{editing.operation === 'ADD' && <select aria-label="Forma de pagamento" value={rechargeMethod} onChange={(event) => setPaymentMethod(event.target.value)}>{!paymentMethods.length && <option value="">Nenhuma forma disponível</option>}{paymentMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}<input aria-label="Motivo obrigatório" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Motivo obrigatório"/><div className="flex gap-2"><button className="btn-primary disabled:opacity-50" disabled={busy} onClick={saveValue}>{busy ? 'Salvando...' : 'Confirmar'}</button><button className="btn-secondary" onClick={() => setEditing(null)}>Cancelar</button></div></div></section>}

    <section className="card overflow-hidden"><div className="card-header flex items-center justify-between"><div><h2 className="font-semibold">Comandas recarregáveis</h2><p className="text-xs text-surface-500">Créditos disponíveis e histórico de movimentações</p></div><button aria-label="Atualizar comandas" className="btn-secondary" onClick={() => void load()}><FatCowIcon name="arrow_refresh" size={16}/>Atualizar</button></div>
      {loadError && <Notice tone="error" className="m-4">Não foi possível atualizar as comandas. Confira sua conexão e tente novamente. Os dados exibidos podem estar desatualizados.</Notice>}
      <div className="p-4"><label htmlFor="command-search" className="mb-1 block text-sm">Buscar ou bipar cartão</label><input id="command-search" ref={searchRef} inputMode="numeric" autoComplete="off" className="w-full max-w-md" placeholder="Digite ou aproxime o cartão" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }}/></div>
      {!loading && !loadError && <ResultsSummary className="px-4 pb-3" filters={search.trim() ? [`Busca: “${search.trim()}”`] : []} total={filteredCommands.length} singular="comanda" plural="comandas" />}
      <div className="divide-y">{visibleCommands.map((command) => <article key={command.id} className="p-4 lg:p-5"><div className="flex flex-wrap items-center justify-between gap-4"><button type="button" aria-expanded={selectedId === command.id} className="flex items-center gap-3 rounded-sm text-left" onClick={() => { setSelectedId(selectedId === command.id ? null : command.id); setPurchasePage(1); }}><span className="rounded-sm bg-brand-50 p-2.5 text-brand-600"><FatCowIcon name="creditcards" size={20}/></span><span><span className="block font-semibold">Cartão {command.cardCode}</span><span className="block text-xl font-bold text-emerald-700">{money(command.totalAmount)}</span><span className="text-sm text-brand-700">{selectedId === command.id ? 'Fechar compras' : 'Ver compras'}</span></span></button>{canUpdate && <div className="flex flex-wrap items-center gap-2"><button className="btn-primary" onClick={() => { setEditing({ id: command.id, operation: 'ADD', label: command.cardCode }); setAmount(0); setPaymentMethod('PIX'); setReason('Recarga da comanda'); }}><FatCowIcon name="add" size={16}/>Adicionar crédito</button><button className="btn-secondary" onClick={() => { setEditing({ id: command.id, operation: 'SET', label: command.cardCode }); setAmount(Number(command.totalAmount)); setReason('Ajuste manual de saldo'); }}><FatCowIcon name="pencil" size={16}/>Definir saldo</button><select aria-label={`Situação do cartão ${command.cardCode}`} className="py-2" value={command.status} onChange={(event) => void updateStatus(command.id, event.target.value)}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>}</div>
        {selectedId === command.id && <div className="mt-4 rounded-sm border border-surface-200 p-4"><h3 className="font-semibold">Compras do cartão</h3>{purchaseLoading && <p role="status" className="py-3 text-sm">Carregando compras...</p>}{purchaseError && <Notice tone="error">{purchaseError} <button className="underline" onClick={() => { setSelectedId(null); setTimeout(() => setSelectedId(command.id), 0); }}>Tentar novamente</button></Notice>}{!purchaseLoading && !purchaseError && !purchases.length && <p className="py-3 text-sm text-surface-600">Nenhuma compra neste cartão.</p>}{purchases.map((sale: any) => <div key={sale.id} className="border-b border-surface-100 py-3 text-sm"><p className="font-semibold">Venda #{sale.number} · {money(sale.totalAmount)} · {sale.status === 'ESTORNADA' ? 'Estornada' : 'Concluída'}</p><p className="text-surface-600">{new Date(sale.createdAt).toLocaleString('pt-BR')} · {sale.location.name}</p><ul className="mt-2 list-inside list-disc">{sale.items.map((item: any, index: number) => <li key={index}>{productLabel(item.product)} · {item.quantity} {item.product.unit} · {money(item.total)}</li>)}</ul></div>)}{!purchaseLoading && !purchaseError && <div className="pt-3"><Pagination page={purchasePage} pages={purchasePages} total={purchaseTotal} onChange={setPurchasePage}/></div>}</div>}
        {selectedId === command.id && <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold">Extrato do cartão</summary>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm">De<input type="date" value={statementFrom} onChange={(event) => setStatementFrom(event.target.value)}/></label>
            <label className="grid gap-1 text-sm">Até<input type="date" min={statementFrom || undefined} value={statementTo} onChange={(event) => setStatementTo(event.target.value)}/></label>
            <PdfButton label="Extrato em PDF" report={async () => {
              if (statementFrom && statementTo && statementFrom > statementTo) throw new Error('Informe um período válido.');
              return commandStatementPdf(await api.getCommandStatement(command.id, statementFrom, statementTo), statementFrom, statementTo);
            }}/>
          </div>
        </details>}
        {selectedId === command.id && !!command.movements?.length && <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold">Outras movimentações recentes</summary><div className="mt-4 overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left text-surface-400"><th className="py-2">Data</th><th>Operação</th><th>Pagamento</th><th>Valor</th><th>Saldo</th><th>Responsável</th><th>Motivo</th><th>Comprovante</th></tr></thead><tbody>{command.movements.map((movement: any) => <tr key={movement.id} className="border-t"><td className="py-2">{new Date(movement.createdAt).toLocaleString('pt-BR')}</td><td>{movementLabels[movement.type] || movement.type}</td><td>{movement.paymentLabel || (movement.paymentMethod ? paymentMethodLabels[movement.paymentMethod] || movement.paymentMethod : '—')}</td><td className={Number(movement.movedValue) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{money(movement.movedValue)}</td><td>{money(movement.newValue)}</td><td>{movement.user.name}</td><td>{movement.reason}{movement.sale && ` · Venda #${movement.sale.number}`}</td><td>{movement.type === 'RECARGA' && <button className="btn-secondary" onClick={() => void api.getRechargeReceipt(movement.id).then(setReceipt).catch((err) => showToast('error', err.message))}>Ver comprovante</button>}</td></tr>)}</tbody></table></div></details>}
      </article>)}{!loading && !loadError && !filteredCommands.length && <p className="p-10 text-center text-surface-400">{emptyResults(!!search.trim(), 'Ainda não há comandas cadastradas.')}</p>}{loading && <p className="p-10 text-center text-surface-400">Carregando...</p>}</div>
      <div className="p-4"><Pagination page={page} pages={pages} total={filteredCommands.length} onChange={setPage}/></div>
    </section>
  </div>;
}
import { productLabel } from '../lib/productLabel';
