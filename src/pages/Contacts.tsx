import PageHeader from '../components/PageHeader';
import FatCowIcon from '../components/FatCowIcon';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { hasActionPermission } from '../components/Layout';
import { Contact, kinds, Kind, reportQuery, getRecord, writeRecord } from './treasury/records';
import { FilterBar, ReadState, RecordsTable, useRecords } from './treasury/RecordControls';
import { Page } from './treasury/treasuryApi';
import { useTreasuryAction } from './treasury/useTreasuryAction';

const blank = { name: '', document: '', address: '', phone: '', employee: false, supplier: false, tenant: false, jobTitle: '', userId: null, active: true };
const types = Object.keys(kinds) as Kind[];

export default function Contacts() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const [inactive, setInactive] = useState(params.get('inactive') === 'true');
  const [kind, setKind] = useState(params.get('kind') || '');
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState<(Omit<Contact, 'id'> & { id?: string }) | null>(null);
  const [users, setUsers] = useState<{ id: string; name: string }[]>([]);
  const { run, busy, showToast } = useTreasuryAction();
  const canWrite = hasActionPermission('contacts:manage');
  const list = useRecords<Page<Contact>>('/contacts', params, version);
  const reload = () => setVersion((value) => value + 1);
  const edit = (contact?: Contact) => {
    setForm(contact || blank);
    void getRecord<{ id: string; name: string }[]>('/references/users').then(setUsers).catch(() => {
      showToast('warning', 'Não foi possível carregar os usuários para vínculo opcional.');
    });
  };
  return <div className="mx-auto max-w-6xl space-y-4">
    <PageHeader title="Cadastros compartilhados" description="Funcionários, fornecedores e arrendatários em um só cadastro."
      actions={canWrite && <button className="btn-primary" onClick={() => edit()} disabled={busy}><FatCowIcon name="add" size={16}/>Novo cadastro</button>} />
    {form && <form className="card grid gap-3 p-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void run(async () => {
      await writeRecord(form.id ? `/contacts/${form.id}` : '/contacts', form.id ? 'PUT' : 'POST', { ...form, document: form.document ?? '', jobTitle: form.jobTitle ?? '', address: form.address ?? '', phone: form.phone ?? '' });
      setForm(null); reload(); showToast('success', 'Cadastro salvo.');
    }); }}>
      <label className="grid gap-1 text-sm">Nome<input required maxLength={200} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">CPF ou CNPJ (opcional)<input maxLength={30} value={form.document ?? ''} onChange={(event) => setForm({ ...form, document: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Endereço (opcional)<input maxLength={300} value={form.address ?? ''} onChange={(event) => setForm({ ...form, address: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Telefone (opcional)<input type="tel" maxLength={30} value={form.phone ?? ''} onChange={(event) => setForm({ ...form, phone: event.target.value })}/></label>
      <fieldset className="flex flex-wrap gap-3 sm:col-span-2"><legend className="mb-1 text-sm">Tipo de cadastro</legend>{types.map((type) => <label key={type} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={form[type]} onChange={(event) => setForm({ ...form, [type]: event.target.checked, userId: type === 'employee' && !event.target.checked ? null : form.userId })}/>{kinds[type]}</label>)}</fieldset>
      {form.employee && <>
        <label className="grid gap-1 text-sm">Função<input maxLength={120} value={form.jobTitle ?? ''} onChange={(event) => setForm({ ...form, jobTitle: event.target.value })}/></label>
        <label className="grid gap-1 text-sm">Usuário vinculado (opcional)<select value={form.userId || ''} onChange={(event) => setForm({ ...form, userId: event.target.value || null })}><option value="">Sem conta de acesso</option>
          {form.userId && !users.some((user) => user.id === form.userId) && <option value={form.userId}>Vínculo existente</option>}
          {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
        </select></label>
      </>}
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })}/>Ativo para novos lançamentos</label>
      <div className="flex gap-2 sm:col-span-2"><button className="btn-primary" disabled={busy}>Salvar</button><button type="button" className="btn-secondary" disabled={busy} onClick={() => setForm(null)}>Voltar</button></div>
    </form>}
    <form onSubmit={(event) => { event.preventDefault(); setParams(reportQuery({ search: search.trim(), kind, inactive: inactive ? 'true' : '' })); }}>
      <FilterBar>
        <label className="grid gap-1 text-sm">Nome ou documento<input maxLength={120} value={search} onChange={(event) => setSearch(event.target.value)}/></label>
        <label className="grid gap-1 text-sm">Tipo<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="">Todos</option>{types.map((type) => <option key={type} value={type}>{kinds[type]}</option>)}</select></label>
        <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={inactive} onChange={(event) => setInactive(event.target.checked)}/>Mostrar inativos</label>
        <button className="btn-secondary">Buscar</button>
      </FilterBar>
    </form>
    <ReadState pending={!list.data} error={list.error} onRetry={reload}/>
    {list.data && <RecordsTable rows={list.data} filters={[params.get('search') && `Busca: “${params.get('search')}”`, kinds[params.get('kind') as Kind], params.get('inactive') === 'true' && 'Inclui inativos'].filter((item): item is string => !!item)} columns={['Nome', 'Tipo', 'Documento', 'Função', 'Situação']} row={(row) => [row.name, types.filter((type) => row[type]).map((type) => kinds[type]).join(', '), row.document || '—', row.jobTitle || '—', row.active ? 'Ativo' : 'Inativo']}
      actions={canWrite ? (row) => <button className="btn-secondary px-2 py-1" disabled={busy} onClick={() => edit(row)}><FatCowIcon name="pencil" size={16}/>Editar</button> : undefined}
      onPage={(page) => { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next); }}/>}
  </div>;
}
