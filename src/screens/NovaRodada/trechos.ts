/**
 * Contas da conferência dos trechos do log do HWiNFO (v0.8.0, Parte 2): segundos do log ↔ hora do
 * relógio, o ajuste das bordas de uma faixa e o trecho marcado à mão. Sem React: testável no Vitest.
 * Os trechos ficam em segundos desde a 1ª linha do log (`inicioLog`, hora local do PC que gravou).
 */
import type { TesteTrecho, TrechoBateria } from '../../domain/tipos';

const DIA_S = 24 * 60 * 60;
/** Menor trecho que dá pra deixar ao arrastar uma borda. */
export const MIN_TRECHO_S = 1;

/** Nome de cada trecho na tela e a cor (token da peça) da faixa na linha do tempo. */
export const TRECHOS: readonly { teste: TesteTrecho; nome: string; cor: string }[] = [
  { teste: 'parado', nome: 'Parado', cor: 'var(--peca-outra)' },
  { teste: 'cpuz', nome: 'CPU-Z', cor: 'var(--peca-cpu)' },
  { teste: 'furmark', nome: 'FurMark 2', cor: 'var(--peca-gpu)' },
  { teste: 'crystaldiskmark', nome: 'CrystalDiskMark', cor: 'var(--peca-ssd)' },
];

export function nomeDoTrecho(teste: TesteTrecho): string {
  return TRECHOS.find((t) => t.teste === teste)?.nome ?? teste;
}

/** Segundos do dia da 1ª linha do log ("AAAA-MM-DDTHH:MM:SS"), ou null. */
export function segundosDoDia(inicioLog: string | undefined): number | null {
  const m = /T(\d{2}):(\d{2}):(\d{2})/.exec(inicioLog ?? '');
  if (!m) return null;
  const [h, min, s] = m.slice(1).map(Number) as [number, number, number];
  return h * 3600 + min * 60 + s;
}

function dois(n: number): string {
  return String(n).padStart(2, '0');
}

/** "21:32:09": a hora do relógio `t` segundos depois do início do log (passa da meia-noite). */
export function horaNoLog(inicioLog: string | undefined, t: number): string {
  const base = segundosDoDia(inicioLog) ?? 0;
  const total = (((Math.round(base + t) % DIA_S) + DIA_S) % DIA_S) as number;
  return `${dois(Math.floor(total / 3600))}:${dois(Math.floor((total % 3600) / 60))}:${dois(total % 60)}`;
}

/**
 * Hora digitada ("21:32" ou "21:32:09") → segundos desde o início do log. Um log que passa da
 * meia-noite também vale (a hora menor que a do início é do dia seguinte). Fora do log: null.
 */
export function tDaHora(inicioLog: string | undefined, hora: string, duracao: number): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(hora.trim());
  const base = segundosDoDia(inicioLog);
  if (!m || base === null) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3] ?? 0);
  if (h > 23 || min > 59 || s > 59) return null;
  const t = (((h * 3600 + min * 60 + s - base) % DIA_S) + DIA_S) % DIA_S;
  return t <= duracao + 0.5 ? Math.min(t, duracao) : null;
}

/**
 * Move uma borda do trecho pra `t` (segundos), dentro do log e sem cruzar a outra borda (fica pelo
 * menos `MIN_TRECHO_S`).
 */
export function moverBorda(trecho: TrechoBateria, borda: 'inicio' | 'fim', t: number, duracao: number): TrechoBateria {
  const limitado = Math.max(0, Math.min(t, duracao));
  if (borda === 'inicio') return { ...trecho, inicio: Math.min(limitado, trecho.fim - MIN_TRECHO_S) };
  return { ...trecho, fim: Math.max(limitado, trecho.inicio + MIN_TRECHO_S) };
}

/**
 * O trecho de um teste que o app não achou, marcado à mão: o primeiro vão livre do log com pelo
 * menos 10% da duração (senão, o meio do log), com a confiança baixa até a pessoa confirmar.
 */
export function trechoAMao(teste: TesteTrecho, existentes: readonly TrechoBateria[], duracao: number): TrechoBateria {
  const tamanho = Math.max(MIN_TRECHO_S, duracao * 0.1);
  const ocupados = [...existentes].sort((a, b) => a.inicio - b.inicio);
  let cursor = 0;
  for (const t of ocupados) {
    if (t.inicio - cursor >= tamanho) break;
    cursor = Math.max(cursor, t.fim);
  }
  const inicio = cursor + tamanho <= duracao ? cursor : Math.max(0, duracao / 2 - tamanho / 2);
  return { teste, inicio, fim: Math.min(duracao, inicio + tamanho), confianca: 'baixa' };
}

/** Os trechos na ordem da tela (parado, CPU-Z, FurMark 2, CrystalDiskMark). */
export function emOrdemDosTestes(trechos: readonly TrechoBateria[]): TrechoBateria[] {
  const ordem = TRECHOS.map((t) => t.teste);
  return [...trechos].sort((a, b) => ordem.indexOf(a.teste) - ordem.indexOf(b.teste));
}
