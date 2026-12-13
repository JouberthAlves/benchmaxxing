/**
 * Rodada salva (v0.7.0): `montarRodada` junta o que a pessoa fez na Nova rodada numa `Rodada`, e
 * `ehRodada`/`conferirRodada` conferem uma rodada que chega de fora (o processo principal do
 * Electron confere tudo que vem do renderer). Sem DOM e sem Electron: o main e o renderer usam.
 * v0.12.0: a bateria da rodada (`bateria`, sem o campo = Clássica) e os resultados do Blender
 * (`blender-cpu`/`blender-gpu`, rodados pelo app ou digitados).
 * v0.14.0: as `ressalvas` (avisos da classe A aceitos) e as `dicasIa` guardadas, opcionais.
 */
import { valoresDoResultado } from './blender/resultado';
import { CENAS_BLENDER, type AlvoBlender, type CenaBlender, type ResultadoBlender } from './blender/tipos';
import { lerNumero } from './formato';
import { ehDicasIa, limparDicasIa } from './ia/resposta';
import { arredondar } from './importar/comum';
import { ehResolucao } from './jogos';
import { ehMudancas, limparMudancas, normalizarMudancas } from './mudancas';
import {
  bateriaDe,
  ehListaDensa,
  ehNumero,
  ehObjeto,
  ehSpecsPerfil,
  ehTipoBateria,
  limparSpecsPerfil,
  specsNosLimites,
} from './perfil';
import type {
  Condicoes,
  IdBateria,
  IdBateriaBlender,
  IdBench,
  IdBenchBlender,
  InfoBlender,
  JogoAcompanhado,
  MedicaoJogo,
  Mudancas,
  PontoSerie,
  Resolucao,
  ResultadoBench,
  Rodada,
  SpecsPerfil,
  TesteTrecho,
  TipoBateria,
  TrechoBateria,
} from './tipos';

/**
 * Os 4 testes da bateria Clássica (v0.8.0, sem o Cinebench), na ordem em que rodam. Rodada completa =
 * os 4 feitos.
 */
export const IDS_BENCH: readonly IdBateria[] = ['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark'];

/**
 * v0.12.0: os 4 testes que uma rodada da bateria Blender guarda, na ordem em que rodam (o item Blender
 * da Nova rodada vira dois: o processador e a placa de vídeo). Rodada completa = os 4.
 */
export const IDS_BENCH_BLENDER: readonly IdBateriaBlender[] = ['hwinfo', 'blender-cpu', 'blender-gpu', 'crystaldiskmark'];

/**
 * Todos os ids que uma rodada gravada pode ter: as duas baterias (v0.12.0) e o 'cinebench2024' das
 * rodadas antigas.
 */
export const IDS_BENCH_CONHECIDOS: readonly IdBench[] = [...IDS_BENCH, 'cinebench2024', 'blender-cpu', 'blender-gpu'];

/** v0.12.0: os testes de cada bateria (os que a rodada completa tem), na ordem em que rodam. */
export function idsDaBateria(bateria: TipoBateria): readonly IdBench[] {
  return bateria === 'blender' ? IDS_BENCH_BLENDER : IDS_BENCH;
}

/** v0.12.0: os ids que uma rodada de cada bateria pode guardar (a Clássica, também o Cinebench das antigas). */
const ACEITOS_NA_BATERIA: Readonly<Record<TipoBateria, readonly IdBench[]>> = {
  classica: [...IDS_BENCH, 'cinebench2024'],
  blender: IDS_BENCH_BLENDER,
};

/**
 * v0.12.0: o `bench` que cada alvo do Blender grava (os `BENCH_BLENDER` de `blender/tipos.ts`, com o
 * tipo do `IdBench`; um teste confere que são os mesmos).
 */
export const BENCH_DO_ALVO: Readonly<Record<AlvoBlender, IdBenchBlender>> = { cpu: 'blender-cpu', gpu: 'blender-gpu' };

/** v0.12.0: teto da versão do Blender guardada no resultado ("4.5.0"). */
const MAX_VERSAO_BLENDER = 20;

/** v0.12.0: o backend que cada `bench` do Blender aceita. */
const BACKENDS_DO_BENCH: Readonly<Record<IdBenchBlender, readonly string[]>> = {
  'blender-cpu': ['CPU'],
  'blender-gpu': ['OPTIX', 'HIP', 'ONEAPI'],
};

/**
 * Teto da rodada gravada, em caracteres do JSON. Sem o log do HWiNFO, uma rodada fica em poucos KB;
 * com a série reduzida dele (até ~600 pontos), perto de 80 KB.
 */
export const LIMITE_RODADA_BYTES = 256 * 1024;

/** Teto de pontos da série do HWiNFO guardada na rodada (o leitor reduz pra ~600). */
export const MAX_PONTOS_SERIE_RODADA = 1000;

/** Nome da rodada: o mesmo limite do campo de texto da Nova rodada. */
export const MAX_NOME_RODADA = 60;

