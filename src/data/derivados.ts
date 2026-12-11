/**
 * Contas feitas em cima das rodadas (usadas por mais de uma tela). As rodadas vêm sempre por
 * parâmetro (as de exemplo ou as salvas, conforme o `verExemplo`). v0.9.0: notas, placar e barras
 * saem das contas do domínio (`domain/nota.ts`, `domain/builds.ts`) com a base de peças, nos dois
 * modos; nenhuma nota é digitada nem guardada. v0.12.0: a nota de cada rodada sai pela bateria dela
 * (`notaDaRodadaPelaBateria`) e o Ranking lê uma bateria por vez (`rankingDaBateria`).
 */
import type { EstiloRodada } from '../components/AmostraRodada';
import type { CategoriaBarras, SerieBarras } from '../components/BarrasRodadas';
import { BASE, type BaseDePecas } from '../domain/base';
import { BASE_BLENDER } from '../domain/blender/baseBlenderDados';
import { rankingBlender, type BuildForaBlender } from '../domain/blender/buildsBlender';
import { notasDoPcBlender } from '../domain/blender/notaBlender';
import type { BaseBlender } from '../domain/blender/tipos';
import { BUILDS, type BuildDaBase } from '../domain/builds';
import { ID_CYBERPUNK, type CyberpunkMedido, type EntradaFps } from '../domain/fps';
import { medicaoDe } from '../domain/jogos';
import {
  calcularNotaGeral,
  medidasDaRodada,
  NOTA_MAXIMA,
  pecasNaBase,
  type NotaDaRodada,
  type PecasNaBase,
} from '../domain/nota';
import { notaDaRodadaPelaBateria } from '../domain/notaRodada';
import { nomeFonte, nomeRam } from '../domain/pecas';
import { bateriaDe } from '../domain/perfil';
import { cyberpunkServeDeBase, idsDaBateria, testeFeito } from '../domain/rodada';
import type {
  IdBench,
  LinhaMedia,
  MedicaoJogo,
  NotaPeca,
  ResultadoBench,
  Rodada,
  SpecsPerfil,
  TipoBateria,
} from '../domain/tipos';

/** Id da linha do seu PC no placar. */
export const ID_SEU_PC = 'seu-pc';

export function rodadaPorId(rodadas: readonly Rodada[], id: string | null | undefined): Rodada | undefined {
  return id ? rodadas.find((r) => r.id === id) : undefined;
}

/** "Rodada 1 · antes da pasta térmica" → "Rodada 1" */
export function nomeCurto(r: Rodada): string {
  return r.nome.split(' · ')[0] ?? r.nome;
}

export function valorBench(r: Rodada, bench: IdBench, chave: string): number | null {
  const v = r.resultados.find((x) => x.bench === bench)?.valores[chave];
  return typeof v === 'number' ? v : null;
}

/** Da mais antiga pra mais nova (a data ISO ordena como texto). */
export function emOrdemDeData(rodadas: readonly Rodada[]): Rodada[] {
  return [...rodadas].sort((a, b) => a.data.localeCompare(b.data));
}

/** A rodada mais recente (por data), completa ou não: é a que vale para a nota do seu PC. */
export function ultimaRodada(rodadas: readonly Rodada[]): Rodada | undefined {
  const ordenadas = emOrdemDeData(rodadas);
  return ordenadas[ordenadas.length - 1];
}

/** A primeira rodada (por data): a base do "acima da primeira rodada" do Ranking. */
export function primeiraRodada(rodadas: readonly Rodada[]): Rodada | undefined {
  return emOrdemDeData(rodadas)[0];
}

/* ------------------------------------------------------------------ */
/* Notas (v0.9.0)                                                      */
/* ------------------------------------------------------------------ */

/**
 * A nota de cada rodada, pelo id: as peças gravadas na rodada (ou, numa rodada de antes da 0.9.0,
 * as do perfil) e os números medidos. Sempre recalculada: a base nova vale para as rodadas antigas.
 * v0.12.0: pela bateria de cada rodada (a Blender com a base Blender; a Clássica e as sem o campo, a de
 * sempre).
 */
export function notasDasRodadas(rodadas: readonly Rodada[], pecasDoPerfil: SpecsPerfil): Map<string, NotaDaRodada> {
  return new Map(rodadas.map((r) => [r.id, notaDaRodadaPelaBateria(r, pecasDoPerfil)]));
}

