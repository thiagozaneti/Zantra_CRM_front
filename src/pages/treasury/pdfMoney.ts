const units = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const teens = ['dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const tens = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const hundreds = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
const scales = ['', 'mil', 'milhão', 'bilhão', 'trilhão'];
const plurals = ['', 'mil', 'milhões', 'bilhões', 'trilhões'];

export function toCents(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new Error('Valor monetário inválido.');
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

export function centsCurrency(value: bigint): string {
  return `R$ ${(value / 100n).toLocaleString('pt-BR')},${String(value % 100n).padStart(2, '0')}`;
}

function belowThousand(value: number): string {
  if (value === 100) return 'cem';
  const last = value % 100;
  const tail = last >= 10 && last < 20 ? teens[last - 10] : [tens[Math.floor(last / 10)], units[last % 10]].filter(Boolean).join(' e ');
  return [hundreds[Math.floor(value / 100)], tail].filter(Boolean).join(' e ');
}

function wholeWords(value: bigint): string {
  const parts: { value: number; text: string }[] = [];
  for (let scale = 0; value > 0n; scale++, value /= 1000n) {
    const group = Number(value % 1000n);
    if (!group) continue;
    if (scale === 1 && group === 1) parts.unshift({ value: group, text: 'mil' });
    else parts.unshift({ value: group, text: [belowThousand(group), group === 1 ? scales[scale] : plurals[scale]].filter(Boolean).join(' ') });
  }
  return parts.map((part, index) => {
    if (!index) return part.text;
    const connect = index === parts.length - 1 && (part.value < 100 || part.value % 100 === 0);
    return (connect ? ' e ' : ', ') + part.text;
  }).join('');
}

export function moneyInWords(value: string): string {
  const cents = toCents(value);
  const reais = cents / 100n;
  const residual = Number(cents % 100n);
  const items: string[] = [];
  if (reais === 1n) items.push('um real');
  else if (reais > 0n) items.push(`${wholeWords(reais)}${reais % 1000000n === 0n ? ' de' : ''} reais`);
  if (residual) items.push(`${belowThousand(residual)} ${residual === 1 ? 'centavo' : 'centavos'}`);
  return items.join(' e ') || 'zero reais';
}