/** v0.14.0: quantas ressalvas (avisos da classe A aceitos) uma rodada guarda. */
export const MAX_RESSALVAS = 20;

/** v0.14.0: o id de um aviso (o de uma ressalva ou de um aviso dispensado no perfil). */
export const ID_AVISO_VALIDO = /^[a-z0-9-]{1,60}$/;

/** Teto de cada texto livre que a rodada guarda (driver, BIOS, versão do programa, nome de arquivo). */
const MAX_TEXTO_RODADA = 260;

/**
 * Teto de cada original copiado pra pasta da rodada (o processo principal recusa acima disso). A Nova
 * rodada nem manda um arquivo maior pro salvar.
 */
export const MAX_BYTES_ORIGINAL = 500 * 1024 * 1024;

/** O que foi feito com um teste ou jogo na Nova rodada (só o que a rodada precisa). */
export interface EstadoTeste {
  estado: 'pendente' | 'importado' | 'digitado';
  /** Nome do arquivo solto (o original vai pra pasta da rodada no desktop). */
  arquivo?: string;
  /** Números como digitados ("842", "5,5"); num teste importado, as correções feitas à mão. */
  valores?: Record<string, string>;
  /** v0.8.0: números lidos do arquivo (importado). */
  importados?: Record<string, number>;
  /** v0.8.0, HWiNFO importado: a série reduzida e os trechos do log. */
  serie?: PontoSerie[];
  trechos?: TrechoBateria[];
}

export interface EstadoJogoRodada extends EstadoTeste {
  resolucao: Resolucao;
  preset: string;
  /** v0.11.0, Cyberpunk 2077 importado: o preset e o ray tracing que o summary.json diz. */
  presetDoArquivo?: string;
  rayTracing?: boolean;
}

/**
 * v0.12.0: o início e o fim de um alvo do Blender rodado pelo app, em ISO (as marcas pro log do HWiNFO:
 * `execucoesDoBlender` → `trechosDaBateriaBlender`).
 */
export interface ExecucaoBlender {
  alvo: AlvoBlender;
  inicio: string;
  fim: string;
}

/**
 * v0.12.0: o item Blender da Nova rodada (só na bateria Blender).
 * - `rodado`: o app rodou o launcher. O resultado de cada alvo é o do `montarResultado` (null = o alvo
 *   não rodou ou nenhuma cena terminou); `execucoes` = o início e o fim de cada alvo que rodou.
 * - `digitado`: as amostras por minuto de cada cena, como digitadas ("84,6"), no processador e na placa
 *   de vídeo (no navegador ou com "Dados de exemplo"). A pontuação é a soma das 3, como no `montarResultado`.
 */
export type EstadoBlender =
  | { estado: 'pendente' }
  | { estado: 'rodado'; cpu: ResultadoBlender | null; gpu: ResultadoBlender | null; execucoes: ExecucaoBlender[] }
  | { estado: 'digitado'; valores: Partial<Record<AlvoBlender, Partial<Record<CenaBlender, string>>>> };

export interface EntradaRodada {
  /** `crypto.randomUUID()` (vem de fora pra função continuar pura). */
  id: string;
  agora: Date;
  /** Nome digitado; vazio vira "Rodada N" (ver `nomePadraoRodada`). */
  nome: string;
  /** Quantas rodadas já estão salvas (N = isso + 1). */
  quantasSalvas: number;
  /**
   * v0.13.0: os nomes das rodadas salvas, pro "Rodada N" do nome vazio não repetir um que já existe
   * depois de excluir uma rodada (ver `nomePadraoRodada`).
   */
  nomesSalvos?: readonly string[];
  /**
   * O estado de cada teste de arquivo ou digitado. v0.12.0: na bateria Blender só o HWiNFO e o
   * CrystalDiskMark contam daqui (o Blender vem de `blender`); na Clássica, `blender` não conta.
   */
  bateria: Partial<Record<IdBench, EstadoTeste>>;
  /** "Versão do programa" de cada teste (opcional). */
  versoes?: Partial<Record<IdBench, string>>;
  jogos: readonly { jogo: JogoAcompanhado; estado: EstadoJogoRodada }[];
  condicoes: Condicoes;
  /**
   * v0.8.0 (Parte 3): o "O que você mudou?" do passo 1 (ver `mudancasDoRascunho`). A primeira rodada
   * (nenhuma salva) é sempre a "linha de base", seja o que for que venha aqui.
   */
  mudancas: Mudancas;
  /**
   * v0.9.0: as peças do perfil na hora de salvar (a rodada guarda uma cópia; a nota é recalculada
   * com elas). Sem isto, a rodada sai sem `pecas` (como as de antes da 0.9.0).
   */
  pecas?: SpecsPerfil;
  /**
   * v0.12.0: a bateria do perfil (`bateriaDe(perfil)`). A rodada grava o campo `bateria` quando ele vem;
   * sem ele, a rodada sai como as de antes (Clássica, sem o campo).
   */
  tipoBateria?: TipoBateria;
  /** v0.12.0, só na bateria Blender: o item Blender (rodado pelo app ou digitado). */
  blender?: EstadoBlender;
}