/** v0.12.0: as rodadas de uma bateria (sem o campo `bateria`, a Clássica), na ordem em que vieram. */
export function rodadasDaBateria(rodadas: readonly Rodada[], bateria: TipoBateria): Rodada[] {
  return rodadas.filter((r) => bateriaDe(r) === bateria);
}

/** Uma linha do placar: uma build da base ou o seu PC (nota da última rodada). */
export interface LinhaPlacar {
  id: string;
  nome: string;
  nota: number;
  /** A nota passou de 10.000 (a Threadripper): a tela mostra "+10.000". */
  acimaDoTopo: boolean;
  /** Ausente na linha do seu PC. */
  build?: BuildDaBase;
}

/**
 * As builds e o seu PC, da maior para a menor nota. Sem nota do seu PC (nenhuma rodada), só as
 * builds. Empate: a build fica na frente (o seu PC precisa passar dela).
 */
export function linhasPlacar(builds: readonly BuildDaBase[], notaSeuPc: number | null): LinhaPlacar[] {
  const linhas: LinhaPlacar[] = builds.map((b) => ({
    id: b.id,
    nome: b.nome,
    nota: b.nota,
    acimaDoTopo: b.acimaDoTopo,
    build: b,
  }));
  if (notaSeuPc !== null) {
    linhas.push({ id: ID_SEU_PC, nome: 'Seu PC', nota: notaSeuPc, acimaDoTopo: notaSeuPc > 10000 });
  }
  return linhas.sort((a, b) => b.nota - a.nota || Number(a.id === ID_SEU_PC) - Number(b.id === ID_SEU_PC));
}

/** Posição do seu PC no placar (1 = primeiro), ou null quando ele não está. */
export function posicaoSeuPc(linhas: readonly LinhaPlacar[]): number | null {
  const i = linhas.findIndex((l) => l.id === ID_SEU_PC);
  return i === -1 ? null : i + 1;
}

/**
 * Variação da nota atual sobre a da primeira rodada, em %; null sem as duas (ou com a mesma rodada,
 * ou com a primeira valendo 0).
 */
export function variacaoSobrePrimeira(atual: number | null, primeira: number | null): number | null {
  if (atual === null || primeira === null || primeira === 0) return null;
  return ((atual - primeira) / primeira) * 100;
}

/* ------------------------------------------------------------------ */
/* Placar por bateria (v0.12.0)                                        */
/* ------------------------------------------------------------------ */

/** v0.12.0: o placar de uma bateria: as builds com nota e as que ficaram fora (só na Blender, com o motivo). */
export interface PlacarDaBateria {
  builds: readonly BuildDaBase[];
  fora: readonly BuildForaBlender[];
}

let placarBlender: PlacarDaBateria | null = null;

/**
 * v0.12.0: as builds do placar de cada bateria: as da Clássica (`BUILDS`, base de peças) ou as da
 * Blender (`rankingBlender` com a base Blender do app, calculado uma vez, quando alguém pede).
 */
export function placarDaBateria(bateria: TipoBateria): PlacarDaBateria {
  if (bateria === 'classica') return { builds: BUILDS, fora: [] };
  placarBlender ??= rankingBlender(BASE_BLENDER);
  return placarBlender;
}

/** v0.12.0: uma nota sem rodada (a do seu PC pela base): a geral e a das 7 peças. */
export interface NotaPelaBase {
  geral: number;
  acimaDoTopo: boolean;
  pecas: NotaPeca[];
}

/**
 * v0.12.0: a nota do seu PC no placar Blender quando não há rodada da bateria Blender: as peças pela
 * base Blender com as regras das builds (valores da base e temperatura de referência), pra ficar lado
 * a lado com elas.
 */
export function notaPelaBaseBlender(
  pecas: SpecsPerfil,
  baseBlender: BaseBlender = BASE_BLENDER,
  base: BaseDePecas = BASE,
): NotaPelaBase {
  const notas = notasDoPcBlender(pecas, {}, baseBlender, { build: true }, base);
  const geral = calcularNotaGeral(notas);
  return { geral, acimaDoTopo: geral > NOTA_MAXIMA, pecas: notas };
}

