import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmDialog';
import { Pagination } from '../components/DataControls';
import FatCowIcon from '../components/FatCowIcon';
import Notice from '../components/Notice';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { nativePrintAction } from '../lib/desktop';
import { productionSlip } from '../../desktop/app/slips.mjs';
import { downloadSlips } from '../lib/thermalReceipt';
import { productionApi as api, statuses, type Draft, type Job, type Local, type Mesh, type Position, type Printer, type Product, type Type } from '../lib/production';

const tabs = ['Malha', 'Locais', 'Impressoras', 'Tipos de pedido', 'Produtos', 'Histórico'];
const initialDraft = (mesh: Mesh): Draft => ({ active: mesh.active, types: mesh.types, printerIds: mesh.printerIds, nodes: mesh.nodes, routes: mesh.routes });
const displayError = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
const field = 'grid gap-1 text-sm font-medium';
const panel = 'space-y-3 rounded-sm border border-surface-200 bg-white p-4';

export default function ProductionMesh() {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const canManage = !!user?.permissions.includes('production:manage');
  const canTest = !!user?.permissions.includes('production:test');
  const canReprint = !!user?.permissions.includes('production:reprint');
  const desktop = !!window.rpccDesktop?.productionPrinters;
  const [tab, setTab] = useState('Malha');
  const [locations, setLocations] = useState<Local[]>([]);
  const [types, setTypes] = useState<Type[]>([]);
  const [local, setLocal] = useState('');
  const [mesh, setMesh] = useState<Mesh | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const [pairCode, setPairCode] = useState('');
  const [stationName, setStationName] = useState('');
  const [station, setStation] = useState<{ id: string; locationId: string } | null>(null);
  const [pairing, setPairing] = useState('');
  const [help, setHelp] = useState(false);
  const dirty = !!(draft && mesh && JSON.stringify(draft) !== JSON.stringify(initialDraft(mesh)));
  const refreshStation = () => {
    if (desktop) void nativePrintAction((bridge) => bridge.productionStatus!()).then(setStation).catch(() => setStation(null));
  };

  useEffect(() => {
    let live = true;
    Promise.all([api.locations(), api.types()]).then(([available, catalog]) => {
      if (!live) return;
      setLocations(available); setTypes(catalog);
      setLocal(available.find((item) => item.id === user?.workLocation?.id)?.id || available[0]?.id || '');
    }).catch((err) => { if (live) setError(displayError(err)); });
    refreshStation();
    return () => { live = false; };
  }, [user?.workLocation?.id]);

  useEffect(() => {
    let live = true;
    setMesh(null); setDraft(null); setPast([]); setFuture([]); setPairing('');
    if (local) void api.mesh(local).then((next) => {
      if (live) { setMesh(next); setDraft(initialDraft(next)); }
    }).catch((err) => { if (live) setError(displayError(err)); });
    return () => { live = false; };
  }, [local]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const changeLocation = async (id: string) => {
    if (busy || id === local) return;
    if (dirty && !await confirm({ title: 'Trocar de local', message: 'Há alterações não salvas nesta malha. Descartá-las?', confirmText: 'Descartar e trocar' })) return;
    setError(''); setLocal(id);
  };
  const reloadCatalog = () => api.types().then(setTypes);
  const reloadLocalOptions = async () => {
    const next = await api.mesh(local);
    setMesh((current) => current && { ...current, printers: next.printers, stations: next.stations });
  };
  const run = async (action: () => Promise<unknown>, success?: string) => {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try { await action(); if (success) showToast('success', success); }
    catch (err) { setError(displayError(err)); }
    finally { working.current = false; setBusy(false); }
  };
  const change = (next: Draft) => {
    if (!draft || !canManage || busy) return;
    setPast((list) => [...list.slice(-39), draft]); setFuture([]); setDraft(next);
  };
  const save = () => {
    if (!mesh || !draft) return;
    void run(async () => {
      const { revision } = await api.saveMesh(local, mesh.revision, draft);
      setMesh({ ...mesh, ...draft, revision }); setPast([]); setFuture([]);
    }, 'Malha salva.');
  };

  return <div className="space-y-4">
    <PageHeader title="Malha de impressoras" description="Distribua os pedidos de produção por local e setor. O comprovante do caixa não muda."
      actions={<button className="btn-secondary" aria-expanded={help} onClick={() => setHelp((value) => !value)}>Ajuda</button>}/>
    {help && <Notice tone="info">1. Autorize o Desktop em Locais. 2. Cadastre as filas do Windows em Impressoras. 3. Cadastre os tipos e vincule os produtos. 4. Conecte tipos e impressoras na Malha e salve a configuração ativa.</Notice>}
    <nav aria-label="Configuração de produção" className="flex flex-wrap gap-2">
      {tabs.map((label) => <button key={label} aria-pressed={label === tab} className={label === tab ? 'btn-primary' : 'btn-secondary'} onClick={() => { setTab(label); setError(''); }}>{label}</button>)}
    </nav>
    <div className="flex flex-wrap items-end gap-3">
      <label className={field}>Local de trabalho<select value={local} disabled={busy} onChange={(e) => void changeLocation(e.target.value)}>
        {!locations.length && <option value="">Nenhum local de venda disponível</option>}
        {locations.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      {mesh && <span className="mb-2 text-sm text-surface-600">{mesh.active ? 'Malha ativa' : 'Malha inativa'} · revisão {mesh.revision}{dirty ? ' · alterações não salvas' : ''}</span>}
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {tab === 'Malha' && mesh && draft && <MeshEditor key={local} mesh={mesh} draft={draft} types={types} canManage={canManage && !busy} canSave={dirty && !busy}
      change={change} save={save} undo={past.length ? () => { setFuture([draft, ...future]); setDraft(past[past.length - 1]); setPast(past.slice(0, -1)); } : undefined}
      redo={future.length ? () => { setPast([...past, draft]); setDraft(future[0]); setFuture(future.slice(1)); } : undefined}/>}
    {tab === 'Locais' && <section className={panel}>
      <h2 className="font-semibold">Locais e estações de produção</h2>
      <p className="text-sm">A malha é do local. Autorize apenas computadores que podem imprimir para ele. Para operar, entre no Desktop com o mesmo local escolhido no login.</p>
      {user?.permissions.includes('locations:view') && <Link to="/locations" className="btn-secondary" onClick={(event) => {
        if (dirty && !window.confirm('Sair sem salvar a malha?')) event.preventDefault();
      }}>Abrir cadastro de locais</Link>}
      {mesh && <>
        <ul className="divide-y">{mesh.stations.map((row) => <li key={row.id} className="flex items-center justify-between gap-2 py-2 text-sm">
          <span>{row.label} · {!row.active ? 'Revogada' : row.pairedAt ? 'Autorizada' : 'Aguardando vínculo'}</span>
          {canManage && row.active && <button className="btn-secondary" disabled={busy} onClick={() => void run(async () => {
            if (!await confirm({ title: 'Revogar estação?', message: `${row.label} não poderá receber novas vias.`, type: 'danger' })) return;
            await api.revokeStation(local, row.id); await reloadLocalOptions(); refreshStation();
          })}>Revogar</button>}
        </li>)}</ul>
        {canManage && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => {
          const row = await api.createStation(local, stationName); setPairing(row.pairingCode); setStationName(''); await reloadLocalOptions();
        }); }}>
          <label className={field}>Nome da estação<input required maxLength={100} value={stationName} onChange={(e) => setStationName(e.target.value)}/></label>
          <button className="btn-secondary" disabled={busy}>Gerar código</button>
        </form>}
        {pairing && <Notice tone="warning"><p>Código de uso único, válido por 10 minutos. Use-o só no caixa autorizado; ele não será exibido novamente após sair da tela.</p>
          <input aria-label="Código gerado" readOnly value={pairing} className="mt-2 w-full"/></Notice>}
      </>}
      <p className="text-sm">{station ? `Este Desktop está autorizado para ${locations.find((item) => item.id === station.locationId)?.name || 'o local da sessão'}.` : 'Este Desktop não está autorizado para o local da sessão.'}</p>
      {desktop && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => {
        setStation(await nativePrintAction((bridge) => bridge.pairProduction!(pairCode.trim()))); setPairCode(''); setPairing('');
      }, 'Estação autorizada.'); }}>
        <label className={field}>Código de estação<input required autoComplete="off" type="password" maxLength={43} value={pairCode} onChange={(e) => setPairCode(e.target.value)}/></label>
        <button disabled={busy} className="btn-primary">Autorizar neste Desktop</button>
        <button type="button" disabled={busy} className="btn-secondary" onClick={() => void run(async () => {
          await nativePrintAction((bridge) => bridge.unpairProduction!()); setStation(null);
        }, 'Vínculo removido deste Desktop.')}>Desvincular neste Desktop</button>
      </form>}
    </section>}
    {tab === 'Impressoras' && mesh && <PrinterList key={local} mesh={mesh} desktop={desktop} manage={canManage} canTest={canTest} busy={busy} run={run} reload={reloadLocalOptions}/>}
    {tab === 'Tipos de pedido' && <TypeList types={types} manage={canManage} busy={busy} run={run} reload={reloadCatalog}/>}
    {tab === 'Produtos' && <ProductLinks types={types} manage={canManage} busy={busy} run={run} reload={reloadCatalog}/>}
    {tab === 'Histórico' && mesh && <History key={local} mesh={mesh} canReprint={canReprint} busy={busy} run={run}/>}
  </div>;
}

