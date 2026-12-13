/**
 * v0.14.0: os avisos de uma rodada (sem chave, nos dois apps): a lista já ordenada, a rodada anterior
 * do mesmo PC, as ressalvas (classe A, "Usar mesmo assim") e as dispensas (classe B, "Já sei, não avisar
 * de novo neste PC"). A classe C não se dispensa: "Entendi" só recolhe na tela. Funções puras; os avisos
 * não são guardados, só as ressalvas (na rodada) e as dispensas (no perfil).
 */
import { bateriaDe } from '../perfil';
import type { AvisoDispensado, Mudancas, PecaAfetada, Rodada, SpecsPerfil } from '../tipos';
import { IDS_AVISO, PIORA_DISPENSA } from './limiares';
import {
  sinalAmbienteSemTemperatura,
  sinalCondicoesDiferentes,
  sinalHotspotGpu,
  sinalLimiteCpu,
  sinalRam,
  sinalSemHwinfo,
  type Aviso,
} from './sinais';

/** v0.14.0: quantos avisos o painel da Nota mostra antes do "ver mais". */
export const MAX_AVISOS_VISIVEIS = 5;

/** v0.14.0: quantos avisos dispensados o perfil guarda (o `MAX_AVISOS_DISPENSADOS` do perfil). */
const MAX_DISPENSAS = 50;

export interface EntradaAvisos {
  rodada: Rodada;
  /** A rodada anterior do mesmo PC (`rodadaAnteriorDoPc`); null = a primeira (sem os avisos que comparam). */
  anterior: Rodada | null;
  /** As peças da conta: as gravadas na rodada, ou as do perfil numa rodada de antes da 0.9.0. */
  specs: SpecsPerfil;
  /** O TjMax do processador na base; null = fora da base ou sem TjMax (o limite fica não confirmado). */
  tjmaxC: number | null;
}

/** Instante de uma data ISO (só a data conta como meia-noite UTC); data que não dá pra ler = −∞. */
function instante(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

/**
 * v0.14.0: a rodada anterior do mesmo PC: a mais recente antes desta (por data), da mesma bateria (um
 * FurMark e um render do Blender não se comparam). Nenhuma: null.
 */
export function rodadaAnteriorDoPc(rodada: Rodada, rodadas: readonly Rodada[]): Rodada | null {
  const t = instante(rodada.data);
  const bateria = bateriaDe(rodada);
  let melhor: Rodada | null = null;
  for (const r of rodadas) {
    if (r.id === rodada.id || bateriaDe(r) !== bateria || !(instante(r.data) < t)) continue;
    if (!melhor || instante(r.data) > instante(melhor.data)) melhor = r;
  }
  return melhor;
}

/** A ordem da lista: classe C primeiro, depois grave, depois média; empate pela ordem de `IDS_AVISO`. */
function chave(a: Aviso): [number, number, number] {
  return [a.classe === 'C' ? 0 : 1, a.gravidade === 'grave' ? 0 : 1, IDS_AVISO.indexOf(a.id)];
}

export function ordenarAvisos(avisos: readonly Aviso[]): Aviso[] {
  return [...avisos].sort((a, b) => {
    const ka = chave(a);
    const kb = chave(b);
    return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2];
  });
}

/**
 * v0.14.0: os avisos da rodada, já ordenados (classe C, depois grave, depois média), com o texto pronto.
 * Os sinais 1, 2, 3, 4, 6 e 7 da spec; o 5 (dentro da variação) é da comparação
 * (`variacoesDentroDoRuido`). Sem dado, sem aviso.
 */
export function avisosDaRodada(e: EntradaAvisos): Aviso[] {
  return ordenarAvisos([
    ...sinalHotspotGpu(e.rodada, e.anterior),
    ...sinalLimiteCpu(e.rodada, e.tjmaxC, e.specs.cpu.nome),
    ...sinalCondicoesDiferentes(e.rodada, e.anterior),
    ...sinalAmbienteSemTemperatura(e.rodada, e.anterior),
    ...sinalRam(e.specs),
    ...sinalSemHwinfo(e.rodada),
  ]);
}

/* ------------------------------------------------------------------ */
/* Classe A: ressalvas                                                 */
/* ------------------------------------------------------------------ */

/** v0.14.0: os avisos da classe A que a rodada ainda não aceitou ("Usar mesmo assim"). */
export function ressalvasQueFaltam(avisos: readonly Aviso[], rodada: Pick<Rodada, 'ressalvas'>): Aviso[] {
  const aceitas = new Set(rodada.ressalvas ?? []);
  return avisos.filter((a) => a.classe === 'A' && !aceitas.has(a.id));
}

/** v0.14.0: a rodada tem ressalva ("rodada com ressalva" na Nota)? */
export function temRessalva(rodada: Pick<Rodada, 'ressalvas'>): boolean {
  return (rodada.ressalvas?.length ?? 0) > 0;
}