function dois(n: number): string {
  return String(n).padStart(2, '0');
}

/** Data ISO na hora local, com o fuso: "2026-11-22T21:30:05-03:00" (a pasta da rodada usa a hora local). */
export function isoLocal(d: Date): string {
  const fuso = -d.getTimezoneOffset();
  const sinal = fuso >= 0 ? '+' : '-';
  const abs = Math.abs(fuso);
  return (
    `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}` +
    `T${dois(d.getHours())}:${dois(d.getMinutes())}:${dois(d.getSeconds())}` +
    `${sinal}${dois(Math.floor(abs / 60))}:${dois(abs % 60)}`
  );
}

/** Valores digitados → números (o que não for número fica de fora). */
function numeros(valores: Record<string, string> | undefined): Record<string, number> {
  const saida: Record<string, number> = {};
  for (const [chave, texto] of Object.entries(valores ?? {})) {
    const n = lerNumero(texto);
    if (n !== null) saida[chave] = n;
  }
  return saida;
}

function feito(e: EstadoTeste | undefined): e is EstadoTeste {
  return e !== undefined && e.estado !== 'pendente';
}

/** Números de um teste ou jogo: os lidos do arquivo, com as correções digitadas por cima. */
export function valoresDoEstado(e: EstadoTeste): Record<string, number> {
  return e.estado === 'importado' ? { ...(e.importados ?? {}), ...numeros(e.valores) } : numeros(e.valores);
}

/** As 4 medições de um jogo (FPS médio, 1% low, 0,1% low e mínimo). */
const METRICAS_JOGO = ['fpsMedio', 'low1', 'low01', 'minimo'] as const;

/** O jogo tem as 4 medições (o que entra na rodada)? Importado só com o summary.json não tem. */
export function medicaoCompleta(e: EstadoTeste): boolean {
  if (e.estado === 'pendente') return false;
  const v = valoresDoEstado(e);
  return METRICAS_JOGO.every((m) => v[m] !== undefined);
}

/** Nome do arquivo cortado no teto dos textos da rodada ("a + b" com dois nomes longos passa dele). */
function arquivoDe(e: EstadoTeste): { arquivo?: string } {
  return e.arquivo ? { arquivo: e.arquivo.slice(0, MAX_TEXTO_RODADA) } : {};
}

/** Teto do preset de um jogo (o escolhido e o que o arquivo diz). */
const MAX_PRESET = 60;

/**
 * v0.11.0: o preset e o ray tracing que o arquivo diz, só num jogo importado (o digitado não tem
 * arquivo lido). O preset é cortado no teto: um nome comprido no arquivo não pode recusar a rodada.
 */
function doArquivo(e: EstadoJogoRodada): Pick<MedicaoJogo, 'presetDoArquivo' | 'rayTracing'> {
  if (e.estado !== 'importado') return {};
  return {
    ...(e.presetDoArquivo === undefined ? {} : { presetDoArquivo: e.presetDoArquivo.slice(0, MAX_PRESET) }),
    ...(e.rayTracing === undefined ? {} : { rayTracing: e.rayTracing }),
  };
}

/**
 * v0.11.0: o preset do arquivo é o Alto ("High" no summary.json do Cyberpunk 2077; "Alto" com o jogo
 * em português), sem diferença de maiúscula.
 */
export function ehPresetAltoDoArquivo(preset: string | undefined): boolean {
  const p = preset?.trim().toLowerCase();
  return p === 'high' || p === 'alto';
}

/**
 * v0.11.0: a medição do Cyberpunk 2077 serve de base pra segunda estimativa dos outros jogos? Só a
 * importada cujo summary.json disse preset Alto (High) sem ray tracing. Digitada, só com o frames.csv
 * ou de antes da 0.11.0 (sem os campos): não serve. A resolução e a placa quem confere é a conta.
 */
export function cyberpunkServeDeBase(m: MedicaoJogo): boolean {
  return m.origem === 'importado' && m.rayTracing === false && ehPresetAltoDoArquivo(m.presetDoArquivo);
}

/* ------------------------------------------------------------------ */
/* Blender (v0.12.0)                                                   */
/* ------------------------------------------------------------------ */

const positivo = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** As amostras por minuto de cada cena (só as positivas) e, com as 3, `pontos` = a soma (2 casas). */
function valoresDasCenas(porCena: Partial<Record<CenaBlender, number>>): Record<string, number> {
  const valores: Record<string, number> = {};
  for (const cena of CENAS_BLENDER) {
    const n = porCena[cena];
    if (positivo(n)) valores[cena] = n;
  }
  if (CENAS_BLENDER.every((cena) => valores[cena] !== undefined)) {
    valores.pontos = arredondar(
      CENAS_BLENDER.reduce((soma, cena) => soma + (valores[cena] as number), 0),
      2,
    );
  }
  return valores;
}