type Run = (action: () => Promise<unknown>, success?: string) => Promise<void>;
type Lists = { manage: boolean; busy: boolean; run: Run; reload: () => Promise<unknown> };
type Detected = { name: string; label: string; offline: boolean; network: boolean };
const emptyPrinter: Omit<Printer, 'id'> = { name: '', queue: '', active: true, connection: 'REDE', paper: 80, stationId: null };

function PrinterList({ mesh, desktop, manage, canTest, busy, run, reload }: Lists & { mesh: Mesh; desktop: boolean; canTest: boolean }) {
  const [edit, setEdit] = useState<Printer | null | undefined>();
  const [form, setForm] = useState(emptyPrinter);
  const [detected, setDetected] = useState<Detected[] | null>(null);
  const discover = () => void run(async () => { setDetected(await nativePrintAction((bridge) => bridge.productionPrinters!())); });
  const start = (row: Printer | null) => {
    setEdit(row); setForm(row || emptyPrinter);
    if (desktop && !detected) discover();
  };
  const select = (value: string) => {
    const printer = detected?.find((row) => row.name === value);
    if (printer) setForm((current) => ({ ...current, queue: printer.name, name: current.name || printer.label.slice(0, 100), connection: printer.network ? 'REDE' : 'LOCAL' }));
  };
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Impressoras de {mesh.location.name}</h2>
      {manage && <button disabled={busy} className="btn-primary" onClick={() => start(null)}>Nova impressora</button>}
    </div>
    {edit !== undefined && <form className="grid gap-3 border p-3 md:grid-cols-2" onSubmit={(e: FormEvent) => {
      e.preventDefault(); void run(async () => {
        await api.savePrinter(mesh.location.id, form, edit?.id); await reload(); setEdit(undefined);
      }, 'Impressora salva.');
    }}>
      {desktop && <div className="space-y-2 md:col-span-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className={field}>Impressoras reconhecidas pelo Windows<select value={detected?.some((row) => row.name === form.queue) ? form.queue : ''} onChange={(e) => select(e.target.value)}>
            <option value="">Selecione uma fila encontrada</option>
            {[true, false].map((network) => <optgroup key={String(network)} label={network ? 'Impressoras de rede' : 'Locais ou não identificadas como rede'}>
              {detected?.filter((row) => row.network === network).map((row) => <option key={row.name} value={row.name}>{row.label}{row.offline ? ' (indisponível)' : ''}</option>)}
            </optgroup>)}
          </select></label>
          <button type="button" disabled={busy} className="btn-secondary" onClick={discover}>Atualizar lista</button>
        </div>
        {detected && !detected.some((row) => row.network) && <p className="text-sm text-surface-600">Nenhuma fila de rede foi identificada. Instale ou conecte a impressora no Windows e atualize a lista.</p>}
      </div>}
      {!desktop && <p className="text-sm md:col-span-2">Abra no RPCC SYS Desktop 1.3 ou superior para listar as impressoras do Windows. Aqui, informe o nome técnico exato da fila.</p>}
      <label className={field}>Nome no sistema<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label>
      <label className={field}>Nome técnico da fila<input required maxLength={240} value={form.queue} onChange={(e) => setForm({ ...form, queue: e.target.value })}/></label>
      <label className={field}>Conexão<select value={form.connection} onChange={(e) => setForm({ ...form, connection: e.target.value === 'REDE' ? 'REDE' : 'LOCAL' })}><option value="REDE">Rede</option><option value="LOCAL">Local</option></select></label>
      {form.connection === 'LOCAL' && <label className={field}>Computador da impressora USB<select required value={form.stationId || ''} onChange={(e) => setForm({ ...form, stationId: e.target.value || null })}>
        <option value="">Selecione uma estação autorizada</option>
        {mesh.stations.filter((row) => row.active).map((row) => <option value={row.id} key={row.id}>{row.label}</option>)}
      </select><small className="text-surface-600">Autorize o computador na aba Locais. Assim, outra estação com uma fila de mesmo nome não recebe esta via.</small></label>}
      <label className={field}>Bobina<select value={form.paper} onChange={(e) => setForm({ ...form, paper: e.target.value === '58' ? 58 : 80 })}><option value={80}>80 mm</option><option value={58}>58 mm</option></select></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })}/> Ativa</label>
      <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setEdit(undefined)}>Cancelar</button><button disabled={busy} className="btn-primary">Gravar</button></div>
    </form>}
    {!mesh.printers.length && <p className="text-sm">Nenhuma impressora cadastrada neste local.</p>}
    <ul className="divide-y">{mesh.printers.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <span><strong>{row.name}</strong> · {row.connection === 'REDE' ? 'Rede' : 'Local'} · {row.paper} mm · {row.active ? 'Ativa' : 'Inativa'}<small className="block break-all">{row.queue}</small></span>
      <div className="flex gap-2">{manage && <button disabled={busy} className="btn-secondary" onClick={() => start(row)}>Editar</button>}
        {desktop && canTest && row.active && <button disabled={busy} className="btn-secondary" onClick={() => void run(
          () => nativePrintAction((bridge) => bridge.testProduction!(mesh.location.id, row.id)), 'Teste enviado ao Windows. Confira o papel.'
        )}>Testar impressão</button>}</div>
    </li>)}</ul>
  </section>;
}

