/**
 * v0.12.0: o item Blender da Nova rodada e a tela cheia do Blender rodando (Parte 3 da integração, em
 * `_spec/spec.md`). Funções puras, testadas em blender.test.ts: o "Digitar resultado", o resumo do item
 * feito, o preparo (o que falta baixar e o progresso do download), o plano, o andamento das cenas na
 * tela cheia ("cena N de 6 · faltam uns X min") e o resultado do fim (`montarResultado`).
 * v0.12.1: os tempos medidos na conferência do launcher (uns 5 min as 6 cenas) e as fases de cada cena na
 * tela cheia (aquecendo × renderizando, pelo "Warming up" e o "Benchmarking" do launcher).
 */
import { BASE, type BaseDePecas } from '../../domain/base';
import { referenciaCpu } from '../../domain/blender/baseBlender';
import { notaCpuBlender } from '../../domain/blender/notaBlender';
import { ESPACO_LIVRE_BYTES, estimativaPreparo, type EstimativaPreparo, type TipoDiscoPreparo } from '../../domain/blender/preparo';
import { montarResultado } from '../../domain/blender/resultado';
import { suporteGpuBlender, TEXTO_NAO_LISTADA, type SuporteGpu } from '../../domain/blender/suporte';
import {
  CENAS_BLENDER,
  TEXTO_IGPU_FORA_DA_BASE,
  VERSAO_BLENDER,
  type AlvoBlender,
  type BaseBlender,
  type CenaBlender,
  type TipoDispositivoGpu,
} from '../../domain/blender/tipos';
import { lerNumero } from '../../domain/formato';
import { arredondar } from '../../domain/importar/comum';
import { compararComMedia, pecasNaBase } from '../../domain/nota';
import type { EstadoBlender, ExecucaoBlender } from '../../domain/rodada';
import type { SpecsPerfil } from '../../domain/tipos';
import type {
  DispositivosBlender,
  FimBlender,
  PlanoBlender,
  ProgressoBaixarBlender,
  ProgressoBlender,
  StatusBlender,
} from '../../platform/plataforma';

const fmtAte1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fmtInteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

const ALVOS: readonly AlvoBlender[] = ['cpu', 'gpu'];

/** "Processador" e "Placa de vídeo" (títulos). */
export const NOME_ALVO: Readonly<Record<AlvoBlender, string>> = { cpu: 'Processador', gpu: 'Placa de vídeo' };
/** "no processador" e "na placa de vídeo" (no meio da frase). */
export const NO_ALVO: Readonly<Record<AlvoBlender, string>> = { cpu: 'no processador', gpu: 'na placa de vídeo' };
/** Como cada backend aparece na tela. */
export const NOME_BACKEND: Readonly<Record<TipoDispositivoGpu, string>> = { OPTIX: 'OptiX', HIP: 'HIP', ONEAPI: 'oneAPI' };