/** v0.12.0: o que o Ranking mostra de uma bateria. */
export interface RankingDaBateria {
  bateria: TipoBateria;
  /** As rodadas da bateria, da mais antiga pra mais nova. */
  rodadas: Rodada[];
  primeira: Rodada | undefined;
  ultima: Rodada | undefined;
  /**
   * A nota do seu PC no placar: a da última rodada da bateria; na Blender sem rodada dela, a das peças
   * pela base (`pelaBase`); na Clássica sem rodada, null (o PC fica fora do placar). Pela base sem a
   * nota Blender do processador ou da placa de vídeo, também null (`foraDoPlacar` diz por quê).
   */
  seuPc: (NotaPelaBase & { pelaBase: boolean }) | null;
  linhas: LinhaPlacar[];
  /** Posição do seu PC no placar (1 = primeiro), ou null. */
  posicao: number | null;
  /** A última sobre a primeira rodada da bateria, em %; null com menos de duas. */
  variacao: number | null;
  /** As builds que ficaram fora do placar (só na Blender, com o motivo). */
  fora: readonly BuildForaBlender[];
  /**
   * v0.12.0: por que o seu PC pela base ficou fora do placar Blender (o processador ou a placa de vídeo
   * sem nota no Blender, como as builds que ficam fora): as explicações dessas peças; senão null.
   */
  foraDoPlacar: string | null;
}

/**
 * v0.12.0: o Ranking de uma bateria. Só as rodadas dela contam (as notas de baterias diferentes não se
 * comparam): a nota do seu PC (a última rodada), a variação sobre a primeira e o placar da bateria. Na
 * Blender sem nenhuma rodada dela, o seu PC entra pela base (`pecas`: as do perfil ou as do PC de
 * exemplo); `pelaBase: false` não deixa (enquanto as rodadas salvas ainda estão sendo lidas). Pela base
 * vale a regra das builds: sem a nota Blender do processador ou da placa de vídeo, o PC fica fora.
 */
export function rankingDaBateria(
  bateria: TipoBateria,
  rodadas: readonly Rodada[],
  notas: ReadonlyMap<string, NotaDaRodada>,
  pecas: SpecsPerfil,
  opcoes: { pelaBase?: boolean } = {},
): RankingDaBateria {
  const daBateria = emOrdemDeData(rodadasDaBateria(rodadas, bateria));
  const primeira = daBateria[0];
  const ultima = daBateria[daBateria.length - 1];
  const notaUltima = ultima ? notas.get(ultima.id) : undefined;
  const notaPrimeira = primeira ? notas.get(primeira.id) : undefined;
  let seuPc: RankingDaBateria['seuPc'] = null;
  let foraDoPlacar: string | null = null;
  if (notaUltima) {
    seuPc = { geral: notaUltima.geral, acimaDoTopo: notaUltima.acimaDoTopo, pecas: notaUltima.pecas, pelaBase: false };
  } else if (bateria === 'blender' && !ultima && opcoes.pelaBase !== false) {
    const pelaBase = notaPelaBaseBlender(pecas);
    // A mesma proteção do `calcularBuildBlender`: sem a nota Blender do processador ou da placa de vídeo
    // (vídeo integrado, placa sem suporte, peça sem referência), a nota reescalada não se compara com a
    // das builds, e o seu PC fica fora do placar, com o motivo.
    const semNota = pelaBase.pecas.filter((p) => (p.tipo === 'cpu' || p.tipo === 'gpu') && p.selo === 'sem-dado');
    if (semNota.length > 0) foraDoPlacar = semNota.map((p) => p.explicacao).join(' ');
    else seuPc = { ...pelaBase, pelaBase: true };
  }
  const placar = placarDaBateria(bateria);
  const linhas = linhasPlacar(placar.builds, seuPc?.geral ?? null);
  const variacao =
    primeira && ultima && primeira.id !== ultima.id
      ? variacaoSobrePrimeira(notaUltima?.geral ?? null, notaPrimeira?.geral ?? null)
      : null;
  return {
    bateria,
    rodadas: daBateria,
    primeira,
    ultima,
    seuPc,
    linhas,
    posicao: posicaoSeuPc(linhas),
    variacao,
    fora: placar.fora,
    foraDoPlacar,
  };
}

/** Categorias das barras por peça (Ranking e Comparar). */
export const CATEGORIAS_BARRAS: readonly CategoriaBarras[] = [
  { tipo: 'cpu', rotulo: 'CPU' },
  { tipo: 'gpu', rotulo: 'GPU' },
  { tipo: 'armazenamento', rotulo: 'SSD' },
  { tipo: 'ram', rotulo: 'RAM' },
  { tipo: 'temperatura', rotulo: 'Temp.' },
];

