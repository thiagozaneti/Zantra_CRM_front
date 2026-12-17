import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import { hasActionPermission } from '../components/Layout';
import { useConfirm } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { paymentTypeApi, type PaymentType } from '../lib/paymentTypes';

const uses = [['sale', 'Vendas'], ['recharge', 'Recargas'], ['refund', 'Devoluções']] as const;
const blank = (): PaymentType => ({ code: '', name: '', active: true, sale: true, recharge: false, refund: false, position: 100 });

export default function PaymentTypes() {
  const canManage = hasActionPermission('payment-types:manage');
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [data, setData] = useState<PaymentType[]>([]);
  const [draft, setDraft] = useState<PaymentType>();
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    setLoading(true);
    try { setData(await paymentTypeApi.list()); }
    catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const save = async (value: PaymentType) => {
    setBusy(true);
    setError('');
    try {
      await paymentTypeApi.save(value, editing);
      setDraft(undefined);
      showToast('success', 'Forma de pagamento salva.');
      await load();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };
  const remove = async (item: PaymentType) => {
    if (!await confirm({ title: 'Excluir forma de pagamento?', message: `Excluir ${item.name}? Formas já utilizadas devem ser inativadas.` })) return;
    setBusy(true);
    setError('');
    try {
      await paymentTypeApi.remove(item.code);
      showToast('success', 'Forma de pagamento excluída.');
      await load();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  return <div className="space-y-4">
    <PageHeader title="Formas de pagamento" description="Defina as opções disponíveis em vendas, recargas e devoluções."/>
    <div className="flex flex-wrap gap-2">
      {canManage && <button className="btn-primary" disabled={busy} onClick={() => { setEditing(false); setDraft(blank()); }}>Nova forma de pagamento</button>}
      <button className="btn-secondary" disabled={busy || loading} onClick={() => void load()}>Atualizar</button>
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {canManage && draft && <form className="card space-y-4 p-4" onSubmit={(event) => { event.preventDefault(); void save(draft); }}>
      <h2 className="font-semibold">{editing ? 'Editar forma de pagamento' : 'Nova forma de pagamento'}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">Nome<input required maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}/></label>
        <label className="grid gap-1 text-sm">Código<input required pattern="[A-Z][A-Z0-9_]{1,19}" title="Letras sem acento, números ou sublinhado; comece com uma letra." maxLength={20} readOnly={editing} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}/></label>
        <label className="grid gap-1 text-sm">Ordem de exibição<input required type="number" min={0} max={9999} value={draft.position} onChange={(e) => setDraft({ ...draft, position: Number(e.target.value) })}/></label>
      </div>
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="mb-2 font-semibold">Disponível para</legend>
        {uses.map(([key, label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" disabled={draft.code === 'COMANDA'} checked={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}/>{label}</label>)}
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })}/>Ativa</label>
      </fieldset>
      <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Salvar</button><button className="btn-secondary" type="button" disabled={busy} onClick={() => setDraft(undefined)}>Cancelar</button></div>
    </form>}
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead><tr>{['Nome', 'Código', 'Disponível para', 'Ordem', 'Situação', ...(canManage ? ['Ações'] : [])].map((label) => <th scope="col" key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
        <tbody>{data.map((item) => <tr key={item.code} className="border-t border-surface-200">
          <td className="px-4 py-3 font-semibold">{item.name}</td><td className="px-4 py-3">{item.code}</td>
          <td className="px-4 py-3">{uses.filter(([key]) => item[key]).map(([, label]) => label).join(', ') || 'Nenhum fluxo'}</td>
          <td className="px-4 py-3">{item.position}</td><td className="px-4 py-3">{item.active ? 'Ativa' : 'Inativa'}</td>
          {canManage && <td className="px-4 py-3"><div className="flex gap-2">
            <button className="btn-secondary" disabled={busy} onClick={() => { setEditing(true); setDraft(item); }}>Editar</button>
            {!item.builtIn && <button className="btn-secondary" disabled={busy} onClick={() => void remove(item)}>Excluir</button>}
          </div></td>}
        </tr>)}</tbody>
      </table>
      {loading && <p role="status" className="p-4">Carregando formas de pagamento…</p>}
      {!loading && !error && !data.length && <p className="p-4">Nenhuma forma de pagamento cadastrada.</p>}
    </div>
  </div>;
}
