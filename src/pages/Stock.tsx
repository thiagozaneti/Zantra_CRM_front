import Notice from '../components/Notice';
import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import FatCowIcon from '../components/FatCowIcon';
import { hasActionPermission } from '../components/Layout';
import { quantityStep } from '../lib/quantity';
import PageHeader from '../components/PageHeader';
import { displayPeriod, emptyResults, ResultsSummary } from '../components/DataControls';
import { useAuth } from '../context/AuthContext';
import { preferredWorkLocation } from '../lib/workLocation';

export default function Stock() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [stocks, setStocks] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [fLocationId, setFLocationId] = useState(() => preferredWorkLocation(user?.workLocation));
  const [fCategory, setFCategory] = useState('');
  const [fProductId, setFProductId] = useState('');
  const [search, setSearch] = useState('');
  const [atDate, setAtDate] = useState('');
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustForm, setAdjustForm] = useState({ productId: '', locationId: '', newQty: 0, minStock: 0, reason: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const canAdjust = hasActionPermission('stock:adjust');
  const canSetMinimum = hasActionPermission('stock:minima');
  const selectedAdjustmentProduct = products.find((product) => product.id === adjustForm.productId);
  useEffect(() => { loadStock(); }, [fLocationId, fCategory, fProductId, atDate]);
  useEffect(() => { loadRefs(); }, []);

  const loadStock = async () => {
    try {
      setLoading(true);
      setLoadError('');
      const params = new URLSearchParams();
      if (fLocationId) params.set('locationId', fLocationId);
      if (fCategory) params.set('category', fCategory);
      if (fProductId) params.set('productId', fProductId);
      if (atDate) params.set('atDate', atDate);
      const result = await api.getStock(params.toString());
      setStocks(result);
    } catch (err: any) { console.error(err); setLoadError('Não foi possível carregar o estoque. Confira a conexão e tente novamente.'); }
    finally { setLoading(false); }
  };

  const loadRefs = async () => {
    try {
      const [locs, prods] = await Promise.all([
        api.getReferenceLocations(),
        api.getReferenceProducts(),
      ]);
      setLocations(Array.isArray(locs) ? locs : (locs?.data || []));
      setProducts(Array.isArray(prods) ? prods : (prods?.data || []));
    } catch (err) { console.error(err); }
  };

  const handleAdjust = async () => {
    if (!adjustForm.productId || !adjustForm.locationId || !adjustForm.reason) {
      setError('Preencha todos os campos'); return;
    }
    setSaving(true); setError('');
    try {
      await api.adjustStock(adjustForm);
      if (canSetMinimum) {
        try { await api.setStockMinimum({ productId: adjustForm.productId, locationId: adjustForm.locationId, quantity: adjustForm.minStock }); }
        catch { setShowAdjustModal(false); showToast('warning', 'O estoque foi ajustado, mas não foi possível salvar o estoque mínimo. Confira o saldo antes de tentar novamente.'); await loadStock(); return; }
      }
      showToast('success', 'Estoque ajustado com sucesso!');
      setShowAdjustModal(false); loadStock();
    } catch (err: any) { setError(err.message); showToast('error', err.message); }
    finally { setSaving(false); }
  };

  const openAdjust = (stock?: any) => {
    if (stock) {
      setAdjustForm({ productId: stock.product.id, locationId: stock.location.id, newQty: stock.quantity, minStock: stock.effectiveMinStock ?? stock.product.minStock ?? 0, reason: '' });
    } else {
      setAdjustForm({ productId: '', locationId: preferredWorkLocation(user?.workLocation), newQty: 0, minStock: 0, reason: '' });
    }
    setShowAdjustModal(true); setError('');
  };

  // Group stocks by product for matrix view
  const searchTerm = search.trim().toLocaleLowerCase('pt-BR');
  const filteredStocks = stocks.filter((stock) => !searchTerm || [productLabel(stock.product), stock.product.sku, stock.product.barcode].some((value) => value?.toLocaleLowerCase('pt-BR').includes(searchTerm)));
  const matrix = filteredStocks.reduce((acc: any, s: any) => {
    const key = s.product.id;
    if (!acc[key]) acc[key] = { product: s.product, locations: {} };
    acc[key].locations[s.location.id] = { quantity: s.quantity, location: s.location, effectiveMinStock: s.effectiveMinStock, product: s.product };
    return acc;
  }, {});

  const activeLocations = locations.filter((l: any) => l.active);
  const locationName = locations.find((location) => location.id === fLocationId)?.name;
  const stockFilters = [
    fLocationId && (locationName || 'Local selecionado'),
    atDate && `Posição em ${displayPeriod(atDate, atDate)}`,
    fCategory && `Categoria: ${fCategory}`,
    fProductId && `Produto: ${products.find((product) => product.id === fProductId)?.name || 'selecionado'}`,
    searchTerm && `Busca: “${search.trim()}”`,
  ].filter(Boolean);
  const emptyStock = emptyResults(stockFilters.length > 0, 'Ainda não há itens em estoque.');

  return (
    <div className="space-y-6">
      {loadError && <Notice tone="error">{loadError} <button className="font-semibold underline" onClick={loadStock}>Tentar novamente</button></Notice>}
      <PageHeader title="Estoque" context={locationName} description="Visualização em matriz por produto e local" actions={
        canAdjust && !atDate && <button onClick={() => openAdjust()} className="btn-primary">
          <FatCowIcon name="cog" size={18} /> Ajustar Estoque
        </button>
      } />

      {/* Filters */}
      <div className="card">
        <div className="card-body">
          <div className="mb-4"><label htmlFor="stock-search" className="block text-sm font-medium text-surface-700 mb-1">Buscar produto</label><input id="stock-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nome, SKU ou código de barras" className="w-full" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label htmlFor="stock-filter-location" className="block text-xs font-medium text-surface-500 mb-1.5">Local</label>
              <select id="stock-filter-location" value={fLocationId} onChange={(e) => setFLocationId(e.target.value)} className="w-full">
                <option value="">Todos</option>
                {locations.map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div><label htmlFor="stock-filter-date" className="block text-xs font-medium text-surface-500 mb-1.5">Posição em</label><input id="stock-filter-date" type="date" value={atDate} onChange={(e) => setAtDate(e.target.value)} className="w-full" /></div>
            <div>
              <label htmlFor="stock-filter-category" className="block text-xs font-medium text-surface-500 mb-1.5">Categoria</label>
              <input id="stock-filter-category" value={fCategory} onChange={(e) => setFCategory(e.target.value)} placeholder="Filtrar por categoria" className="w-full" />
            </div>
            <div>
              <label htmlFor="stock-filter-product" className="block text-xs font-medium text-surface-500 mb-1.5">Produto</label>
              <select id="stock-filter-product" value={fProductId} onChange={(e) => setFProductId(e.target.value)} className="w-full">
                <option value="">Todos</option>
                {products.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile stock list */}
      {!loading && !loadError && <ResultsSummary filters={stockFilters} total={Object.keys(matrix).length} singular="produto" plural="produtos" />}
      <div className="lg:hidden space-y-3">
        {loading ? (
          <div className="text-center py-12 text-surface-400">Carregando...</div>
        ) : Object.keys(matrix).length === 0 ? (
          <div className="text-center py-12 text-surface-600">{loadError ? 'Não foi possível carregar o estoque.' : emptyStock}</div>
        ) : Object.values(matrix).map((row: any) => (
          <div key={row.product.id} className="card p-4">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="font-medium text-surface-900">{productLabel(row.product)}</p>
                <p className="text-xs text-surface-500">{row.product.category || 'Sem categoria'}</p>
              </div>
              {canAdjust && !atDate && !row.product.deletedAt && activeLocations.length > 0 && <button
                onClick={() => openAdjust(Object.values(row.locations)[0] || { product: row.product, location: activeLocations[0], quantity: 0 })}
                className="text-xs text-brand-600 font-medium"
              >
                Ajustar
              </button>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {activeLocations.map((l: any) => {
                const cell = row.locations[l.id];
                const qty = cell?.quantity || 0;
                const minimum = cell?.effectiveMinStock ?? row.product.minStock;
                const isLow = minimum > 0 && qty <= minimum;
                return (
                  <button
                    key={l.id}
                    onClick={() => canAdjust && !atDate && !row.product.deletedAt && openAdjust(cell || { product: row.product, location: l, quantity: 0, effectiveMinStock: row.product.minStock })}
                    className={`p-2 rounded-sm text-left ${
                      isLow ? 'bg-red-50 border border-red-200' :
                      qty > 0 ? 'bg-surface-50 border border-surface-200' :
                      'bg-surface-50 border border-surface-100'
                    }`}
                  >
                    <p className="text-xs text-surface-500 truncate">{l.name}</p>
                    <p className={`font-semibold ${isLow ? 'text-red-600' : 'text-surface-900'}`}>
                      {qty} {row.product.unit}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop stock matrix */}
      <div className="hidden card overflow-hidden lg:block">
        <div className="sticky-table-scroll" role="region" aria-label="Tabela de estoque por local" tabIndex={0}>
          <table className="stock-matrix w-full text-sm">
            <thead>
              <tr className="border-b border-surface-200 bg-surface-50">
                <th scope="col" className="stock-product min-w-36 border-r px-4 py-3 text-left">Produto</th>
                <th className="text-left px-4 py-3 text-surface-600 font-medium text-xs uppercase">Categoria</th>
                {activeLocations.map((l: any) => (
                  <th key={l.id} className="numeric min-w-[120px] px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {l.type === 'CAMARA_FRIA' ? <FatCowIcon name="building" size={14} /> : null}
                      {l.name}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading && Object.keys(matrix).length === 0 && <tr><td colSpan={activeLocations.length + 2} className="px-4 py-8 text-center text-surface-600">{loadError ? 'Não foi possível carregar o estoque.' : emptyStock}</td></tr>}
              {Object.values(matrix).map((row: any) => (
                <tr key={row.product.id} className="border-b border-surface-100 hover:bg-surface-50">
                  <td className="stock-product border-r px-4 py-3">
                    <div className="font-medium text-surface-900">{productLabel(row.product)}</div>
                    <div className="text-xs text-surface-500">{row.product.unit}</div>
                  </td>
                  <td className="px-4 py-3 text-surface-600">{row.product.category || '-'}</td>
                  {activeLocations.map((l: any) => {
                    const cell = row.locations[l.id];
                    const qty = cell?.quantity || 0;
                    const minimum = cell?.effectiveMinStock ?? row.product.minStock;
                    const isLow = minimum > 0 && qty <= minimum;
                    return (
                      <td key={l.id} className="numeric px-4 py-3">
                        <button
                          onClick={() => canAdjust && !atDate && !row.product.deletedAt && openAdjust(cell || { product: row.product, location: l, quantity: 0, effectiveMinStock: row.product.minStock })}
                          className={`px-3 py-1.5 rounded-sm text-sm font-medium transition-colors ${
                            isLow ? 'bg-red-100 text-red-700 hover:bg-red-200' :
                            qty > 0 ? 'text-surface-900 hover:bg-surface-200' :
                            'text-surface-500 hover:bg-surface-100'
                          }`}
                        >
                          {qty}
                          {isLow && <FatCowIcon name="error" size={12} className="inline ml-1" />}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Modal */}
      {showAdjustModal && (
        <div className="fixed inset-0 bg-black/40 flex items-end lg:items-center justify-center z-50 ">
          <div className="bg-white w-full lg:max-w-md lg:rounded-sm max-h-[95vh] lg:max-h-[90vh] overflow-hidden rounded-t-sm lg:rounded-sm">
            <div className="flex justify-between items-center px-6 py-4 border-b border-surface-200">
              <h2 className="text-lg font-semibold text-surface-900">Ajustar Estoque</h2>
              <button onClick={() => setShowAdjustModal(false)} className="text-surface-400 hover:text-surface-600 p-1"><FatCowIcon name="cross" size={20} /></button>
            </div>
            <div className="p-4 lg:p-6 space-y-4 overflow-y-auto max-h-[80vh]">
              {error && <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-sm text-sm">{error}</div>}
              <div>
                <label htmlFor="stock-adjust-product" className="block text-sm font-medium text-surface-700 mb-1.5">Produto *</label>
                <select id="stock-adjust-product" value={adjustForm.productId} onChange={(e) => setAdjustForm({ ...adjustForm, productId: e.target.value })} className="w-full">
                  <option value="">Selecione...</option>
                  {products.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="stock-adjust-location" className="block text-sm font-medium text-surface-700 mb-1.5">Local *</label>
                <select id="stock-adjust-location" value={adjustForm.locationId} onChange={(e) => setAdjustForm({ ...adjustForm, locationId: e.target.value })} className="w-full">
                  <option value="">Selecione...</option>
                  {locations.map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="stock-adjust-quantity" className="block text-sm font-medium text-surface-700 mb-1.5">Nova quantidade *</label>
                <input id="stock-adjust-quantity" type="number" min="0" step={quantityStep(selectedAdjustmentProduct?.unit)} value={adjustForm.newQty ?? ''} onChange={(e) => setAdjustForm({ ...adjustForm, newQty: Number(e.target.value) })} className="w-full" />
              </div>
              {canSetMinimum && <div><label htmlFor="stock-adjust-minimum" className="block text-sm font-medium text-surface-700 mb-1.5">Estoque mínimo neste local *</label><input id="stock-adjust-minimum" type="number" min="0" step={quantityStep(selectedAdjustmentProduct?.unit)} value={adjustForm.minStock} onChange={(e) => setAdjustForm({ ...adjustForm, minStock: Number(e.target.value) })} className="w-full" /></div>}
              <div>
                <label htmlFor="stock-adjust-reason" className="block text-sm font-medium text-surface-700 mb-1.5">Justificativa *</label>
                <textarea id="stock-adjust-reason" value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} className="w-full" rows={3} placeholder="Descreva o motivo do ajuste..." />
              </div>
            </div>
            <div className="flex gap-3 px-4 lg:px-6 py-4 border-t border-surface-200 bg-surface-50 sticky bottom-0">
              <button onClick={() => setShowAdjustModal(false)} className="btn-secondary flex-1 lg:flex-none">Cancelar</button>
              <button onClick={handleAdjust} disabled={saving} className="btn-primary flex-1 lg:flex-none disabled:opacity-50">{saving ? 'Salvando...' : 'Confirmar Ajuste'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
import { productLabel } from '../lib/productLabel';
