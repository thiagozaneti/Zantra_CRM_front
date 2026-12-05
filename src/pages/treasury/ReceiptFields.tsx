import { type ReceiptDetails, receiptPaymentMethods } from './records';

export default function ReceiptFields({ value, onChange }: { value: ReceiptDetails; onChange: (next: ReceiptDetails) => void }) {
  return <>
    <label className="grid gap-1 text-sm">Evento (opcional)
      <input maxLength={120} value={value.event} onChange={(event) => onChange({ ...value, event: event.target.value })} />
    </label>
    <label className="grid gap-1 text-sm">Data do pagamento
      <input type="date" required={!!value.paymentMethod} value={value.paymentDate} onChange={(event) => onChange({ ...value, paymentDate: event.target.value })} />
    </label>
    <label className="grid gap-1 text-sm">Forma de pagamento
      <select required={!!value.paymentDate} value={value.paymentMethod} onChange={(event) => onChange({ ...value, paymentMethod: event.target.value as ReceiptDetails['paymentMethod'] })}>
        <option value="">Não informada</option>
        {Object.entries(receiptPaymentMethods).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select>
    </label>
    <p className="text-xs text-surface-600 sm:col-span-2">Se o pagamento já ocorreu, informe a data e a forma. Emitir o recibo não realiza o pagamento.</p>
  </>;
}