/** "a", "a e b", "a, b e c". */
function emLista(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

function minuscula(texto: string): string {
  return texto.charAt(0).toLowerCase() + texto.slice(1);
}

/* ------------------------------------------------------------------ */
/* O PC do perfil                                                      */
/* ------------------------------------------------------------------ */

/**
 * A placa de vídeo do perfil roda no Blender 4.5? `suporteGpuBlender` com a peça casada na base (a
 * iGPU, quando o PC não tem placa); vídeo integrado fora da base também não (a nota Blender não tem
 * referência pra ele). Na aba Configurações, "não" desabilita o cartão Blender, com o motivo.
 */
export function suporteBlenderDoPerfil(specs: SpecsPerfil, baseBlender: BaseBlender, base: BaseDePecas = BASE): SuporteGpu {
  const naBase = pecasNaBase(specs, base);
  if (naBase.semPlacaDeVideo && !naBase.gpu) return { suportada: false, motivo: TEXTO_IGPU_FORA_DA_BASE };
  return suporteGpuBlender(naBase.gpu, specs.gpu.nome, baseBlender.semSuporteGpu);
}

/** O processador do perfil pros cartões da tela cheia e o aviso das threads (`montarResultado`). */
export function processadorDoPerfil(specs: SpecsPerfil, base: BaseDePecas = BASE): CpuDaTela & { threads?: number } {
  const cpu = pecasNaBase(specs, base).cpu;
  const threads = threadsDoProcessador(cpu, specs.cpu.detalhes);
  return {
    modelo: specs.cpu.nome,
    ...(cpu ? { id: cpu.id, nomeBase: cpu.nome } : {}),
    ...(threads === undefined ? {} : { threads }),
  };
}

/* ------------------------------------------------------------------ */
/* Digitar resultado (navegador e dados de exemplo)                    */
/* ------------------------------------------------------------------ */

/** As amostras por minuto digitadas de cada cena, no processador e na placa de vídeo ("84,6"). */
export type DigitadoBlender = Partial<Record<AlvoBlender, Partial<Record<CenaBlender, string>>>>;

/**
 * Por que o item Blender pede os resultados digitados: no navegador (rodar é só no desktop), com os
 * dados de exemplo (nada roda) ou num desktop sem os canais do Blender.
 */
export function notaDoDigitar(o: { navegador: boolean; exemplo: boolean }): string {
  if (o.navegador) return 'Rodar o Blender é só no app de desktop; aqui você digita os resultados.';
  if (o.exemplo) return 'Com os dados de exemplo nada roda: digite os resultados.';
  return 'Este app ainda não roda o Blender sozinho: digite os resultados.';
}

/**
 * O que impede salvar o "Digitar resultado" (null = pode salvar). Cada alvo tem as 3 cenas ou nenhuma
 * (a pontuação é a soma das 3, como no `montarResultado`), e pelo menos um alvo vem inteiro.
 */
export function problemaDoDigitado(v: DigitadoBlender): string | null {
  let algumInteiro = false;
  for (const alvo of ALVOS) {
    let preenchidas = 0;
    for (const cena of CENAS_BLENDER) {
      const texto = (v[alvo]?.[cena] ?? '').trim();
      if (texto === '') continue;
      preenchidas++;
      const n = lerNumero(texto);
      if (n === null) return `Confira ${cena} ${NO_ALVO[alvo]}: não é um número.`;
      if (n <= 0) return `Confira ${cena} ${NO_ALVO[alvo]}: as amostras por minuto têm de ser maiores que 0.`;
    }
    if (preenchidas > 0 && preenchidas < CENAS_BLENDER.length) {
      return `Faltam cenas ${NO_ALVO[alvo]}: digite as 3 ou deixe as 3 em branco.`;
    }
    if (preenchidas === CENAS_BLENDER.length) algumInteiro = true;
  }
  return algumInteiro ? null : 'Digite as 3 cenas do processador, as da placa de vídeo ou as dos dois.';
}

/** O digitado sem espaço nas pontas e sem os campos vazios (o que fica no item). */
export function digitadoLimpo(v: DigitadoBlender): DigitadoBlender {
  const saida: DigitadoBlender = {};
  for (const alvo of ALVOS) {
    const cenas: Partial<Record<CenaBlender, string>> = {};
    for (const cena of CENAS_BLENDER) {
      const texto = (v[alvo]?.[cena] ?? '').trim();
      if (texto !== '') cenas[cena] = texto;
    }
    if (Object.keys(cenas).length > 0) saida[alvo] = cenas;
  }
  return saida;
}

/** A soma das 3 cenas digitadas de um alvo (2 casas, como o `montarResultado`), ou null se falta alguma. */
function somaDigitada(cenas: Partial<Record<CenaBlender, string>> | undefined): number | null {
  let soma = 0;
  for (const cena of CENAS_BLENDER) {
    const n = lerNumero((cenas?.[cena] ?? '').trim());
    if (n === null || !(n > 0)) return null;
    soma += n;
  }
  return arredondar(soma, 2);
}

/* ------------------------------------------------------------------ */
/* O item feito                                                        */
/* ------------------------------------------------------------------ */

/** A pontuação (soma das 3 cenas) de cada alvo: a do resultado rodado pelo app ou a soma do digitado. */
export function pontosDoBlender(e: EstadoBlender | undefined): Record<AlvoBlender, number | null> {
  if (!e || e.estado === 'pendente') return { cpu: null, gpu: null };
  if (e.estado === 'digitado') return { cpu: somaDigitada(e.valores.cpu), gpu: somaDigitada(e.valores.gpu) };
  return { cpu: e.cpu?.pontuacao ?? null, gpu: e.gpu?.pontuacao ?? null };
}

const SIGLA: Readonly<Record<AlvoBlender, string>> = { cpu: 'CPU', gpu: 'GPU' };
const SEM_ALVO: Readonly<Record<AlvoBlender, string>> = { cpu: 'sem o processador', gpu: 'sem a placa de vídeo' };

/**
 * O resumo de uma linha do item feito: "CPU 190,3 · GPU 1.615,1 amostras/min"; só um alvo: "CPU 190,3
 * amostras/min · sem a placa de vídeo"; rodado sem as 3 cenas: "GPU sem pontuação". Pendente: "".
 */
export function resumoBlender(e: EstadoBlender | undefined): string {
  if (!e || e.estado === 'pendente') return '';
  const pontos = pontosDoBlender(e);
  const numeros = ALVOS.flatMap((alvo) => {
    const p = pontos[alvo];
    return p === null ? [] : [`${SIGLA[alvo]} ${fmtAte1.format(p)}`];
  });
  const faltas = ALVOS.flatMap((alvo) => {
    if (pontos[alvo] !== null) return [];
    return e.estado === 'rodado' && e[alvo] ? [`${SIGLA[alvo]} sem pontuação`] : [SEM_ALVO[alvo]];
  });
  return [numeros.length > 0 ? `${numeros.join(' · ')} amostras/min` : '', ...faltas].filter(Boolean).join(' · ');
}

/** O estado do item no resumo do passo 4. */
export function rotuloEstadoBlender(e: EstadoBlender): string {
  if (e.estado === 'rodado') return 'rodado pelo app';
  return e.estado;
}

/** O que falta do Blender pra nota, pro aviso do passo 4 ("Blender", ou um alvo só). */
export function faltasDoBlender(e: EstadoBlender | undefined): string[] {
  const p = pontosDoBlender(e);
  if (p.cpu === null && p.gpu === null) return ['Blender'];
  return ALVOS.filter((alvo) => p[alvo] === null).map((alvo) => `Blender ${NO_ALVO[alvo]}`);
}

/** O digitado do item, pra reabrir o "Digitar resultado" (rodado pelo app não se edita: vale o medido). */
export function digitadoDoEstado(e: EstadoBlender | undefined): DigitadoBlender {
  return e?.estado === 'digitado' ? e.valores : {};
}

/**
 * Quantas threads o processador tem (da base de peças; senão do "8 núcleos, 16 threads" do Meu PC), pro
 * aviso do `montarResultado` (no Windows 10, o Blender só usa 64 por programa).
 */
export function threadsDoProcessador(
  daBase: { threads: number } | null,
  detalhes: Readonly<Record<string, string>>,
): number | undefined {
  if (daBase && Number.isInteger(daBase.threads) && daBase.threads > 0) return daBase.threads;
  for (const texto of Object.values(detalhes)) {
    const m = /(\d+)\s*threads?\b/i.exec(texto);
    const n = m ? Number(m[1]) : NaN;
    if (Number.isInteger(n) && n > 0) return n;
  }
  return undefined;
}

/** As marcas do log do HWiNFO pelo Blender rodado: o fim de cada alvo (o mais tarde, em ISO). */
export function marcasDoBlender(execucoes: readonly ExecucaoBlender[]): Partial<Record<'blender-cpu' | 'blender-gpu', string>> {
  const saida: Partial<Record<'blender-cpu' | 'blender-gpu', string>> = {};
  for (const alvo of ALVOS) {
    let fim: { ms: number; iso: string } | null = null;
    for (const x of execucoes) {
      const ms = x.alvo === alvo ? Date.parse(x.fim) : NaN;
      if (!Number.isNaN(ms) && (fim === null || ms > fim.ms)) fim = { ms, iso: x.fim };
    }
    if (fim) saida[alvo === 'cpu' ? 'blender-cpu' : 'blender-gpu'] = fim.iso;
  }
  return saida;
}

/** As marcas do Blender digitado: a hora em que foi salvo, nos alvos que vieram inteiros. */
export function marcasDoDigitado(v: DigitadoBlender, agoraIso: string): Partial<Record<'blender-cpu' | 'blender-gpu', string>> {
  const saida: Partial<Record<'blender-cpu' | 'blender-gpu', string>> = {};
  if (somaDigitada(v.cpu) !== null) saida['blender-cpu'] = agoraIso;
  if (somaDigitada(v.gpu) !== null) saida['blender-gpu'] = agoraIso;
  return saida;
}

/* ------------------------------------------------------------------ */
/* Preparo (o download, só depois do "sim")                            */
/* ------------------------------------------------------------------ */

export interface FaltaBlender {
  faltaLauncher: boolean;
  faltaBlender: boolean;
  faltaCenas: boolean;
}

/**
 * O que falta baixar pelo status. `prontoParaRodar` false (v0.12.1: o `blender list` ou o `scenes list`
 * sem o zero de já baixado) ou null (não deu pra ler as listas) conta como faltando; com o launcher na
 * pasta do app, ele não entra no download. v0.12.1: com o `falta` das listas, só o que ele diz (um
 * download que parou no meio: o Blender baixou e as cenas não → só as cenas); sem ele, ou sem nada
 * faltando nele, o Blender e as cenas. Pronto nesta abertura do app (baixado agora, ou um status de antes
 * disse que sim): nada falta.
 */
export function faltaDoStatus(s: StatusBlender, pronto: boolean): FaltaBlender {
  if (pronto) return { faltaLauncher: false, faltaBlender: false, faltaCenas: false };
  const falta = s.prontoParaRodar !== true;
  const f = falta && s.falta && (s.falta.blender || s.falta.cenas) ? s.falta : null;
  return { faltaLauncher: !s.launcher, faltaBlender: f ? f.blender : falta, faltaCenas: f ? f.cenas : falta };
}

/** O tamanho e o tempo do que falta (`estimativaPreparo`); null = nada falta, dá pra rodar. */
export function estimativaDoStatus(s: StatusBlender, pronto: boolean, tipoDisco: TipoDiscoPreparo): EstimativaPreparo | null {
  return estimativaPreparo({ ...faltaDoStatus(s, pronto), tipoDisco });
}

/** v0.12.1: o botão do preparo com o tamanho do que falta: "Baixar agora (0,5 GB)" (só as cenas). */
export function rotuloDoBaixar(e: EstimativaPreparo | null): string {
  return `Baixar agora (${e?.tamanhoTexto ?? '0,9 GB'})`;
}

/**
 * v0.12.1: a linha do "Agora não": faltando só as cenas (o Blender e o launcher já no PC, um download que
 * parou no meio), elas; senão, o Blender.
 */
export function textoDoAdiado(f: FaltaBlender): string {
  const sem = 'esta bateria fica sem o processador e a placa de vídeo.';
  if (!f.faltaLauncher && !f.faltaBlender && f.faltaCenas) return `As cenas do Blender ainda não estão no PC: sem elas, ${sem}`;
  return `O Blender ainda não está no PC: sem ele, ${sem}`;
}

/** v0.12.1: o status diz que o Blender 4.5.0 e as cenas estão no PC (o item vai direto pro plano). */
export function prontoDoStatus(s: StatusBlender): boolean {
  return s.launcher && s.prontoParaRodar === true;
}

/** O disco do app sem os 3 GB livres pedidos: o aviso (e o "Baixar agora" travado); sem saber o espaço, null. */
export function avisoEspaco(livreBytes: number | null, precisa = ESPACO_LIVRE_BYTES): string | null {
  if (livreBytes === null || !Number.isFinite(livreBytes) || livreBytes >= precisa) return null;
  const gb = (b: number) => `${fmtAte1.format(Math.max(0, b) / 1024 ** 3)} GB`;
  return `O disco do app tem ${gb(livreBytes)} livres e o Blender precisa de ${gb(precisa)}. Libere espaço e confira de novo.`;
}

const NOME_ETAPA: Readonly<Record<ProgressoBaixarBlender['etapa'], string>> = {
  launcher: 'o launcher',
  blender: `o Blender ${VERSAO_BLENDER}`,
  cenas: `as ${CENAS_BLENDER.length} cenas`,
};

/** Bytes em MB inteiros (10⁶ bytes, como o tamanho do preparo), sem a unidade. */
function mb(bytes: number): string {
  return fmtInteiro.format(Math.max(0, bytes) / 1e6);
}

/**
 * "Baixando o Blender 4.5.0: 123 de 400 MB"; sem o total, "…: 123 MB"; sem os bytes, "…". v0.12.1: o
 * Blender e as cenas também chegam com os bytes (a barra do stderr do launcher).
 */
export function textoDoBaixar(p: ProgressoBaixarBlender | null): string {
  if (!p) return 'Começando o download…';
  const etapa = NOME_ETAPA[p.etapa];
  const bytes = typeof p.bytes === 'number' && Number.isFinite(p.bytes) ? p.bytes : null;
  const total = typeof p.total === 'number' && Number.isFinite(p.total) && p.total > 0 ? p.total : null;
  if (bytes !== null && total !== null) return `Baixando ${etapa}: ${mb(bytes)} de ${mb(total)} MB`;
  if (bytes !== null) return `Baixando ${etapa}: ${mb(bytes)} MB`;
  return `Baixando ${etapa}…`;
}

/** A região viva do download (muda só na troca de etapa): "Baixando o Blender 4.5.0." */
export function anuncioDoBaixar(p: ProgressoBaixarBlender | null): string {
  return p ? `Baixando ${NOME_ETAPA[p.etapa]}.` : 'Começando o download.';
}

/** A fração da barra do download (0 a 1); sem o total, null (a barra fica sem medida). */
export function fracaoDoBaixar(p: ProgressoBaixarBlender | null): number | null {
  if (!p || typeof p.bytes !== 'number' || typeof p.total !== 'number' || !(p.total > 0) || !Number.isFinite(p.bytes)) return null;
  return Math.min(1, Math.max(0, p.bytes / p.total));
}

/* ------------------------------------------------------------------ */
/* Plano                                                               */
/* ------------------------------------------------------------------ */

/** O que a tela mostra do plano: o processador e a placa que vai rodar (ou por que ela fica de fora). */
export interface PlanoNaTela {
  /** O que vai pro `blenderRodar` (o nome da placa é o `nomeLauncher` da lista). */
  plano: PlanoBlender;
  /** O processador (o nome do perfil). */
  cpu: string;
  /** A placa de vídeo que vai rodar (o nome da lista do launcher) e o backend; null = só o processador. */
  gpu: { nome: string; backend: TipoDispositivoGpu } | null;
  /** Por que a placa fica de fora (sem suporte, não achada, driver antigo, ambígua); null quando ela entra. */
  semGpu: string | null;
}

/** Os nomes da tela cheia: o processador e a placa (com o backend). */
export type RotulosBlender = Pick<PlanoNaTela, 'cpu' | 'gpu'>;

function soProcessador(cpu: string, motivo: string): PlanoNaTela {
  return { plano: { cpu: true, gpu: null }, cpu, gpu: null, semGpu: motivo };
}

/**
 * O plano pela lista do launcher (`blenderDispositivos`) e o suporte da placa do perfil
 * (`suporteGpuBlender`): placa sem suporte, não achada, com driver antigo ou ambígua → só o processador,
 * com o texto. A lista não veio (launcher, internet) → o erro.
 */
export function planoDaTela(d: DispositivosBlender, suporte: SuporteGpu, cpu: string): PlanoNaTela | { erro: string } {
  if (!d.ok) return { erro: d.erro };
  if (!suporte.suportada) return soProcessador(cpu, suporte.motivo);
  if (!d.escolha.ok) return soProcessador(cpu, d.escolha.texto);
  const { tipo, nome, nomeLauncher } = d.escolha.dispositivo;
  if (tipo !== 'OPTIX' && tipo !== 'HIP' && tipo !== 'ONEAPI') return soProcessador(cpu, TEXTO_NAO_LISTADA);
  return { plano: { cpu: true, gpu: { tipo, nome: nomeLauncher } }, cpu, gpu: { nome, backend: tipo }, semGpu: null };
}

/** Antes de baixar (sem a lista do launcher): o plano pelo perfil, pra mostrar o que vai rodar. */
export function previaDoPlano(suporte: SuporteGpu, cpu: string, gpu: string): Omit<PlanoNaTela, 'plano'> {
  return suporte.suportada
    ? { cpu, gpu: { nome: gpu, backend: suporte.tipo }, semGpu: null }
    : { cpu, gpu: null, semGpu: suporte.motivo };
}

/** Uma linha do plano: "Processador" · "Ryzen 7 5700X · monster, junkshop e classroom". */
export interface LinhaPlano {
  titulo: string;
  detalhe: string;
  /** A placa que fica de fora (o detalhe é o motivo). */
  fora: boolean;
}

export function linhasDoPlano(p: Omit<PlanoNaTela, 'plano'>): LinhaPlano[] {
  const linhas: LinhaPlano[] = [
    { titulo: NOME_ALVO.cpu, detalhe: `${p.cpu} · ${emLista(CENAS_BLENDER)}`, fora: false },
  ];
  if (p.gpu) {
    linhas.push({
      titulo: `${NOME_ALVO.gpu} (${NOME_BACKEND[p.gpu.backend]})`,
      detalhe: `${p.gpu.nome} · as mesmas ${CENAS_BLENDER.length} cenas`,
      fora: false,
    });
  } else if (p.semGpu) {
    linhas.push({ titulo: NOME_ALVO.gpu, detalhe: p.semGpu, fora: true });
  }
  return linhas;
}

/**
 * Tempo típico de uma cena (o aquecimento e os 30 s de render), enquanto nenhuma terminou. v0.12.1: na
 * conferência do launcher cada cena levou de 39 a 59 s (o limite é de tempo, então vale pra qualquer PC).
 */
export const MS_POR_CENA = 50_000;

/** v0.12.1: os minutos de Blender de uma bateria: 5 com a placa de vídeo (6 cenas), 3 só com o processador. */
export function minutosDoBlender(comGpu: boolean): number {
  const cenas = CENAS_BLENDER.length * (comGpu ? 2 : 1);
  return Math.round((cenas * MS_POR_CENA) / 60_000);
}

/** "Uns 5 min, com o PC em 100%. Deixe o HWiNFO gravando." (só o processador: uns 3 min). */
export function textoTempoDoPlano(comGpu: boolean): string {
  return `Uns ${minutosDoBlender(comGpu)} min, com o PC em 100%. Deixe o HWiNFO gravando.`;
}

/** O botão: "Rodar o Blender", ou "Rodar só o processador" quando a placa fica de fora. */
export function rotuloRodar(p: Pick<PlanoNaTela, 'semGpu'>): string {
  return p.semGpu ? 'Rodar só o processador' : 'Rodar o Blender';
}

/** A nota das placas AMD no Blender 4.5 (sem HIP RT). */
export const AVISO_AMD_BLENDER =
  'No Blender 4.5 as placas AMD rodam sem HIP RT e ficam bem atrás das NVIDIA: a ordem das placas pode mudar nos jogos.';

/* ------------------------------------------------------------------ */
/* Andamento (tela cheia)                                              */
/* ------------------------------------------------------------------ */

export type EstadoDaCena = 'fila' | 'rodando' | 'feita' | 'falhou';

/**
 * v0.12.1: a fase da cena que está rodando, pela `fase` dos avisos 'comecou' (o stderr do launcher:
 * "Warming up <cena>" → aquecendo, o Blender abre e renderiza 1 amostra; "Benchmarking <cena>" →
 * renderizando, o render medido, com limite de 30 s). Os avisos sem a fase continuam valendo.
 */
export type FaseDaCena = NonNullable<ProgressoBlender['fase']>;

/** v0.12.1: o limite de render de cada cena (o `stats.time_limit` do launcher). */
export const MS_RENDER = 30_000;

/** Uma cena do plano na tela cheia. */
export interface CenaNaFila {
  alvo: AlvoBlender;
  cena: CenaBlender;
  estado: EstadoDaCena;
  /** Quando começou e terminou (ms, o relógio da tela). */
  inicio?: number;
  fim?: number;
  /** v0.12.1: quando chegaram os avisos de fase, "Warming up" e "Benchmarking" (ms, o relógio da tela). */
  aquecendo?: number;
  renderizando?: number;
  /** As amostras por minuto, quando o aviso de fim da cena trouxe a medida. */
  amostras?: number;
}

/** As cenas de um plano, na ordem do launcher: as 3 no processador e, com a placa, as 3 nela. */
export function filaDoPlano(plano: PlanoBlender): CenaNaFila[] {
  const alvos = ALVOS.filter((alvo) => (alvo === 'cpu' ? plano.cpu : plano.gpu !== null));
  return alvos.flatMap((alvo) => CENAS_BLENDER.map((cena) => ({ alvo, cena, estado: 'fila' as const })));
}

/**
 * As amostras por minuto que vieram junto do aviso de fim da cena (`medida`, a `CenaMedida` lida no
 * processo principal e conferida na plataforma): a tela cheia mostra cada cena e o processador pronto
 * (amostras por minuto e nota) antes do fim. Medida de outra cena não vale.
 */
function amostrasDoProgresso(p: ProgressoBlender): number | undefined {
  const m = p.medida;
  if (!m || m.cena !== p.cena) return undefined;
  const n = m.amostrasPorMinuto;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * v0.12.1: o 'comecou' de uma cena. A mesma cena recebe até 3: o do início e os das fases ("Warming up"
 * e "Benchmarking", com a `fase`). O início fica o do primeiro (o tempo da cena conta do launcher
 * aberto), cada fase guarda a hora do primeiro aviso dela, e fase de uma cena que já acabou não muda
 * nada. Sem a fase, numa cena que não está rodando: começa do zero, como antes.
 */
function comecou(c: CenaNaFila, fase: FaseDaCena | undefined, agora: number): CenaNaFila {
  if (fase !== undefined && acabou(c)) return c;
  const rodando: CenaNaFila =
    c.estado === 'rodando' && c.inicio !== undefined ? c : { alvo: c.alvo, cena: c.cena, estado: 'rodando', inicio: agora };
  if (fase === 'aquecendo' && rodando.aquecendo === undefined) return { ...rodando, aquecendo: agora };
  if (fase === 'renderizando' && rodando.renderizando === undefined) return { ...rodando, renderizando: agora };
  return rodando;
}

/**
 * Um aviso de progresso do `blenderRodar` na fila: a cena começou (v0.12.1: ou mudou de fase), terminou
 * ou falhou (`agora` em ms).
 */
export function aplicarProgresso(fila: readonly CenaNaFila[], p: ProgressoBlender, agora: number): CenaNaFila[] {
  return fila.map((c) => {
    if (c.alvo !== p.alvo || c.cena !== p.cena) return c;
    switch (p.estado) {
      case 'comecou':
        return comecou(c, p.fase, agora);
      case 'terminou': {
        const amostras = amostrasDoProgresso(p);
        return { ...c, estado: 'feita', inicio: c.inicio ?? agora, fim: agora, ...(amostras === undefined ? {} : { amostras }) };
      }
      case 'falhou':
        return { ...c, estado: 'falhou', inicio: c.inicio ?? agora, fim: agora };
    }
  });
}

function acabou(c: CenaNaFila): boolean {
  return c.estado === 'feita' || c.estado === 'falhou';
}

/** v0.12.1: a fase da cena que está rodando; null = a cena não está rodando, ou os avisos não trouxeram a fase. */
export function faseDaCena(c: CenaNaFila): FaseDaCena | null {
  if (c.estado !== 'rodando') return null;
  if (c.renderizando !== undefined) return 'renderizando';
  return c.aquecendo !== undefined ? 'aquecendo' : null;
}

/** A cena da vez: a que está rodando; antes do primeiro aviso, a primeira da fila; tudo acabado: null. */
export function cenaDaVez(fila: readonly CenaNaFila[]): { indice: number; cena: CenaNaFila } | null {
  let indice = fila.findIndex((c) => c.estado === 'rodando');
  if (indice < 0) indice = fila.findIndex((c) => c.estado === 'fila');
  const cena = fila[indice];
  return cena ? { indice, cena } : null;
}

/** Quanto uma cena do alvo deve levar: a média das que já acabaram nele; senão a de todas; senão o padrão. */
export function duracaoPrevista(fila: readonly CenaNaFila[], alvo: AlvoBlender): number {
  const media = (cenas: readonly CenaNaFila[]) => {
    const tempos = cenas.flatMap((c) => (acabou(c) && c.inicio !== undefined && c.fim !== undefined ? [c.fim - c.inicio] : []));
    return tempos.length > 0 ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null;
  };
  return media(fila.filter((c) => c.alvo === alvo)) ?? media(fila) ?? MS_POR_CENA;
}

/** A cena da vez nunca "acabou o tempo" antes de acabar de verdade: sobra pelo menos isto. */
const SOBRA_MINIMA_MS = 5_000;

/** O que falta, em ms: o resto da cena que está rodando e as cenas da fila. */
export function restanteMs(fila: readonly CenaNaFila[], agora: number): number {
  let total = 0;
  for (const c of fila) {
    if (c.estado === 'fila') total += duracaoPrevista(fila, c.alvo);
    else if (c.estado === 'rodando') {
      const decorrido = agora - (c.inicio ?? agora);
      total += Math.max(SOBRA_MINIMA_MS, duracaoPrevista(fila, c.alvo) - decorrido);
    }
  }
  return total;
}

/** "faltam uns 3 min", "falta cerca de 1 min", "falta menos de 1 min"; nada faltando: "terminando". */
export function textoFaltam(ms: number): string {
  if (ms <= 0) return 'terminando';
  if (ms < 60_000) return 'falta menos de 1 min';
  const min = Math.round(ms / 60_000);
  return min <= 1 ? 'falta cerca de 1 min' : `faltam uns ${min} min`;
}

/** "Cena 4 de 6 · faltam uns 3 min". */
export function linhaDoAndamento(fila: readonly CenaNaFila[], agora: number): string {
  const vez = cenaDaVez(fila);
  const numero = vez ? vez.indice + 1 : fila.length;
  return `Cena ${numero} de ${fila.length} · ${textoFaltam(restanteMs(fila, agora))}`;
}

/** A fração de uma cena: acabada 1; na fila 0; rodando, o tempo decorrido sobre o previsto (até 95%). */
export function fracaoDaCena(c: CenaNaFila, fila: readonly CenaNaFila[], agora: number): number {
  if (acabou(c)) return 1;
  if (c.estado === 'fila' || c.inicio === undefined) return 0;
  return Math.min(0.95, Math.max(0, (agora - c.inicio) / duracaoPrevista(fila, c.alvo)));
}

/**
 * v0.12.1: a barra da cena no rastreador. Aquecendo: null (sem medida: um trecho correndo, parado com
 * movimento reduzido). Renderizando: o tempo de render sobre os 30 s, cheia nos 30 s (o launcher ainda
 * acaba a amostra da vez). Sem os avisos de fase: a fração de antes (`fracaoDaCena`).
 */
export function barraDaCena(c: CenaNaFila, fila: readonly CenaNaFila[], agora: number): number | null {
  if (c.estado === 'rodando' && c.renderizando !== undefined) {
    return Math.min(1, Math.max(0, (agora - c.renderizando) / MS_RENDER));
  }
  if (c.estado === 'rodando' && c.aquecendo !== undefined) return null;
  return fracaoDaCena(c, fila, agora);
}

/**
 * A fração da bateria inteira (a barra grande): as acabadas mais o que já foi da cena da vez (pelo tempo,
 * com ou sem os avisos de fase: a barra grande nunca volta pra trás).
 */
export function fracaoDoAndamento(fila: readonly CenaNaFila[], agora: number): number {
  if (fila.length === 0) return 0;
  return fila.reduce((soma, c) => soma + fracaoDaCena(c, fila, agora), 0) / fila.length;
}

/** "0:42", "1:05", "12:03". */
export function relogio(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * A hora do último aviso da fila (o início, v0.12.1: uma fase, ou o fim de alguma cena; sem nenhum,
 * `desde`): um aviso pode chegar entre dois tiques do relógio da tela, e o relógio nunca fica atrás dele.
 */
export function ultimoAviso(fila: readonly CenaNaFila[], desde: number): number {
  return fila.reduce((m, c) => Math.max(m, c.inicio ?? m, c.aquecendo ?? m, c.renderizando ?? m, c.fim ?? m), desde);
}

/**
 * A linha embaixo do nome da cena: o tempo da cena que está rodando, ou o que está acontecendo. v0.12.1:
 * com os avisos de fase, "Aquecendo · há 0:05" (desde o "Warming up") e "Renderizando: 0:12 de 0:30"
 * (desde o "Benchmarking"; passou dos 30 s, fica em "0:30 de 0:30 · terminando" enquanto o launcher
 * acaba a amostra da vez). Sem eles, como antes.
 */
export function textoDaCena(c: CenaNaFila | null, agora: number): string {
  if (!c) return 'Lendo os resultados…';
  if (c.estado !== 'rodando' || c.inicio === undefined) return 'Abrindo o Blender…';
  if (c.renderizando !== undefined) {
    const decorrido = agora - c.renderizando;
    const limite = relogio(MS_RENDER);
    if (decorrido >= MS_RENDER) return `Renderizando: ${limite} de ${limite} · terminando`;
    return `Renderizando: ${relogio(decorrido)} de ${limite}`;
  }
  if (c.aquecendo !== undefined) return `Aquecendo · há ${relogio(agora - c.aquecendo)}`;
  return `Rodando há ${relogio(agora - c.inicio)} · um aquecimento e até 30 s de render`;
}

/** "Placa de vídeo · Radeon RX 9060 XT (HIP)" (o dispositivo da cena da vez). */
export function dispositivoDaCena(alvo: AlvoBlender, r: RotulosBlender): string {
  if (alvo === 'cpu') return `${NOME_ALVO.cpu} · ${r.cpu}`;
  return r.gpu ? `${NOME_ALVO.gpu} · ${r.gpu.nome} (${NOME_BACKEND[r.gpu.backend]})` : NOME_ALVO.gpu;
}

/**
 * O texto da região viva da tela cheia (muda só quando a cena muda, pra o leitor de tela não falar a
 * cada segundo): "Cena 4 de 6: monster na placa de vídeo." v0.12.1: a troca de fase também fala, uma
 * vez cada ("…placa de vídeo, aquecendo." e "…placa de vídeo, renderizando.").
 */
export function anuncioDoAndamento(fila: readonly CenaNaFila[]): string {
  const vez = cenaDaVez(fila);
  if (!vez) return 'As cenas acabaram. Lendo os resultados.';
  const fase = faseDaCena(vez.cena);
  return `Cena ${vez.indice + 1} de ${fila.length}: ${vez.cena.cena} ${NO_ALVO[vez.cena.alvo]}${fase ? `, ${fase}` : ''}.`;
}

/** Uma cena no rastreador do topo: o nome, o que mostrar ao lado ("84,6", "rodando"…) e a fração da barra. */
export interface CenaNoRastreador {
  cena: CenaBlender;
  estado: EstadoDaCena;
  valor: string;
  /** v0.12.1: null = a barra sem medida (a cena aquecendo; `barraDaCena`). */
  fracao: number | null;
}

export interface GrupoNoRastreador {
  alvo: AlvoBlender;
  titulo: string;
  peca: string;
  cenas: CenaNoRastreador[];
}

const VALOR_DA_CENA: Readonly<Record<EstadoDaCena, string>> = { fila: '', rodando: 'rodando', feita: 'pronta', falhou: 'falhou' };

/** O rastreador das cenas (Processador e Placa de vídeo, 3 cenas em cada). */
export function rastreador(fila: readonly CenaNaFila[], r: RotulosBlender, agora: number): GrupoNoRastreador[] {
  return ALVOS.flatMap((alvo) => {
    const cenas = fila.filter((c) => c.alvo === alvo);
    if (cenas.length === 0) return [];
    const peca = alvo === 'cpu' ? r.cpu : (r.gpu?.nome ?? '');
    return [
      {
        alvo,
        titulo: NOME_ALVO[alvo],
        peca,
        cenas: cenas.map((c) => ({
          cena: c.cena,
          estado: c.estado,
          valor: c.estado === 'feita' && c.amostras !== undefined ? fmtAte1.format(c.amostras) : VALOR_DA_CENA[c.estado],
          fracao: barraDaCena(c, fila, agora),
        })),
      },
    ];
  });
}

/** Um cartão de baixo da tela cheia. */
export interface CartaoTela {
  rotulo: string;
  valor: string;
  detalhe: string;
}

/** O processador do perfil, pros cartões (o id e o nome da base, quando ele está nela). */
export interface CpuDaTela {
  modelo: string;
  id?: string;
  nomeBase?: string;
}

/** A soma das 3 cenas do processador, quando as 3 acabaram com a medida; senão null. */
function somaDoProcessador(fila: readonly CenaNaFila[]): number | null {
  const doCpu = fila.filter((c) => c.alvo === 'cpu');
  if (doCpu.length !== CENAS_BLENDER.length) return null;
  let soma = 0;
  for (const c of doCpu) {
    if (c.estado !== 'feita' || c.amostras === undefined) return null;
    soma += c.amostras;
  }
  return arredondar(soma, 2);
}

/**
 * O cartão do processador: rodando ("cena 2 de 3"), pronto com a soma e a nota (quando os avisos
 * trouxeram as amostras; senão elas aparecem no fim) ou sem pontuação (alguma cena falhou).
 */
export function cartaoProcessador(fila: readonly CenaNaFila[], base: BaseBlender, cpu: CpuDaTela): CartaoTela {
  const doCpu = fila.filter((c) => c.alvo === 'cpu');
  const vez = doCpu.findIndex((c) => !acabou(c));
  if (vez >= 0) return { rotulo: NOME_ALVO.cpu, valor: 'rodando', detalhe: `cena ${vez + 1} de ${doCpu.length}` };
  const falhas = doCpu.filter((c) => c.estado === 'falhou').map((c) => c.cena);
  if (falhas.length > 0) {
    return {
      rotulo: NOME_ALVO.cpu,
      valor: 'sem pontuação',
      detalhe: falhas.length === 1 ? `a cena ${falhas[0]} não terminou` : `as cenas ${emLista(falhas)} não terminaram`,
    };
  }
  const soma = somaDoProcessador(fila);
  if (soma === null) {
    return { rotulo: `${NOME_ALVO.cpu} (pronto)`, valor: 'pronto', detalhe: 'as amostras por minuto aparecem no fim' };
  }
  const nota = notaCpuBlender(
    { pontos: soma, ref: referenciaCpu(base, cpu.id), modelo: cpu.modelo, ...(cpu.nomeBase ? { nomeBase: cpu.nomeBase } : {}) },
    base,
  ).nota;
  return { rotulo: `${NOME_ALVO.cpu} (pronto)`, valor: fmtAte1.format(soma), detalhe: `amostras por minuto · nota ${fmtInteiro.format(nota)}` };
}

/** A média pública do processador no Open Data e, com a soma medida, onde você ficou. */
export function cartaoMedia(fila: readonly CenaNaFila[], base: BaseBlender, cpu: CpuDaTela): CartaoTela {
  const nome = cpu.nomeBase ?? cpu.modelo;
  const rotulo = `Média do ${nome} no Open Data`;
  const ref = referenciaCpu(base, cpu.id);
  if (!ref) return { rotulo, valor: '—', detalhe: `O Open Data não tem resultados do Blender ${VERSAO_BLENDER} deste processador.` };
  const execucoes = `${fmtInteiro.format(ref.amostra)} ${ref.amostra === 1 ? 'execução' : 'execuções'} no ${ref.sistema === 'linux' ? 'Linux' : 'Windows'}`;
  const soma = somaDoProcessador(fila);
  const c = soma === null ? null : compararComMedia(soma, ref.valor);
  let onde = '';
  if (c) {
    const pct = Math.round(Math.abs(c.delta) * 100);
    onde = c.faixa === 'na-media' ? ' · você está na média' : ` · você está ${pct}% ${c.delta > 0 ? 'acima' : 'abaixo'}`;
  }
  return { rotulo, valor: fmtAte1.format(ref.valor), detalhe: `${execucoes}${onde}` };
}

/** O terceiro cartão da tela cheia. */
export const ENQUANTO_RODA = 'O PC fica em 100%. Deixe o HWiNFO gravando e não mexa em outros programas.';

/* ------------------------------------------------------------------ */
/* Fim                                                                 */
/* ------------------------------------------------------------------ */

export const MENSAGEM_CANCELADO = 'Você cancelou o Blender: nada desta vez valeu. Dá pra rodar de novo quando quiser.';
const MENSAGEM_SEM_CENA = 'O Blender terminou sem nenhuma cena. Tente de novo.';

/** O que o fim de uma bateria vira no item. */
export interface FimNaTela {
  /** O novo estado do item; null = nada valeu (cancelado, ou nenhuma cena terminou): o item fica como estava. */
  estado: Extract<EstadoBlender, { estado: 'rodado' }> | null;
  /** Embaixo do item: a falha geral, as cenas que falharam e os avisos do `montarResultado` (com o alvo). */
  mensagens: string[];
  cancelado: boolean;
}

/**
 * O fim do `blenderRodar` → o item. Cancelado: nada vale. Senão, cada alvo vira o `montarResultado`
 * das cenas que deram certo; as que falharam viram mensagem ("monster e junkshop na placa de vídeo: …").
 * Nenhuma cena deu certo: o item fica como estava, com as mensagens. As execuções (as marcas do HWiNFO)
 * ficam só as dos alvos com resultado.
 */
export function estadoDoFim(fim: FimBlender, opcoes: { threadsWindows?: number } = {}): FimNaTela {
  if (fim.cancelado) return { estado: null, mensagens: [MENSAGEM_CANCELADO], cancelado: true };
  const medidas = (alvo: AlvoBlender) => fim.cenas.flatMap((c) => (c.ok && c.alvo === alvo ? [c.medida] : []));
  const resultados = {
    cpu: montarResultado('cpu', medidas('cpu'), opcoes.threadsWindows === undefined ? {} : { threadsWindows: opcoes.threadsWindows }),
    gpu: montarResultado('gpu', medidas('gpu')),
  };
  const mensagens: string[] = [];
  if (fim.erroGeral) mensagens.push(fim.erroGeral);
  for (const alvo of ALVOS) {
    // As cenas que falharam com o mesmo texto numa frase só.
    const porErro = new Map<string, CenaBlender[]>();
    for (const c of fim.cenas) {
      if (c.ok || c.alvo !== alvo) continue;
      porErro.set(c.erro, [...(porErro.get(c.erro) ?? []), c.cena]);
    }
    for (const [erro, cenas] of porErro) mensagens.push(`${emLista(cenas)} ${NO_ALVO[alvo]}: ${erro}`);
  }
  for (const alvo of ALVOS) {
    for (const aviso of resultados[alvo]?.avisos ?? []) mensagens.push(`${NOME_ALVO[alvo]}: ${minuscula(aviso)}`);
  }
  const unicas = [...new Set(mensagens)];
  const { cpu, gpu } = resultados;
  if (!cpu && !gpu) return { estado: null, mensagens: unicas.length > 0 ? unicas : [MENSAGEM_SEM_CENA], cancelado: false };
  const execucoes = fim.execucoes.filter((x) => resultados[x.alvo] !== null);
  return { estado: { estado: 'rodado', cpu, gpu, execucoes }, mensagens: unicas, cancelado: false };
}
