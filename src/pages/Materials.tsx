import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmDialog';
import { FilterBar, Pagination } from '../components/DataControls';
import FatCowIcon from '../components/FatCowIcon';
import Notice from '../components/Notice';
import NfeReceipt from '../components/NfeReceipt';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { Material, MaterialMovement, MaterialOptions, MaterialPage, MaterialStock, MovementType, materialsApi } from '../lib/materialsApi';
import { formatQuantity, MaterialForm, MovementForm } from './materials/MaterialForms';

type Section = 'catalog' | 'stock' | 'transfers';
type Review = 'confirm' | 'reverse' | 'cancel';
const titles: Record<Section, string> = { catalog: 'Cadastro de materiais', stock: 'Estoque de materiais', transfers: 'Transferências de materiais' };
const movementLabels = { ENTRADA: 'Entrada', BAIXA: 'Baixa', TRANSFERENCIA: 'Transferência' };
const statusLabels = { CONCLUIDA: 'Concluída', PENDENTE_CONFIRMACAO: 'Aguardando recebimento', ESTORNADA: 'Estornada', CANCELADA: 'Cancelada' };
const dateLabel = (date: string) => new Date(date).toLocaleString('pt-BR');

export default function Materials({ section }: { section: Section }) {
  const { user } = useAuth();
  const workLocationId = user?.workLocation?.id;
  const { showToast } = useToast();
  const { confirm, prompt } = useConfirm();
  const permissions = user?.permissions || [];
  const canManage = permissions.includes('materials:manage');
  const canAdjust = permissions.includes('materials:adjust');
  const canTransfer = permissions.includes('materials:transfer');
  const canConfirm = permissions.includes('materials:confirm');
  const canReverse = permissions.includes('materials:reverse');
  const [options, setOptions] = useState<MaterialOptions | null>(null);
  const [catalog, setCatalog] = useState<MaterialPage<Material> | null>(null);
  const [stock, setStock] = useState<MaterialPage<MaterialStock> | null>(null);
  const [movements, setMovements] = useState<MaterialPage<MaterialMovement> | null>(null);
  const [tab, setTab] = useState<'balance' | 'history'>('balance');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState(section === 'catalog' ? '' : workLocationId || '');
  const [status, setStatus] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [optionsError, setOptionsError] = useState('');
  const [actionError, setActionError] = useState('');
  const [edit, setEdit] = useState<Material | null | undefined>(undefined);
  const [movementType, setMovementType] = useState<MovementType | null>(null);
  const [showNfe, setShowNfe] = useState(false);
  const [busy, setBusy] = useState(false);
  const processing = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    materialsApi.options(controller.signal).then((next) => {
      if (!controller.signal.aborted) { setOptions(next); setOptionsError(''); }
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setOptionsError(err.message);
    });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const filters = new URLSearchParams({ page: String(page) });
    if (search) filters.set('search', search);
    if (section !== 'catalog' && location) filters.set('locationId', location);
    const run = async () => {
      if (section === 'catalog') {
        if (includeInactive) filters.set('includeInactive', 'true');
        const next = await materialsApi.catalog(filters, controller.signal);
        if (!controller.signal.aborted) setCatalog(next);
        return;
      }
      if (section === 'stock' && tab === 'balance') {
        const next = await materialsApi.stock(filters, controller.signal);
        if (!controller.signal.aborted) setStock(next);
        return;
      }
      if (section === 'transfers') filters.set('type', 'TRANSFERENCIA');
      if (section === 'transfers' && status) filters.set('status', status);
      const next = await materialsApi.movements(filters, controller.signal);
      if (!controller.signal.aborted) setMovements(next);
    };
    void run().catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [section, tab, search, location, status, includeInactive, page, reload]);

  const runAction = async (work: () => Promise<unknown>, success: string) => {
    if (processing.current) return;
    processing.current = true;
    setActionError(''); setBusy(true);
    try {
      await work();
      setEdit(undefined); setMovementType(null);
      setReload((value) => value + 1);
      showToast('success', success);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Não foi possível concluir a operação.');
    } finally { processing.current = false; setBusy(false); }
  };

  const review = async (row: MaterialMovement, action: Review) => {
    const title = { confirm: 'Confirmar recebimento', reverse: 'Estornar movimentação', cancel: 'Cancelar transferência' }[action];
    let reason: string | undefined;
    if (action === 'confirm') {
      const ok = await confirm({ title, message: 'A quantidade será transferida para o local de destino.', confirmText: 'Confirmar recebimento' });
      if (!ok) return;
    } else {
      let message = 'A solicitação será cancelada sem alterar o estoque.';
      if (action === 'reverse') {
        message = row.destinationText
          ? 'Confirme que o material retornou à origem antes de devolver o saldo ao estoque.'
          : 'O efeito desta movimentação será revertido no estoque.';
      }
      const response = await prompt({
        title, type: 'danger', message, confirmText: title,
      });
      if (!response) return;
      reason = response;
    }
    await runAction(() => materialsApi.action(row.id, action, reason), 'Movimentação atualizada.');
  };

  const closeForm = () => { setEdit(undefined); setMovementType(null); setShowNfe(false); setActionError(''); };
  const openMovement = (type: MovementType) => { closeForm(); setMovementType(type); };
  const isBalance = section === 'stock' && tab === 'balance';
  const result = section === 'catalog' ? catalog : isBalance ? stock : movements;
  const hasFilter = !!(search || location || status || includeInactive);
  let description = 'Materiais de uso e consumo, separados dos produtos de venda.';
  if (section === 'stock') description = 'Consulte o saldo por local e registre entradas e baixas de materiais.';
  if (section === 'transfers') description = 'Envie materiais a um local cadastrado ou registre um destino não cadastrado.';

  return <div className="space-y-4">
    <PageHeader title={titles[section]} description={description} actions={<>
      {section === 'catalog' && canManage && <button className="btn-primary" disabled={!options || busy} onClick={() => { closeForm(); setEdit(null); }}><FatCowIcon name="add" size={16}/> Novo material</button>}
      {section === 'stock' && canAdjust && <>
        <button className="btn-secondary" disabled={!options || busy} onClick={() => { closeForm(); setShowNfe(true); }}><FatCowIcon name="magnifier" size={16}/> Entrada por NF-e</button>
        <button className="btn-primary" disabled={!options || busy} onClick={() => openMovement('ENTRADA')}><FatCowIcon name="arrow_in" size={16}/> Registrar entrada</button>
        <button className="btn-secondary" disabled={!options || busy} onClick={() => openMovement('BAIXA')}>Registrar baixa</button>
      </>}
      {section === 'transfers' && canTransfer && <button className="btn-primary" disabled={!options || busy} onClick={() => openMovement('TRANSFERENCIA')}><FatCowIcon name="add" size={16}/> Nova transferência</button>}
    </>}/>
    {optionsError && <Notice tone="error">{optionsError} <button className="underline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</button></Notice>}
    {actionError && <Notice tone="error">{actionError}</Notice>}
    {options && edit !== undefined && <MaterialForm key={edit?.id || 'new'} material={edit} options={options} busy={busy} close={closeForm}
      save={(data) => void runAction(() => materialsApi.save(data, edit?.id), 'Material salvo.')}/>}
    {options && movementType && <MovementForm key={movementType} type={movementType} options={options} workLocationId={workLocationId} busy={busy} close={closeForm}
      save={(data) => void runAction(() => materialsApi.move(data), 'Movimentação registrada.')}/>}
    {options && canAdjust && showNfe && <div className="space-y-3 border border-surface-200 bg-white p-4">
      <h2 className="font-semibold">Entrada de materiais por NF-e</h2>
      <NfeReceipt scope="materials" catalog={options.materials} locations={options.locations} workLocationId={workLocationId} onCancel={closeForm}
        onSaved={(count) => {
          closeForm();
          setPage(1); setTab('history'); setReload((value) => value + 1);
          showToast('success', `NF-e: ${count} item(ns) registrado(s).`);
        }}/>
    </div>}
    {section === 'stock' && <div className="flex flex-wrap gap-2" aria-label="Consulta de materiais">
      <button type="button" className={isBalance ? 'btn-primary' : 'btn-secondary'} aria-pressed={isBalance} onClick={() => { setPage(1); setTab('balance'); }}>Saldo por local</button>
      <button type="button" className={!isBalance ? 'btn-primary' : 'btn-secondary'} aria-pressed={!isBalance} onClick={() => { setPage(1); setTab('history'); }}>Histórico de movimentações</button>
    </div>}
    <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchText.trim()); }}>
      <FilterBar hasFilters={hasFilter} onClear={() => { setPage(1); setSearchText(''); setSearch(''); setLocation(''); setStatus(''); setIncludeInactive(false); }}>
        <label className="grid gap-1 text-sm">{section === 'transfers' ? 'Buscar material ou destino' : 'Buscar material'}
          <input type="search" maxLength={120} value={searchText} onChange={(event) => setSearchText(event.target.value)}/>
        </label>
        {section === 'catalog'
          ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeInactive} onChange={(event) => { setPage(1); setIncludeInactive(event.target.checked); }}/> Incluir inativos</label>
          : <label className="grid gap-1 text-sm">Filtrar por local<select value={location} onChange={(event) => { setPage(1); setLocation(event.target.value); }}>
            <option value="">Todos os locais</option>
            {options?.locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>}
        {section === 'transfers' && <label className="grid gap-1 text-sm">Situação<select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}>
          <option value="">Todas</option>
          {Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select></label>}
        <button type="submit" className="btn-secondary"><FatCowIcon name="magnifier" size={16}/> Buscar</button>
      </FilterBar>
    </form>
    {loading && <p role="status" className="text-sm text-surface-600">Carregando materiais...</p>}
    {!loading && error && <Notice tone="error">{error} <button className="underline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</button></Notice>}
    {!loading && !error && result && <>
      {result.data.length === 0 && <p className="border bg-white p-5 text-sm text-surface-600">{hasFilter ? 'Nenhum registro para os filtros escolhidos.' : 'Ainda não há registros.'}</p>}
      {section === 'catalog' && !!catalog?.data.length && <MaterialTable columns={['Código', 'Material', 'Unidade', 'Situação', 'Ações']}>
        {catalog.data.map((row) => <tr key={row.id}>
          <td>{row.code}</td><td className="font-semibold">{row.name}</td><td>{row.unit}</td><td>{row.active ? 'Ativo' : 'Inativo'}</td>
          <td>{canManage && <button className="btn-secondary" disabled={!options || busy} onClick={() => { closeForm(); setEdit(row); }}>Editar <span className="sr-only">{row.name}</span></button>}</td>
        </tr>)}
      </MaterialTable>}
      {isBalance && !!stock?.data.length && <MaterialTable columns={['Código', 'Material', 'Local', 'Saldo']}>
        {stock.data.map((row) => <tr key={`${row.material.id}-${row.location.id}`}><td>{row.material.code}</td><td className="font-semibold">{row.material.name}</td>
          <td>{row.location.name}</td><td className="tabular-nums">{formatQuantity(row.quantity)} {row.material.unit}</td></tr>)}
      </MaterialTable>}
      {section !== 'catalog' && !isBalance && !!movements?.data.length && <MaterialTable columns={['Data / operador', 'Material', 'Origem', 'Destino', 'Quantidade', 'Situação', 'Motivo / observações', 'Ações']}>
        {movements.data.map((row) => <tr key={row.id}>
          <td><span>{dateLabel(row.createdAt)}</span><small className="block text-surface-600">{row.createdBy.name}</small></td>
          <td><span className="font-semibold">{row.material.name}</span><small className="block text-surface-600">{movementLabels[row.type]} · {row.material.code}</small></td>
          <td>{row.origin?.name || '—'}</td>
          <td>{row.destination?.name || row.destinationText || '—'}{row.destinationText && <small className="block text-surface-600">Não cadastrado</small>}</td>
          <td className="tabular-nums">{formatQuantity(row.quantity)} {row.material.unit}</td>
          <td>{statusLabels[row.status]}{row.reviewedBy && <small className="block text-surface-600">{row.reviewedBy.name}{row.reviewedAt && ` · ${dateLabel(row.reviewedAt)}`}</small>}</td>
          <td className="max-w-72 break-words">{row.note || '—'}{row.reviewNote && <small className="block text-surface-600">Revisão: {row.reviewNote}</small>}
            {row.nfeItems?.map((line) => <details key={line.key + line.line} className="mt-1 text-xs">
              <summary>Dados da NF-e</summary><span className="block">{line.supplier}</span><span className="break-all">{line.key}</span>
            </details>)}
          </td>
          <td><div className="flex flex-wrap gap-2">
            {canConfirm && row.status === 'PENDENTE_CONFIRMACAO' && <button className="btn-secondary" disabled={busy} onClick={() => void review(row, 'confirm')}>Confirmar recebimento</button>}
            {canReverse && row.status === 'PENDENTE_CONFIRMACAO' && <button className="btn-secondary" disabled={busy} onClick={() => void review(row, 'cancel')}>Cancelar</button>}
            {canReverse && row.status === 'CONCLUIDA' && <button className="btn-secondary" disabled={busy} onClick={() => void review(row, 'reverse')}>Estornar</button>}
          </div></td>
        </tr>)}
      </MaterialTable>}
      <Pagination {...result.pagination} onChange={setPage}/>
    </>}
  </div>;
}

function MaterialTable({ columns, children }: { columns: string[]; children: React.ReactNode }) {
  return <div className="overflow-x-auto border border-surface-200 bg-white">
    <table className="w-full min-w-[28rem] text-left text-sm [&_td]:border-t [&_td]:border-surface-200 [&_td]:px-3 [&_td]:py-3">
      <thead className="bg-surface-100"><tr>{columns.map((column) => <th key={column} scope="col" className="px-3 py-2 font-semibold">{column}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}
