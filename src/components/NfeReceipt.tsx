import { useEffect, useRef, useState } from 'react';
import { ApiError, request } from '../lib/api';
import { quantityStep } from '../lib/quantity';
import FatCowIcon from './FatCowIcon';
import Notice from './Notice';

type Line = {
  number: number; code: string; gtin: string; description: string; unit: string; quantity: string; unitCost: string; total: string;
  bookedIn: 'entries' | 'materials' | 'reversed' | null;
};
type Result = { status: 'summary'; message: string } | {
  status: 'complete'; key: string; number: string; series: string; issuedAt: string; supplier: string; items: Line[]; canConfirm: boolean;
};
type CatalogItem = { id: string; name: string; unit: string; sku?: string | null; code?: string; barcode?: string | null; supplyFlow?: string };
type Location = { id: string; name: string; type?: string; acceptsEntry: boolean };
type Choice = { itemId: string; quantity: string };
const availableLabel = { entries: 'Já lançado em Entradas', materials: 'Já lançado em Materiais', reversed: 'Estornado em Materiais' };
const formats: Record<string, string> = {
  un: 'un', und: 'un', unid: 'un', unidade: 'un', unidades: 'un', pc: 'un', 'pç': 'un', peca: 'un', 'peça': 'un',
  caixa: 'cx', pacote: 'pct', quilo: 'kg', quilograma: 'kg', grama: 'g', litro: 'l', mililitro: 'ml',
};
const unitKey = (value: string) => formats[value.trim().toLowerCase()] || value.trim().toLowerCase();
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const quantityLabel = (value: string) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 4 });

