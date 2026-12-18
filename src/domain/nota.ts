/**
 * Nota de verdade (v0.9.0): cada peça vira uma nota pelas regras do spec (seção 2), com os números da
 * rodada ou, faltando o teste, a mediana pública do modelo na base de peças. Funções puras. Nenhuma
 * nota é guardada: tudo é recalculado (a base nova vale também para as rodadas antigas).
 */
import {
  acharCpu,
  acharDisco,
  acharGpu,
  acharIgpu,
  BASE,
  classeDoDisco,
  cpuPorId,
  discoPorId,
  ehNomeDeIgpu,
  gpuPorId,
  igpuPorId,
  type BaseDePecas,
  type ClasseDisco,
  type IdMetricaDisco,
  type MetricaBase,
  type PecaBaseCpu,
  type PecaBaseDisco,
  type PecaBaseGpu,
  type PecaBaseIgpu,
  type SeloMetrica,
} from './base';
import type {
  FaixaMedia,
  LinhaMedia,
  NotaPeca,
  Peca,
  Rodada,
  SeloNota,
  Specs,
  SpecsPerfil,
  TipoArmazenamento,
  TipoNota,
} from './tipos';

/** O topo da escala: o PC de peças comuns que tiraria a maior pontuação na bateria. */
export const NOTA_MAXIMA = 10000;

/** Peso de cada item na nota geral (em %, somam 100). Decisão do usuário (2026-12-08). */
export const PESOS: Readonly<Record<TipoNota, number>> = {
  cpu: 25,
  gpu: 30,
  armazenamento: 10,
  ram: 10,
  fonte: 5,
  placa: 5,
  temperatura: 15,
};

export const ORDEM_NOTA: readonly TipoNota[] = ['cpu', 'gpu', 'armazenamento', 'ram', 'fonte', 'placa', 'temperatura'];

export const ROTULO_NOTA: Readonly<Record<TipoNota, string>> = {
  cpu: 'CPU',
  gpu: 'GPU',
  armazenamento: 'Armazenamento',
  ram: 'RAM',
  fonte: 'Fonte',
  placa: 'Placa-mãe',
  temperatura: 'Temperatura',
};

/* ------------------------------------------------------------------ */
/* Textos fixos                                                        */
/* ------------------------------------------------------------------ */

export const AVISO_FURMARK =
  'O FurMark mede a placa no limite, não em jogo: algumas placas ficam em ordem diferente nos jogos.';
export const AVISO_MUITO_ABAIXO = 'Bem abaixo da média deste modelo: confira temperatura, plano de energia e BIOS.';
export const AVISO_TJMAX = 'Limite do processador não confirmado (usei 95 °C)';
export const TEXTO_TEMPERATURA_REFERENCIA = 'Temperatura de referência: o ranking não sabe o cooler de cada build.';
export const TEXTO_SEM_CHIPSET = 'Escolha o chipset da placa no Meu PC';
/** v1.1.0: o chipset da placa é da outra marca (AMD num PC Intel, Intel num PC AMD). */
export const TEXTO_CHIPSET_OUTRA_MARCA =
  'O chipset da placa não é da marca do processador (AMD vai com AMD, Intel com Intel): escolha o chipset certo no Meu PC.';
/** v1.1.0: chipset Intel de estação de trabalho ou corporativo (W880, W680, Q370, C246…): fica sem nota. */
export const TEXTO_CHIPSET_SEM_NOTA =
  'Chipset de estação de trabalho ou corporativo (W, Q ou C): a nota da placa-mãe não cobre esses chipsets.';
/** v1.1.0: chipset Intel conhecido fora da tabela (X299, X99, LGA1150 e anteriores: Z97, H81, B85…): sem nota. */
export const TEXTO_CHIPSET_FORA_DA_TABELA =
  'Esse chipset não tem nota: a nota da placa-mãe cobre os chipsets Intel da LGA1151 em diante, sem o X299 e o X99.';
export const TEXTO_SEM_FONTE = 'Informe a fonte no Meu PC';
export const AVISO_PECAS_ANTIGAS = 'Peças do perfil atual (esta rodada é de antes da 0.9.0)';
/** v0.9.1: o `title` da linha "entre iguais" da GPU. */
export const TITULO_ENTRE_IGUAIS =
  'Comparação com os envios públicos do FurMark 2 (1080p, OpenGL). Muita gente envia com overclock.';
export const TEXTO_POUCOS_RESULTADOS = 'Poucos resultados desta placa para comparar.';

/* ------------------------------------------------------------------ */
/* Formatação                                                          */
/* ------------------------------------------------------------------ */

const fmtInteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const fmtAte2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const fmtAte1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fmtFator = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function num(n: number): string {
  return fmtAte2.format(n);
}

function graus(n: number): string {
  return `${fmtAte1.format(n)} °C`;
}

/* ------------------------------------------------------------------ */
/* Contas básicas                                                      */
/* ------------------------------------------------------------------ */

/**
 * r(x, ref) = √(min(x ÷ ref, teto)): a escala comprimida pela raiz (metade do topo dá 0,7071). Sem
 * teto por padrão (CPU e GPU passam do topo); o disco usa teto 1 por métrica.
 */
export function raiz(x: number, ref: number, teto = Number.POSITIVE_INFINITY): number {
  if (!(x > 0) || !(ref > 0)) return 0;
  return Math.sqrt(Math.min(x / ref, teto));
}

/** Arredonda ao inteiro, com mínimo 1: toda peça que funciona tem nota acima de 0. */
function notaDePeca(n: number): number {
  return Math.max(1, Math.round(n));
}