function TypeList({ types, manage, busy, run, reload }: Lists & { types: Type[] }) {
  const [edit, setEdit] = useState<string | null | undefined>();
  const [form, setForm] = useState({ name: '', description: '', active: true });
  const [search, setSearch] = useState('');
  return <section className={panel}><div className="flex items-center justify-between"><h2 className="font-semibold">Tipos de pedido</h2>
    {manage && <button className="btn-primary" onClick={() => { setEdit(null); setForm({ name: '', description: '', active: true }); }}>Novo tipo</button>}</div>
    {edit !== undefined && <form className="flex flex-wrap items-end gap-2 border p-3" onSubmit={(e) => {
      e.preventDefault(); void run(async () => { await api.saveType(form, edit || undefined); await reload(); setEdit(undefined); }, 'Tipo salvo.');
    }}>
      <label className={field}>Nome<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label>
      <label className={field}>Descrição<input maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })}/> Ativo</label>
      <button disabled={busy} className="btn-primary">Gravar</button><button type="button" className="btn-secondary" onClick={() => setEdit(undefined)}>Cancelar</button>
    </form>}
    <label className={field}>Buscar tipo<input value={search} onChange={(e) => setSearch(e.target.value)}/></label>
    {!types.length && <p className="text-sm">Nenhum tipo cadastrado.</p>}
    <ul className="divide-y">{types.filter((row) => row.name.toLowerCase().includes(search.toLowerCase())).map((row) => <li key={row.id} className="flex items-center justify-between gap-2 py-3">
      <span><strong>{row.name}</strong> · {row._count.products} produto(s) · {row.active ? 'Ativo' : 'Inativo'}<small className="block">{row.description}</small></span>
      {manage && <button className="btn-secondary" onClick={() => { setEdit(row.id); setForm({ ...row, description: row.description || '' }); }}>Editar</button>}
    </li>)}</ul>
  </section>;
}

