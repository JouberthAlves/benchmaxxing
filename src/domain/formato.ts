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

/** Placar de fliperama: 5 dígitos com zero à esquerda. 7482 → "07.482" */
export function fmtPlacar(n: number): string {
  const s = String(Math.max(0, Math.round(n))).padStart(5, '0');
  return `${s.slice(0, -3)}.${s.slice(-3)}`;
}

/** "2026-11-16" → "16/11" */
export function fmtData(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia ?? ''}/${mes ?? ''}`;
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
