/**
 * Rodada salva (v0.7.0): `montarRodada` junta o que a pessoa fez na Nova rodada numa `Rodada`, e
 * `ehRodada`/`conferirRodada` conferem uma rodada que chega de fora (o processo principal do
 * Electron confere tudo que vem do renderer). Sem DOM e sem Electron: o main e o renderer usam.
 */
import { lerNumero } from './formato';
import { ehResolucao } from './jogos';
import { ehNumero, ehObjeto } from './perfil';
import type { Condicoes, IdBench, JogoAcompanhado, MedicaoJogo, Resolucao, ResultadoBench, Rodada } from './tipos';

/** Os 5 testes da bateria, na ordem em que rodam. Rodada completa = os 5 feitos. */
export const IDS_BENCH: readonly IdBench[] = ['hwinfo', 'cinebench2024', 'cpuz', 'furmark2', 'crystaldiskmark'];

/** Teto da rodada gravada, em caracteres do JSON (uma rodada de verdade fica em poucos KB). */
export const LIMITE_RODADA_BYTES = 64 * 1024;

/** Nome da rodada: o mesmo limite do campo de texto da Nova rodada. */
export const MAX_NOME_RODADA = 60;

/** Teto de cada texto livre que a rodada guarda (driver, BIOS, versão do programa, nome de arquivo). */
const MAX_TEXTO_RODADA = 260;

/** O que foi feito com um teste ou jogo na Nova rodada (só o que a rodada precisa). */
export interface EstadoTeste {
  estado: 'pendente' | 'importado' | 'digitado';
  /** Nome do arquivo solto (o original vai pra pasta da rodada no desktop). */
  arquivo?: string;
  /** Números como digitados ("842", "5,5"). */
  valores?: Record<string, string>;
}

export interface EstadoJogoRodada extends EstadoTeste {
  resolucao: Resolucao;
  preset: string;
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

/**
 * Monta a `Rodada` a partir da Nova rodada. Teste digitado leva os números (e o nome do arquivo, se
 * também foi solto um); importado leva só o nome do arquivo (os números do arquivo são lidos a partir
 * da 0.8.0). Jogo entra só com os números digitados: um jogo só com o arquivo solto não tem medição
 * ainda (o arquivo vai pra pasta da rodada do mesmo jeito).
 */
export function montarRodada(e: EntradaRodada): Rodada {
  const resultados: ResultadoBench[] = [];
  const versoesProgramas: Partial<Record<IdBench, string>> = {};
  for (const bench of IDS_BENCH) {
    const estado = e.bateria[bench];
    if (!feito(estado)) continue;
    const arquivo = estado.arquivo ? { arquivo: estado.arquivo } : {};
    resultados.push(
      estado.estado === 'digitado'
        ? { bench, origem: 'digitado', valores: numeros(estado.valores), ...arquivo }
        : { bench, origem: 'importado', valores: {}, ...arquivo },
    );
    const versao = e.versoes?.[bench]?.trim();
    if (versao) versoesProgramas[bench] = versao.slice(0, MAX_TEXTO_RODADA);
  }

  const jogos: MedicaoJogo[] = [];
  for (const { jogo, estado } of e.jogos) {
    if (estado.estado !== 'digitado') continue;
    const v = numeros(estado.valores);
    const { fpsMedio, low1, low01, minimo } = v;
    if (fpsMedio === undefined || low1 === undefined || low01 === undefined || minimo === undefined) continue;
    jogos.push({
      jogoId: jogo.id,
      nome: jogo.nome,
      origem: 'digitado',
      resolucao: estado.resolucao,
      preset: estado.preset,
      fpsMedio,
      low1,
      low01,
      minimo,
      ...(estado.arquivo ? { arquivo: estado.arquivo } : {}),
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
    completa: IDS_BENCH.every((b) => feito(e.bateria[b])),
    jogos,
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
  return IDS_BENCH.includes(v as IdBench);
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

function ehResultado(v: unknown): v is ResultadoBench {
  return (
    ehObjeto(v) &&
    ehIdBench(v.bench) &&
    ehOrigem(v.origem) &&
    ehObjeto(v.valores) &&
    Object.entries(v.valores).every(([k, n]) => k.length <= 40 && ehNumero(n)) &&
    ehTextoOpcional(v.arquivo)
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
    ehTexto(v.preset, 60) &&
    ehNumero(v.fpsMedio) &&
    ehNumero(v.low1) &&
    ehNumero(v.low01) &&
    ehNumero(v.minimo) &&
    ehTextoOpcional(v.arquivo)
  );
}

/** Confere a forma da rodada inteira (o que vem do renderer, do banco ou de um arquivo). */
export function ehRodada(dado: unknown): dado is Rodada {
  if (!ehObjeto(dado)) return false;
  const { id, data, nome, condicoes, resultados, completa, jogos } = dado;
  if (typeof id !== 'string' || !ID_VALIDO.test(id)) return false;
  if (typeof data !== 'string' || !DATA_VALIDA.test(data)) return false;
  if (!ehTexto(nome, MAX_NOME_RODADA) || nome.trim() === '') return false;
  if (typeof completa !== 'boolean' || !ehCondicoes(condicoes)) return false;
  if (!Array.isArray(resultados) || !resultados.every(ehResultado)) return false;
  // Um resultado por teste.
  if (new Set(resultados.map((r) => r.bench)).size !== resultados.length) return false;
  return jogos === undefined || (Array.isArray(jogos) && jogos.length <= 50 && jogos.every(ehMedicao));
}

/** Cópia só com os campos da `Rodada` (quem chama já conferiu com `ehRodada`): extras não vão pro banco. */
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
    })),
    completa: r.completa,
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
          })),
        }),
  };
}

/** Confere, limpa e aplica o teto de tamanho. null = rodada recusada. */
export function conferirRodada(dado: unknown): Rodada | null {
  if (!ehRodada(dado)) return null;
  const limpa = limparRodada(dado);
  return JSON.stringify(limpa).length > LIMITE_RODADA_BYTES ? null : limpa;
}
