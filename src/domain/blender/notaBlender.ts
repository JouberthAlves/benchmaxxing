/**
 * Nota Blender (v0.12.0): a nota de um PC medido pela bateria Blender (Blender na CPU e na GPU,
 * CrystalDiskMark e HWiNFO). CPU e GPU usam a pontuação do Blender (soma das amostras por minuto das 3
 * cenas) contra as âncoras da base Blender; o resto (disco, RAM, fonte, placa-mãe) segue as regras da
 * nota Clássica (`../nota.ts`). Funções puras; nada é guardado.
 */
import { BASE, type BaseDePecas, type IdMetricaDisco, type PecaBaseCpu } from '../base';
import {
  AVISO_MUITO_ABAIXO,
  AVISO_PECAS_ANTIGAS,
  AVISO_TJMAX,
  calcularNotaGeral,
  compararComMedia,
  itensIncompletos,
  NOTA_MAXIMA,
  notaArmazenamento,
  notaDaFolgaTermica,
  notaFonte,
  notaPlaca,
  notaRam,
  notaTemperaturaReferencia,
  ORDEM_NOTA,
  PESOS,
  pecasNaBase,
  processadorIntel,
  raiz,
  textoMedia,
  TEXTO_PLACA_INTEL,
  TJMAX_PADRAO,
  type NotaDaRodada,
} from '../nota';
import type { LinhaMedia, NotaPeca, SpecsPerfil, TipoNota } from '../tipos';
import { referenciaCpu, referenciaGpu } from './baseBlender';
import { textoIgpuDaBase } from './suporte';
import {
  BENCH_BLENDER,
  TEXTO_IGPU_FORA_DA_BASE,
  VERSAO_BLENDER,
  type BaseBlender,
  type MedidasBlender,
  type ReferenciaBlender,
  type ReferenciaBlenderGpu,
  type TipoDispositivoGpu,
} from './tipos';

/* ------------------------------------------------------------------ */
/* Textos fixos                                                        */
/* ------------------------------------------------------------------ */

export const AVISO_BLENDER_GPU =
  'O Blender mede a placa renderizando cenas 3D, não em jogo: a ordem das placas pode mudar nos jogos.';
export const AVISO_COMPARTILHADA = 'O Open Data junta este modelo com outro parecido: a média vale para os dois.';
/** Aviso da nota pela base quando a referência é do Linux (o modelo não tem nenhuma execução no Windows). */
export const AVISO_LINUX = 'Nota feita com resultados do Linux: este modelo não tem resultados do Windows no Open Data.';
/** Aviso da nota de GPU quando a placa (ou o vídeo integrado) não roda no Blender 4.5. */
export const TEXTO_GPU_SEM_SUPORTE = 'Placa de vídeo sem suporte no Blender 4.5';

/** Como cada backend aparece no texto. */
const NOME_BACKEND: Readonly<Record<TipoDispositivoGpu, string>> = { OPTIX: 'OptiX', HIP: 'HIP', ONEAPI: 'oneAPI' };

const CENAS_NO_TEXTO = 'soma de monster, junkshop e classroom';

/* ------------------------------------------------------------------ */
/* Formatação e contas                                                 */
/* ------------------------------------------------------------------ */

const fmtAte2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const fmtAte1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function num(n: number): string {
  return fmtAte2.format(n);
}

function graus(n: number): string {
  return `${fmtAte1.format(n)} °C`;
}

