import { FormEvent, useEffect, useRef, useState } from 'react';
import FatCowIcon from '../../components/FatCowIcon';
import Notice from '../../components/Notice';
import { Material, MaterialOptions, MovementType, materialsApi } from '../../lib/materialsApi';
import { quantityStep } from '../../lib/quantity';

export function MaterialForm({ material, options, busy, save, close }: {
  material: Material | null; options: MaterialOptions; busy: boolean;
  save: (data: Omit<Material, 'id'>) => void; close: () => void;
}) {
  const [form, setForm] = useState({
    code: material?.code || '', name: material?.name || '', unit: material?.unit || 'un', active: material?.active ?? true,
  });
  return <form className="space-y-4 border border-surface-200 bg-white p-4" aria-label="Cadastro de material" onSubmit={(event) => {
    event.preventDefault();
    if (!busy) save(form);
  }}>
    <h2 className="font-semibold">{material ? 'Editar material' : 'Novo material'}</h2>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">Código<input autoFocus required maxLength={50} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Nome do material<input required maxLength={200} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Unidade<select required value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })}>
        {options.units.map((unit) => <option key={unit.symbol} value={unit.symbol}>{unit.label} ({unit.symbol})</option>)}
      </select></label>
    </div>
    {material && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })}/> Material ativo</label>}
    <FormActions busy={busy} close={close}/>
  </form>;
}

function FormActions({ busy, close, disabled = false }: { busy: boolean; close: () => void; disabled?: boolean }) {
  return <div className="flex flex-wrap items-center justify-end gap-2 border-t border-surface-200 pt-3">
    <button type="button" disabled={busy} className="btn-secondary" onClick={close}>Cancelar</button>
    <button type="submit" disabled={busy || disabled} className="btn-primary"><FatCowIcon name="tick_button" size={16}/>{busy ? 'Salvando...' : 'Gravar'}</button>
  </div>;
}

export function MovementForm({ type, options, workLocationId, busy, save, close }: {
  type: MovementType; options: MaterialOptions; workLocationId?: string; busy: boolean;
  save: (data: object) => void; close: () => void;
}) {
  const entry = type === 'ENTRADA';
  const transfer = type === 'TRANSFERENCIA';
  const locations = options.locations.filter((location) => {
    if (entry) return location.acceptsEntry;
    if (transfer) return location.allowsTransferOrigin;
    return location.allowsConsumption;
  });
  const local = locations.find((location) => location.id === workLocationId);
  const [locationId, setLocationId] = useState(local?.id || '');
  const [materialId, setMaterialId] = useState('');
  const [destinationKind, setDestinationKind] = useState('registered');
  const [destinationId, setDestinationId] = useState('');
  const [destinationText, setDestinationText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [balance, setBalance] = useState<{ materialId: string; quantity: string }[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const quantityRef = useRef<HTMLInputElement>(null);
  const freeDestination = transfer && destinationKind === 'free';

  useEffect(() => {
    if (entry || !locationId) return;
    const abort = new AbortController();
    materialsApi.available(locationId, abort.signal).then((data) => { if (!abort.signal.aborted) setBalance(data); })
      .catch((err: Error) => { if (!abort.signal.aborted) setLoadError(err.message); });
    return () => abort.abort();
  }, [entry, locationId]);

  const materials = entry ? options.materials : options.materials.filter((item) => balance?.some((stock) => stock.materialId === item.id));
  const material = materials.find((item) => item.id === materialId);
  const available = balance?.find((item) => item.materialId === materialId)?.quantity;
  const quantityValue = Number(quantity);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || !material) return;
    const data = {
      type, materialId, quantity: quantityValue, note: note.trim() || undefined,
      originId: entry ? undefined : locationId,
      destinationId: entry ? locationId : (transfer && !freeDestination ? destinationId : undefined),
      destinationText: freeDestination ? destinationText.trim() : undefined,
      requiresConfirmation: transfer && !freeDestination && confirm,
    };
    save(data);
  };
  let heading = 'Nova transferência';
  if (entry) heading = 'Registrar entrada';
  if (type === 'BAIXA') heading = 'Registrar baixa';
  let localLabel = 'Local de origem';
  if (entry) localLabel = 'Local de recebimento';
  if (type === 'BAIXA') localLabel = 'Local da baixa';

  return <form className="space-y-4 border border-surface-200 bg-white p-4" aria-label={heading} onSubmit={submit}>
    <h2 className="font-semibold">{heading}</h2>
    {loadError && <Notice tone="error">{loadError}</Notice>}
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">{localLabel}<select autoFocus required value={locationId} onChange={(event) => {
        setLocationId(event.target.value); setMaterialId(''); setBalance(null); setLoadError(''); setQuantity('');
        if (event.target.value === destinationId) setDestinationId('');
      }}>
        <option value="">Selecione</option>
        {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
      </select></label>
      <label className="grid gap-1 text-sm">Material<select required disabled={!entry && (!locationId || !balance)} value={materialId}
        onChange={(event) => { setMaterialId(event.target.value); setQuantity(''); if (event.target.value) quantityRef.current?.focus(); }}>
        <option value="">Selecione</option>
        {materials.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
      </select></label>
      <label className="grid gap-1 text-sm">Quantidade<input ref={quantityRef} required type="number" min={quantityStep(material?.unit)} step={quantityStep(material?.unit)}
        max={available ?? 999999999} value={quantity} onChange={(event) => setQuantity(event.target.value)}/></label>
    </div>
    {available !== undefined && <p className="text-sm text-surface-700">Saldo na origem: <strong>{formatQuantity(available)} {material?.unit}</strong></p>}
    {!entry && locationId && balance?.length === 0 && <Notice tone="info">Não há saldo de materiais neste local.</Notice>}
    {transfer && <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Tipo de destino<select value={destinationKind} onChange={(event) => {
        setDestinationKind(event.target.value); setConfirm(false);
      }}><option value="registered">Local cadastrado</option><option value="free">Destino não cadastrado</option></select></label>
      {freeDestination
        ? <label className="grid gap-1 text-sm">Destino informado<input required minLength={3} maxLength={200} value={destinationText} onChange={(event) => setDestinationText(event.target.value)} placeholder="Ex.: Evento externo — equipe de manutenção"/></label>
        : <label className="grid gap-1 text-sm">Local de destino<select required value={destinationId} onChange={(event) => setDestinationId(event.target.value)}>
          <option value="">Selecione</option>
          {options.locations.filter((location) => location.allowsTransferDestination && location.id !== locationId).map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
        </select></label>}
    </div>}
    {freeDestination && <Notice tone="info">A quantidade sai do estoque de origem. O destino digitado fica no histórico e não cria um local nem saldo no ERP.</Notice>}
    {transfer && !freeDestination && <div className="space-y-1">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)}/> Movimentar o saldo só após confirmar o recebimento
      </label>
      {confirm && <p className="text-sm text-surface-600">A solicitação não reserva saldo. O estoque será conferido novamente na confirmação.</p>}
    </div>}
    <label className="grid gap-1 text-sm">{freeDestination || type === 'BAIXA' ? 'Motivo (obrigatório)' : 'Observações'}
      <textarea rows={2} maxLength={500} required={freeDestination || type === 'BAIXA'} minLength={freeDestination || type === 'BAIXA' ? 3 : undefined} value={note} onChange={(event) => setNote(event.target.value)}/>
    </label>
    <FormActions busy={busy} close={close} disabled={!material || !locationId || !quantityValue}/>
  </form>;
}

export const formatQuantity = (value: string) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