/** As barras de uma rodada com a nota calculada. Peça sem dado: null (sem barra). */
export function serieBarras(r: Rodada, nota: NotaDaRodada, estilo: EstiloRodada): SerieBarras {
  return serieDasNotas(nomeCurto(r), nota, estilo);
}

/**
 * v0.12.0: as barras de uma nota com o rótulo dado (a de uma rodada, ou a do seu PC pela base). Peça
 * sem dado: null (sem barra).
 */
export function serieDasNotas(
  rotulo: string,
  nota: { geral: number; pecas: readonly NotaPeca[] },
  estilo: EstiloRodada,
): SerieBarras {
  return {
    rotulo,
    estilo,
    total: nota.geral,
    valores: CATEGORIAS_BARRAS.map((c) => {
      const n = nota.pecas.find((p) => p.tipo === c.tipo);
      return n && n.selo !== 'sem-dado' ? n.nota : null;
    }),
  };
}

/**
 * O modelo mostrado ao lado da nota de cada item: o nome da peça nas peças da rodada (ou da build).
 * Temperatura: o processador (é a temperatura dele).
 */
export function modeloDaNota(n: NotaPeca, s: SpecsPerfil): string {
  switch (n.tipo) {
    case 'cpu':
    case 'temperatura':
      return s.cpu.nome;
    case 'gpu':
      return s.gpu.nome;
    case 'armazenamento':
      return s.armazenamento[0]?.nome ?? 'Nenhum disco';
    case 'ram':
      return nomeRam(s.ram);
    case 'fonte':
      return nomeFonte(s.fonte);
    case 'placa':
      return s.placa?.nome ?? 'Não sei';
  }
}

/** A linha da média de cada peça com teste no Meu PC (o disco é o primeiro, o testado). */
export interface MediasDoPerfil {
  cpu?: LinhaMedia[];
  gpu?: LinhaMedia[];
  disco?: LinhaMedia[];
  /** v0.9.1: a linha "entre iguais" da GPU (mesmas condições da linha da média da GPU). */
  gpuEntreIguais?: string;
}

/**
 * Meu PC: a comparação com a média pública da **última rodada**, peça por peça. Só vale quando a
 * peça da rodada é a mesma do perfil (o mesmo modelo da base): trocou a peça depois da rodada, ou a
 * peça está fora da base, a linha some. Sem rodada: nada.
 */
export function mediasDoPerfil(nota: NotaDaRodada | undefined, perfil: SpecsPerfil): MediasDoPerfil {
  if (!nota) return {};
  const daRodada = pecasNaBase(nota.specs);
  const doPerfil = pecasNaBase(perfil);
  const medias = (tipo: NotaPeca['tipo']) => {
    const m = nota.pecas.find((p) => p.tipo === tipo)?.medias;
    return m && m.length > 0 ? m : undefined;
  };
  const saida: MediasDoPerfil = {};
  if (daRodada.cpu && daRodada.cpu.id === doPerfil.cpu?.id) saida.cpu = medias('cpu');
  if (daRodada.gpu && daRodada.gpu.id === doPerfil.gpu?.id) {
    saida.gpu = medias('gpu');
    saida.gpuEntreIguais = nota.pecas.find((p) => p.tipo === 'gpu')?.entreIguais;
  }
  if (daRodada.disco && daRodada.disco.id === doPerfil.disco?.id) saida.disco = medias('armazenamento');
  return Object.fromEntries(Object.entries(saida).filter(([, v]) => v !== undefined)) as MediasDoPerfil;
}

/**
 * Meu PC, peça fora da base: o valor medido na última rodada que serve de referência para os
 * "similares" da busca (CPU: multi do CPU-Z; GPU: FurMark; disco do sistema: 4K de leitura). Só
 * quando a peça da rodada é a mesma do perfil (mesmo nome); trocou a peça depois, some.
 */
export function referenciasDoPerfil(
  rodada: Rodada | undefined,
  nota: NotaDaRodada | undefined,
  perfil: SpecsPerfil,
): { cpu?: number; gpu?: number; disco?: number } {
  if (!rodada || !nota) return {};
  const m = medidasDaRodada(rodada);
  const s = nota.specs;
  const saida: { cpu?: number; gpu?: number; disco?: number } = {};
  if (m.multi !== undefined && s.cpu.nome === perfil.cpu.nome) saida.cpu = m.multi;
  if (m.pontos !== undefined && s.gpu.nome === perfil.gpu.nome) saida.gpu = m.pontos;
  if (m.leitura4k !== undefined && s.armazenamento[0] && s.armazenamento[0].nome === perfil.armazenamento[0]?.nome) {
    saida.disco = m.leitura4k;
  }
  return saida;
}

