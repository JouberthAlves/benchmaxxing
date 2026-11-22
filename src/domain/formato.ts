const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const umaCasa = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 7482 → "7.482" */
export function fmt(n: number): string {
  return inteiro.format(n);
}

/** 6.1 → "+6,1%", -2 → "−2,0%" */
export function fmtPct(v: number): string {
  const arredondado = Math.round(v * 10) / 10;
  if (arredondado === 0) return '0,0%';
  return `${arredondado > 0 ? '+' : '−'}${umaCasa.format(Math.abs(arredondado))}%`;
}

/** "2026-11-16" (ou "2026-11-16T21:30:00-03:00") → "16/11" */
export function fmtData(iso: string): string {
  const [, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia ?? ''}/${mes ?? ''}`;
}

/** "2026-11-22T21:30:05-03:00" → "22/11/2026 às 21:30" (hora local gravada); sem hora → "22/11/2026". */
export function fmtDataHora(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  const data = `${dia ?? ''}/${mes ?? ''}/${ano ?? ''}`;
  const hora = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/.exec(iso)?.[1];
  return hora ? `${data} às ${hora}` : data;
}

/** Posição no placar: 8 → "08" */
export function fmtPosicao(p: number): string {
  return String(p).padStart(2, '0');
}

/** Texto digitado em pt-BR ("1.234,5" não chega aqui; só dígitos e vírgula) → número. */
export function lerNumero(texto: string): number | null {
  if (!texto) return null;
  const n = Number(texto.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