function ProductLinks({ types, manage, busy, run, reload }: Lists & { types: Type[] }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [typeId, setType] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [version, refresh] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.products>>>();
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setResult(undefined); setError('');
    const params = new URLSearchParams({ page: String(page), search: filter });
    api.products(params).then((data) => { if (live) setResult(data); }).catch((err) => { if (live) setError(displayError(err)); });
    return () => { live = false; };
  }, [filter, page, version]);
  const toggle = (id: string) => setSelected((values) => values.includes(id) ? values.filter((value) => id !== value) : [...values, id]);
  return <section className={panel}>
    <h2 className="font-semibold">Vínculo dos produtos</h2>
    <p className="text-sm text-surface-600">O tipo é do produto. A impressora de destino depende da malha do local.</p>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setFilter(search.trim()); setSelected([]); setPage(1); }}>
      <label className={field}>Nome ou SKU<input maxLength={120} value={search} onChange={(e) => setSearch(e.target.value)}/></label><button className="btn-secondary">Buscar</button>
    </form>
    {manage && <div className="flex flex-wrap items-end gap-2">
      <label className={field}>Tipo para os selecionados<select value={typeId} onChange={(e) => setType(e.target.value)}>
        <option value="">Sem tipo de produção</option>{types.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <button disabled={!selected.length || busy} className="btn-primary" onClick={() => void run(async () => {
        await api.bindProducts(selected, typeId || null); setSelected([]); refresh((n) => n + 1); await reload();
      }, 'Vínculos atualizados.')}>Aplicar aos selecionados ({selected.length})</button>
    </div>}
    {error && <Notice tone="error">{error}</Notice>}
    {!result && !error && <p role="status">Consultando produtos...</p>}
    {result && !result.data.length && <p>Nenhum produto encontrado.</p>}
    <ul className="divide-y">{result?.data.map((row: Product) => <li key={row.id} className="flex items-center gap-2 py-2 text-sm">
      {manage && <input type="checkbox" checked={selected.includes(row.id)} onChange={() => toggle(row.id)} aria-label={`Selecionar ${row.name}`}/>}
      <span>{row.name}{row.sku && ` · ${row.sku}`} · <strong>{types.find((item) => item.id === row.productionTypeId)?.name || 'Sem tipo'}</strong></span>
    </li>)}</ul>
    {result && <Pagination {...result.pagination} onChange={(next) => { setSelected([]); setPage(next); }}/>}
  </section>;
}

