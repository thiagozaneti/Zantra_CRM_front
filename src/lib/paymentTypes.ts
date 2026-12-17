import { useEffect, useState } from 'react';
import { request } from './api';

export type PaymentUse = 'sale' | 'recharge' | 'refund';
export type PaymentOption = { code: string; name: string };
export type PaymentType = PaymentOption & Record<PaymentUse, boolean> & { active: boolean; position: number; builtIn?: boolean };

export const paymentTypeApi = {
  list: (): Promise<PaymentType[]> => request('/payment-types'),
  save: (value: PaymentType, editing: boolean): Promise<PaymentType> => request(editing ? `/payment-types/${value.code}` : '/payment-types', {
    method: editing ? 'PUT' : 'POST', body: JSON.stringify(value),
  }),
  remove: (code: string) => request(`/payment-types/${code}`, { method: 'DELETE' }),
  options: (usage: PaymentUse, history = false): Promise<PaymentOption[]> => request(`/payment-types/options?usage=${usage}${history ? '&history=true' : ''}`),
};

export function usePaymentOptions(usage: PaymentUse, history = false, enabled = true) {
  const [state, setState] = useState<{ key: string; options: PaymentOption[]; error: string }>();
  const key = `${usage}:${history}:${enabled}`;
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    Promise.resolve().then(() => paymentTypeApi.options(usage, history)).then((options) => {
      if (current) setState({ key, options, error: '' });
    }).catch(() => {
      if (current) setState({ key, options: [], error: 'Não foi possível carregar as formas de pagamento. Atualize a página para tentar novamente.' });
    });
    return () => { current = false; };
  }, [usage, history, enabled, key]);
  const latest = state?.key === key ? state : undefined;
  return { options: latest?.options ?? [], error: latest?.error ?? '', loading: enabled && !latest };
}
