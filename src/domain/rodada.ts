/**
 * Rodada salva (v0.7.0): `montarRodada` junta o que a pessoa fez na Nova rodada numa `Rodada`, e
 * `ehRodada`/`conferirRodada` conferem uma rodada que chega de fora (o processo principal do
 * Electron confere tudo que vem do renderer). Sem DOM e sem Electron: o main e o renderer usam.
 */
import { lerNumero } from './formato';
import { ehResolucao } from './jogos';
import { ehMudancas, limparMudancas, normalizarMudancas } from './mudancas';
import { ehListaDensa, ehNumero, ehObjeto, ehSpecsPerfil, limparSpecsPerfil } from './perfil';
import type {
  Condicoes,
  IdBateria,
  IdBench,
  JogoAcompanhado,
  MedicaoJogo,
  Mudancas,
  PontoSerie,
  Resolucao,
  ResultadoBench,
  Rodada,
  SpecsPerfil,
  TesteTrecho,
  TrechoBateria,
} from './tipos';

/**
 * Os 4 testes da bateria (v0.8.0, sem o Cinebench), na ordem em que rodam. Rodada completa = os 4
 * feitos.
 */
export const IDS_BENCH: readonly IdBateria[] = ['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark'];

/** Todos os ids que uma rodada gravada pode ter: a bateria e o 'cinebench2024' das rodadas antigas. */
export const IDS_BENCH_CONHECIDOS: readonly IdBench[] = [...IDS_BENCH, 'cinebench2024'];

/**
 * Teto da rodada gravada, em caracteres do JSON. Sem o log do HWiNFO, uma rodada fica em poucos KB;
 * com a série reduzida dele (até ~600 pontos), perto de 80 KB.
 */
export const LIMITE_RODADA_BYTES = 256 * 1024;

/** Teto de pontos da série do HWiNFO guardada na rodada (o leitor reduz pra ~600). */
export const MAX_PONTOS_SERIE_RODADA = 1000;

/** Nome da rodada: o mesmo limite do campo de texto da Nova rodada. */
export const MAX_NOME_RODADA = 60;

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

export interface EntradaRodada {
  /** `crypto.randomUUID()` (vem de fora pra função continuar pura). */
  id: string;
  agora: Date;
  /** Nome digitado; vazio vira "Rodada N". */
  nome: string;
  /** Quantas rodadas já estão salvas (N = isso + 1). */
  quantasSalvas: number;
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

/**
 * Monta a `Rodada` a partir da Nova rodada. Teste digitado leva os números digitados (e o nome do
 * arquivo, se também foi solto um); importado (v0.8.0) leva os números lidos do arquivo, com as
 * correções feitas à mão por cima, e, no HWiNFO, a série e os trechos do log. Jogo entra só com as 4
 * medições (FPS médio, 1% low, 0,1% low e mínimo): um jogo com só parte delas não tem medição (o
 * arquivo vai pra pasta da rodada do mesmo jeito). Jogo importado (v0.11.0) leva também o preset e o
 * ray tracing que o arquivo diz, quando diz.
 */
export function montarRodada(e: EntradaRodada): Rodada {
  const resultados: ResultadoBench[] = [];
  const versoesProgramas: Partial<Record<IdBench, string>> = {};
  for (const bench of IDS_BENCH) {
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

  const nome = e.nome.trim().slice(0, MAX_NOME_RODADA) || `Rodada ${e.quantasSalvas + 1}`;
  const condicoes: Condicoes = { ...e.condicoes };
  if (Object.keys(versoesProgramas).length > 0) condicoes.versoesProgramas = versoesProgramas;
  else delete condicoes.versoesProgramas;

  return {
    id: e.id,
    data: isoLocal(e.agora),
    nome,
    condicoes,
    resultados,
    completa: completaPelosTestes(resultados),
    jogos,
    mudancas: e.quantasSalvas === 0 ? { tipo: 'linhaDeBase' } : normalizarMudancas(e.mudancas),
    ...(e.pecas ? { pecas: limparSpecsPerfil(e.pecas) } : {}),
  };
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
const TESTES_TRECHO: readonly TesteTrecho[] = ['parado', 'cpuz', 'furmark', 'crystaldiskmark'];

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
    (v.trechos === undefined || (ehListaDensa(v.trechos) && v.trechos.length <= 10 && v.trechos.every(ehTrecho)))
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

/** Confere a forma da rodada inteira (o que vem do renderer, do banco ou de um arquivo). */
export function ehRodada(dado: unknown): dado is Rodada {
  if (!ehObjeto(dado)) return false;
  const { id, data, nome, condicoes, resultados, completa, jogos, mudancas, pecas } = dado;
  if (typeof id !== 'string' || !ID_VALIDO.test(id)) return false;
  if (typeof data !== 'string' || !DATA_VALIDA.test(data)) return false;
  if (!ehTexto(nome, MAX_NOME_RODADA) || nome.trim() === '') return false;
  if (typeof completa !== 'boolean' || !ehCondicoes(condicoes)) return false;
  if (!ehListaDensa(resultados) || !resultados.every(ehResultado)) return false;
  // Um resultado por teste.
  if (new Set(resultados.map((r) => r.bench)).size !== resultados.length) return false;
  // v0.8.0 (Parte 3): opcional (as rodadas de antes não têm).
  if (mudancas !== undefined && !ehMudancas(mudancas)) return false;
  // v0.9.0: opcional (as rodadas de antes não têm).
  if (pecas !== undefined && !ehSpecsPerfil(pecas)) return false;
  return jogos === undefined || (ehListaDensa(jogos) && jogos.length <= 50 && jogos.every(ehMedicao));
}

/** Rodada completa = os 4 testes da bateria de hoje feitos (o Cinebench das rodadas antigas não conta). */
export function completaPelosTestes(resultados: readonly Pick<ResultadoBench, 'bench'>[]): boolean {
  return IDS_BENCH.every((b) => resultados.some((x) => x.bench === b));
}

/**
 * Cópia só com os campos da `Rodada` (quem chama já conferiu com `ehRodada`): extras não vão pro banco.
 * O `completa` é recalculado pelos testes (`completaPelosTestes`).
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
    })),
    // Recalculada na leitura: uma rodada da 0.7.0 com os 4 testes de hoje e sem o Cinebench foi
    // gravada como incompleta (a regra era 5 de 5), e pela regra de hoje está completa.
    completa: completaPelosTestes(r.resultados),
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
  };
}

/** Confere, limpa e aplica o teto de tamanho. null = rodada recusada. */
export function conferirRodada(dado: unknown): Rodada | null {
  if (!ehRodada(dado)) return null;
  const limpa = limparRodada(dado);
  return JSON.stringify(limpa).length > LIMITE_RODADA_BYTES ? null : limpa;
}