function History({ mesh, canReprint, busy, run }: { mesh: Mesh; canReprint: boolean; busy: boolean; run: Run }) {
  const { confirm } = useConfirm();
  const [filters, setFilters] = useState({ from: '', to: '', number: '', printerId: '', status: '' });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [version, refresh] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.history>>>();
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setResult(undefined); setError('');
    const query = new URLSearchParams({ locationId: mesh.location.id, page: String(page) });
    for (const [key, value] of Object.entries(applied)) if (value) query.set(key, value);
    api.history(query).then((data) => { if (live) setResult(data); }).catch((err) => { if (live) setError(displayError(err)); });
    return () => { live = false; };
  }, [mesh.location.id, applied, page, version]);
  const reprint = (job: Job) => void run(async () => {
    if (!await confirm({ title: 'Reimprimir via?', message: 'Confira se a via já saiu antes de pedir outra. A cozinha pode receber uma segunda via.', confirmText: 'Solicitar reimpressão', type: 'warning' })) return;
    await api.reprint(job.id); refresh((n) => n + 1);
  });
  return <section className={panel}>
    <h2 className="font-semibold">Histórico de produção</h2>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setApplied(filters); setPage(1); refresh((n) => n + 1); }}>
      <label className={field}>De<input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })}/></label>
      <label className={field}>Até<input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })}/></label>
      <label className={field}>Nº do pedido<input type="number" min={1} className="w-28" value={filters.number} onChange={(e) => setFilters({ ...filters, number: e.target.value })}/></label>
      <label className={field}>Impressora<select value={filters.printerId} onChange={(e) => setFilters({ ...filters, printerId: e.target.value })}>
        <option value="">Todas</option>{mesh.printers.map((row) => <option value={row.id} key={row.id}>{row.name}</option>)}
      </select></label>
      <label className={field}>Situação<select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
        <option value="">Todas</option>{Object.entries(statuses).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select></label>
      <button className="btn-secondary">Buscar / atualizar</button>
    </form>
    {error && <Notice tone="error">{error}</Notice>}
    {!result && !error && <p role="status">Consultando histórico...</p>}
    {!!result?.unprocessed && <Notice tone="warning">{result.unprocessed} pedido(s) aguardando geração de vias.</Notice>}
    {result && !result.data.length && <p>Nenhuma via encontrada.</p>}
    {result?.data.map((row) => <article key={row.id} className="space-y-1 border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Pedido {String(row.order.number).padStart(4, '0')} · Venda #{row.ticket.saleNumber} · {row.ticket.printer || 'Sem impressora'}{row.reprint && ' · Reimpressão'}</strong>
        <button className="btn-secondary" onClick={() => void run(() =>
          downloadSlips([productionSlip(row.ticket, row.reprint)], `pedido-${row.order.number}-${row.id}`, row.ticket.paper || 80)
        )}>Baixar via em PDF</button>
        {canReprint && row.order.sale.status === 'CONCLUIDA' && ['ENVIADA', 'FALHOU', 'INDETERMINADA'].includes(row.status) &&
          <button disabled={busy} className="btn-secondary" onClick={() => reprint(row)}>Reimprimir</button>}
      </div>
      <p>{statuses[row.status]} · {row.attempts} tentativa(s) · {new Date(row.createdAt).toLocaleString('pt-BR')} · {row.ticket.operator}{row.station && ` · ${row.station.label}`}</p>
      {row.error && <p className="text-surface-600">{row.error}</p>}
      <details><summary>Itens da via</summary><ul className="ml-5 list-disc">{row.ticket.items.map((item, index) => <li key={index}>{item.quantity} {item.unit} — {item.name}{item.note && ` · ${item.note}`}</li>)}</ul></details>
    </article>)}
    {result && <Pagination {...result.pagination} onChange={setPage}/>}
  </section>;
}