/** v0.14.0: a rodada com o aviso da classe A aceito ("Usar mesmo assim"); outra classe: a rodada como veio. */
export function comRessalva<R extends Pick<Rodada, 'ressalvas'>>(rodada: R, aviso: Pick<Aviso, 'id' | 'classe'>): R {
  const atuais = rodada.ressalvas ?? [];
  if (aviso.classe !== 'A' || atuais.includes(aviso.id)) return rodada;
  return { ...rodada, ressalvas: [...atuais, aviso.id] };
}

/* ------------------------------------------------------------------ */
/* Classe B: dispensas                                                 */
/* ------------------------------------------------------------------ */

/** As mudanças marcam a peça? */
export function mudancasMarcam(m: Mudancas | undefined, peca: PecaAfetada): boolean {
  return m?.tipo === 'lista' && m.itens.some((i) => i.pecas.includes(peca));
}

/** O número do aviso piorou além da margem desde a dispensa? */
function piorou(aviso: Aviso, d: AvisoDispensado): boolean {
  const piora = PIORA_DISPENSA[aviso.id];
  if (!piora || aviso.valor === null || d.valor === null) return false;
  const passo = piora.sentido === 'sobe' ? aviso.valor - d.valor : d.valor - aviso.valor;
  return passo >= piora.margem;
}

/**
 * A dispensa foi zerada por uma rodada depois dela (até a rodada vista, inclusive) cujo "o que mudou"
 * marca a peça? Rodada vista de antes da dispensa: nada a zerar.
 */
function zerada(d: AvisoDispensado, rodada: Rodada, rodadas: readonly Rodada[]): boolean {
  if (d.peca === null) return false;
  const desde = instante(d.data);
  const ate = instante(rodada.data);
  const peca = d.peca;
  const naJanela = (r: Rodada) => instante(r.data) > desde && instante(r.data) <= ate;
  return [rodada, ...rodadas].some((r) => naJanela(r) && mudancasMarcam(r.mudancas, peca));
}

/**
 * v0.14.0: a dispensa ainda cala o aviso nesta rodada? Só na classe B, com o mesmo id, sem ter piorado
 * além da margem (hotspot +5 °C) e sem um "o que mudou" depois dela marcando a peça.
 */
export function dispensaVale(aviso: Aviso, d: AvisoDispensado, rodada: Rodada, rodadas: readonly Rodada[] = []): boolean {
  return aviso.classe === 'B' && d.id === aviso.id && !piorou(aviso, d) && !zerada(d, rodada, rodadas);
}

/**
 * v0.14.0: os avisos da rodada separados: os que aparecem (na ordem) e os dispensados (no "dispensados
 * (N)" recolhido). `rodadas` = as salvas, pra zerar a dispensa pelo "o que mudou" de uma rodada no meio.
 */
export function separarDispensados(
  avisos: readonly Aviso[],
  dispensas: readonly AvisoDispensado[] | undefined,
  rodada: Rodada,
  rodadas: readonly Rodada[] = [],
): { visiveis: Aviso[]; dispensados: Aviso[] } {
  const visiveis: Aviso[] = [];
  const dispensados: Aviso[] = [];
  for (const a of avisos) {
    const d = dispensas?.find((x) => x.id === a.id);
    (d && dispensaVale(a, d, rodada, rodadas) ? dispensados : visiveis).push(a);
  }
  return { visiveis, dispensados };
}

/**
 * v0.14.0: a lista do perfil com o aviso dispensado ("Já sei, não avisar de novo neste PC"): o id, o
 * número na hora, a data e a peça; troca a dispensa do mesmo id. Só a classe B (as outras: a lista como
 * veio). Passando de 50, sai a mais antiga.
 */
export function dispensar(
  dispensas: readonly AvisoDispensado[] | undefined,
  aviso: Aviso,
  agora: Date,
): AvisoDispensado[] {
  const atuais = [...(dispensas ?? [])];
  if (aviso.classe !== 'B') return atuais;
  const nova: AvisoDispensado = { id: aviso.id, valor: aviso.valor, data: agora.toISOString(), peca: aviso.peca };
  const outras = atuais.filter((d) => d.id !== aviso.id);
  const lista = [...outras, nova];
  if (lista.length <= MAX_DISPENSAS) return lista;
  return lista.sort((a, b) => instante(a.data) - instante(b.data)).slice(lista.length - MAX_DISPENSAS);
}

/** v0.14.0: a lista do perfil sem a dispensa do aviso (o "avisar de novo" do "dispensados (N)"). */
export function desfazerDispensa(dispensas: readonly AvisoDispensado[] | undefined, id: string): AvisoDispensado[] {
  return (dispensas ?? []).filter((d) => d.id !== id);
}

/**
 * v0.14.0: ao salvar uma rodada nova, as dispensas que continuam: as de peça que o "o que mudou" dela
 * marca saem (o perfil grava a lista que volta daqui).
 */
export function dispensasDepoisDaRodada(
  dispensas: readonly AvisoDispensado[] | undefined,
  mudancas: Mudancas | undefined,
): AvisoDispensado[] {
  return (dispensas ?? []).filter((d) => d.peca === null || !mudancasMarcam(mudancas, d.peca));
}