function valido(n: number | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

/** Arredonda ao inteiro, com mínimo 1: toda peça que funciona tem nota acima de 0. */
function notaDePeca(n: number): number {
  return Math.max(1, Math.round(n));
}

function semDado(tipo: TipoNota, explicacao: string, modelo?: string, avisos?: string[]): NotaPeca {
  return {
    tipo,
    nota: 0,
    peso: PESOS[tipo],
    explicacao,
    selo: 'sem-dado',
    detalhes: [],
    ...(modelo ? { modelo } : {}),
    ...(avisos ? { avisos } : {}),
  };
}

function lista(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1] ?? ''}`;
}

/* ------------------------------------------------------------------ */
/* Medidas da rodada                                                   */
/* ------------------------------------------------------------------ */

const METRICAS_DISCO: readonly IdMetricaDisco[] = ['leituraSeq', 'escritaSeq', 'leitura4k', 'escrita4k'];

/**
 * Blender na CPU e na GPU (`pontos`), CrystalDiskMark (4 métricas) e HWiNFO (pico e potências). Só
 * números finitos; os pontos e as métricas do disco também maiores que 0.
 */
export function medidasBlenderDaRodada(r: { resultados: readonly { bench: string; valores: Record<string, number> }[] }): MedidasBlender {
  const de = (bench: string, chave: string, positivo: boolean): number | undefined => {
    const v = r.resultados.find((x) => x.bench === bench)?.valores[chave];
    if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
    return positivo && v <= 0 ? undefined : v;
  };
  const saida: MedidasBlender = {
    pontosCpu: de(BENCH_BLENDER.cpu, 'pontos', true),
    pontosGpu: de(BENCH_BLENDER.gpu, 'pontos', true),
    leituraSeq: de('crystaldiskmark', 'leituraSeq', true),
    escritaSeq: de('crystaldiskmark', 'escritaSeq', true),
    leitura4k: de('crystaldiskmark', 'leitura4k', true),
    escrita4k: de('crystaldiskmark', 'escrita4k', true),
    tempMaxCpu: de('hwinfo', 'tempMaxCpu', false),
    pptMaxCpu: de('hwinfo', 'pptMaxCpu', false),
    potMaxGpu: de('hwinfo', 'potMaxGpu', false),
  };
  return Object.fromEntries(Object.entries(saida).filter(([, v]) => v !== undefined)) as MedidasBlender;
}

/* ------------------------------------------------------------------ */
/* CPU e GPU                                                           */
/* ------------------------------------------------------------------ */

/** "(40 execuções no Open Data)", "(3 execuções no Open Data, no Linux)" ou "(1 execução …)". */
function textoAmostra(ref: ReferenciaBlender): string {
  const execucoes = ref.amostra === 1 ? 'execução' : 'execuções';
  return `(${num(ref.amostra)} ${execucoes} no Open Data${ref.sistema === 'linux' ? ', no Linux' : ''})`;
}

/** A linha "Blender" contra a média pública (só com a medição e a referência). */
function linhaBlender(pontos: number, ref: ReferenciaBlender, modelo: string): LinhaMedia[] {
  const c = compararComMedia(pontos, ref.valor);
  if (!c) return [];
  return [
    {
      rotulo: 'Blender',
      delta: c.delta,
      faixa: c.faixa,
      texto: textoMedia(c, modelo, ref.selo === 'estimativa'),
      ...(c.faixa === 'muito-abaixo' ? { aviso: AVISO_MUITO_ABAIXO } : {}),
    },
  ];
}

/** Selo da nota tirada da referência: estimativa (referência estimativa) ou pela-base. */
function seloDaReferencia(ref: ReferenciaBlender): 'estimativa' | 'pela-base' {
  return ref.selo === 'estimativa' ? 'estimativa' : 'pela-base';
}

export interface EntradaCpuBlender {
  /** Pontuação do Blender no processador nesta rodada (soma das 3 cenas). */
  pontos?: number;
  /** A referência do processador na base Blender, ou null. */
  ref: ReferenciaBlender | null;
  /** Nome do perfil (ou da build). */
  modelo: string;
  /** Nome do processador na base de peças (ausente quando ele está fora da base). */
  nomeBase?: string;
  /** Build: os valores são da base por definição (o texto não diz "a rodada não tem"). */
  build?: boolean;
}

/** nota = máx(1, arredondado(10.000 × r(pontos, âncora CPU))), sem teto. */
export function notaCpuBlender(e: EntradaCpuBlender, base: BaseBlender): NotaPeca {
  const ancora = base.ancoras.cpu.valor;
  const nome = e.nomeBase ?? e.modelo;
  const medido = valido(e.pontos) ? e.pontos : undefined;
  if (medido === undefined && !e.ref) {
    // Build (e o seu PC pela base, no Ranking): não há rodada, então o texto não fala dela.
    let texto: string;
    if (e.build) texto = e.nomeBase ? `A base Blender não tem o ${e.nomeBase}.` : 'O processador está fora da base Blender.';
    else {
      texto = e.nomeBase
        ? `Falta o Blender no processador: a rodada não tem e a base Blender não tem o ${e.nomeBase}.`
        : 'Falta o Blender no processador, e o processador está fora da base Blender.';
    }
    return semDado('cpu', texto, e.modelo);
  }
  const valor = medido ?? (e.ref as ReferenciaBlender).valor;
  const topo = `Topo: ${num(ancora)}.`;
  let explicacao: string;
  if (medido !== undefined) {
    explicacao = `Blender ${VERSAO_BLENDER} desta rodada: ${num(medido)} amostras por minuto (${CENAS_NO_TEXTO}). ${topo}`;
  } else {
    const ref = e.ref as ReferenciaBlender;
    explicacao =
      `Média pública do ${nome} no Blender ${VERSAO_BLENDER}: ${num(ref.valor)} ${textoAmostra(ref)}` +
      (e.build ? '' : ' (a rodada não tem o Blender no processador)') +
      `. ${topo}`;
  }
  return montarNota('cpu', valor, ancora, explicacao, 'Blender (CPU)', medido, e.ref, nome, e.modelo);
}

export interface EntradaGpuBlender {
  /** Pontuação do Blender na placa de vídeo nesta rodada (soma das 3 cenas). */
  pontos?: number;
  /** A referência da placa na base Blender, ou null. */
  ref: ReferenciaBlenderGpu | null;
  /** O motivo de a placa (ou o vídeo integrado) não rodar no Blender 4.5. */
  semSuporte?: string;
  /** O backend em que a rodada mediu (OptiX, HIP, oneAPI). */
  tipoMedido?: TipoDispositivoGpu;
  modelo: string;
  /** Nome da placa na base de peças (ausente quando ela está fora da base). */
  nomeBase?: string;
  build?: boolean;
}

/** nota = máx(1, arredondado(10.000 × r(pontos, âncora GPU))), sem teto. */
export function notaGpuBlender(e: EntradaGpuBlender, base: BaseBlender): NotaPeca {
  const ancora = base.ancoras.gpu.valor;
  const nome = e.nomeBase ?? e.modelo;
  const medido = valido(e.pontos) ? e.pontos : undefined;
  if (medido === undefined && e.semSuporte) {
    return semDado('gpu', `${e.semSuporte} A bateria Blender não dá nota de placa de vídeo pra este PC.`, e.modelo, [
      TEXTO_GPU_SEM_SUPORTE,
    ]);
  }
  if (medido === undefined && !e.ref) {
    let texto: string;
    if (e.build) texto = e.nomeBase ? `A base Blender não tem a ${e.nomeBase}.` : 'A placa de vídeo está fora da base Blender.';
    else {
      texto = e.nomeBase
        ? `Falta o Blender na placa de vídeo: a rodada não tem e a base Blender não tem a ${e.nomeBase}.`
        : 'Falta o Blender na placa de vídeo, e a placa de vídeo está fora da base Blender.';
    }
    return semDado('gpu', texto, e.modelo);
  }
  const valor = medido ?? (e.ref as ReferenciaBlenderGpu).valor;
  const topo = `Topo: ${num(ancora)}.`;
  let explicacao: string;
  if (medido !== undefined) {
    // Só a explicação medida diz o backend (o medido, senão o da referência) e traz o aviso do Blender.
    const tipo = e.tipoMedido ?? e.ref?.tipoDispositivo;
    const backend = tipo ? ` (${NOME_BACKEND[tipo]})` : '';
    explicacao = `Blender ${VERSAO_BLENDER} desta rodada${backend}: ${num(medido)} amostras por minuto (${CENAS_NO_TEXTO}). ${topo} ${AVISO_BLENDER_GPU}`;
  } else {
    const ref = e.ref as ReferenciaBlenderGpu;
    explicacao =
      `Média pública da ${nome} no Blender ${VERSAO_BLENDER}: ${num(ref.valor)} ${textoAmostra(ref)}` +
      (e.build ? '' : ' (a rodada não tem o Blender na placa de vídeo)') +
      `. ${topo}`;
  }
  // Medida num backend diferente do da referência não se compara com a média pública.
  const comparavel = !e.ref || !e.tipoMedido || e.tipoMedido === e.ref.tipoDispositivo;
  return montarNota('gpu', valor, ancora, explicacao, 'Blender (GPU)', medido, e.ref, nome, e.modelo, comparavel);
}

/** A nota de CPU ou GPU já com o número escolhido (medido ou da referência). */
function montarNota(
  tipo: 'cpu' | 'gpu',
  valor: number,
  ancora: number,
  explicacao: string,
  rotulo: string,
  medido: number | undefined,
  ref: ReferenciaBlender | null,
  nome: string,
  modelo: string,
  comparavel = true,
): NotaPeca {
  const pelaBase = medido === undefined && ref !== null;
  const medias = medido !== undefined && ref && comparavel ? linhaBlender(medido, ref, nome) : [];
  // Avisos só da nota tirada da referência: medida, ela vale pelo próprio número.
  const avisos: string[] = [];
  if (pelaBase && (ref.compartilhadaCom?.length ?? 0) > 0) avisos.push(AVISO_COMPARTILHADA);
  if (pelaBase && ref.sistema === 'linux') avisos.push(AVISO_LINUX);
  return {
    tipo,
    nota: notaDePeca(10000 * raiz(valor, ancora)),
    peso: PESOS[tipo],
    explicacao,
    selo: pelaBase ? seloDaReferencia(ref) : 'medida',
    detalhes: [
      { rotulo, valor: num(valor) },
      { rotulo: 'Topo', valor: num(ancora) },
    ],
    modelo,
    ...(pelaBase ? { seloBase: ref.selo } : {}),
    ...(medias.length > 0 ? { medias } : {}),
    ...(avisos.length > 0 ? { avisos } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Temperatura                                                         */
/* ------------------------------------------------------------------ */

/** A conta do `notaTemperatura` (folga até o TjMax), com o pico do render do Blender na CPU. */
export function notaTemperaturaBlender(e: { pico?: number; cpu: PecaBaseCpu | null }): NotaPeca {
  if (typeof e.pico !== 'number' || !Number.isFinite(e.pico)) {
    return semDado('temperatura', 'Sem o pico de temperatura do processador no render do Blender nesta rodada.');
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
    explicacao: `Pico de ${graus(e.pico)} no render do Blender na CPU; o limite ${dono} é ${graus(limite)} (${folga}).`,
    selo: 'medida',
    detalhes: [
      { rotulo: 'Pico no render', valor: graus(e.pico) },
      { rotulo: 'Limite (TjMax)', valor: graus(limite) },
      { rotulo: 'Folga', valor: graus(d) },
    ],
    ...(conhecido === undefined ? { avisos: [AVISO_TJMAX] } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

/**
 * As 7 notas de um PC na bateria Blender, na ORDEM_NOTA. Vídeo integrado e placas sem suporte no
 * Blender 4.5 ficam sem nota de GPU (com o motivo). Build: valores da base e temperatura de referência.
 */
export function notasDoPcBlender(
  s: SpecsPerfil,
  medidas: MedidasBlender,
  baseBlender: BaseBlender,
  opcoes: { build?: boolean } = {},
  base: BaseDePecas = BASE,
): NotaPeca[] {
  const naBase = pecasNaBase(s, base);
  const build = opcoes.build === true;
  const placa = naBase.gpu && !('cpu' in naBase.gpu) ? naBase.gpu : null;
  let semSuporte: string | undefined;
  if (naBase.semPlacaDeVideo) {
    const id = naBase.gpu?.id;
    // Os vídeos integrados AMD da base são todos Vega; v1.0.0: os da Intel e o vídeo fora da base ficam
    // com o texto que não afirma que o Blender não roda neles.
    const padrao = naBase.gpu ? textoIgpuDaBase(naBase.gpu) : TEXTO_IGPU_FORA_DA_BASE;
    semSuporte = (id && Object.hasOwn(baseBlender.semSuporteGpu, id) ? baseBlender.semSuporteGpu[id] : undefined) ?? padrao;
  } else if (placa && Object.hasOwn(baseBlender.semSuporteGpu, placa.id)) {
    semSuporte = baseBlender.semSuporteGpu[placa.id];
  }
  const disco = s.armazenamento[0];
  const medidosDisco: Partial<Record<IdMetricaDisco, number>> = {};
  for (const m of METRICAS_DISCO) if (medidas[m] !== undefined) medidosDisco[m] = medidas[m];
  const porTipo: Record<TipoNota, NotaPeca> = {
    cpu: notaCpuBlender(
      {
        pontos: medidas.pontosCpu,
        ref: referenciaCpu(baseBlender, naBase.cpu?.id),
        modelo: s.cpu.nome,
        ...(naBase.cpu ? { nomeBase: naBase.cpu.nome } : {}),
        build,
      },
      baseBlender,
    ),
    gpu: notaGpuBlender(
      {
        pontos: medidas.pontosGpu,
        ref: semSuporte === undefined ? referenciaGpu(baseBlender, placa?.id) : null,
        ...(semSuporte !== undefined ? { semSuporte } : {}),
        modelo: s.gpu.nome,
        ...(placa ? { nomeBase: placa.nome } : {}),
        build,
      },
      baseBlender,
    ),
    armazenamento: disco
      ? notaArmazenamento({ medidos: medidosDisco, disco: naBase.disco, tipoLido: disco.tipo, modelo: disco.nome, build }, base)
      : semDado('armazenamento', 'Nenhum disco no perfil.'),
    ram: notaRam(s.ram),
    fonte: notaFonte({
      fonte: s.fonte,
      pptMaxCpu: medidas.pptMaxCpu,
      potMaxGpu: medidas.potMaxGpu,
      tdpW: naBase.cpu?.tdpW,
      tbpW: placa?.tbpW,
      semPlacaDeVideo: naBase.semPlacaDeVideo,
      build,
    }),
    placa: notaPlaca(s.placa, { intel: processadorIntel(s.cpu, base) }),
    temperatura: build ? notaTemperaturaReferencia() : notaTemperaturaBlender({ pico: medidas.tempMaxCpu, cpu: naBase.cpu }),
  };
  return ORDEM_NOTA.map((t) => porTipo[t]);
}

/** O que faltou em cada item da nota Blender (para "Nota incompleta: faltou …"). */
function oQueFaltou(n: NotaPeca): string {
  switch (n.tipo) {
    case 'cpu':
      return 'o Blender no processador';
    case 'gpu':
      return n.avisos?.includes(TEXTO_GPU_SEM_SUPORTE) ? 'a placa de vídeo, sem suporte no Blender' : 'o Blender na placa de vídeo';
    case 'armazenamento':
      return 'o CrystalDiskMark';
    case 'temperatura':
      return 'a temperatura do HWiNFO';
    case 'fonte':
      return n.selo === 'sem-dado' ? 'a fonte no Meu PC' : 'o consumo do HWiNFO';
    case 'placa':
      return n.explicacao === TEXTO_PLACA_INTEL ? 'a nota da placa-mãe (chipsets Intel ainda sem nota)' : 'o chipset da placa';
    case 'ram':
      return 'a memória';
  }
}

/** "Nota incompleta: faltou o Blender no processador e a temperatura do HWiNFO", ou null. */
export function avisoNotaIncompletaBlender(notas: readonly NotaPeca[]): string | null {
  const faltas = [...new Set(itensIncompletos(notas).map(oQueFaltou))];
  return faltas.length > 0 ? `Nota incompleta: faltou ${lista(faltas)}` : null;
}

/**
 * Nota de uma rodada da bateria Blender: as peças gravadas nela (ou, sem `pecas`, as do perfil atual,
 * com aviso) e os números medidos. Nada é guardado.
 */
export function notaDaRodadaBlender(
  rodada: { resultados: readonly { bench: string; valores: Record<string, number> }[]; pecas?: SpecsPerfil },
  pecasDoPerfil: SpecsPerfil,
  baseBlender: BaseBlender,
  base: BaseDePecas = BASE,
): NotaDaRodada {
  const specs = rodada.pecas ?? pecasDoPerfil;
  const pecas = notasDoPcBlender(specs, medidasBlenderDaRodada(rodada), baseBlender, {}, base);
  const geral = calcularNotaGeral(pecas);
  return {
    geral,
    acimaDoTopo: geral > NOTA_MAXIMA,
    pecas,
    aviso: avisoNotaIncompletaBlender(pecas),
    avisoPecas: rodada.pecas ? null : AVISO_PECAS_ANTIGAS,
    specs,
  };
}