/**
 * O dispositivo, o backend e a versão de um resultado rodado pelo app; null quando o backend não é o do
 * alvo (CPU no processador; OptiX, HIP ou oneAPI na placa) ou falta o dispositivo ou a versão.
 */
function infoDoResultado(r: ResultadoBlender, bench: IdBenchBlender): InfoBlender | null {
  const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const backend = r.tipoDispositivo;
  const dispositivo = texto(r.dispositivo, MAX_TEXTO_RODADA);
  const versao = texto(r.versaoBlender, MAX_VERSAO_BLENDER);
  if (!BACKENDS_DO_BENCH[bench].includes(backend) || dispositivo === '' || versao === '') return null;
  return { dispositivo, backend: backend as InfoBlender['backend'], versao };
}

/**
 * O resultado de um alvo do item Blender. Rodado: os valores do `valoresDoResultado` (só as cenas
 * conhecidas e os números positivos), origem `importado` e o dispositivo, o backend e a versão.
 * Digitado: as amostras por minuto digitadas e a soma, origem `digitado`. Sem nenhuma cena: nada.
 */
function resultadoDoBlender(estado: EstadoBlender | undefined, alvo: AlvoBlender): ResultadoBench | null {
  if (!estado || estado.estado === 'pendente') return null;
  const bench = BENCH_DO_ALVO[alvo];
  if (estado.estado === 'digitado') {
    const digitados = estado.valores[alvo] ?? {};
    const porCena: Partial<Record<CenaBlender, number>> = {};
    for (const cena of CENAS_BLENDER) {
      const texto = digitados[cena];
      const n = typeof texto === 'string' ? lerNumero(texto.trim()) : null;
      if (n !== null) porCena[cena] = n;
    }
    const valores = valoresDasCenas(porCena);
    return Object.keys(valores).length > 0 ? { bench, origem: 'digitado', valores } : null;
  }
  const r = estado[alvo];
  if (!r || !Array.isArray(r.cenas)) return null;
  const lidos = valoresDoResultado(r);
  const valores = valoresDasCenas(Object.fromEntries(CENAS_BLENDER.map((cena) => [cena, lidos[cena]])));
  if (Object.keys(valores).length === 0) return null;
  // Com as 3 cenas, a pontuação é a do resultado (`montarResultado`): sem ela (as cenas não rodaram
  // todas no mesmo dispositivo), a rodada fica sem `pontos`.
  if (valores.pontos !== undefined) {
    if (positivo(lidos.pontos)) valores.pontos = lidos.pontos;
    else delete valores.pontos;
  }
  const info = infoDoResultado(r, bench);
  return { bench, origem: 'importado', valores, ...(info ? { blender: info } : {}) };
}

/**
 * v0.12.0: as execuções do Blender rodado pelo app como `Date`, pro `trechosDaBateriaBlender` (hora que
 * não dá pra ler fica de fora). Item pendente ou digitado: nenhuma.
 */
export function execucoesDoBlender(e: EstadoBlender | undefined): { alvo: AlvoBlender; inicio: Date; fim: Date }[] {
  if (e?.estado !== 'rodado' || !Array.isArray(e.execucoes)) return [];
  return e.execucoes.flatMap((x) => {
    if (x.alvo !== 'cpu' && x.alvo !== 'gpu') return [];
    const inicio = new Date(x.inicio);
    const fim = new Date(x.fim);
    return Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) ? [] : [{ alvo: x.alvo, inicio, fim }];
  });
}

/**
 * Monta a `Rodada` a partir da Nova rodada. Teste digitado leva os números digitados (e o nome do
 * arquivo, se também foi solto um); importado (v0.8.0) leva os números lidos do arquivo, com as
 * correções feitas à mão por cima, e, no HWiNFO, a série e os trechos do log. Jogo entra só com as 4
 * medições (FPS médio, 1% low, 0,1% low e mínimo): um jogo com só parte delas não tem medição (o
 * arquivo vai pra pasta da rodada do mesmo jeito). Jogo importado (v0.11.0) leva também o preset e o
 * ray tracing que o arquivo diz, quando diz.
 * v0.12.0: grava a `bateria` quando ela vem (`tipoBateria`). Na Blender, os testes são o HWiNFO, o
 * Blender (CPU e GPU, do item `blender`) e o CrystalDiskMark; o CPU-Z e o FurMark 2 não entram.
 */
