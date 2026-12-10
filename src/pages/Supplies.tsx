import Notice from '../components/Notice';
import { useEffect, useRef, useState } from 'react';
import FatCowIcon from '../components/FatCowIcon';
import { api } from '../lib/api';
import { hasActionPermission } from '../components/Layout';
import { useToast } from '../components/Toast';
import { useConfirm } from '../components/ConfirmDialog';
import { quantityStep } from '../lib/quantity';
import { useAuth } from '../context/AuthContext';
import { preferredWorkLocation } from '../lib/workLocation';

const statusLabels: Record<string, string> = { SOLICITADA: 'Aguardando resposta', EM_PREPARACAO: 'Aceito / em separação', ENVIADA: 'Enviado', RECEBIDA: 'Recebido', REJEITADA: 'Recusado', CANCELADA: 'Cancelado' };
const statusColors: Record<string, string> = { SOLICITADA: 'bg-amber-50 text-amber-700', EM_PREPARACAO: 'bg-blue-50 text-blue-700', ENVIADA: 'bg-purple-50 text-purple-700', RECEBIDA: 'bg-emerald-50 text-emerald-700', REJEITADA: 'bg-red-50 text-red-700', CANCELADA: 'bg-surface-100 text-surface-600' };

export default function Supplies() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ sourceId: '', destinationId: '', notes: '', items: [] as any[] });
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingRequest, setSavingRequest] = useState(false);
  const saving = useRef(false);
  const acting = useRef(false);
  const canCreate = hasActionPermission('supplies:create');
  const canManage = hasActionPermission('supplies:manage');
  const { showToast } = useToast();
  const { confirm, prompt } = useConfirm();
  const userLocationIds = user?.locations?.length ? user.locations.map((location) => location.id) : (user?.assignedLocationId ? [user.assignedLocationId] : []);
  const manager = user?.role === 'ADMINISTRADOR' || user?.role === 'GERENTE';

  const load = async () => { try { setLoading(true); setLoadError(''); const result = await api.getSupplyRequests(); setRequests(result.data); } catch { setLoadError('Não foi possível carregar as solicitações. Tente novamente.'); } finally { setLoading(false); } };
  useEffect(() => { load(); Promise.all([api.getReferenceLocations(), api.getReferenceProducts()]).then(([locs, prods]) => { setLocations(locs); setProducts(prods); }).catch(() => showToast('error', 'Não foi possível carregar os locais e produtos. Atualize a página para tentar novamente.')); }, []);
  const addItem = () => setForm({ ...form, items: [...form.items, { productId: '', quantity: 1 }] });
  const save = async () => {
    if (saving.current) return;
    if (!form.sourceId || !form.destinationId) return setError('Selecione de qual local está solicitando e para qual local será enviado');
    saving.current = true;
    setSavingRequest(true);
    try { await api.createSupplyRequest(form); setShowModal(false); showToast('success', 'Solicitação enviada ao local responsável'); load(); } catch (err: any) { setError(err.message); } finally { saving.current = false; setSavingRequest(false); }
  };
  const act = async (request: any, action: string) => {
    if (acting.current) return;
    acting.current = true;
    try {
    let message: string | undefined;
    if (action === 'reject') {
      message = await prompt({ title: `Recusar solicitação #${request.number}`, message: 'Informe por que o local não poderá atender. A justificativa será enviada ao solicitante.', label: 'Motivo da recusa', placeholder: 'Ex.: item sem saldo, quantidade indisponível ou previsão de reposição', confirmText: 'Recusar solicitação', type: 'danger' }) || undefined;
      if (!message) return;
    } else {
      const labels: Record<string, string> = { accept: 'Aceitar e iniciar separação', send: 'Confirmar envio', receive: 'Confirmar recebimento', cancel: 'Cancelar solicitação' };
      const ok = await confirm({ title: labels[action], message: `Confirma esta ação na solicitação #${request.number}?`, confirmText: 'Confirmar', type: action === 'cancel' ? 'danger' : 'info' });
      if (!ok) return;
    }
    try { await api.updateSupplyRequest(request.id, action, message); showToast('success', action === 'reject' ? 'Solicitação recusada e solicitante avisado' : 'Solicitação atualizada'); load(); } catch (err: any) { showToast('error', err.message); }
    } finally { acting.current = false; }
  };

  return <div className="space-y-5">
    <div className="flex items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold">Abastecimento</h1><p className="text-sm text-surface-500">Pedidos direcionados entre locais, com aceite e confirmação</p></div>{canCreate && <button className="btn-primary flex gap-2" onClick={() => { setForm({ sourceId: '', destinationId: preferredWorkLocation(user?.workLocation, 'allowsTransferDestination'), notes: '', items: [{ productId: '', quantity: 1 }] }); setError(''); setShowModal(true); }}><FatCowIcon name="add" size={17}/>Nova solicitação</button>}</div>
    <div className="grid gap-3">{requests.map((request) => {
      const sourceResponsible = manager || (canManage && userLocationIds.includes(request.source?.id));
      const destinationResponsible = manager || userLocationIds.includes(request.destination.id);
      const requester = request.requestedBy.id === user?.id;
      return <div key={request.id} className="rounded-sm border bg-white p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">Solicitação #{request.number}</p><p className="text-sm text-surface-600 mt-0.5"><strong>{request.source?.name}</strong> → <strong>{request.destination.name}</strong></p><p className="text-xs text-surface-500 mt-1">Solicitado por {request.requestedBy.name}{request.handledBy ? ` • Respondido por ${request.handledBy.name}` : ''}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusColors[request.status]}`}>{statusLabels[request.status]}</span></div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">{request.items.map((item: any) => <span key={item.id} className="rounded bg-surface-100 px-2 py-1">{productLabel(item.product)}: {item.quantity} {item.product.unit}</span>)}</div>
        {request.notes && <p className="mt-3 text-sm text-surface-600"><strong>Observação:</strong> {request.notes}</p>}
        {request.responseMessage && <div className={`mt-3 rounded-sm border p-3 text-sm ${request.status === 'REJEITADA' ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}><strong>Resposta do local:</strong> {request.responseMessage}</div>}
        {!request.source && request.status === 'SOLICITADA' && <p className="mt-3 rounded-sm bg-amber-50 p-3 text-sm text-amber-700">Solicitação antiga sem origem definida. Cancele-a e abra um novo pedido direcionado.</p>}
        <div className="mt-4 flex flex-wrap gap-2">{request.source && request.status === 'SOLICITADA' && sourceResponsible && <><button className="btn-primary" onClick={() => act(request, 'accept')}>Aceitar e separar</button><button className="btn-secondary text-red-600" onClick={() => act(request, 'reject')}>Recusar / sem estoque</button></>}{request.status === 'SOLICITADA' && (requester || manager) && <button className="btn-secondary" onClick={() => act(request, 'cancel')}>Cancelar pedido</button>}{request.status === 'EM_PREPARACAO' && sourceResponsible && <button className="btn-primary" onClick={() => act(request, 'send')}>Confirmar envio</button>}{request.status === 'ENVIADA' && destinationResponsible && <button className="btn-primary" onClick={() => act(request, 'receive')}>Confirmar recebimento</button>}</div>
      </div>;
    })}</div>
    {loadError && <Notice tone="error">{loadError} <button className="font-semibold underline" onClick={load}>Tentar novamente</button></Notice>}
    {loading && <p className="text-sm text-surface-600">Carregando solicitações...</p>}
    {!loading && !loadError && !requests.length && <div className="rounded-sm border border-dashed bg-white py-12 text-center text-surface-500">Nenhuma solicitação de abastecimento encontrada.</div>}
    {showModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><div className="w-full max-w-lg rounded-sm bg-white "><div className="flex justify-between border-b p-4"><h2 className="font-semibold">Nova solicitação</h2><button onClick={() => setShowModal(false)}><FatCowIcon name="cross" size={19}/></button></div><div className="max-h-[70vh] space-y-4 overflow-auto p-5">{error && <p className="rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>}<div className="grid sm:grid-cols-2 gap-3"><div><label htmlFor="supplies-field-1" className="text-sm">Solicitar de *</label><select id="supplies-field-1" className="mt-1 w-full" value={form.sourceId} onChange={(e) => setForm({ ...form, sourceId: e.target.value })}><option value="">Selecione a origem...</option>{locations.filter((location) => location.allowsTransferOrigin && location.id !== form.destinationId).map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></div><div><label htmlFor="supplies-field-2" className="text-sm">Entregar em *</label><select id="supplies-field-2" className="mt-1 w-full" value={form.destinationId} onChange={(e) => setForm({ ...form, destinationId: e.target.value })}><option value="">Selecione o destino...</option>{locations.filter((location) => location.allowsTransferDestination && location.id !== form.sourceId).map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></div></div>{form.items.map((item, index) => { const product = products.find((row) => row.id === item.productId); return <div key={index} className="grid grid-cols-[1fr_110px_32px] gap-2"><select aria-label={`Produto ${index + 1}`} value={item.productId} onChange={(e) => setForm({ ...form, items: form.items.map((row, i) => i === index ? { ...row, productId: e.target.value } : row) })}><option value="">Produto...</option>{products.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select><input aria-label={`Quantidade do produto ${index + 1}`} type="number" min={quantityStep(product?.unit)} step={quantityStep(product?.unit)} value={item.quantity} onChange={(e) => setForm({ ...form, items: form.items.map((row, i) => i === index ? { ...row, quantity: Number(e.target.value) } : row) })}/><button aria-label={`Remover produto ${index + 1}`} onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== index) })}><FatCowIcon name="cross" size={16}/></button></div>})}<button className="text-sm text-brand-600" onClick={addItem}>+ Adicionar produto</button><textarea aria-label="Observações ou urgência do pedido" className="w-full" rows={2} placeholder="Observações ou urgência do pedido" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></div><div className="flex justify-end gap-2 border-t p-4"><button className="btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button><button className="btn-primary disabled:opacity-50" disabled={savingRequest} onClick={save}>{savingRequest ? 'Enviando...' : 'Enviar solicitação'}</button></div></div></div>}
  </div>;
}
import { productLabel } from '../lib/productLabel';