/** Selos que aparecem ao lado da nota de uma peça (componente `SeloNota`). */
export type TipoSelo = 'fonte-unica' | 'estimativa' | 'pela-base' | 'referencia';

/**
 * Os selos de uma nota de peça. Numa rodada: "pela base" quando o teste faltou, mais "fonte única"
 * ou "estimativa" conforme a métrica da base usada. Numa build (tudo vem da base por definição): só
 * o da métrica, e "referência" na temperatura. Medida e sem dado: nenhum.
 */
export function selosDaNota(n: NotaPeca, opcoes: { build?: boolean } = {}): TipoSelo[] {
  const selos: TipoSelo[] = [];
  if (n.selo === 'referencia') return ['referencia'];
  if (n.selo === 'medida' || n.selo === 'sem-dado') return selos;
  // Fonte: não há métrica pública do modelo. "pela base" = TDP/TBP das peças; "estimativa" = folga neutra.
  if (n.tipo === 'fonte') {
    if (n.selo === 'estimativa') return ['estimativa'];
    return opcoes.build ? [] : ['pela-base'];
  }
  if (!opcoes.build) selos.push('pela-base');
  if (n.selo === 'estimativa' || n.seloBase === 'estimativa') selos.push('estimativa');
  else if (n.seloBase === 'fonte-unica') selos.push('fonte-unica');
  return selos;
}

/**
 * O `title` dos selos quando o número não veio da média pública do modelo (o texto padrão do
 * `SeloNota` diria outra coisa): fonte pelo TDP/TBP ou pela folga neutra; disco pela classe.
 */
export function titulosDosSelos(n: NotaPeca): Partial<Record<TipoSelo, string>> {
  switch (n.origemBase) {
    case 'tdp':
      return { 'pela-base': 'Esta rodada não tem o consumo do HWiNFO; usei o TDP das peças na base' };
    case 'folga-neutra':
      return { estimativa: 'Consumo desconhecido: folga neutra de 0,80' };
    case 'classe':
      return { 'pela-base': 'Esta rodada não mediu; usei a média da classe do disco' };
    default:
      return {};
  }
}

/**
 * A base da comparação: a rodada completa mais recente (por data). Nos exemplos, a Rodada 2 (a
 * Rodada 3 está incompleta). Usada no passo 1 da Nova rodada.
 */
export function rodadaBase(rodadas: readonly Rodada[]): Rodada | undefined {
  return [...rodadas].filter((r) => r.completa).sort((a, b) => b.data.localeCompare(a.data))[0];
}

/**
 * A medição mais recente (por data) de um jogo, em qualquer rodada: a base da comparação de cada
 * jogo. Pode não ser a rodada base da bateria (ver rodadaBase).
 */
export function ultimaMedicao(
  rodadas: readonly Rodada[],
  jogoId: string,
): { rodada: Rodada; medicao: MedicaoJogo } | null {
  const ordenadas = [...rodadas].sort((a, b) => b.data.localeCompare(a.data));
  for (const r of ordenadas) {
    const m = medicaoDe(r, jogoId);
    if (m) return { rodada: r, medicao: m };
  }
  return null;
}

/** Os testes da bateria que faltam numa rodada (pelos resultados gravados). */
export function testesQueFaltam(r: Rodada, nomes: Readonly<Record<IdBench, string>>): string[] {
  return (Object.keys(nomes) as IdBench[])
    .filter((b) => !r.resultados.some((x) => x.bench === b))
    .map((b) => nomes[b]);
}

/**
 * v0.12.0: os testes da bateria da rodada (a Clássica ou a Blender) que ela não tem, na ordem em que
 * rodam. Rodada sem o campo `bateria`: a Clássica. O Blender sem a pontuação (faltou uma cena) também
 * falta, como no `completa` (`testeFeito`).
 */
export function testesFaltandoNaBateria(r: Rodada): IdBench[] {
  return idsDaBateria(bateriaDe(r)).filter((b) => !r.resultados.some((x) => x.bench === b && testeFeito(x)));
}