export function montarRodada(e: EntradaRodada): Rodada {
  const tipoBateria = e.tipoBateria ?? 'classica';
  const resultados: ResultadoBench[] = [];
  const versoesProgramas: Partial<Record<IdBench, string>> = {};
  for (const bench of idsDaBateria(tipoBateria)) {
    if (bench === 'blender-cpu' || bench === 'blender-gpu') {
      const r = resultadoDoBlender(e.blender, bench === 'blender-cpu' ? 'cpu' : 'gpu');
      if (r) resultados.push(r);
      continue;
    }
    const estado = e.bateria[bench];
    if (!feito(estado)) continue;
    const arquivo = arquivoDe(estado);
    resultados.push(
      estado.estado === 'digitado'
        ? { bench, origem: 'digitado', valores: valoresDoEstado(estado), ...arquivo }
        : {
            bench,
            origem: 'importado',
            valores: valoresDoEstado(estado),
            ...arquivo,
            ...(estado.serie ? { serie: estado.serie } : {}),
            ...(estado.trechos ? { trechos: estado.trechos } : {}),
          },
    );
    const versao = e.versoes?.[bench]?.trim();
    if (versao) versoesProgramas[bench] = versao.slice(0, MAX_TEXTO_RODADA);
  }

  const jogos: MedicaoJogo[] = [];
  for (const { jogo, estado } of e.jogos) {
    if (estado.estado === 'pendente') continue;
    const v = valoresDoEstado(estado);
    const { fpsMedio, low1, low01, minimo } = v;
    if (fpsMedio === undefined || low1 === undefined || low01 === undefined || minimo === undefined) continue;
    jogos.push({
      jogoId: jogo.id,
      nome: jogo.nome,
      origem: estado.estado,
      resolucao: estado.resolucao,
      preset: estado.preset,
      fpsMedio,
      low1,
      low01,
      minimo,
      ...arquivoDe(estado),
      ...doArquivo(estado),
    });
  }

  const nome = e.nome.trim().slice(0, MAX_NOME_RODADA) || nomePadraoRodada(e.quantasSalvas, e.nomesSalvos);
  const condicoes: Condicoes = { ...e.condicoes };
  if (Object.keys(versoesProgramas).length > 0) condicoes.versoesProgramas = versoesProgramas;
  else delete condicoes.versoesProgramas;

  return {
    id: e.id,
    data: isoLocal(e.agora),
    nome,
    condicoes,
    resultados,
    completa: completaPelosTestes(resultados, tipoBateria),
    jogos,
    mudancas: e.quantasSalvas === 0 ? { tipo: 'linhaDeBase' } : normalizarMudancas(e.mudancas),
    ...(e.pecas ? { pecas: limparSpecsPerfil(e.pecas) } : {}),
    ...(e.tipoBateria ? { bateria: e.tipoBateria } : {}),
  };
}

/**
 * v0.13.0: o nome da rodada salva sem nome: "Rodada N" que ainda não existe. N = 1 + o maior entre
 * quantas estão salvas e o maior "Rodada K" (também "Rodada K · …") já salvo. Sem exclusão, a conta é a
 * mesma de antes (quantas + 1); depois de excluir a "Rodada 1", a nova não repete a "Rodada 2".
 */
export function nomePadraoRodada(quantasSalvas: number, nomesSalvos: readonly string[] = []): string {
  let n = quantasSalvas;
  for (const nome of nomesSalvos) {
    const k = /^rodada (\d{1,6})(?!\d)/i.exec(nome.trim())?.[1];
    if (k) n = Math.max(n, Number(k));
  }
  return `Rodada ${n + 1}`;
}

/* ------------------------------------------------------------------ */
/* Conferência                                                         */
/* ------------------------------------------------------------------ */

/** Id que vira parte do nome da pasta: só letras, dígitos e hífen (o randomUUID). */
const ID_VALIDO = /^[A-Za-z0-9-]{8,64}$/;
/** AAAA-MM-DD, com hora e fuso opcionais. */
const DATA_VALIDA = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

function ehTexto(v: unknown, max = MAX_TEXTO_RODADA): v is string {
  return typeof v === 'string' && v.length <= max;
}

function ehIdBench(v: unknown): v is IdBench {
  return IDS_BENCH_CONHECIDOS.includes(v as IdBench);
}

function ehOrigem(v: unknown): v is 'importado' | 'digitado' {
  return v === 'importado' || v === 'digitado';
}

function ehNumeroOpcional(v: unknown): boolean {
  return v === undefined || ehNumero(v);
}

function ehTextoOpcional(v: unknown): boolean {
  return v === undefined || ehTexto(v);
}

function ehCondicoes(v: unknown): v is Condicoes {
  if (!ehObjeto(v)) return false;
  if (
    typeof v.gabineteFechado !== 'boolean' ||
    typeof v.programasFechados !== 'boolean' ||
    !ehTexto(v.planoEnergia) ||
    !ehTexto(v.versaoDriverGpu) ||
    !ehTexto(v.perfilBios) ||
    !ehNumeroOpcional(v.ambienteC) ||
    !ehTextoOpcional(v.windows)
  ) {
    return false;
  }
  if (v.versoesProgramas === undefined) return true;
  const versoes = v.versoesProgramas;
  return ehObjeto(versoes) && Object.entries(versoes).every(([k, t]) => ehIdBench(k) && ehTexto(t));
}