export default function NfeReceipt({ scope, catalog, locations, workLocationId, receivers, onSaved, onCancel }: {
  scope: 'entries' | 'materials'; catalog: CatalogItem[]; locations: Location[]; workLocationId?: string;
  receivers?: { id: string; name: string }[]; onSaved: (count: number) => void; onCancel: () => void;
}) {
  const [key, setKey] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [locationId, setLocationId] = useState(workLocationId || '');
  const [receivedById, setReceivedById] = useState('');
  const [busy, setBusy] = useState<'lookup' | 'save' | null>(null);
  const [error, setError] = useState('');
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const selected = Object.entries(choices).filter(([, choice]) => choice.itemId);
  const catalogById = new Map(catalog.map((item) => [item.id, item]));
  const requiresCold = selected.some(([, choice]) => catalogById.get(choice.itemId)?.supplyFlow === 'CAMARA_FRIA_OBRIGATORIA');
  const destinations = locations.filter((local) => local.acceptsEntry && local.type !== 'NAO_ATRIBUIDO' && (!requiresCold || local.type === 'CAMARA_FRIA'));
  const destinationUnavailable = !!locationId && !destinations.some((local) => local.id === locationId);
  const endpoint = `/${scope}/nfe`;

  const lookup = async () => {
    if (operation.current) return;
    const normalized = key.replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z0-9]{44}$/.test(normalized)) { setError('Informe a chave de acesso de 44 caracteres do DANFE.'); return; }
    const controller = new AbortController();
    operation.current = controller;
    setBusy('lookup'); setError(''); setResult(null); setChoices({}); setActiveLine(null);
    try {
      const next: Result = await request(`${endpoint}/lookup`, { method: 'POST', body: JSON.stringify({ key: normalized }), signal: controller.signal });
      if (!controller.signal.aborted) setResult(next);
    } catch (err) {
      if (!controller.signal.aborted) {
        if (err instanceof ApiError && err.code === 'NFE_CONFIG') setError('A consulta de NF-e não está disponível neste servidor. Acione o responsável pelo sistema.');
        else if (err instanceof ApiError && err.status === 502) setError('Não foi possível consultar a SEFAZ. Tente novamente mais tarde.');
        else setError(err instanceof Error ? err.message : 'Não foi possível consultar a NF-e.');
      }
    } finally { operation.current = null; if (!controller.signal.aborted) setBusy(null); }
  };

  const selectItem = (line: Line, itemId: string) => {
    const item = catalogById.get(itemId);
    const quantity = item && unitKey(item.unit) === unitKey(line.unit) ? String(Number(line.quantity)) : '';
    setChoices((previous) => ({ ...previous, [line.number]: { itemId, quantity } }));
  };

  const confirm = async () => {
    if (operation.current || result?.status !== 'complete' || !result.canConfirm) return;
    if (destinationUnavailable || (scope === 'materials' && !locationId)) { setError('Selecione um local de recebimento válido.'); return; }
    if (!selected.length || selected.length > 50 || selected.some(([, choice]) => !Number.isFinite(Number(choice.quantity)) || Number(choice.quantity) <= 0)) {
      setError('Selecione entre 1 e 50 itens e informe uma quantidade válida para cada um.'); return;
    }
    const invalid = selected.find(([, choice]) => {
      const quantity = Number(choice.quantity);
      return quantity > 999999999 || (quantityStep(catalogById.get(choice.itemId)?.unit) === 1 && !Number.isInteger(quantity)) ||
        Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-8;
    });
    if (invalid) { setError(`Item ${invalid[0]}: a quantidade não é válida para a unidade do cadastro.`); return; }
    const controller = new AbortController();
    operation.current = controller;
    setBusy('save'); setError('');
    try {
      const response = await request(`${endpoint}/confirm`, { method: 'POST', signal: controller.signal, body: JSON.stringify({
        key: result.key, locationId: locationId || undefined, receivedById: receivedById || undefined,
        items: selected.map(([line, choice]) => ({ line: Number(line), itemId: choice.itemId, quantity: Number(choice.quantity) })),
      }) });
      if (!controller.signal.aborted) onSaved(response.count);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Não foi possível registrar a entrada.');
    } finally { operation.current = null; if (!controller.signal.aborted) setBusy(null); }
  };

  return <section className="space-y-4" aria-label="Entrada por NF-e">
    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void lookup(); }}>
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">Chave do DANFE
        <input autoFocus className="w-full min-w-0 font-mono" maxLength={100} autoComplete="off" spellCheck={false}
          placeholder="Bipe ou digite a chave de 44 caracteres" value={key} disabled={!!busy} onChange={(event) => {
            setKey(event.target.value); setResult(null); setChoices({}); setError('');
          }}/>
      </label>
      <button type="submit" className="btn-primary" disabled={!!busy || !key.trim()}>
        <FatCowIcon name="magnifier" size={16}/>{busy === 'lookup' ? 'Consultando...' : 'Consultar NF-e'}
      </button>
    </form>
    {result?.status === 'summary' && <Notice tone="warning">{result.message}</Notice>}
    {result?.status === 'complete' && <>
      <div className="border border-surface-200 bg-surface-50 p-3 text-sm">
        <strong>NF-e {result.number} · Série {result.series}</strong>
        <p>{result.supplier}{result.issuedAt && ` · ${new Date(result.issuedAt).toLocaleDateString('pt-BR')}`}</p>
      </div>
      {!result.canConfirm && <Notice tone="info">Ambiente de homologação: a consulta funciona, mas não grava entradas.</Notice>}
      {result.canConfirm && <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">Local de recebimento
          <select value={destinationUnavailable ? '' : locationId} onChange={(event) => setLocationId(event.target.value)} disabled={!!busy}>
            <option value="">{scope === 'entries' ? 'Sem destino por enquanto' : 'Selecione'}</option>
            {destinations.map((local) => <option key={local.id} value={local.id}>{local.name}</option>)}
          </select>
        </label>
        {destinationUnavailable && <button className="btn-secondary self-end" type="button" disabled={!!busy} onClick={() => setLocationId('')}>
          {scope === 'entries' ? 'Deixar sem destino' : 'Limpar local'}
        </button>}
        {receivers && <label className="flex flex-col gap-1 text-sm">Recebido por
          <select value={receivedById} onChange={(event) => setReceivedById(event.target.value)} disabled={!!busy}>
            <option value="">Operador atual</option>
            {receivers.map((receiver) => <option key={receiver.id} value={receiver.id}>{receiver.name}</option>)}
          </select>
        </label>}
      </div>}
      {destinationUnavailable && result.canConfirm && <Notice tone="warning">O local escolhido não aceita um ou mais itens. Revise o destino antes de confirmar.</Notice>}
      {result.canConfirm && <p className="text-sm text-surface-600">Vincule somente as linhas que quer lançar aqui. Os outros itens podem ser lançados depois, inclusive no outro módulo.</p>}
      <div className="overflow-x-auto border border-surface-200">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="bg-surface-100"><tr><th className="p-2" scope="col">Item da NF-e</th><th className="p-2" scope="col">Qtd. na nota</th>
            <th className="p-2" scope="col">Valor do item</th><th className="p-2" scope="col">Lançamento</th></tr></thead>
          <tbody>{result.items.map((line) => {
            const choice = choices[line.number];
            const item = catalogById.get(choice?.itemId);
            const differs = item && unitKey(item.unit) !== unitKey(line.unit);
            return <tr key={line.number} className="border-t border-surface-200">
              <td className="p-2"><span className="font-semibold">{line.number}. {line.description}</span><small className="block text-surface-600">Cód. {line.code}</small></td>
              <td className="p-2 whitespace-nowrap">{quantityLabel(line.quantity)} {line.unit}</td>
              <td className="p-2 whitespace-nowrap">{money.format(Number(line.total))}</td>
              <td className="p-2">
                {line.bookedIn && <span>{availableLabel[line.bookedIn]}</span>}
                {!line.bookedIn && !result.canConfirm && <span>Somente consulta</span>}
                {!line.bookedIn && result.canConfirm && <>
                  {!item && activeLine !== line.number && <button className="btn-secondary" type="button" disabled={!!busy}
                    onClick={() => setActiveLine(line.number)}>{scope === 'entries' ? 'Vincular produto' : 'Vincular material'}</button>}
                  {(item || activeLine === line.number) && <div className="space-y-2">
                    <select autoFocus={!item && activeLine === line.number} aria-label={`Vínculo do item ${line.number}`} className="w-full" value={choice?.itemId || ''} disabled={!!busy}
                      onChange={(event) => { selectItem(line, event.target.value); setActiveLine(null); }}>
                      <option value="">Não lançar nesta entrada</option>
                      {catalog.map((row) => <option key={row.id} value={row.id}>{row.code || row.sku ? `${row.code || row.sku} — ` : ''}{row.name} ({row.unit})</option>)}
                    </select>
                    {item && <label className="block">Quantidade para estoque ({item.unit})
                      <input aria-label={`Quantidade para estoque do item ${line.number}`} className="ml-1 w-28" type="number"
                        min={quantityStep(item.unit)} step={quantityStep(item.unit)} value={choice.quantity} readOnly={!differs} disabled={!!busy}
                        onChange={(event) => setChoices((previous) => ({ ...previous, [line.number]: { ...choice, quantity: event.target.value } }))}/>
                    </label>}
                    {differs && <p className="text-xs text-surface-600">Unidades diferentes: informe o equivalente de {quantityLabel(line.quantity)} {line.unit} em {item.unit}.</p>}
                  </div>}
                </>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
    {error && <Notice tone="error">{error}</Notice>}
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className="btn-secondary" disabled={busy === 'save'} onClick={onCancel}>Voltar</button>
      {result?.status === 'complete' && result.canConfirm && <button type="button" className="btn-primary" onClick={() => void confirm()}
        disabled={!!busy || !selected.length || destinationUnavailable || (scope === 'materials' && !locationId)}>
        {busy === 'save' ? 'Registrando...' : `Confirmar entrada (${selected.length})`}
      </button>}
    </div>
  </section>;
}