/** v0.12.0: os resultados da rodada que são da bateria dela (o Cinebench de uma rodada antiga fica de fora). */
export function resultadosDaBateria(r: Rodada): ResultadoBench[] {
  const ids = idsDaBateria(bateriaDe(r));
  return r.resultados.filter((x) => ids.includes(x.bench));
}

/**
 * v0.8.0: a "Versão do programa" mais recente gravada nas rodadas (por data). No CPU-Z é a CPUID
 * Benchmark Version, que precisa ser a mesma de uma rodada pra outra: a Preparar mostra e a Nova
 * rodada sugere.
 */
export function ultimaVersaoPrograma(rodadas: readonly Rodada[], bench: IdBench): string | null {
  const ordenadas = [...rodadas].sort((a, b) => b.data.localeCompare(a.data));
  for (const r of ordenadas) {
    const v = r.condicoes.versoesProgramas?.[bench]?.trim();
    if (v) return v;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* FPS estimado (v0.11.0)                                              */
/* ------------------------------------------------------------------ */

/** O mesmo processador: o mesmo modelo da base; fora da base, o mesmo nome. */
function mesmoProcessador(a: PecasNaBase, b: PecasNaBase, nomeA: string, nomeB: string): boolean {
  if (a.cpu && b.cpu) return a.cpu.id === b.cpu.id;
  return !a.cpu && !b.cpu && nomeA.trim() === nomeB.trim();
}

/**
 * v0.11.0: o CPU-Z single medido na rodada mais recente (por data) que tem o single e foi feita com
 * o mesmo processador das peças (rodada de antes da 0.9.0, sem peças: as peças de agora).
 */
export function singleMedido(rodadas: readonly Rodada[], pecas: SpecsPerfil): number | undefined {
  const atual = pecasNaBase(pecas);
  const ordenadas = [...rodadas].sort((a, b) => b.data.localeCompare(a.data));
  for (const r of ordenadas) {
    const single = medidasDaRodada(r).single;
    if (single === undefined || single <= 0) continue;
    const daRodada = r.pecas ?? pecas;
    if (mesmoProcessador(pecasNaBase(daRodada), atual, daRodada.cpu.nome, pecas.cpu.nome)) return single;
  }
  return undefined;
}

/**
 * v0.11.0: o Cyberpunk 2077 medido por último (a medição mais recente, como na coluna "Você mediu"),
 * com o id da base da placa em que a rodada foi feita (as peças da rodada; antes da 0.9.0, as de
 * agora), como o `mediasDoPerfil` confere. A conta (`estimarFps`) só usa como segunda estimativa se
 * for a mesma placa, a mesma resolução e o arquivo disser Alto (High) sem ray tracing (`elegivel`).
 * Placa da rodada fora da base ou vídeo integrado: id vazio (nunca é a mesma placa).
 */
export function cyberpunkMedido(rodadas: readonly Rodada[], pecas: SpecsPerfil): CyberpunkMedido | undefined {
  const achado = ultimaMedicao(rodadas, ID_CYBERPUNK);
  if (!achado) return undefined;
  const gpu = pecasNaBase(achado.rodada.pecas ?? pecas).gpu;
  return {
    fps: achado.medicao.fpsMedio,
    resolucao: achado.medicao.resolucao,
    gpuId: gpu && !('cpu' in gpu) ? gpu.id : '',
    elegivel: cyberpunkServeDeBase(achado.medicao),
  };
}

/**
 * v0.11.0: a entrada da conta do FPS estimado para as peças da tela (as do perfil ou as do PC de
 * exemplo): a placa de vídeo casada com a base (ou o vídeo integrado), o CPU-Z single do processador
 * (o da base; sem ele, o medido nas rodadas) e o Cyberpunk 2077 medido por último.
 */
export function entradaFps(rodadas: readonly Rodada[], pecas: SpecsPerfil): EntradaFps {
  const naBase = pecasNaBase(pecas);
  const cpuSingle = naBase.cpu?.metricas.cpuzSingle?.valor ?? singleMedido(rodadas, pecas);
  const cyberpunk = cyberpunkMedido(rodadas, pecas);
  return {
    gpu: naBase.gpu,
    semPlacaDeVideo: naBase.semPlacaDeVideo,
    ...(cpuSingle === undefined ? {} : { cpuSingle }),
    ...(cyberpunk ? { cyberpunk } : {}),
  };
}