const CAMPOS_PONTO = ['cpuUso', 'gpuUso', 'tempCpu', 'tempGpu', 'hotspot', 'pptCpu', 'potGpu', 'tempDiscoMax'] as const;
const TESTES_TRECHO: readonly TesteTrecho[] = ['parado', 'cpuz', 'furmark', 'crystaldiskmark', 'blender-cpu', 'blender-gpu'];

function ehPonto(v: unknown): v is PontoSerie {
  return (
    ehObjeto(v) &&
    ehNumero(v.t) &&
    typeof v.estrangCpu === 'boolean' &&
    CAMPOS_PONTO.every((c) => v[c] === null || ehNumero(v[c]))
  );
}

function ehTrecho(v: unknown): v is TrechoBateria {
  return (
    ehObjeto(v) &&
    TESTES_TRECHO.includes(v.teste as TesteTrecho) &&
    ehNumero(v.inicio) &&
    ehNumero(v.fim) &&
    v.fim >= v.inicio &&
    (v.confianca === 'alta' || v.confianca === 'baixa')
  );
}

/** Texto com algo além de espaço, até `max` caracteres. */
function ehTextoCheio(v: unknown, max: number): v is string {
  return ehTexto(v, max) && v.trim() !== '';
}

/**
 * v0.12.0: o dispositivo, o backend e a versão de um resultado do Blender: só num `blender-cpu` (backend
 * CPU) ou `blender-gpu` (OPTIX, HIP ou ONEAPI), com o dispositivo e a versão em texto.
 */
function ehInfoBlender(v: unknown, bench: IdBench): v is InfoBlender {
  if (!ehObjeto(v) || (bench !== 'blender-cpu' && bench !== 'blender-gpu')) return false;
  return (
    typeof v.backend === 'string' &&
    BACKENDS_DO_BENCH[bench].includes(v.backend) &&
    ehTextoCheio(v.dispositivo, MAX_TEXTO_RODADA) &&
    ehTextoCheio(v.versao, MAX_VERSAO_BLENDER)
  );
}

function ehResultado(v: unknown): v is ResultadoBench {
  return (
    ehObjeto(v) &&
    ehIdBench(v.bench) &&
    ehOrigem(v.origem) &&
    ehObjeto(v.valores) &&
    Object.entries(v.valores).every(([k, n]) => k.length <= 40 && ehNumero(n)) &&
    ehTextoOpcional(v.arquivo) &&
    (v.serie === undefined ||
      (ehListaDensa(v.serie) && v.serie.length <= MAX_PONTOS_SERIE_RODADA && v.serie.every(ehPonto))) &&
    (v.trechos === undefined || (ehListaDensa(v.trechos) && v.trechos.length <= 10 && v.trechos.every(ehTrecho))) &&
    // v0.12.0: opcional, só nos resultados do Blender rodado pelo app.
    (v.blender === undefined || ehInfoBlender(v.blender, v.bench as IdBench))
  );
}

function ehMedicao(v: unknown): v is MedicaoJogo {
  return (
    ehObjeto(v) &&
    typeof v.jogoId === 'string' &&
    v.jogoId !== '' &&
    ehTexto(v.jogoId, 80) &&
    ehTexto(v.nome) &&
    ehOrigem(v.origem) &&
    ehResolucao(v.resolucao) &&
    ehTexto(v.preset, MAX_PRESET) &&
    ehNumero(v.fpsMedio) &&
    ehNumero(v.low1) &&
    ehNumero(v.low01) &&
    ehNumero(v.minimo) &&
    ehTextoOpcional(v.arquivo) &&
    // v0.11.0: opcionais (as medições de antes, as digitadas e as sem summary.json não têm).
    (v.presetDoArquivo === undefined || ehTexto(v.presetDoArquivo, MAX_PRESET)) &&
    (v.rayTracing === undefined || typeof v.rayTracing === 'boolean')
  );
}

/**
 * Confere a forma da rodada inteira (o que vem do renderer, do banco ou de um arquivo). v0.12.0: a
 * `bateria` é opcional (sem ela, a Clássica) e todo resultado tem de ser da bateria da rodada: Blender
 * numa rodada Clássica (ou CPU-Z, FurMark 2 e Cinebench numa Blender) recusa a rodada.
 */