function valido(n: number | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

/** Um número usado na conta: medido na rodada ou tirado da base (com o selo da métrica). */
interface Usado {
  valor: number;
  daBase: boolean;
  seloBase?: SeloMetrica;
}

function usar(medido: number | undefined, daBase: MetricaBase | undefined): Usado | null {
  if (valido(medido)) return { valor: medido, daBase: false };
  if (daBase) return { valor: daBase.valor, daBase: true, seloBase: daBase.selo };
  return null;
}

/** medida (só medições), estimativa (alguma métrica da base é estimativa) ou pela-base. */
function seloDe(usados: readonly Usado[]): SeloNota {
  if (usados.every((u) => !u.daBase)) return 'medida';
  return usados.some((u) => u.daBase && u.seloBase === 'estimativa') ? 'estimativa' : 'pela-base';
}

/** O selo mais fraco das métricas da base usadas (para o selo "fonte única"/"estimativa" na tela). */
function seloBaseDe(selos: readonly (SeloMetrica | undefined)[]): NotaPeca['seloBase'] {
  if (selos.includes('estimativa')) return 'estimativa';
  if (selos.includes('fonte-unica')) return 'fonte-unica';
  return undefined;
}

function semDado(tipo: TipoNota, explicacao: string, modelo?: string): NotaPeca {
  return { tipo, nota: 0, peso: PESOS[tipo], explicacao, selo: 'sem-dado', detalhes: [], ...(modelo ? { modelo } : {}) };
}

/* ------------------------------------------------------------------ */
/* 2.8 Média pública                                                   */
/* ------------------------------------------------------------------ */

/**
 * v0.14.0: os limites de uma faixa da média: |delta| até `naMediaAte` = na média; abaixo de
 * −`muitoAbaixoDe` = muito abaixo (null: nunca vira "muito abaixo").
 */
export interface LimitesMedia {
  naMediaAte: number;
  muitoAbaixoDe: number | null;
}

/** A faixa de sempre (CPU, GPU, Blender): ±3% na média, abaixo de −10% muito abaixo. */
export const LIMITES_MEDIA: LimitesMedia = { naMediaAte: 0.03, muitoAbaixoDe: 0.1 };

/**
 * v0.14.0 (agente): o sequencial do disco (o que o SSD faz sozinho) varia mais entre reviews que o
 * CPU-Z: ±5% na média, abaixo de −15% muito abaixo.
 */
export const LIMITES_DISCO_SEQUENCIAL: LimitesMedia = { naMediaAte: 0.05, muitoAbaixoDe: 0.15 };

/**
 * v0.14.0 (agente): o 4K de fila 1 depende mais do processador, do plano de energia e do Windows que
 * do SSD (e as máquinas das reviews são rápidas): ±15% na média e nunca "muito abaixo" nem aviso.
 */
export const LIMITES_DISCO_4K: LimitesMedia = { naMediaAte: 0.15, muitoAbaixoDe: null };

/**
 * v0.14.0: o aviso do sequencial bem abaixo, pela classe do disco (no lugar do aviso de CPU): slot
 * PCIe da geração certa só para NVMe; porta e cabo SATA para SSD SATA; espaço livre e fragmentação
 * para HD. Sem classe, o aviso de sempre.
 */
export function avisoDiscoMuitoAbaixo(classe: ClasseDisco | undefined): string {
  const inicio = 'Sequencial bem abaixo da média deste modelo:';
  if (classe === 'nvme_gen4') {
    return `${inicio} confira se o slot M.2 é PCIe 4.0 (não 3.0 nem do chipset), a temperatura do SSD e o espaço livre.`;
  }
  if (classe === 'nvme_gen5') {
    return `${inicio} confira se o slot M.2 é PCIe 5.0 (não 4.0 nem do chipset), a temperatura do SSD e o espaço livre.`;
  }
  if (classe === 'nvme_gen3') {
    return `${inicio} confira se o slot M.2 roda com as 4 linhas PCIe (x4, não x2 nem dividido com outro dispositivo), a temperatura do SSD e o espaço livre.`;
  }
  if (classe === 'sata') {
    return `${inicio} confira se a porta e o cabo são SATA III (6 Gb/s), o modo AHCI na BIOS e o espaço livre.`;
  }
  if (classe === 'hd_7200' || classe === 'hd_5400') {
    return `${inicio} confira o espaço livre, a fragmentação (o HD fica mais lento no fim do disco) e se ele não está ocupado com outra tarefa.`;
  }
  return AVISO_MUITO_ABAIXO;
}

/** v0.14.0: o aviso do sequencial bem abaixo de um NVMe Gen4 (o NV3 do usuário). */
export const AVISO_DISCO_MUITO_ABAIXO = avisoDiscoMuitoAbaixo('nvme_gen4');

/** v0.14.0: o que a linha do 4K abaixo da média diz junto (não é aviso; não vale para HD). */
export const NOTA_DISCO_4K = 'o 4K depende também do processador e do Windows';

/** v0.14.0: HD tem o 4K preso à mecânica do disco, não ao processador. */
function ehHd(classe: ClasseDisco | undefined): boolean {
  return classe === 'hd_7200' || classe === 'hd_5400';
}

/**
 * Medido contra a média pública do modelo: delta = medido ÷ base − 1; na faixa de sempre, até ±3% = na
 * média; acima de +3% = acima; abaixo de −3% = abaixo; abaixo de −10% = muito abaixo (v0.14.0: o
 * disco passa os limites dele). null sem os dois números.
 */
export function compararComMedia(
  medido: number | undefined,
  base: number | undefined,
  limites: LimitesMedia = LIMITES_MEDIA,
): { delta: number; faixa: FaixaMedia } | null {
  if (!valido(medido) || !valido(base)) return null;
  // Arredondado a 1e-9: 103 ÷ 100 − 1 dá 0,030000000000000027 na conta de ponto flutuante.
  const delta = Math.round((medido / base - 1) * 1e9) / 1e9;
  return { delta, faixa: faixaDoDelta(delta, limites) };
}

/** A faixa de um delta pelos limites (v0.14.0: os limites viraram parâmetro). */
export function faixaDoDelta(delta: number, limites: LimitesMedia = LIMITES_MEDIA): FaixaMedia {
  if (Math.abs(delta) <= limites.naMediaAte) return 'na-media';
  if (delta > 0) return 'acima';
  return limites.muitoAbaixoDe !== null && delta < -limites.muitoAbaixoDe ? 'muito-abaixo' : 'abaixo';
}

/**
 * "Na média do Ryzen 7 5700X (+1%)", "14% acima da média", "12% abaixo da média"; com a média
 * estimada, termina em "(média estimada)".
 */
export function textoMedia(c: { delta: number; faixa: FaixaMedia }, modelo: string, estimada = false): string {
  const pct = Math.round(Math.abs(c.delta) * 100);
  let texto: string;
  if (c.faixa === 'na-media') {
    const sinal = pct === 0 ? '' : c.delta > 0 ? '+' : '−';
    texto = `Na média do ${modelo} (${sinal}${pct}%)`;
  } else if (c.faixa === 'acima') texto = `${pct}% acima da média`;
  else texto = `${pct}% abaixo da média`;
  return estimada ? `${texto} (média estimada)` : texto;
}

/** v0.14.0: os limites, o aviso de "muito abaixo" e o complemento do "abaixo" de uma linha. */
interface OpcoesLinhaMedia {
  limites?: LimitesMedia;
  aviso?: string;
  /** Vai entre parênteses no fim do texto quando a faixa é "abaixo" ou "muito abaixo". */
  notaAbaixo?: string;
}

function linhaMedia(rotulo: string, delta: number, modelo: string, estimada: boolean, opcoes: OpcoesLinhaMedia = {}): LinhaMedia {
  const faixa = faixaDoDelta(delta, opcoes.limites);
  const abaixo = faixa === 'abaixo' || faixa === 'muito-abaixo';
  // Um parêntese só: "18% abaixo da média (média estimada; o 4K depende também do processador e do Windows)".
  const nota = abaixo ? opcoes.notaAbaixo : undefined;
  const texto = nota
    ? `${textoMedia({ delta, faixa }, modelo)} (${estimada ? 'média estimada; ' : ''}${nota})`
    : textoMedia({ delta, faixa }, modelo, estimada);
  return {
    rotulo,
    delta,
    faixa,
    texto,
    ...(faixa === 'muito-abaixo' ? { aviso: opcoes.aviso ?? AVISO_MUITO_ABAIXO } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* "Entre iguais" (v0.9.1)                                             */
/* ------------------------------------------------------------------ */

/**
 * Em que percentil (0 a 100) dos envios públicos o valor fica, pelos quantis igualmente espaçados
 * (21 = de 0% a 100% de 5 em 5): interpolação linear entre os dois quantis vizinhos, preso nas pontas
 * (abaixo do menor = 0, acima do maior = 100). Valor igual a um ou mais quantis repetidos fica no
 * meio deles. Menos de 2 quantis (ou valor que não é número): NaN.
 */
export function percentilEntreIguais(valor: number, quantis: readonly number[]): number {
  const n = quantis.length;
  if (n < 2 || !Number.isFinite(valor)) return Number.NaN;
  const passo = 100 / (n - 1);
  const q = (i: number) => quantis[i] as number;
  if (valor < q(0)) return 0;
  if (valor > q(n - 1)) return 100;
  let primeiro = -1;
  let ultimo = -1;
  for (let i = 0; i < n; i++) {
    if (q(i) === valor) {
      if (primeiro < 0) primeiro = i;
      ultimo = i;
    }
  }
  if (primeiro >= 0) return ((primeiro + ultimo) / 2) * passo;
  for (let i = 0; i < n - 1; i++) {
    if (valor < q(i + 1)) return (i + (valor - q(i)) / (q(i + 1) - q(i))) * passo;
  }
  return 100;
}

/**
 * A linha "entre iguais" da GPU medida: "Melhor que 62% das GeForce RTX 3060 12 GB (300 resultados)";
 * sem quantis na base, "Poucos resultados desta placa para comparar.". Só placa dedicada.
 */
export function textoEntreIguais(pontos: number, gpu: PecaBaseGpu): string {
  if (!gpu.quantis || !gpu.amostra) return TEXTO_POUCOS_RESULTADOS;
  // 0% e 100% só fora da faixa dos envios (no menor ou abaixo; acima do maior): um valor dentro dela
  // fica entre 1% e 99%, pra não dizer "melhor que 100%" com um envio maior na lista.
  const menor = gpu.quantis[0] as number;
  const maior = gpu.quantis[gpu.quantis.length - 1] as number;
  const pct =
    pontos > maior
      ? 100
      : pontos <= menor
        ? 0
        : Math.min(99, Math.max(1, Math.round(percentilEntreIguais(pontos, gpu.quantis))));
  return `Melhor que ${pct}% das ${gpu.nome} (${fmtInteiro.format(gpu.amostra)} resultados)`;
}

/* ------------------------------------------------------------------ */
/* 2.1 CPU                                                             */
/* ------------------------------------------------------------------ */

export interface EntradaCpu {
  /** CPU-Z da rodada. */
  single?: number;
  multi?: number;
  /** O CPU casado na base (ou null, fora da base). */
  cpu: PecaBaseCpu | null;
  /** Nome do perfil (ou da build). */
  modelo: string;
  /** Build: os valores são da base por definição (o texto não diz "a rodada não tem"). */
  build?: boolean;
}

/** nota = 5.000 × r(single, âncora single) + 5.000 × r(multi, âncora multi), sem teto. */
export function notaCpu(e: EntradaCpu, base: BaseDePecas = BASE): NotaPeca {
  const { cpuzSingle, cpuzMulti } = base.ancoras;
  const single = usar(e.single, e.cpu?.metricas.cpuzSingle);
  const multi = usar(e.multi, e.cpu?.metricas.cpuzMulti);
  const modelo = e.cpu?.nome ?? e.modelo;
  if (!single || !multi) {
    const falta = !single && !multi ? 'o single e o multi' : !single ? 'o single' : 'o multi';
    return semDado(
      'cpu',
      e.cpu
        ? `Falta ${falta} do CPU-Z: a rodada não tem e a base não tem do ${e.cpu.nome}.`
        : `Falta ${falta} do CPU-Z, e o processador está fora da base.`,
      e.modelo,
    );
  }
  const nota = notaDePeca(5000 * raiz(single.valor, cpuzSingle.valor) + 5000 * raiz(multi.valor, cpuzMulti.valor));
  const selo = seloDe([single, multi]);
  const origem =
    selo === 'medida'
      ? 'CPU-Z desta rodada'
      : e.build
        ? `Média pública do ${modelo}`
        : `Média pública do ${modelo} (a rodada não tem o CPU-Z)`;
  const medias: LinhaMedia[] = [];
  if (!single.daBase && e.cpu?.metricas.cpuzSingle) {
    const c = compararComMedia(single.valor, e.cpu.metricas.cpuzSingle.valor);
    if (c) medias.push(linhaMedia('Single', c.delta, e.cpu.nome, e.cpu.metricas.cpuzSingle.selo === 'estimativa'));
  }
  if (!multi.daBase && e.cpu?.metricas.cpuzMulti) {
    const c = compararComMedia(multi.valor, e.cpu.metricas.cpuzMulti.valor);
    if (c) medias.push(linhaMedia('Multi', c.delta, e.cpu.nome, e.cpu.metricas.cpuzMulti.selo === 'estimativa'));
  }
  const seloBase = seloBaseDe([single.seloBase, multi.seloBase]);
  return {
    tipo: 'cpu',
    nota,
    peso: PESOS.cpu,
    explicacao: `${origem}: single ${num(single.valor)} e multi ${num(multi.valor)}. Topo: ${num(cpuzSingle.valor)} e ${num(cpuzMulti.valor)}.`,
    selo,
    detalhes: [
      { rotulo: 'Single (CPU-Z)', valor: num(single.valor) },
      { rotulo: 'Multi (CPU-Z)', valor: num(multi.valor) },
      { rotulo: 'Topo single', valor: num(cpuzSingle.valor) },
      { rotulo: 'Topo multi', valor: num(cpuzMulti.valor) },
    ],
    modelo: e.modelo,
    ...(seloBase ? { seloBase } : {}),
    ...(medias.length > 0 ? { medias } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* 2.2 GPU                                                             */
/* ------------------------------------------------------------------ */

export interface EntradaGpu {
  /** Pontos do FurMark 2 da rodada. */
  pontos?: number;
  /** A placa casada na base, ou a iGPU (PC sem placa de vídeo), ou null. */
  gpu: PecaBaseGpu | PecaBaseIgpu | null;
  modelo: string;
  build?: boolean;
  /** Pentes de memória do PC: com 1 pente, o vídeo integrado é comparado com a média do grupo de 1 pente. */
  pentes?: number;
}

function ehIgpuDaBase(g: PecaBaseGpu | PecaBaseIgpu): g is PecaBaseIgpu {
  return 'cpu' in g;
}

/**
 * nota = 10.000 × r(pontos FurMark, âncora), sem teto. Sem placa de vídeo, a iGPU (AMD: o grupo de 2
 * pentes; v1.0.0, Intel: a mediana dos envios, que não separa por pentes).
 */
export function notaGpu(e: EntradaGpu, base: BaseDePecas = BASE): NotaPeca {
  const ancora = base.ancoras.furmark;
  const pontos = usar(e.pontos, e.gpu?.metricas.furmark);
  if (!pontos) {
    return semDado(
      'gpu',
      e.gpu
        ? `Falta o FurMark 2: a rodada não tem e a base não tem a ${e.gpu.nome}. ${AVISO_FURMARK}`
        : `Falta o FurMark 2, e a placa de vídeo está fora da base. ${AVISO_FURMARK}`,
      e.modelo,
    );
  }
  const nota = notaDePeca(10000 * raiz(pontos.valor, ancora.valor));
  const selo = seloDe([pontos]);
  const integrada = e.gpu !== null && ehIgpuDaBase(e.gpu);
  const nomeBase = e.gpu?.nome ?? e.modelo;
  let origem: string;
  if (selo === 'medida') origem = `FurMark 2 desta rodada: ${num(pontos.valor)} pontos`;
  else if (integrada) {
    // v1.0.0: a média das iGPUs AMD é a do grupo de 2 pentes; a das Intel não separa por pentes.
    const pentesDaMedia = e.gpu?.id.startsWith('intel-') ? ', sem separar por pentes' : ' com 2 pentes';
    origem = `Vídeo integrado, média pública do ${nomeBase}${pentesDaMedia}: ${num(pontos.valor)} pontos no FurMark 2`;
  }
  else origem = `Média pública da ${nomeBase} no FurMark 2: ${num(pontos.valor)} pontos`;
  if (selo !== 'medida' && !e.build) origem += ' (a rodada não tem o FurMark 2)';
  const medias: LinhaMedia[] = [];
  if (!pontos.daBase && e.gpu?.metricas.furmark) {
    if (e.gpu && ehIgpuDaBase(e.gpu) && e.pentes === 1) {
      // Vídeo integrado com 1 pente rende bem menos: compara com o grupo de 1 pente (sempre uma
      // estimativa na pesquisa). Sem esse grupo na base, não há média para comparar.
      const c = compararComMedia(pontos.valor, e.gpu.umPente);
      if (c) medias.push(linhaMedia('FurMark', c.delta, `${e.gpu.nome} com 1 pente`, true));
    } else {
      const c = compararComMedia(pontos.valor, e.gpu.metricas.furmark.valor);
      if (c) medias.push(linhaMedia('FurMark', c.delta, e.gpu.nome, e.gpu.metricas.furmark.selo === 'estimativa'));
    }
  }
  // v0.9.1: "entre iguais", só com o FurMark medido numa placa dedicada da base (não em build).
  const entreIguais =
    !pontos.daBase && !e.build && e.gpu && !ehIgpuDaBase(e.gpu) ? textoEntreIguais(pontos.valor, e.gpu) : undefined;
  const seloBase = seloBaseDe([pontos.seloBase]);
  return {
    tipo: 'gpu',
    nota,
    peso: PESOS.gpu,
    explicacao: `${origem}. Topo: ${num(ancora.valor)}. ${AVISO_FURMARK}`,
    selo,
    detalhes: [
      { rotulo: 'FurMark 2 (pontos)', valor: num(pontos.valor) },
      { rotulo: 'Topo', valor: num(ancora.valor) },
      ...(integrada ? [{ rotulo: 'Vídeo', valor: 'Integrado ao processador' }] : []),
    ],
    modelo: e.modelo,
    ...(seloBase ? { seloBase } : {}),
    ...(medias.length > 0 ? { medias } : {}),
    ...(entreIguais ? { entreIguais } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* 2.3 Armazenamento                                                   */
/* ------------------------------------------------------------------ */

const METRICAS_DISCO: readonly IdMetricaDisco[] = ['leituraSeq', 'escritaSeq', 'leitura4k', 'escrita4k'];

/** Peso de cada métrica do CrystalDiskMark: o 4K de fila 1 pesa mais (é o que se sente no uso). */
export const PESOS_DISCO: Readonly<Record<IdMetricaDisco, number>> = {
  leituraSeq: 0.25,
  escritaSeq: 0.15,
  leitura4k: 0.4,
  escrita4k: 0.2,
};

const ROTULO_METRICA_DISCO: Readonly<Record<IdMetricaDisco, string>> = {
  leituraSeq: 'Leitura sequencial',
  escritaSeq: 'Escrita sequencial',
  leitura4k: 'Leitura 4K',
  escrita4k: 'Escrita 4K',
};

export interface EntradaDisco {
  /** CrystalDiskMark da rodada (MB/s). */
  medidos?: Partial<Record<IdMetricaDisco, number>>;
  /** O disco casado na base (nunca uma linha "Classe …"), ou null. */
  disco: PecaBaseDisco | null;
  /** O tipo lido do disco (para a classe, quando não casou). */
  tipoLido: TipoArmazenamento;
  modelo: string;
  build?: boolean;
}

/** Classe usada quando o disco não casou: NVMe sem geração conhecida = Gen3; SATA SSD = sata; HD = 7200. */
function classeDoTipo(tipo: TipoArmazenamento): PecaBaseDisco['classe'] {
  return tipo === 'NVMe' ? 'nvme_gen3' : tipo === 'SATA SSD' ? 'sata' : 'hd_7200';
}

/**
 * v0.14.0: a média dos deltas de um grupo de métricas do disco (só as medidas na rodada e que a base
 * tem); null sem nenhuma. `estimada` se alguma métrica usada da base é estimativa.
 */
function mediaDoGrupoDisco(
  grupo: readonly IdMetricaDisco[],
  usados: Partial<Record<IdMetricaDisco, Usado>>,
  disco: PecaBaseDisco,
): { delta: number; estimada: boolean } | null {
  const deltas: number[] = [];
  let estimada = false;
  for (const m of grupo) {
    const u = usados[m];
    const daBase = disco.metricas[m];
    if (!u || u.daBase || !daBase) continue;
    const c = compararComMedia(u.valor, daBase.valor);
    if (!c) continue;
    deltas.push(c.delta);
    if (daBase.selo === 'estimativa') estimada = true;
  }
  if (deltas.length === 0) return null;
  return { delta: Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 1e9) / 1e9, estimada };
}

/**
 * nota = 10.000 × (0,25 × r(leitura seq) + 0,15 × r(escrita seq) + 0,40 × r(leitura 4K) + 0,20 ×
 * r(escrita 4K)), cada r com teto 1, contra o disco âncora. Faltando o teste: o disco casado na base;
 * sem casar (ou sem a métrica), a linha "Classe …".
 */
export function notaArmazenamento(e: EntradaDisco, base: BaseDePecas = BASE): NotaPeca {
  const ancora = base.ancoras.disco;
  const classe = classeDoDisco(e.disco?.classe ?? classeDoTipo(e.tipoLido), base);
  const usados: Partial<Record<IdMetricaDisco, Usado>> = {};
  let usouClasse = false;
  for (const m of METRICAS_DISCO) {
    const doDisco = usar(e.medidos?.[m], e.disco?.metricas[m]);
    if (doDisco) {
      usados[m] = doDisco;
      continue;
    }
    const daClasse = classe?.metricas[m];
    if (daClasse) {
      usados[m] = { valor: daClasse.valor, daBase: true, seloBase: daClasse.selo };
      usouClasse = true;
    }
  }
  const lista = METRICAS_DISCO.map((m) => usados[m]);
  if (lista.some((u) => !u)) {
    return semDado('armazenamento', 'Falta o CrystalDiskMark, e nem o disco nem a classe dele têm os números na base.', e.modelo);
  }
  let soma = 0;
  for (const m of METRICAS_DISCO) soma += PESOS_DISCO[m] * raiz(usados[m]?.valor ?? 0, ancora[m], 1);
  const nota = notaDePeca(10000 * soma);
  const definidos = lista.filter((u): u is Usado => u !== undefined);
  const selo = seloDe(definidos);
  let origem: string;
  if (selo === 'medida') origem = 'CrystalDiskMark desta rodada';
  else if (usouClasse && !e.disco) origem = `Média da ${classe?.nome ?? 'classe do disco'} (o disco está fora da base)`;
  else if (usouClasse) origem = `Média pública do ${e.disco?.nome ?? e.modelo}, completada com a ${classe?.nome ?? 'classe'}`;
  else origem = `Média pública do ${e.disco?.nome ?? e.modelo}`;
  if (selo !== 'medida' && !e.build) origem += '; a rodada não tem o CrystalDiskMark';
  const v = (m: IdMetricaDisco) => num(usados[m]?.valor ?? 0);
  const medias: LinhaMedia[] = [];
  if (e.disco && !e.disco.classeMedia) {
    const sequencial = mediaDoGrupoDisco(['leituraSeq', 'escritaSeq'], usados, e.disco);
    if (sequencial) {
      medias.push(
        linhaMedia('Sequencial', sequencial.delta, e.disco.nome, sequencial.estimada, {
          limites: LIMITES_DISCO_SEQUENCIAL,
          aviso: avisoDiscoMuitoAbaixo(e.disco.classe),
        }),
      );
    }
    const q1 = mediaDoGrupoDisco(['leitura4k', 'escrita4k'], usados, e.disco);
    if (q1) {
      medias.push(
        linhaMedia('4K', q1.delta, e.disco.nome, q1.estimada, {
          limites: LIMITES_DISCO_4K,
          ...(ehHd(e.disco.classe) ? {} : { notaAbaixo: NOTA_DISCO_4K }),
        }),
      );
    }
  }
  const seloBase = seloBaseDe(definidos.map((u) => u.seloBase));
  return {
    tipo: 'armazenamento',
    nota,
    peso: PESOS.armazenamento,
    explicacao:
      `${origem}: leitura sequencial ${v('leituraSeq')} MB/s, escrita ${v('escritaSeq')}, 4K leitura ${v('leitura4k')} e 4K escrita ${v('escrita4k')}. ` +
      'O 4K pesa mais: é o que se sente ao abrir programas e carregar jogos.',
    selo,
    detalhes: METRICAS_DISCO.map((m) => ({ rotulo: ROTULO_METRICA_DISCO[m], valor: `${v(m)} MB/s` })),
    modelo: e.modelo,
    ...(seloBase ? { seloBase } : {}),
    ...(medias.length > 0 ? { medias } : {}),
    ...(usouClasse && !e.disco ? { origemBase: 'classe' as const } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* 2.4 RAM                                                             */
/* ------------------------------------------------------------------ */

/** Degrau pela capacidade total: até 4 GB 0,25 · 8 GB 0,45 · 16 GB 0,70 · 32 GB 0,90 · 64 GB ou mais 1,00. */
export function fatorCapacidade(gb: number): number {
  if (gb >= 64) return 1;
  if (gb >= 32) return 0.9;
  if (gb >= 16) return 0.7;
  if (gb >= 8) return 0.45;
  return 0.25;
}

/** √(min(MT/s ÷ 6.000, 1)): DDR5-6000 é a referência; DDR4-3200 dá 0,73. */
export function fatorVelocidade(mts: number): number {
  return raiz(mts, 6000, 1);
}

/** 2 pentes ou mais 1,00 · 1 pente 0,60. */
export function fatorCanais(pentes: number): number {
  return pentes >= 2 ? 1 : 0.6;
}

/** nota = 10.000 × capacidade × velocidade × canais (do perfil). */
export function notaRam(ram: SpecsPerfil['ram']): NotaPeca {
  const cap = fatorCapacidade(ram.gb);
  const vel = fatorVelocidade(ram.mhz);
  const can = fatorCanais(ram.modulos);
  const pentes = ram.modulos === 1 ? '1 pente' : `${fmtInteiro.format(ram.modulos)} pentes`;
  return {
    tipo: 'ram',
    nota: notaDePeca(10000 * cap * vel * can),
    peso: PESOS.ram,
    explicacao: `${num(ram.gb)} GB ${ram.ddr} a ${num(ram.mhz)} MT/s em ${pentes}: capacidade ${fmtFator.format(cap)} × velocidade ${fmtFator.format(vel)} × canais ${fmtFator.format(can)}.`,
    selo: 'medida',
    detalhes: [
      { rotulo: 'Capacidade', valor: fmtFator.format(cap) },
      { rotulo: 'Velocidade', valor: fmtFator.format(vel) },
      { rotulo: 'Canais', valor: fmtFator.format(can) },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* 2.5 Placa-mãe                                                       */
/* ------------------------------------------------------------------ */

/** v1.1.0: a marca do chipset (e do processador que vai na placa). */
export type MarcaChipset = 'AMD' | 'Intel';

export type ChipsetAmd =
  | 'A320'
  | 'B350'
  | 'A520'
  | 'X370'
  | 'B450'
  | 'X470'
  | 'B550'
  | 'X570'
  | 'A620'
  | 'B650'
  | 'B650E'
  | 'X670'
  | 'X670E'
  | 'B850'
  | 'X870'
  | 'X870E'
  | 'TRX50'
  | 'WRX90';

/** v1.1.0: os chipsets Intel com nota (LGA1851, LGA1700, LGA1200 e LGA1151). */
export type ChipsetIntel =
  | 'Z890'
  | 'B860'
  | 'H810'
  | 'Z790'
  | 'Z690'
  | 'H770'
  | 'H670'
  | 'B760'
  | 'B660'
  | 'H610'
  | 'Z590'
  | 'H570'
  | 'B560'
  | 'Z490'
  | 'H470'
  | 'B460'
  | 'H510'
  | 'H410'
  | 'Z390'
  | 'Z370'
  | 'Z270'
  | 'Z170'
  | 'H370'
  | 'H270'
  | 'B365'
  | 'B360'
  | 'H170'
  | 'B250'
  | 'B150'
  | 'H310'
  | 'H110';

export type Chipset = ChipsetAmd | ChipsetIntel;

export interface LinhaChipset {
  chipset: Chipset;
  marca: MarcaChipset;
  fator: number;
  frase: string;
}

/**
 * Fator de cada chipset e a frase que explica (PCIe e M.2). Na ordem da tabela do spec: os AMD, depois os
 * Intel do mais novo ao mais antigo (o Select do Meu PC e a tabela da aba Nota usam esta ordem). v1.1.0:
 * as frases Intel só dizem o que está na ficha da Intel (docs/pesquisa-base/v1.1/chipsets-intel.json).
 */
export const CHIPSETS: readonly LinhaChipset[] = [
  { chipset: 'A320', marca: 'AMD', fator: 0.45, frase: 'A320: PCIe 3.0 na placa de vídeo e no M.2, sem overclock do processador.' },
  { chipset: 'B350', marca: 'AMD', fator: 0.55, frase: 'B350: PCIe 3.0 na placa de vídeo e no M.2, com overclock.' },
  { chipset: 'A520', marca: 'AMD', fator: 0.55, frase: 'A520: PCIe 3.0 na placa de vídeo e no M.2, sem overclock do processador.' },
  { chipset: 'X370', marca: 'AMD', fator: 0.65, frase: 'X370: PCIe 3.0, mais linhas e portas que a B350, com overclock.' },
  { chipset: 'B450', marca: 'AMD', fator: 0.65, frase: 'B450: PCIe 3.0 na placa de vídeo e no M.2, com overclock.' },
  { chipset: 'X470', marca: 'AMD', fator: 0.72, frase: 'X470: PCIe 3.0, mais linhas e portas que a B450, com overclock.' },
  { chipset: 'B550', marca: 'AMD', fator: 0.82, frase: 'B550: PCIe 4.0 na placa de vídeo e no M.2 principal; o resto em PCIe 3.0.' },
  { chipset: 'X570', marca: 'AMD', fator: 0.88, frase: 'X570: PCIe 4.0 na placa de vídeo, nos M.2 e no chipset.' },
  { chipset: 'A620', marca: 'AMD', fator: 0.7, frase: 'A620: AM5 de entrada, PCIe 4.0, sem overclock do processador.' },
  { chipset: 'B650', marca: 'AMD', fator: 0.9, frase: 'B650: AM5, PCIe 4.0 na placa de vídeo; M.2 em PCIe 4.0 ou 5.0, conforme a placa.' },
  { chipset: 'B650E', marca: 'AMD', fator: 0.94, frase: 'B650E: AM5, PCIe 5.0 na placa de vídeo e no M.2.' },
  {
    chipset: 'X670',
    marca: 'AMD',
    fator: 0.94,
    frase: 'X670: AM5, dois chipsets, M.2 em PCIe 5.0; placa de vídeo em PCIe 4.0 ou 5.0, conforme a placa.',
  },
  { chipset: 'X670E', marca: 'AMD', fator: 0.97, frase: 'X670E: AM5, dois chipsets, PCIe 5.0 na placa de vídeo e no M.2.' },
  {
    chipset: 'B850',
    marca: 'AMD',
    fator: 0.95,
    frase: 'B850: AM5, M.2 em PCIe 5.0; placa de vídeo em PCIe 4.0 ou 5.0, conforme a placa.',
  },
  { chipset: 'X870', marca: 'AMD', fator: 0.97, frase: 'X870: AM5, PCIe 5.0 na placa de vídeo e no M.2, com USB4.' },
  {
    chipset: 'X870E',
    marca: 'AMD',
    fator: 1,
    frase: 'X870E: AM5, dois chipsets, PCIe 5.0 na placa de vídeo e no M.2, com USB4.',
  },
  { chipset: 'TRX50', marca: 'AMD', fator: 1, frase: 'TRX50: Threadripper, PCIe 5.0 com muitas linhas para placas e M.2.' },
  { chipset: 'WRX90', marca: 'AMD', fator: 1, frase: 'WRX90: Threadripper PRO, PCIe 5.0 e 8 canais de memória.' },
  // v1.1.0: Intel. LGA1851 (Core Ultra 200S).
  {
    chipset: 'Z890',
    marca: 'Intel',
    fator: 0.97,
    frase:
      'Z890: LGA1851, PCIe 5.0 na placa de vídeo e no M.2 ligado ao processador (mais um M.2 em PCIe 4.0), com overclock do processador; chipset com 24 linhas PCIe 4.0.',
  },
  {
    chipset: 'B860',
    marca: 'Intel',
    fator: 0.92,
    frase:
      'B860: LGA1851, PCIe 5.0 na placa de vídeo e no M.2 ligado ao processador, sem overclock do processador; chipset com 14 linhas PCIe 4.0.',
  },
  {
    chipset: 'H810',
    marca: 'Intel',
    fator: 0.74,
    frase:
      'H810: LGA1851 de entrada, PCIe 5.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 8 linhas PCIe 4.0.',
  },
  // LGA1700 (12ª a 14ª geração).
  {
    chipset: 'Z790',
    marca: 'Intel',
    fator: 0.92,
    frase:
      'Z790: LGA1700, PCIe 5.0 na placa de vídeo, M.2 ligado ao processador em PCIe 4.0, com overclock do processador; chipset com 28 linhas (até 20 em PCIe 4.0, o resto em 3.0).',
  },
  {
    chipset: 'Z690',
    marca: 'Intel',
    fator: 0.9,
    frase:
      'Z690: LGA1700, PCIe 5.0 na placa de vídeo, M.2 ligado ao processador em PCIe 4.0, com overclock do processador; chipset com 28 linhas (até 12 em PCIe 4.0, o resto em 3.0).',
  },
  {
    chipset: 'H770',
    marca: 'Intel',
    fator: 0.86,
    frase:
      'H770: LGA1700, PCIe 5.0 na placa de vídeo, M.2 ligado ao processador em PCIe 4.0, sem overclock do processador; chipset com 24 linhas (até 16 em PCIe 4.0, o resto em 3.0).',
  },
  {
    chipset: 'H670',
    marca: 'Intel',
    fator: 0.85,
    frase:
      'H670: LGA1700, PCIe 5.0 na placa de vídeo, M.2 ligado ao processador em PCIe 4.0, sem overclock do processador; chipset com 24 linhas em PCIe 4.0 e 3.0.',
  },
  {
    chipset: 'B760',
    marca: 'Intel',
    fator: 0.84,
    frase:
      'B760: LGA1700, PCIe 5.0 na placa de vídeo, M.2 ligado ao processador em PCIe 4.0, sem overclock do processador; chipset com 14 linhas (até 10 em PCIe 4.0, o resto em 3.0).',
  },
  {
    chipset: 'B660',
    marca: 'Intel',
    fator: 0.82,
    frase:
      'B660: LGA1700, PCIe 5.0 na placa de vídeo, M.2 ligado ao processador em PCIe 4.0, sem overclock do processador; chipset com 14 linhas (até 6 em PCIe 4.0, o resto em 3.0).',
  },
  {
    chipset: 'H610',
    marca: 'Intel',
    fator: 0.66,
    frase:
      'H610: LGA1700 de entrada, PCIe 5.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 8 linhas PCIe 3.0.',
  },
  // LGA1200 (10ª e 11ª geração). Nos 500, o PCIe 4.0 depende do processador de 11ª geração.
  {
    chipset: 'Z590',
    marca: 'Intel',
    fator: 0.85,
    frase:
      'Z590: LGA1200, com processador de 11ª geração, PCIe 4.0 na placa de vídeo e no M.2 ligado ao processador; com processador de 10ª geração, a placa fica em PCIe 3.0 e sem esse M.2. Com overclock do processador; chipset com 24 linhas PCIe 3.0.',
  },
  {
    chipset: 'H570',
    marca: 'Intel',
    fator: 0.8,
    frase:
      'H570: LGA1200, com processador de 11ª geração, PCIe 4.0 na placa de vídeo e no M.2 ligado ao processador; com processador de 10ª geração, a placa fica em PCIe 3.0 e sem esse M.2. Sem overclock do processador; chipset com 20 linhas PCIe 3.0.',
  },
  {
    chipset: 'B560',
    marca: 'Intel',
    fator: 0.78,
    frase:
      'B560: LGA1200, com processador de 11ª geração, PCIe 4.0 na placa de vídeo e no M.2 ligado ao processador; com processador de 10ª geração, a placa fica em PCIe 3.0 e sem esse M.2. Sem overclock do processador; chipset com 12 linhas PCIe 3.0.',
  },
  {
    chipset: 'Z490',
    marca: 'Intel',
    fator: 0.66,
    frase:
      'Z490: LGA1200, PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, com overclock do processador; chipset com 24 linhas PCIe 3.0.',
  },
  {
    chipset: 'H470',
    marca: 'Intel',
    fator: 0.55,
    frase:
      'H470: LGA1200, PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 20 linhas PCIe 3.0.',
  },
  {
    chipset: 'B460',
    marca: 'Intel',
    fator: 0.52,
    frase:
      'B460: LGA1200, PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 16 linhas PCIe 3.0.',
  },
  {
    chipset: 'H510',
    marca: 'Intel',
    fator: 0.5,
    frase:
      'H510: LGA1200 de entrada, placa de vídeo nas 16 linhas do processador (com processador de 10ª geração, a placa fica em PCIe 3.0; com 11ª, a Intel não diz a versão), sem M.2 ligado ao processador, sem overclock do processador; chipset com 6 linhas PCIe 3.0.',
  },
  {
    chipset: 'H410',
    marca: 'Intel',
    fator: 0.45,
    frase:
      'H410: LGA1200 de entrada, PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 6 linhas PCIe 2.0.',
  },
  // LGA1151 (6ª a 9ª geração): PCIe 3.0, M.2 só pelo chipset.
  {
    chipset: 'Z390',
    marca: 'Intel',
    fator: 0.64,
    frase:
      'Z390: LGA1151 (8ª e 9ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, com overclock do processador; chipset com 24 linhas PCIe 3.0.',
  },
  {
    chipset: 'Z370',
    marca: 'Intel',
    fator: 0.62,
    frase:
      'Z370: LGA1151 (8ª e 9ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, com overclock do processador; chipset com 24 linhas PCIe 3.0.',
  },
  {
    chipset: 'Z270',
    marca: 'Intel',
    fator: 0.6,
    frase:
      'Z270: LGA1151 (6ª e 7ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, com overclock do processador; chipset com 24 linhas PCIe 3.0.',
  },
  {
    chipset: 'Z170',
    marca: 'Intel',
    fator: 0.58,
    frase:
      'Z170: LGA1151 (6ª e 7ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, com overclock do processador; chipset com 20 linhas PCIe 3.0.',
  },
  {
    chipset: 'H370',
    marca: 'Intel',
    fator: 0.54,
    frase:
      'H370: LGA1151 (8ª e 9ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 20 linhas PCIe 3.0.',
  },
  {
    chipset: 'H270',
    marca: 'Intel',
    fator: 0.52,
    frase:
      'H270: LGA1151 (6ª e 7ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 20 linhas PCIe 3.0.',
  },
  {
    chipset: 'B365',
    marca: 'Intel',
    fator: 0.5,
    frase:
      'B365: LGA1151 (8ª e 9ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 20 linhas PCIe 3.0.',
  },
  {
    chipset: 'B360',
    marca: 'Intel',
    fator: 0.5,
    frase:
      'B360: LGA1151 (8ª e 9ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 12 linhas PCIe 3.0.',
  },
  {
    chipset: 'H170',
    marca: 'Intel',
    fator: 0.5,
    frase:
      'H170: LGA1151 (6ª e 7ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 16 linhas PCIe 3.0.',
  },
  {
    chipset: 'B250',
    marca: 'Intel',
    fator: 0.48,
    frase:
      'B250: LGA1151 (6ª e 7ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 12 linhas PCIe 3.0.',
  },
  {
    chipset: 'B150',
    marca: 'Intel',
    fator: 0.46,
    frase:
      'B150: LGA1151 (6ª e 7ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 8 linhas PCIe 3.0.',
  },
  {
    chipset: 'H310',
    marca: 'Intel',
    fator: 0.42,
    frase:
      'H310: LGA1151 (8ª e 9ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 6 linhas PCIe 2.0.',
  },
  {
    chipset: 'H110',
    marca: 'Intel',
    fator: 0.4,
    frase:
      'H110: LGA1151 (6ª e 7ª geração), PCIe 3.0 na placa de vídeo, sem M.2 ligado ao processador, sem overclock do processador; chipset com 6 linhas PCIe 2.0.',
  },
];

/** Os chipsets de uma marca, na ordem da tabela (o Select do Meu PC mostra só os da marca do processador). */
export function chipsetsDaMarca(marca: MarcaChipset): readonly LinhaChipset[] {
  return CHIPSETS.filter((c) => c.marca === marca);
}

/**
 * v1.1.0: os grupos do Select de chipset (Meu PC e boas-vindas): só os da marca do processador; sem marca
 * conhecida, as duas, AMD primeiro.
 */
export function gruposDoSelectDeChipset(
  marca: MarcaChipset | null | undefined,
): { marca: MarcaChipset; chipsets: readonly LinhaChipset[] }[] {
  const marcas: readonly MarcaChipset[] = marca ? [marca] : ['AMD', 'Intel'];
  return marcas.map((m) => ({ marca: m, chipsets: chipsetsDaMarca(m) }));
}

/**
 * v1.1.0: o chipset que o Select da placa aceita: um da tabela e da marca do processador; sem marca
 * conhecida, qualquer um da tabela (o salvo nunca é descartado). Fora disso, null.
 */
export function chipsetParaOSelect(chipset: string | null | undefined, marca: MarcaChipset | null | undefined): Chipset | null {
  const linha = linhaDoChipset(chipset);
  return linha && (!marca || linha.marca === marca) ? linha.chipset : null;
}

/** A linha da tabela do chipset, ou undefined. */
export function linhaDoChipset(chipset: Chipset | string | null | undefined): LinhaChipset | undefined {
  return chipset ? CHIPSETS.find((c) => c.chipset === chipset) : undefined;
}

const NOMES_AMD = 'A320|B350|X370|B450|X470|A520|B550|X570|A620|B650E?|X670E?|B850|X870E?|TRX50|WRX90';
const NOMES_INTEL =
  'Z890|B860|H810|Z790|Z690|H770|H670|B760|B660|H610|Z590|H570|B560|Z490|H470|B460|H510|H410|Z390|Z370|Z270|Z170|H370|H270|B365|B360|H170|B250|B150|H310|H110';

const REGEX_CHIPSET = new RegExp(`\\b(${NOMES_AMD}|${NOMES_INTEL})\\b`, 'i');

/** O chipset escrito no texto ("AMD B550, PCIe 4.0" → B550; "Intel Z790" → Z790; "B550M" não casa aqui), ou null. */
export function chipsetDoTexto(texto: string): Chipset | null {
  const m = REGEX_CHIPSET.exec(texto);
  return m?.[1] ? (m[1].toUpperCase() as Chipset) : null;
}

/**
 * As letras de formato coladas no chipset: "M" (micro-ATX), "I" (ITX), "CM", "MX2"/"MX4", "MT" e "TM"
 * (Biostar e ASRock: "B760MX2-E D4", "B760MT-E", "H610TM-ITX") e "D4…" das placas de servidor da ASRock
 * Rack ("W680D4U-1L", "X570D4U-2L2T").
 */
const FORMATO_AMD = 'MX\\d?|MT|TM|D4[A-Z0-9]*|[MISE]';
const FORMATO_INTEL = 'CM|MX\\d?|MT|TM|D4[A-Z0-9]*|[MIEPXADN]';

/**
 * O chipset seguido do formato da placa: "B550M-A PRO", "X570S", "B450I", "WRX90E-SAGE". v1.1.0, Intel:
 * "B760M-A", "Z890I", "B860M AORUS", "Z370P D3", "Z170X-Gaming", "Z170A", "H370N", "H310CM-DS2",
 * "B760MX2-E D4", "B760MT-E", "H610TM-ITX".
 */
const REGEX_CHIPSET_COM_FORMATO = new RegExp(
  `\\b(?:(${NOMES_AMD})(?:${FORMATO_AMD})|(${NOMES_INTEL})(?:${FORMATO_INTEL}))(?=[-\\s/]|$)`,
  'i',
);

/** O chipset do nome da placa (exato, "B550", ou com o formato colado, "B550M-A"), ou null. */
function chipsetDoNome(nome: string): Chipset | null {
  const exato = chipsetDoTexto(nome);
  if (exato) return exato;
  const m = REGEX_CHIPSET_COM_FORMATO.exec(nome);
  const achado = m?.[1] ?? m?.[2];
  return achado ? (achado.toUpperCase() as Chipset) : null;
}

/**
 * Chipset da placa: o escolhido no Meu PC (`detalhes.chipset`) ou o tirado do nome lido. Placas
 * "B550M" (micro-ATX), "B450I" (ITX), "X570S" também valem: a letra colada é o formato da placa.
 * v1.1.0: com a marca do processador, um chipset salvo da outra marca perde para o do nome quando o
 * nome traz um chipset da marca do processador ("PRIME B460M-A" com B550 salvo, num PC Intel → B460).
 */
export function chipsetDaPlaca(placa: Peca | null, marca: MarcaChipset | null = null): Chipset | null {
  if (!placa) return null;
  const doDetalhe = placa.detalhes.chipset ? chipsetDoTexto(placa.detalhes.chipset) : null;
  const doNome = chipsetDoNome(placa.nome);
  if (doDetalhe) {
    const outraMarca = marca !== null && linhaDoChipset(doDetalhe)?.marca !== marca;
    if (outraMarca && doNome && linhaDoChipset(doNome)?.marca === marca) return doNome;
    return doDetalhe;
  }
  return doNome;
}

/** v1.1.0: chipset Intel de estação de trabalho ou corporativo ("W680", "PRO WS W680-ACE", "Q370M", "C246 WSI"). */
const REGEX_CHIPSET_SEM_NOTA = new RegExp(
  `\\b([QW][1-9]\\d0|C(?:20[246]|21[6]|22[246]|23[26]|24[26]|25[26]|26[26]|422|60[2468]|612|621A?|62[2478]|741))(?:${FORMATO_INTEL})?(?=[-\\s/,.]|$)`,
  'i',
);

/**
 * v1.1.0: chipsets Intel conhecidos fora da tabela: X299, X99, X79, X58 (estação de alto desempenho) e os
 * da LGA1150 e anteriores (Z97, H97, Z87, H87, H81, B85, Q87, Q85, Z77, H77, B75, Z68, P67, H61…).
 */
const REGEX_CHIPSET_FORA_DA_TABELA = new RegExp(
  `\\b(X299|X99|X79|X58|Z97|H97|Z87|H87|H81|B85|Q87|Q85|Z77|Z75|H77|B75|Q77|Q75|Z68|P67|H67|H61|B65|Q67|Q65|H55|H57|P55|Q57)(?:${FORMATO_INTEL})?(?=[-\\s/,.]|$)`,
  'i',
);

/**
 * v1.1.0: o chipset Intel sem nota da placa: os W, Q e C de estação de trabalho e corporativos (W880, W680,
 * W580, W480, Q370, C246, C232…) e os conhecidos fora da tabela (X299, X99, Z97, H81, B85…); null quando
 * a placa tem um chipset da tabela ou não diz.
 */
export function chipsetSemNotaDaPlaca(placa: Peca | null): string | null {
  if (!placa || chipsetDaPlaca(placa)) return null;
  for (const texto of [placa.detalhes.chipset ?? '', placa.nome]) {
    const m = REGEX_CHIPSET_SEM_NOTA.exec(texto) ?? REGEX_CHIPSET_FORA_DA_TABELA.exec(texto);
    if (m?.[1]) return m[1].toUpperCase();
  }
  return null;
}

/** v1.1.0: o texto do chipset sem nota: estação de trabalho e corporativo (W, Q, C) ou fora da tabela. */
export function textoDoChipsetSemNota(chipset: string): string {
  return /^[WQC]\d/i.test(chipset) ? TEXTO_CHIPSET_SEM_NOTA : TEXTO_CHIPSET_FORA_DA_TABELA;
}

/**
 * v1.0.0: o processador é Intel (na base, id "intel-…"; fora dela, "Intel" no nome lido).
 */
export function processadorIntel(cpu: Pick<Peca, 'nome' | 'baseId'> | null, base: BaseDePecas = BASE): boolean {
  if (!cpu) return false;
  const naBase = cpuPorId(cpu.baseId, base) ?? acharCpu(cpu.nome, base);
  return naBase ? naBase.id.startsWith('intel-') : /\bintel\b/i.test(cpu.nome);
}

/**
 * v1.1.0: a marca do processador, para a placa-mãe: Intel (id "intel-…" na base, ou "Intel" no nome lido);
 * AMD (outro processador da base, ou AMD/Ryzen/Athlon no nome); null quando não dá pra saber.
 */
export function marcaDoProcessador(cpu: Pick<Peca, 'nome' | 'baseId'> | null, base: BaseDePecas = BASE): MarcaChipset | null {
  if (!cpu) return null;
  const naBase = cpuPorId(cpu.baseId, base) ?? acharCpu(cpu.nome, base);
  if (naBase) return naBase.id.startsWith('intel-') ? 'Intel' : 'AMD';
  if (/\bintel\b/i.test(cpu.nome)) return 'Intel';
  if (/\b(amd|ryzen|athlon|threadripper)\b/i.test(cpu.nome)) return 'AMD';
  return null;
}

/**
 * nota = 10.000 × fator do chipset. Chipset desconhecido: sem-dado. v1.1.0: com a marca do processador,
 * um chipset da outra marca fica sem-dado (um chipset AMD escolhido antes não vale numa placa Intel, e o
 * contrário); chipset W/Q da Intel também (sem nota).
 */
export function notaPlaca(placa: Peca | null, opcoes: { processador?: MarcaChipset | null } = {}): NotaPeca {
  const linha = linhaDoChipset(chipsetDaPlaca(placa, opcoes.processador ?? null));
  if (!linha) {
    const semNota = chipsetSemNotaDaPlaca(placa);
    if (semNota) {
      return { ...semDado('placa', textoDoChipsetSemNota(semNota), placa?.nome), detalhes: [{ rotulo: 'Chipset', valor: semNota }] };
    }
    return semDado('placa', TEXTO_SEM_CHIPSET, placa?.nome);
  }
  if (opcoes.processador && linha.marca !== opcoes.processador) {
    return {
      ...semDado('placa', TEXTO_CHIPSET_OUTRA_MARCA, placa?.nome),
      detalhes: [{ rotulo: 'Chipset', valor: `${linha.chipset} (${linha.marca})` }],
    };
  }
  return {
    tipo: 'placa',
    nota: notaDePeca(10000 * linha.fator),
    peso: PESOS.placa,
    explicacao: linha.frase,
    selo: 'medida',
    detalhes: [
      { rotulo: 'Chipset', valor: linha.chipset },
      { rotulo: 'Fator', valor: fmtFator.format(linha.fator) },
    ],
    ...(placa ? { modelo: placa.nome } : {}),
  };
}

/** v1.1.0: o que falta na placa-mãe (para "Nota incompleta: faltou …"). */
export function faltaDaPlaca(n: NotaPeca): string {
  if (n.explicacao === TEXTO_CHIPSET_SEM_NOTA) return 'a nota da placa-mãe (chipset de estação de trabalho ou corporativo)';
  if (n.explicacao === TEXTO_CHIPSET_FORA_DA_TABELA) return 'a nota da placa-mãe (esse chipset não tem nota)';
  if (n.explicacao === TEXTO_CHIPSET_OUTRA_MARCA) return 'o chipset certo da placa';
  return 'o chipset da placa';
}

/* ------------------------------------------------------------------ */
/* 2.6 Fonte                                                           */
/* ------------------------------------------------------------------ */

/** Selo 80 Plus → fator: sem selo 0,70 · White 0,80 · Bronze 0,85 · Silver 0,88 · Gold 0,92 · Platinum 0,96 · Titanium 1,00. */
export function fator80Plus(certificacao: string): number {
  const c = certificacao.toLowerCase();
  if (c.includes('titanium')) return 1;
  if (c.includes('platinum')) return 0.96;
  if (c.includes('gold')) return 0.92;
  if (c.includes('silver')) return 0.88;
  if (c.includes('bronze')) return 0.85;
  if (c.includes('white') || /^\s*80\s*plus\s*$/.test(c)) return 0.8;
  return 0.7;
}

/** u = consumo ÷ watts: até 0,6 → 1,00; até 0,8 → 1 − (u − 0,6); até 1,0 → 0,8 − 2,5 × (u − 0,8); acima → 0,20. */
export function fatorFolga(u: number): number {
  if (u <= 0.6) return 1;
  if (u <= 0.8) return 1 - (u - 0.6);
  if (u <= 1) return 0.8 - 2.5 * (u - 0.8);
  return 0.2;
}

/** Folga usada quando não dá pra saber o consumo (nem HWiNFO, nem TDP/TBP na base). */
export const FOLGA_NEUTRA = 0.8;

export interface EntradaFonte {
  fonte: Specs['fonte'] | null;
  /** HWiNFO da rodada: potência máxima do processador (trecho do CPU-Z) e da placa de vídeo (trecho do FurMark), em W. */
  pptMaxCpu?: number;
  potMaxGpu?: number;
  /** Da base: TDP do CPU e TBP da placa de vídeo. */
  tdpW?: number;
  tbpW?: number;
  /** PC sem placa de vídeo: a parte da GPU no consumo da base é 0 (o vídeo está no TDP do processador). */
  semPlacaDeVideo?: boolean;
  build?: boolean;
}

/** nota = 10.000 × folga × selo 80 Plus; consumo = CPU + GPU + 75 W do resto. */
export function notaFonte(e: EntradaFonte): NotaPeca {
  if (!e.fonte) return semDado('fonte', TEXTO_SEM_FONTE);
  const selo80 = fator80Plus(e.fonte.certificacao);
  const modelo = `${num(e.fonte.watts)} W · ${e.fonte.certificacao}`;
  let consumo: number | null = null;
  let selo: SeloNota = 'medida';
  let origem: string;
  if (valido(e.pptMaxCpu) && valido(e.potMaxGpu)) {
    consumo = e.pptMaxCpu + e.potMaxGpu + 75;
    origem = `Consumo do HWiNFO desta rodada: ${num(e.pptMaxCpu)} W do processador + ${num(e.potMaxGpu)} W da placa de vídeo + 75 W do resto`;
  } else if (valido(e.tdpW) && (e.semPlacaDeVideo || valido(e.tbpW))) {
    const gpu = e.semPlacaDeVideo ? 0 : (e.tbpW ?? 0);
    consumo = e.tdpW + gpu + 75;
    selo = 'pela-base';
    origem = e.semPlacaDeVideo
      ? `Consumo pela base: TDP de ${num(e.tdpW)} W do processador (com o vídeo integrado) + 75 W do resto`
      : `Consumo pela base: TDP de ${num(e.tdpW)} W do processador + ${num(gpu)} W da placa de vídeo + 75 W do resto`;
    if (!e.build) origem += ' (a rodada não tem o consumo do HWiNFO)';
  } else {
    selo = 'estimativa';
    const falta = [
      ...(valido(e.tdpW) ? [] : ['o TDP do processador']),
      ...(e.semPlacaDeVideo || valido(e.tbpW) ? [] : ['a potência da placa de vídeo']),
    ];
    origem = `Sem o consumo do HWiNFO e sem ${lista(falta)} na base: folga neutra de ${fmtFator.format(FOLGA_NEUTRA)}`;
  }
  const u = consumo === null ? null : consumo / e.fonte.watts;
  const folga = u === null ? FOLGA_NEUTRA : fatorFolga(u);
  const usoTexto = u === null ? '' : `; ${fmtInteiro.format(Math.round(u * 100))}% de uso de ${num(e.fonte.watts)} W, folga ${fmtFator.format(folga)}`;
  return {
    tipo: 'fonte',
    nota: notaDePeca(10000 * folga * selo80),
    peso: PESOS.fonte,
    explicacao: `${origem}${usoTexto}. Selo ${e.fonte.certificacao}: ${fmtFator.format(selo80)}.`,
    selo,
    detalhes: [
      ...(consumo === null ? [] : [{ rotulo: 'Consumo', valor: `${num(consumo)} W` }]),
      { rotulo: 'Folga', valor: fmtFator.format(folga) },
      { rotulo: 'Selo 80 Plus', valor: fmtFator.format(selo80) },
    ],
    modelo,
    ...(selo === 'pela-base' ? { origemBase: 'tdp' as const } : selo === 'estimativa' ? { origemBase: 'folga-neutra' as const } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* 2.7 Temperatura                                                     */
/* ------------------------------------------------------------------ */

/** Limite usado quando o CPU está fora da base ou sem TjMax. */
export const TJMAX_PADRAO = 95;

/**
 * d = limite − pico: d ≥ 20 → 10.000; 10 ≤ d < 20 → 5.000 + 500 × (d − 10); 0 < d < 10 → 500 × d;
 * d ≤ 0 → 0. A única nota que pode ser 0.
 */
export function notaDaFolgaTermica(d: number): number {
  if (d >= 20) return 10000;
  if (d >= 10) return Math.round(5000 + 500 * (d - 10));
  if (d > 0) return Math.round(500 * d);
  return 0;
}

export interface EntradaTemperatura {
  /** Pico do processador no stress do CPU-Z (HWiNFO, `tempMaxCpu`; digitado vale). */
  pico?: number;
  cpu: PecaBaseCpu | null;
}

export function notaTemperatura(e: EntradaTemperatura): NotaPeca {
  if (typeof e.pico !== 'number' || !Number.isFinite(e.pico)) {
    return semDado('temperatura', 'Sem o pico de temperatura do processador no stress do CPU-Z nesta rodada.');
  }
  const conhecido = e.cpu?.tjmaxC;
  const limite = conhecido ?? TJMAX_PADRAO;
  const d = Math.round((limite - e.pico) * 10) / 10;
  const dono = e.cpu && conhecido !== undefined ? `do ${e.cpu.nome}` : 'do processador';
  const folga = d >= 0 ? `${graus(d)} de folga` : `${graus(-d)} acima do limite`;
  return {
    tipo: 'temperatura',
    nota: notaDaFolgaTermica(d),
    peso: PESOS.temperatura,
    explicacao: `Pico de ${graus(e.pico)} no stress; o limite ${dono} é ${graus(limite)} (${folga}).`,
    selo: 'medida',
    detalhes: [
      { rotulo: 'Pico no stress', valor: graus(e.pico) },
      { rotulo: 'Limite (TjMax)', valor: graus(limite) },
      { rotulo: 'Folga', valor: graus(d) },
    ],
    ...(conhecido === undefined ? { avisos: [AVISO_TJMAX] } : {}),
  };
}

/** Builds: 5.000 de referência (o ranking não sabe o cooler de cada build). */
export function notaTemperaturaReferencia(): NotaPeca {
  return {
    tipo: 'temperatura',
    nota: 5000,
    peso: PESOS.temperatura,
    explicacao: TEXTO_TEMPERATURA_REFERENCIA,
    selo: 'referencia',
    detalhes: [],
  };
}

/* ------------------------------------------------------------------ */
/* 2.9 Nota geral                                                      */
/* ------------------------------------------------------------------ */

/**
 * Média ponderada só das peças que não são sem-dado (os pesos das outras reescalados para somar
 * 100), arredondada, sem teto em 10.000. Sem nenhuma peça com dado: 0.
 */
export function calcularNotaGeral(notas: readonly { nota: number; peso: number; selo?: SeloNota }[]): number {
  let soma = 0;
  let somaPesos = 0;
  for (const n of notas) {
    if (n.selo === 'sem-dado' || !(n.peso > 0)) continue;
    soma += n.peso * Math.max(0, n.nota);
    somaPesos += n.peso;
  }
  if (somaPesos <= 0) return 0;
  return Math.round(soma / somaPesos);
}

/** O que faltou em cada item (para "Nota incompleta: faltou …"). */
function oQueFaltou(n: NotaPeca): string {
  switch (n.tipo) {
    case 'cpu':
      return 'o CPU-Z';
    case 'gpu':
      return 'o FurMark 2';
    case 'armazenamento':
      return 'o CrystalDiskMark';
    case 'temperatura':
      return 'a temperatura do HWiNFO';
    case 'fonte':
      return n.selo === 'sem-dado' ? 'a fonte no Meu PC' : 'o consumo do HWiNFO';
    case 'placa':
      return faltaDaPlaca(n);
    case 'ram':
      return 'a memória';
  }
}

function lista(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1] ?? ''}`;
}

/** Itens que deixam a nota incompleta: sem dado, ou com o teste faltando (pela base ou estimativa). */
export function itensIncompletos(notas: readonly NotaPeca[]): NotaPeca[] {
  return notas.filter((n) => n.selo === 'sem-dado' || n.selo === 'pela-base' || n.selo === 'estimativa');
}

/** "Nota incompleta: faltou o CPU-Z e a temperatura do HWiNFO", ou null. */
export function avisoNotaIncompleta(notas: readonly NotaPeca[]): string | null {
  const faltas = [...new Set(itensIncompletos(notas).map(oQueFaltou))];
  return faltas.length > 0 ? `Nota incompleta: faltou ${lista(faltas)}` : null;
}

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

/** Números da rodada que entram na nota (só os positivos e finitos). */
export interface Medidas {
  single?: number;
  multi?: number;
  pontos?: number;
  leituraSeq?: number;
  escritaSeq?: number;
  leitura4k?: number;
  escrita4k?: number;
  tempMaxCpu?: number;
  pptMaxCpu?: number;
  potMaxGpu?: number;
}

/** CPU-Z (single, multi), FurMark 2 (pontos), CrystalDiskMark (4 métricas) e HWiNFO (pico e potências). */
export function medidasDaRodada(r: Pick<Rodada, 'resultados'>): Medidas {
  const de = (bench: string, chave: string): number | undefined => {
    const v = r.resultados.find((x) => x.bench === bench)?.valores[chave];
    return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
  };
  const saida: Medidas = {
    single: de('cpuz', 'single'),
    multi: de('cpuz', 'multi'),
    pontos: de('furmark2', 'pontos'),
    leituraSeq: de('crystaldiskmark', 'leituraSeq'),
    escritaSeq: de('crystaldiskmark', 'escritaSeq'),
    leitura4k: de('crystaldiskmark', 'leitura4k'),
    escrita4k: de('crystaldiskmark', 'escrita4k'),
    tempMaxCpu: de('hwinfo', 'tempMaxCpu'),
    pptMaxCpu: de('hwinfo', 'pptMaxCpu'),
    potMaxGpu: de('hwinfo', 'potMaxGpu'),
  };
  return Object.fromEntries(Object.entries(saida).filter(([, v]) => v !== undefined)) as Medidas;
}

/** As peças do perfil casadas com a base (pelo `baseId`, senão pelo nome lido). */
export interface PecasNaBase {
  cpu: PecaBaseCpu | null;
  /** A placa de vídeo, ou a iGPU quando o PC não tem placa de vídeo. */
  gpu: PecaBaseGpu | PecaBaseIgpu | null;
  semPlacaDeVideo: boolean;
  /** O disco do sistema (o primeiro), nunca uma linha "Classe …". */
  disco: PecaBaseDisco | null;
}

/** A VRAM da placa de vídeo do perfil ("memória: 16 GB" ou "… 16 GB" no nome), para casar com a base. */
export function vramDaPeca(p: Peca): number | undefined {
  const m = /(\d+)\s*GB/i.exec(p.detalhes['memória'] ?? '') ?? /(\d+)\s*GB\b/i.exec(p.nome);
  return m?.[1] ? Number(m[1]) : undefined;
}

export function pecasNaBase(s: SpecsPerfil, base: BaseDePecas = BASE): PecasNaBase {
  const cpu = cpuPorId(s.cpu.baseId, base) ?? acharCpu(s.cpu.nome, base);
  let gpu: PecaBaseGpu | PecaBaseIgpu | null = gpuPorId(s.gpu.baseId, base) ?? igpuPorId(s.gpu.baseId, base);
  if (!gpu && !ehNomeDeIgpu(s.gpu.nome)) gpu = acharGpu(s.gpu.nome, s.gpu.detalhes.deviceId, vramDaPeca(s.gpu), base);
  const integrada = gpu ? 'cpu' in gpu : ehNomeDeIgpu(s.gpu.nome);
  if (!gpu && integrada) gpu = (cpu?.igpuId ? igpuPorId(cpu.igpuId, base) : null) ?? acharIgpu(s.cpu.nome, base);
  const primeiro = s.armazenamento[0];
  const disco = primeiro ? (discoPorId(primeiro.baseId, base) ?? acharDisco(primeiro.nome, primeiro.gb, base)) : null;
  return { cpu, gpu, semPlacaDeVideo: integrada, disco: disco?.classeMedia ? null : disco };
}

/** As 7 notas de um PC (rodada ou build), na ORDEM_NOTA. Build: valores da base e temperatura de referência. */
export function notasDoPc(
  s: SpecsPerfil,
  medidas: Medidas,
  opcoes: { build?: boolean } = {},
  base: BaseDePecas = BASE,
): NotaPeca[] {
  const naBase = pecasNaBase(s, base);
  const build = opcoes.build === true;
  const disco = s.armazenamento[0];
  const medidosDisco: Partial<Record<IdMetricaDisco, number>> = {};
  for (const m of METRICAS_DISCO) if (medidas[m] !== undefined) medidosDisco[m] = medidas[m];
  const porTipo: Record<TipoNota, NotaPeca> = {
    cpu: notaCpu({ single: medidas.single, multi: medidas.multi, cpu: naBase.cpu, modelo: s.cpu.nome, build }, base),
    gpu: notaGpu({ pontos: medidas.pontos, gpu: naBase.gpu, modelo: s.gpu.nome, build, pentes: s.ram.modulos }, base),
    armazenamento: disco
      ? notaArmazenamento({ medidos: medidosDisco, disco: naBase.disco, tipoLido: disco.tipo, modelo: disco.nome, build }, base)
      : semDado('armazenamento', 'Nenhum disco no perfil.'),
    ram: notaRam(s.ram),
    fonte: notaFonte({
      fonte: s.fonte,
      pptMaxCpu: medidas.pptMaxCpu,
      potMaxGpu: medidas.potMaxGpu,
      tdpW: naBase.cpu?.tdpW,
      tbpW: naBase.gpu && !('cpu' in naBase.gpu) ? naBase.gpu.tbpW : undefined,
      semPlacaDeVideo: naBase.semPlacaDeVideo,
      build,
    }),
    placa: notaPlaca(s.placa, { processador: marcaDoProcessador(s.cpu, base) }),
    temperatura: build ? notaTemperaturaReferencia() : notaTemperatura({ pico: medidas.tempMaxCpu, cpu: naBase.cpu }),
  };
  return ORDEM_NOTA.map((t) => porTipo[t]);
}

export interface NotaDaRodada {
  /** Nota geral, sem teto (passa de 10.000 só com Threadripper). */
  geral: number;
  /** A geral passou do topo: a tela mostra "+10.000". */
  acimaDoTopo: boolean;
  /** Uma nota por item, na ORDEM_NOTA. */
  pecas: NotaPeca[];
  /** "Nota incompleta: faltou …", ou null. */
  aviso: string | null;
  /** Rodada de antes da 0.9.0 (sem `pecas`): "Peças do perfil atual (…)"; senão null. */
  avisoPecas: string | null;
  /** As peças usadas na conta (as da rodada, ou o perfil atual). */
  specs: SpecsPerfil;
}

/**
 * Nota de uma rodada: as peças gravadas nela (ou, numa rodada antiga sem `pecas`, as do perfil
 * atual, com aviso) e os números medidos. Nada é guardado: a base nova vale para as rodadas antigas.
 */
export function notaDaRodada(rodada: Rodada, pecasDoPerfil: SpecsPerfil, base: BaseDePecas = BASE): NotaDaRodada {
  const specs = rodada.pecas ?? pecasDoPerfil;
  const pecas = notasDoPc(specs, medidasDaRodada(rodada), {}, base);
  const geral = calcularNotaGeral(pecas);
  return {
    geral,
    acimaDoTopo: geral > NOTA_MAXIMA,
    pecas,
    aviso: avisoNotaIncompleta(pecas),
    avisoPecas: rodada.pecas ? null : AVISO_PECAS_ANTIGAS,
    specs,
  };
}

/** "8.123", ou "+10.000" acima do topo. */
export function textoNotaGeral(geral: number): string {
  return geral > NOTA_MAXIMA ? '+10.000' : fmtInteiro.format(geral);
}