type Node = Position & { title: string; detail: string; kind: 'local' | 'type' | 'printer'; active: boolean };
function MeshEditor({ mesh, draft, types, canManage, canSave, change, save, undo, redo }: {
  mesh: Mesh; draft: Draft; types: Type[]; canManage: boolean; canSave: boolean; change: (draft: Draft) => void;
  save: () => void; undo?: () => void; redo?: () => void;
}) {
  const [selected, select] = useState('local');
  const [connectFrom, setConnectFrom] = useState('');
  const [addType, setAddType] = useState('');
  const [addPrinter, setAddPrinter] = useState('');
  const [linkTarget, setLinkTarget] = useState('');
  const [zoom, setZoom] = useState(1);
  const [palette, setPalette] = useState(true);
  const [properties, setProperties] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState<Position | null>(null);
  const [connector, setConnector] = useState<{ from: string; x: number; y: number } | null>(null);
  const dragging = useRef<{ key: string; x: number; y: number; startX: number; startY: number } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const activeRoutes = draft.routes.filter((row) => types.some((item) => item.id === row.typeId && item.active) &&
    mesh.printers.some((item) => item.id === row.printerId && item.active));
  const typeNodes = draft.types.flatMap((id, index): Node[] => {
    const row = types.find((type) => type.id === id);
    return row ? [{ key: 'type:' + id, kind: 'type', x: 260, y: 35 + index * 100, title: row.name, detail: `${row._count.products} produto(s)`, active: row.active }] : [];
  });
  const printerNodes = draft.printerIds.flatMap((id, index): Node[] => {
    const row = mesh.printers.find((printer) => printer.id === id);
    return row ? [{ key: 'printer:' + id, kind: 'printer', x: 520, y: 35 + index * 100, title: row.name, detail: row.connection === 'REDE' ? 'Rede' : 'Local', active: row.active }] : [];
  });
  const baseNodes: Node[] = [{ key: 'local', kind: 'local', x: 20, y: 35, title: mesh.location.name, detail: 'Local de trabalho', active: draft.active }, ...typeNodes, ...printerNodes];
  const nodes = baseNodes.map((row) => ({
    ...row, ...(draft.nodes.find((position) => position.key === row.key) || {}), ...(preview?.key === row.key ? preview : {}),
  }));
  const byKey = new Map(nodes.map((row) => [row.key, row]));
  const node = byKey.get(selected);
  const width = Math.max(760, ...nodes.map((row) => row.x + 220));
  const height = Math.max(400, ...nodes.map((row) => row.y + 100));
  const warnings = typeNodes.filter((row) => !activeRoutes.some((route) => 'type:' + route.typeId === row.key));
  const addBlock = (kind: 'type' | 'printer', id: string) => {
    if (!id) return;
    if (kind === 'type') { change({ ...draft, types: [...draft.types, id] }); setAddType(''); }
    else { change({ ...draft, printerIds: [...draft.printerIds, id] }); setAddPrinter(''); }
    select(kind + ':' + id);
  };
  const addLink = (typeId: string, printerId: string) => {
    if (!typeId || !printerId || draft.routes.some((row) => row.typeId === typeId && row.printerId === printerId)) return;
    change({ ...draft, routes: [...draft.routes, { typeId, printerId }] }); setConnectFrom(''); setLinkTarget('');
  };
  const removeBlock = () => {
    if (!node || node.kind === 'local') return;
    const id = node.key.split(':')[1];
    change({ ...draft, types: draft.types.filter((value) => node.kind !== 'type' || value !== id),
      printerIds: draft.printerIds.filter((value) => node.kind !== 'printer' || value !== id),
      routes: draft.routes.filter((row) => node.kind === 'type' ? row.typeId !== id : row.printerId !== id),
      nodes: draft.nodes.filter((row) => row.key !== node.key),
    });
    select('local'); setConnectFrom('');
  };
  const start = (event: PointerEvent<HTMLButtonElement>, row: Node) => {
    if (!canManage || event.button !== 0 || connectFrom) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = { key: row.key, x: row.x, y: row.y, startX: event.clientX, startY: event.clientY };
  };
  const position = (event: PointerEvent<HTMLButtonElement>): Position | null => {
    const p = dragging.current;
    if (!p) return null;
    return { key: p.key, x: Math.max(0, Math.min(9800, Math.round(p.x + (event.clientX - p.startX) / zoom))),
      y: Math.max(0, Math.min(9800, Math.round(p.y + (event.clientY - p.startY) / zoom))) };
  };
  const end = (event: PointerEvent<HTMLButtonElement>) => {
    const next = position(event), original = dragging.current;
    dragging.current = null; setPreview(null);
    if (next && original && (Math.abs(next.x - original.x) > 2 || Math.abs(next.y - original.y) > 2)) {
      change({ ...draft, nodes: [...draft.nodes.filter((item) => item.key !== next.key), next] });
    }
  };
  const edge = (from: Node, to: Node, key: string) => {
    const x = from.x + 170, y = from.y + 30, m = (x + to.x) / 2;
    return <path key={key} d={`M ${x} ${y} C ${m} ${y}, ${m} ${to.y + 30}, ${to.x} ${to.y + 30}`} fill="none" stroke="#64748b" strokeWidth={2}/>;
  };
  const connectorPoint = (event: PointerEvent<HTMLButtonElement>, from: string) => {
    const frame = canvas.current?.getBoundingClientRect();
    if (frame) setConnector({ from, x: (event.clientX - frame.left) / zoom, y: (event.clientY - frame.top) / zoom });
  };
  const selectedId = node?.key.split(':')[1];
  const connections = draft.routes.filter((row) => row.typeId === selectedId || row.printerId === selectedId);
  return <section className={expanded ? 'fixed inset-0 z-50 overflow-auto bg-surface-50 p-4' : 'space-y-2'}>
    <div className="flex flex-wrap items-center gap-2 border bg-white p-2">
      <button className="btn-secondary" onClick={() => setPalette(!palette)}>{palette ? 'Ocultar blocos' : 'Mostrar blocos'}</button>
      <button className="btn-secondary" onClick={() => setProperties(!properties)}>{properties ? 'Ocultar propriedades' : 'Mostrar propriedades'}</button>
      <button className="btn-secondary" onClick={() => setExpanded(!expanded)}>{expanded ? 'Sair da tela cheia' : 'Tela cheia'}</button>
      <button className="btn-secondary" aria-label="Diminuir zoom" onClick={() => setZoom((value) => Math.max(.35, value - .1))}>−</button>
      <span className="text-sm">{Math.round(zoom * 100)}%</span>
      <button className="btn-secondary" aria-label="Aumentar zoom" onClick={() => setZoom((value) => Math.min(1.6, value + .1))}>+</button>
      <button className="btn-secondary" onClick={() => {
        if (!viewport.current) return;
        const available = viewport.current;
        setZoom(Math.max(.1, Math.min(1, (available.clientWidth - 8) / width, (available.clientHeight - 8) / height)));
        available.scrollTo(0, 0);
      }}>Enquadrar</button>
      {canManage && <>
        <button className="btn-secondary" disabled={!undo} onClick={undo}>Desfazer</button><button className="btn-secondary" disabled={!redo} onClick={redo}>Refazer</button>
        <button className="btn-secondary" onClick={() => change({ ...draft, nodes: [] })}>Organizar</button>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={(e) => change({ ...draft, active: e.target.checked })}/> Ativar</label>
        <button className="btn-primary" disabled={!canSave} onClick={save}>Salvar configuração</button>
      </>}
    </div>
    <div className="flex flex-wrap gap-2 xl:flex-nowrap">
      {palette && <aside className="w-full space-y-3 border bg-white p-3 xl:w-52 xl:shrink-0"><h2 className="font-semibold">Blocos de configuração</h2>
        <p className="text-sm">Local → Tipos → Impressoras. Os produtos aparecem agrupados no tipo.</p>
        {canManage && <>
          <label className={field}>Tipo de pedido<select value={addType} onChange={(e) => setAddType(e.target.value)}>
            <option value="">Selecione</option>{types.filter((row) => !draft.types.includes(row.id)).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select></label>
          <button className="btn-secondary" disabled={!addType} onClick={() => addBlock('type', addType)}>Adicionar tipo</button>
          <label className={field}>Impressora<select value={addPrinter} onChange={(e) => setAddPrinter(e.target.value)}>
            <option value="">Selecione</option>{mesh.printers.filter((row) => !draft.printerIds.includes(row.id)).map((row) => <option value={row.id} key={row.id}>{row.name}</option>)}
          </select></label>
          <button className="btn-secondary" disabled={!addPrinter} onClick={() => addBlock('printer', addPrinter)}>Adicionar impressora</button>
        </>}
      </aside>}
      <div ref={viewport} className="relative h-[440px] min-w-0 basis-full overflow-auto border bg-surface-50 xl:flex-1" aria-label="Diagrama da malha"
        style={{ backgroundImage: 'radial-gradient(#94a3b8 0.7px, transparent 0.7px)', backgroundSize: '14px 14px' }}>
        <div className="relative overflow-hidden" style={{ width: width * zoom, height: height * zoom }}>
          <div ref={canvas} style={{ width, height, transform: `scale(${zoom})`, transformOrigin: 'top left' }}>
            <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
              {typeNodes.map((row) => edge(byKey.get('local')!, byKey.get(row.key)!, row.key))}
              {draft.routes.map((row) => {
                const from = byKey.get('type:' + row.typeId), to = byKey.get('printer:' + row.printerId);
                return from && to && edge(from, to, from.key + to.key);
              })}
              {connector && byKey.get(connector.from) && <line x1={byKey.get(connector.from)!.x + 170} y1={byKey.get(connector.from)!.y + 30}
                x2={connector.x} y2={connector.y} stroke="#2563eb" strokeWidth={2} strokeDasharray="5 3"/>}
            </svg>
            {nodes.map((row) => <button key={row.key} type="button" title={row.title} aria-pressed={selected === row.key}
              data-printer-node={row.kind === 'printer' ? row.key.split(':')[1] : undefined}
              className={`absolute flex h-[60px] w-[170px] touch-none items-center gap-2 rounded-sm border px-2 text-left shadow-sm ${row.kind === 'local' ? 'bg-violet-50' : row.kind === 'type' ? 'bg-emerald-50' : 'bg-blue-50'} ${selected === row.key ? 'border-brand-600' : 'border-surface-300'}`}
              style={{ left: row.x, top: row.y }}
              onPointerDown={(e) => start(e, row)} onPointerMove={(e) => { if (dragging.current) setPreview(position(e)); }}
              onPointerUp={end} onPointerCancel={() => { dragging.current = null; setPreview(null); }}
              onClick={() => { select(row.key); setProperties(true); if (connectFrom && row.kind === 'printer') addLink(connectFrom, row.key.split(':')[1]); }}>
              <FatCowIcon name={row.kind === 'printer' ? 'printer' : row.kind === 'type' ? 'package' : 'house'} size={20}/>
              <span className="min-w-0 text-sm"><strong className="block truncate">{row.title}</strong><small>{row.detail}{!row.active && ' · Inativo'}</small></span>
            </button>)}
            {canManage && typeNodes.map((base) => {
              const row = byKey.get(base.key)!;
              const id = row.key.split(':')[1];
              return <button key={row.key} type="button" title={`Conectar ${row.title} a uma impressora`} aria-label={`Conectar tipo ${row.title}`}
                className="absolute z-10 h-5 w-5 touch-none rounded-full border-2 border-brand-700 bg-white"
                style={{ left: row.x + 161, top: row.y + 21 }}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); connectorPoint(e, row.key); }}
                onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) connectorPoint(e, row.key); }}
                onPointerUp={(e) => {
                  const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-printer-node]');
                  if (target?.dataset.printerNode) { addLink(id, target.dataset.printerNode); select('printer:' + target.dataset.printerNode); }
                  setConnector(null);
                }}
                onPointerCancel={() => setConnector(null)}
                onClick={(e) => { if (e.detail === 0) { select(row.key); setProperties(true); setConnectFrom(id); } }}/>;
            })}
            {nodes.length === 1 && <p className="absolute left-5 top-28 text-sm">Adicione tipos e impressoras para montar a primeira malha.</p>}
          </div>
        </div>
      </div>
      {properties && <aside className="w-full space-y-3 border bg-white p-3 xl:w-64 xl:shrink-0">
        <h2 className="font-semibold">{node?.title || 'Propriedades'}</h2>
        {node?.kind === 'printer' && <p className="break-all text-sm">{mesh.printers.find((row) => row.id === selectedId)?.queue}</p>}
        {!!connectFrom && <p className="text-sm">Agora clique na impressora de destino. <button className="underline" onClick={() => setConnectFrom('')}>Cancelar</button></p>}
        {node?.kind === 'type' && canManage && <>
          <button className="btn-secondary" onClick={() => setConnectFrom(selectedId!)}>Conectar no diagrama</button>
          <label className={field}>Vincular impressora<select value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)}>
            <option value="">Selecione</option>{printerNodes.map((row) => <option key={row.key} value={row.key.split(':')[1]}>{row.title}</option>)}
          </select></label>
          <button className="btn-secondary" disabled={!linkTarget} onClick={() => addLink(selectedId!, linkTarget)}>Vincular</button>
        </>}
        {connections.map((row) => <div key={row.typeId + row.printerId} className="border-t pt-2 text-sm">
          <p>{byKey.get('type:' + row.typeId)?.title} → {byKey.get('printer:' + row.printerId)?.title}</p>
          {canManage && <button className="underline" onClick={() => change({ ...draft, routes: draft.routes.filter((item) => item !== row) })}>Remover vínculo</button>}
        </div>)}
        {canManage && node && node.kind !== 'local' && <button className="btn-secondary" onClick={removeBlock}>Remover da malha</button>}
      </aside>}
    </div>
    <div className="border bg-white p-3 text-sm">
      <strong>{mesh.location.name}</strong> · {typeNodes.length} tipo(s) · {printerNodes.length} impressora(s) · {activeRoutes.length} vínculo(s) ativo(s).
      {warnings.length > 0 && <p className="mt-1 text-amber-800">Sem destino ativo: {warnings.map((row) => row.title).join(', ')}.</p>}
      <p className="text-surface-600">A disponibilidade física é verificada no Desktop; use a impressão de teste.</p>
    </div>
  </section>;
}