export function ehRodada(dado: unknown): dado is Rodada {
  if (!ehObjeto(dado)) return false;
  const { id, data, nome, condicoes, resultados, completa, jogos, mudancas, pecas, bateria, ressalvas, dicasIa } = dado;
  if (typeof id !== 'string' || !ID_VALIDO.test(id)) return false;
  if (typeof data !== 'string' || !DATA_VALIDA.test(data)) return false;
  if (!ehTexto(nome, MAX_NOME_RODADA) || nome.trim() === '') return false;
  if (typeof completa !== 'boolean' || !ehCondicoes(condicoes)) return false;
  if (bateria !== undefined && !ehTipoBateria(bateria)) return false;
  if (!ehListaDensa(resultados) || !resultados.every(ehResultado)) return false;
  const aceitos = ACEITOS_NA_BATERIA[bateriaDe(dado)];
  if (!resultados.every((r) => aceitos.includes(r.bench))) return false;
  // Um resultado por teste.
  if (new Set(resultados.map((r) => r.bench)).size !== resultados.length) return false;
  // v0.8.0 (Parte 3): opcional (as rodadas de antes não têm).
  if (mudancas !== undefined && !ehMudancas(mudancas)) return false;
  // v0.9.0: opcional (as rodadas de antes não têm).
  if (pecas !== undefined && !ehSpecsPerfil(pecas)) return false;
  // v0.14.0: opcionais (as rodadas de antes não têm).
  if (ressalvas !== undefined && !ehRessalvas(ressalvas)) return false;
  if (dicasIa !== undefined && !ehDicasIa(dicasIa)) return false;
  return jogos === undefined || (ehListaDensa(jogos) && jogos.length <= 50 && jogos.every(ehMedicao));
}

/** v0.14.0: as ressalvas: até 20 ids de aviso, sem repetir. */
export function ehRessalvas(v: unknown): v is string[] {
  return (
    ehListaDensa(v) &&
    v.length <= MAX_RESSALVAS &&
    v.every((x) => typeof x === 'string' && ID_AVISO_VALIDO.test(x)) &&
    new Set(v).size === v.length
  );
}

/**
 * v0.12.0: o teste conta como feito? Blender (CPU ou GPU) só com a pontuação (as 3 cenas no mesmo
 * dispositivo): sem ela (faltou uma cena, ou as cenas rodaram em dispositivos diferentes) a nota sai
 * pela base e a rodada fica incompleta. Os outros testes, sempre (um teste digitado traz os campos dele).
 */
export function testeFeito(x: Pick<ResultadoBench, 'bench' | 'valores'>): boolean {
  if (x.bench !== 'blender-cpu' && x.bench !== 'blender-gpu') return true;
  const p = x.valores.pontos;
  return typeof p === 'number' && Number.isFinite(p) && p > 0;
}

/**
 * Rodada completa = os 4 testes da bateria de hoje feitos (o Cinebench das rodadas antigas não conta).
 * v0.12.0: os da bateria da rodada (na Blender: HWiNFO, Blender na CPU e na GPU e CrystalDiskMark), cada
 * um feito pelo `testeFeito` (o Blender sem a pontuação não conta).
 */
export function completaPelosTestes(
  resultados: readonly Pick<ResultadoBench, 'bench' | 'valores'>[],
  bateria: TipoBateria = 'classica',
): boolean {
  return idsDaBateria(bateria).every((b) => resultados.some((x) => x.bench === b && testeFeito(x)));
}

/**
 * Cópia só com os campos da `Rodada` (quem chama já conferiu com `ehRodada`): extras não vão pro banco.
 * O `completa` é recalculado pelos testes (`completaPelosTestes`, pela bateria da rodada). v0.12.0:
 * copia a `bateria` e, nos resultados do Blender, o dispositivo, o backend e a versão.
 */
export function limparRodada(r: Rodada): Rodada {
  const c = r.condicoes;
  const condicoes: Condicoes = {
    gabineteFechado: c.gabineteFechado,
    planoEnergia: c.planoEnergia,
    versaoDriverGpu: c.versaoDriverGpu,
    perfilBios: c.perfilBios,
    programasFechados: c.programasFechados,
    ...(c.ambienteC === undefined ? {} : { ambienteC: c.ambienteC }),
    ...(c.windows === undefined ? {} : { windows: c.windows }),
    ...(c.versoesProgramas === undefined ? {} : { versoesProgramas: { ...c.versoesProgramas } }),
  };
  return {
    id: r.id,
    data: r.data,
    nome: r.nome,
    condicoes,
    resultados: r.resultados.map((x) => ({
      bench: x.bench,
      origem: x.origem,
      valores: { ...x.valores },
      ...(x.arquivo === undefined ? {} : { arquivo: x.arquivo }),
      ...(x.serie === undefined
        ? {}
        : {
            serie: x.serie.map((p) => ({
              t: p.t,
              cpuUso: p.cpuUso,
              gpuUso: p.gpuUso,
              tempCpu: p.tempCpu,
              tempGpu: p.tempGpu,
              hotspot: p.hotspot,
              pptCpu: p.pptCpu,
              potGpu: p.potGpu,
              tempDiscoMax: p.tempDiscoMax,
              estrangCpu: p.estrangCpu,
            })),
          }),
      ...(x.trechos === undefined
        ? {}
        : { trechos: x.trechos.map((tr) => ({ teste: tr.teste, inicio: tr.inicio, fim: tr.fim, confianca: tr.confianca })) }),
      ...(x.blender === undefined
        ? {}
        : { blender: { dispositivo: x.blender.dispositivo, backend: x.blender.backend, versao: x.blender.versao } }),
    })),
    // Recalculada na leitura: uma rodada da 0.7.0 com os 4 testes de hoje e sem o Cinebench foi
    // gravada como incompleta (a regra era 5 de 5), e pela regra de hoje está completa. v0.12.0: e uma
    // rodada Blender gravada como completa com o Blender sem a pontuação volta incompleta.
    completa: completaPelosTestes(r.resultados, bateriaDe(r)),
    ...(r.jogos === undefined
      ? {}
      : {
          jogos: r.jogos.map((m) => ({
            jogoId: m.jogoId,
            nome: m.nome,
            origem: m.origem,
            resolucao: m.resolucao,
            preset: m.preset,
            fpsMedio: m.fpsMedio,
            low1: m.low1,
            low01: m.low01,
            minimo: m.minimo,
            ...(m.arquivo === undefined ? {} : { arquivo: m.arquivo }),
            ...(m.presetDoArquivo === undefined ? {} : { presetDoArquivo: m.presetDoArquivo }),
            ...(m.rayTracing === undefined ? {} : { rayTracing: m.rayTracing }),
          })),
        }),
    ...(r.mudancas === undefined ? {} : { mudancas: limparMudancas(r.mudancas) }),
    ...(r.pecas === undefined ? {} : { pecas: limparSpecsPerfil(r.pecas) }),
    ...(r.bateria === undefined ? {} : { bateria: r.bateria }),
    // v0.14.0: as ressalvas e as dicas com IA (opcionais).
    ...(r.ressalvas === undefined ? {} : { ressalvas: [...r.ressalvas] }),
    ...(r.dicasIa === undefined ? {} : { dicasIa: limparDicasIa(r.dicasIa) }),
  };
}

