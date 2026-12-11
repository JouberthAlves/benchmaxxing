/**
 * Contas da conferência dos trechos do log do HWiNFO (v0.8.0, Parte 2): segundos do log ↔ hora do
 * relógio, o ajuste das bordas de uma faixa e o trecho marcado à mão. Sem React: testável no Vitest.
 * Os trechos ficam em segundos desde a 1ª linha do log (`inicioLog`, hora local do PC que gravou).
 */
import type { TesteTrecho, TipoBateria, TrechoBateria } from '../../domain/tipos';

const DIA_S = 24 * 60 * 60;
/** Menor trecho que dá pra deixar ao arrastar uma borda. */
export const MIN_TRECHO_S = 1;

/** Um trecho na tela: o nome e a cor (token da peça) da faixa na linha do tempo. */
export interface TrechoNaTela {
  teste: TesteTrecho;
  nome: string;
  cor: string;
}

/**
 * Todos os trechos, na ordem da tela. v0.12.0: o render do Blender no processador e na placa de vídeo
 * (nas cores da CPU e da GPU, como o CPU-Z e o FurMark 2).
 */
const TODOS: readonly TrechoNaTela[] = [
  { teste: 'parado', nome: 'Parado', cor: 'var(--peca-outra)' },
  { teste: 'cpuz', nome: 'CPU-Z', cor: 'var(--peca-cpu)' },
  { teste: 'furmark', nome: 'FurMark 2', cor: 'var(--peca-gpu)' },
  { teste: 'blender-cpu', nome: 'Blender (CPU)', cor: 'var(--peca-cpu)' },
  { teste: 'blender-gpu', nome: 'Blender (GPU)', cor: 'var(--peca-gpu)' },
  { teste: 'crystaldiskmark', nome: 'CrystalDiskMark', cor: 'var(--peca-ssd)' },
];

/** v0.12.0: os trechos que o log de cada bateria tem (os que a conferência pede). */
const DA_BATERIA: Readonly<Record<TipoBateria, readonly TesteTrecho[]>> = {
  classica: ['parado', 'cpuz', 'furmark', 'crystaldiskmark'],
  blender: ['parado', 'blender-cpu', 'blender-gpu', 'crystaldiskmark'],
};

/**
 * v0.12.0: de que trechos saem os números da CPU e da GPU em cada bateria (os mesmos do leitor do
 * HWiNFO; repetidos aqui pra tela não carregar o leitor).
 */
export const CARGA_DA_BATERIA: Readonly<Record<TipoBateria, { cpu: TesteTrecho; gpu: TesteTrecho }>> = {
  classica: { cpu: 'cpuz', gpu: 'furmark' },
  blender: { cpu: 'blender-cpu', gpu: 'blender-gpu' },
};

/** Os trechos da bateria Clássica (como antes da 0.12.0). */
export const TRECHOS: readonly TrechoNaTela[] = trechosDaBateria('classica');

/** v0.12.0: os trechos de uma bateria, na ordem da tela. */
export function trechosDaBateria(bateria: TipoBateria): readonly TrechoNaTela[] {
  return TODOS.filter((t) => DA_BATERIA[bateria].includes(t.teste));
}

export function nomeDoTrecho(teste: TesteTrecho): string {
  return TODOS.find((t) => t.teste === teste)?.nome ?? teste;
}

/** v0.12.0: a cor da faixa de um trecho (de qualquer bateria). */
export function corDoTrecho(teste: TesteTrecho): string {
  return TODOS.find((t) => t.teste === teste)?.cor ?? 'var(--peca-outra)';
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

/**
 * Os trechos na ordem da tela (parado, CPU-Z, FurMark 2, CrystalDiskMark; v0.12.0: na Blender, o render
 * na CPU e na GPU no lugar do CPU-Z e do FurMark 2).
 */
export function emOrdemDosTestes(trechos: readonly TrechoBateria[]): TrechoBateria[] {
  const ordem = TODOS.map((t) => t.teste);
  return [...trechos].sort((a, b) => ordem.indexOf(a.teste) - ordem.indexOf(b.teste));
}
