import { downloadClubReport, pdfDateTime, pdfMoney, type ClubReport } from './clubReportPdf';

export const refundMethods: Record<string, string> = {
  DINHEIRO: 'Dinheiro', PIX: 'PIX', CARTAO_DEBITO: 'Cartão de débito', CARTAO_CREDITO: 'Cartão de crédito', CHEQUE: 'Cheque',
};

export type CardRefund = {
  id: string; requestId: string; cardCode: string; operator: string; createdAt: string;
  amount: string; previousBalance: string; balance: string; paymentMethod: string; paymentLabel?: string; reason: string;
};

export const refundMoney = pdfMoney;

export function cardRefundReport(refund: CardRefund): ClubReport {
  return {
    title: 'Comprovante de devolução de saldo', module: 'Comandas', fileName: `devolucao-saldo-${refund.id}`,
    details: [`Registro: ${refund.id}`, `Data e hora: ${pdfDateTime(refund.createdAt)} | Cartão: ${refund.cardCode}`,
      `Operador: ${refund.operator} | Forma de devolução: ${refund.paymentLabel || refundMethods[refund.paymentMethod] || refund.paymentMethod}`,
      'Comprovante de operação. Não é documento fiscal.'],
    sections: [
      { headers: ['Saldo anterior', 'Valor devolvido', 'Saldo após'], rows: [[refundMoney(refund.previousBalance), refundMoney(refund.amount), refundMoney(refund.balance)]], numeric: [0, 1, 2] },
      { headers: ['Motivo da devolução'], rows: [[refund.reason]] },
    ],
  };
}

export function downloadCardRefundReceipt(refund: CardRefund) {
  return downloadClubReport(cardRefundReport(refund));
}