/** v0.13.0: o maior número que um campo digitado aceita (7 dígitos, o `MAX_DIGITOS` dos campos). */
export const MAX_NUMERO_DIGITADO = 9_999_999;

function entre0eMax(n: number): boolean {
  return n >= 0 && n <= MAX_NUMERO_DIGITADO;
}

/**
 * v0.13.0: os limites que os campos já impõem, conferidos de novo ao salvar (o processo principal chama
 * no `rodadas:salvar`, depois do `conferirRodada`): pontuações e FPS de 0 a 9.999.999, as leituras do
 * HWiNFO (sensores, que podem ser negativos) até 9.999.999 em módulo, a temperatura ambiente de 0 a
 * 9.999.999 e as peças nos limites do perfil (`specsNosLimites`). Só no caminho de salvar: a leitura do
 * banco continua só com o `ehRodada`. v0.14.0: as ressalvas (até 20 ids) e as dicas com IA nos tetos de
 * texto (`ehRessalvas`, `ehDicasIa`).
 */
export function rodadaNosLimites(r: Rodada): boolean {
  const resultadosOk = r.resultados.every((x) =>
    Object.values(x.valores).every((n) => (x.bench === 'hwinfo' ? Math.abs(n) <= MAX_NUMERO_DIGITADO : entre0eMax(n))),
  );
  const jogosOk = (r.jogos ?? []).every((m) => [m.fpsMedio, m.low1, m.low01, m.minimo].every(entre0eMax));
  const ambienteOk = r.condicoes.ambienteC === undefined || entre0eMax(r.condicoes.ambienteC);
  const extrasOk =
    (r.ressalvas === undefined || ehRessalvas(r.ressalvas)) && (r.dicasIa === undefined || ehDicasIa(r.dicasIa));
  return resultadosOk && jogosOk && ambienteOk && extrasOk && (r.pecas === undefined || specsNosLimites(r.pecas));
}

/**
 * v0.14.0: os opcionais que saem sozinhos quando não passam na conferência (como os do perfil): umas
 * ressalvas ou dicas de um app mais novo, ou estragadas, não podem tirar a rodada da lista. Sem elas, os
 * avisos voltam a aparecer e as dicas podem ser pedidas de novo.
 */
const OPCIONAIS_QUE_SAEM_DA_RODADA: Readonly<Record<string, (v: unknown) => boolean>> = {
  ressalvas: ehRessalvas,
  dicasIa: ehDicasIa,
};

function semOpcionaisErrados(dado: unknown): unknown {
  if (!ehObjeto(dado)) return dado;
  const errados = Object.entries(OPCIONAIS_QUE_SAEM_DA_RODADA)
    .filter(([k, confere]) => dado[k] !== undefined && !confere(dado[k]))
    .map(([k]) => k);
  return errados.length > 0 ? Object.fromEntries(Object.entries(dado).filter(([k]) => !errados.includes(k))) : dado;
}

/**
 * Confere, limpa e aplica o teto de tamanho. null = rodada recusada. v0.14.0: `ressalvas` e `dicasIa`
 * que não passam saem antes (a rodada fica sem elas).
 */
export function conferirRodada(dado: unknown): Rodada | null {
  const semErrados = semOpcionaisErrados(dado);
  if (!ehRodada(semErrados)) return null;
  const limpa = limparRodada(semErrados);
  return JSON.stringify(limpa).length > LIMITE_RODADA_BYTES ? null : limpa;
}
