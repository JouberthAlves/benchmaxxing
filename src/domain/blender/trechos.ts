/**
 * Bateria Blender (v0.12.0): os trechos do log do HWiNFO de cada render, pelas horas em que o app
 * rodou o launcher. O leitor do HWiNFO (`lerHwinfo` com `opcoes.trechos`) tira os números dos
 * trechos conferidos: render na CPU vai no lugar do `cpuz` e render na GPU no do `furmark` (até a
 * integração criar nomes próprios). Funções puras. Spec: `_spec/v0.12.0-blender.md`, seção 6.
 */
import { arredondar } from '../importar/comum';
import type { TesteTrecho, TrechoBateria } from '../tipos';
import type { AlvoBlender } from './tipos';

/** O trecho do log que cada alvo ocupa (os nomes que o `lerHwinfo` já sabe ler). */
export const TRECHO_DO_ALVO: Readonly<Record<AlvoBlender, TesteTrecho>> = { cpu: 'cpuz', gpu: 'furmark' };

const INICIO_LOG = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;

/** "AAAA-MM-DDTHH:MM:SS" (hora local, sem fuso) → milissegundos contados como UTC; inválido → null. */
function msDoInicio(inicioLog: string): number | null {
  const m = INICIO_LOG.exec(inicioLog);
  if (!m) return null;
  const [ano, mes, dia, h, min, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  const ms = Date.UTC(ano, mes - 1, dia, h, min, s);
  const d = new Date(ms);
  const confere =
    d.getUTCFullYear() === ano &&
    d.getUTCMonth() === mes - 1 &&
    d.getUTCDate() === dia &&
    d.getUTCHours() === h &&
    d.getUTCMinutes() === min &&
    d.getUTCSeconds() === s;
  return confere ? ms : null;
}

/** Segundos de um `Date` desde o início do log (a mesma conta das marcas no `hwinfo.ts`). */
function segundosDesde(inicioMs: number, quando: Date): number {
  const local = Date.UTC(
    quando.getFullYear(),
    quando.getMonth(),
    quando.getDate(),
    quando.getHours(),
    quando.getMinutes(),
    quando.getSeconds(),
    quando.getMilliseconds(),
  );
  return (local - inicioMs) / 1000;
}

/** Arredonda a 0,1 s, põe o início negativo em 0 e descarta o trecho vazio ou antes do log. */
function trecho(teste: TesteTrecho, inicio: number, fim: number): TrechoBateria | null {
  if (!Number.isFinite(inicio) || !Number.isFinite(fim)) return null;
  const i = Math.max(0, arredondar(inicio, 1));
  const f = arredondar(fim, 1);
  if (f <= 0 || f <= i) return null;
  return { teste, inicio: i, fim: f, confianca: 'alta' };
}

/**
 * As execuções do launcher (e o tempo parado, quando vem) → os trechos conferidos pro `lerHwinfo`:
 * um por alvo, do primeiro início ao último fim dele, em ordem de início. `inicioLog` é o
 * `DetalhesHwinfo.inicio`; inválido → nenhum trecho.
 */
export function trechosDaBateriaBlender(
  inicioLog: string,
  execucoes: readonly { alvo: AlvoBlender; inicio: Date; fim: Date }[],
  parado?: { inicio: Date; fim: Date },
): TrechoBateria[] {
  const inicioMs = msDoInicio(inicioLog);
  if (inicioMs === null) return [];
  const seg = (d: Date) => segundosDesde(inicioMs, d);

  const trechos: TrechoBateria[] = [];
  if (parado) {
    const t = trecho('parado', seg(parado.inicio), seg(parado.fim));
    if (t) trechos.push(t);
  }
  for (const alvo of ['cpu', 'gpu'] as const) {
    let inicio = Infinity;
    let fim = -Infinity;
    for (const e of execucoes) {
      if (e.alvo !== alvo) continue;
      const i = seg(e.inicio);
      const f = seg(e.fim);
      if (Number.isFinite(i) && i < inicio) inicio = i;
      if (Number.isFinite(f) && f > fim) fim = f;
    }
    const t = trecho(TRECHO_DO_ALVO[alvo], inicio, fim);
    if (t) trechos.push(t);
  }
  return trechos.sort((a, b) => a.inicio - b.inicio);
}
