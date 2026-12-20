/**
 * Leitor do CSV de sensores do HWiNFO (v0.8.0): um log só, ligado do começo ao fim da bateria. O
 * leitor monta a série (um ponto por linha), acha o trecho de cada teste (`acharTrechos`) e tira os
 * números de cada trecho.
 *
 * Amostras: logs reais deste PC (parado, CPU-Z com carga e 1 minuto, 2026-11-17 e 2026-11-26).
 * FALTA uma amostra real de uma bateria inteira (parado → CPU-Z → FurMark 2 → CrystalDiskMark num
 * log só): o `acharTrechos` foi testado com uma série que junta trechos reais e uma rampa de GPU
 * sintética. Conferir os limiares com o primeiro log de bateria inteira.
 *
 * v0.12.0: na bateria Blender, o render na CPU (`blender-cpu`) ocupa o lugar do CPU-Z e o render na
 * GPU (`blender-gpu`) o do FurMark 2: os mesmos números saem deles (e são achados do mesmo jeito).
 */
import type { PontoSerie, TesteTrecho, TipoBateria, TrechoBateria } from '../tipos';
import {
  arredondar,
  decodificar,
  dividirCsv,
  falha,
  isoSemFuso,
  linhasDe,
  numeroDe,
  separadorDe,
  type Leitura,
} from './comum';
import {
  APELIDOS_EN_US,
  APELIDOS_PT_BR,
  PALAVRAS_LIMITE,
  PALAVRAS_POTENCIA_GPU,
  PREFIXOS_TEMP_DISCO,
  ROTULO_CAMPO_HWINFO,
  type CampoHwinfo,
} from './hwinfoApelidos';

/** Ponto da leitura: o da série mais a temperatura de cada disco (só pra achar o CrystalDiskMark). */
export interface PontoLido extends PontoSerie {
  tempDiscos?: (number | null)[];
}

/** Hora em que cada teste foi marcado como feito, em segundos desde o início do log. */
export type MarcasTrechos = Partial<Record<Exclude<TesteTrecho, 'parado'>, number>>;

/**
 * v0.12.0: os trechos de carga de cada bateria (de onde saem os números da CPU e da GPU): na Clássica,
 * o CPU-Z e o FurMark 2; na Blender, o render do Blender na CPU e na GPU.
 */
export const TRECHOS_DE_CARGA: Readonly<
  Record<TipoBateria, { cpu: Extract<TesteTrecho, 'cpuz' | 'blender-cpu'>; gpu: Extract<TesteTrecho, 'furmark' | 'blender-gpu'> }>
> = {
  classica: { cpu: 'cpuz', gpu: 'furmark' },
  blender: { cpu: 'blender-cpu', gpu: 'blender-gpu' },
};

export interface DetalhesHwinfo {
  /** A série reduzida (no máximo ~600 pontos, média por janela), pro Comparar e a conferência. */
  serie: PontoSerie[];
  trechos: TrechoBateria[];
  /** Data e hora da 1ª linha ("AAAA-MM-DDTHH:MM:SS", hora local do PC que gravou). */
  inicio: string;
  duracaoS: number;
  /** Linhas de medição lidas. */
  pontos: number;
  /** Intervalo típico entre as linhas, em segundos. */
  intervaloS: number | null;
  /** A coluna achada pra cada campo (a primeira, quando são várias), ou null. */
  colunas: Record<CampoHwinfo, string | null>;
  /** Discos com temperatura no log (nome do grupo, sem número de série). */
  discos: string[];
  /**
   * v1.5.0: só com `ordemDoArquivo`: a data e a hora da última linha lida, como estão no log ("Date Time"),
   * pra saber se a leitura ao vivo é de uma linha nova.
   */
  ultimaDataHora?: string;
}

/** Máximo de pontos guardados na série reduzida. */
export const MAX_PONTOS_SERIE = 600;

const ERRO_FORMATO = 'Este arquivo não parece um log do HWiNFO (o CSV de sensores, que começa com "Date,Time").';

/* ------------------------------------------------------------------ */
/* Colunas                                                             */
/* ------------------------------------------------------------------ */

function normal(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** O grupo (sensor) é de GPU? Prefere a dedicada: dGPU = 2, GPU = 1, iGPU = 0; não é GPU = -1. */
function pesoGrupoGpu(grupo: string): number {
  const g = grupo.trim();
  if (/^dgpu\b/i.test(g)) return 2;
  if (/^igpu\b/i.test(g)) return 0;
  if (/^gpu\b/i.test(g)) return 1;
  return -1;
}

interface Colunas {
  nomes: string[];
  grupos: string[];
}

/** Coluna é de GPU: pelo grupo; sem a linha de grupos, pelo nome. */
function ehColunaGpu(c: Colunas, i: number): boolean {
  const grupo = c.grupos[i] ?? '';
  if (grupo) return pesoGrupoGpu(grupo) >= 0;
  const n = normal(c.nomes[i] ?? '');
  return n.includes('gpu') || n.includes('(tbp)') || n.includes('(tgp)');
}

/** Índices das colunas com um dos apelidos (na ordem dos apelidos), a GPU dedicada antes da integrada. */
function porApelido(c: Colunas, apelidos: readonly string[]): number[] {
  const achados: number[] = [];
  for (const apelido of apelidos) {
    const alvo = normal(apelido);
    const iguais = c.nomes.map((n, i) => (normal(n) === alvo ? i : -1)).filter((i) => i >= 0);
    iguais.sort((a, b) => pesoGrupoGpu(c.grupos[b] ?? '') - pesoGrupoGpu(c.grupos[a] ?? ''));
    for (const i of iguais) if (!achados.includes(i)) achados.push(i);
  }
  return achados;
}

function apelidosDe(campo: CampoHwinfo): string[] {
  return [...APELIDOS_PT_BR[campo], ...APELIDOS_EN_US[campo]];
}

/** Potência da GPU: as colunas `[W]` da GPU com "total"/"máxima"/"board" (sem as de limite); senão a do núcleo. */
function colunasPotGpu(c: Colunas): number[] {
  const regra: number[] = [];
  c.nomes.forEach((nome, i) => {
    const n = normal(nome);
    if (!n.endsWith('[w]') || !ehColunaGpu(c, i)) return;
    if (PALAVRAS_LIMITE.some((p) => n.includes(p))) return;
    if (PALAVRAS_POTENCIA_GPU.some((p) => new RegExp(`(^|[^\\p{L}])${p}([^\\p{L}]|$)`, 'u').test(n))) regra.push(i);
  });
  if (regra.length > 0) {
    // Com duas GPUs, só as da dedicada (a de maior peso).
    const maior = regra.reduce((m, i) => Math.max(m, pesoGrupoGpu(c.grupos[i] ?? '')), -Infinity);
    return regra.filter((i) => pesoGrupoGpu(c.grupos[i] ?? '') === maior);
  }
  return porApelido(c, apelidosDe('potGpu')).slice(0, 1);
}

function colunasTempDisco(c: Colunas): number[] {
  const prefixos = PREFIXOS_TEMP_DISCO.map(normal);
  return c.nomes
    .map((nome, i) => {
      const n = normal(nome);
      return prefixos.some((p) => n.startsWith(p)) && n.endsWith('[°c]') ? i : -1;
    })
    .filter((i) => i >= 0);
}

/** Índices das colunas de cada campo (vazio = a coluna não existe no log). */
function acharColunas(c: Colunas): Record<CampoHwinfo, number[]> {
  const um = (campo: CampoHwinfo) => porApelido(c, apelidosDe(campo)).slice(0, 1);
  return {
    cpuUso: um('cpuUso'),
    tempCpu: um('tempCpu'),
    pptCpu: um('pptCpu'),
    // Todas (HTC e PROCHOT): basta uma dizer "sim".
    estrangCpu: porApelido(c, apelidosDe('estrangCpu')),
    gpuUso: um('gpuUso'),
    tempGpu: um('tempGpu'),
    hotspot: um('hotspot'),
    potGpu: colunasPotGpu(c),
    tempDisco: colunasTempDisco(c),
  };
}

/** "S.M.A.R.T.: KINGSTON SNV3S1000G (50026B7283BB06AC) [C:]" → "KINGSTON SNV3S1000G [C:]". */
export function nomeDoDisco(grupo: string): string {
  return grupo
    .replace(/^[^:]*:\s*/, '')
    .replace(/\s*\([0-9A-Za-z_-]{6,}\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ------------------------------------------------------------------ */
/* Linhas                                                              */
/* ------------------------------------------------------------------ */

const DATA = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const HORA = /^(\d{1,2}):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/;

interface Instante {
  ms: number;
  iso: string;
}

/** "26.11.2026" + "3:24:9.780" → milissegundos (contados como UTC, sem horário de verão) e o ISO. */
function instanteDe(data: string, hora: string): Instante | null {
  const d = DATA.exec(data);
  const h = HORA.exec(hora);
  if (!d || !h) return null;
  const [dia, mes, ano] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hh, mm, ss] = [Number(h[1]), Number(h[2]), Number(h[3])];
  const mili = h[4] ? Number(h[4].padEnd(3, '0')) : 0;
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hh > 23 || mm > 59 || ss > 59) return null;
  return { ms: Date.UTC(ano, mes - 1, dia, hh, mm, ss, mili), iso: isoSemFuso(ano, mes, dia, hh, mm, ss) };
}

/** Ponto ou vírgula decimal: o que mais aparece nos valores (nunca pela região do Windows). */
function decimalDe(linhas: readonly string[][]): '.' | ',' {
  let ponto = 0;
  let virgula = 0;
  for (const campos of linhas.slice(0, 20)) {
    for (const v of campos.slice(2)) {
      if (/^-?\d+\.\d+$/.test(v)) ponto++;
      else if (/^-?\d+,\d+$/.test(v)) virgula++;
    }
  }
  return virgula > ponto ? ',' : '.';
}

function simNao(v: string | undefined): boolean {
  if (v === undefined) return false;
  const t = v.trim().toLowerCase();
  return t === 'yes' || t === 'sim' || t === '1' || t === 'true';
}

/* ------------------------------------------------------------------ */
/* Trechos                                                             */
/* ------------------------------------------------------------------ */

const MIN_PARADO_S = 30;
const MIN_CPUZ_S = 10;
const MIN_FURMARK_S = 20;
const MIN_CALMO_S = 10;
/**
 * Queda curta (menos que isto, em segundos sem a condição) não quebra o bloco. A queda é medida
 * descontando o intervalo do log: com o log a cada 2 s, duas amostras fora (~4 s) não quebram; com o
 * log a cada 5 s ou 10 s, pontos seguidos continuam juntos.
 */
const QUEDA_MAX_S = 5;
/** O bench do CPU-Z (o bloco mais curto) só entra junto se terminou até 10 min antes do stress. */
const BENCH_ANTES_MAX_S = 600;
const SUBIDA_DISCO_C = 3;

interface Bloco {
  inicio: number;
  fim: number;
  i0: number;
  i1: number;
}

const duracao = (b: { inicio: number; fim: number }) => b.fim - b.inicio;

/** Intervalo típico entre as linhas (a mediana dos passos), em segundos; 0 com menos de 2 pontos. */
export function intervaloDe(serie: readonly { t: number }[]): number {
  if (serie.length < 2) return 0;
  const passos = new Float64Array(serie.length - 1);
  for (let i = 1; i < serie.length; i++) passos[i - 1] = (serie[i] as { t: number }).t - (serie[i - 1] as { t: number }).t;
  passos.sort();
  return passos[Math.floor(passos.length / 2)] as number;
}

/**
 * Blocos contínuos (com quedas curtas toleradas) em que `cond` vale, com pelo menos `minimo`
 * segundos. `intervalo`: o intervalo típico do log (a queda é o tempo sem a condição, sem ele).
 */
function blocos(
  serie: readonly PontoLido[],
  cond: (p: PontoLido) => boolean,
  minimo: number,
  intervalo: number,
): Bloco[] {
  const saida: Bloco[] = [];
  let atual: Bloco | null = null;
  for (let i = 0; i < serie.length; i++) {
    const p = serie[i] as PontoLido;
    if (!cond(p)) continue;
    if (atual && p.t - atual.fim - intervalo < QUEDA_MAX_S) {
      atual.fim = p.t;
      atual.i1 = i;
    } else {
      if (atual) saida.push(atual);
      atual = { inicio: p.t, fim: p.t, i0: i, i1: i };
    }
  }
  if (atual) saida.push(atual);
  return saida.filter((b) => duracao(b) >= minimo);
}

/** Valor baixo: coluna que não existe (null) não impede. Valor alto: precisa existir. */
const abaixo = (v: number | null, limite: number) => v === null || v < limite;
const acima = (v: number | null, limite: number) => v !== null && v >= limite;

/**
 * Escolhe um bloco: com marca, o último que começou antes dela (o que contém a marca ou o que veio
 * logo antes; confiança alta). Sem nenhum antes, o mais perto depois, com confiança baixa. Sem marca,
 * o `padrao` (confiança baixa).
 */
function escolher<T extends { inicio: number; fim: number }>(
  candidatos: readonly T[],
  marca: number | undefined,
  padrao: (c: readonly T[]) => T | undefined,
): { bloco: T; confianca: 'alta' | 'baixa' } | null {
  if (candidatos.length === 0) return null;
  if (marca !== undefined) {
    const antes = candidatos.filter((c) => c.inicio <= marca);
    if (antes.length > 0) {
      const bloco = antes.reduce((a, b) => (b.inicio > a.inicio ? b : a));
      return { bloco, confianca: 'alta' };
    }
    const bloco = candidatos.reduce((a, b) => (Math.abs(b.inicio - marca) < Math.abs(a.inicio - marca) ? b : a));
    return { bloco, confianca: 'baixa' };
  }
  const bloco = padrao(candidatos);
  return bloco ? { bloco, confianca: 'baixa' } : null;
}

const maisLongo = <T extends { inicio: number; fim: number }>(c: readonly T[]): T | undefined =>
  c.reduce<T | undefined>((a, b) => (a === undefined || duracao(b) > duracao(a) ? b : a), undefined);

/** CrystalDiskMark num bloco calmo: o disco que mais esquentou (≥ 3 °C), do mínimo antes do pico até chegar no pico. */
function subidaDeDisco(serie: readonly PontoLido[], b: Bloco): { inicio: number; fim: number; subida: number } | null {
  let discos = 0;
  for (let i = b.i0; i <= b.i1; i++) {
    const p = serie[i] as PontoLido;
    discos = Math.max(discos, (p.tempDiscos ?? [p.tempDiscoMax]).length);
  }
  let melhor: { inicio: number; fim: number; subida: number } | null = null;
  for (let d = 0; d < discos; d++) {
    const temp = (p: PontoLido) => (p.tempDiscos ? (p.tempDiscos[d] ?? null) : p.tempDiscoMax);
    let iPico = -1;
    for (let i = b.i0; i <= b.i1; i++) {
      const v = temp(serie[i] as PontoLido);
      if (v !== null && (iPico < 0 || v > (temp(serie[iPico] as PontoLido) ?? -Infinity))) iPico = i;
    }
    if (iPico < 0) continue;
    const pico = temp(serie[iPico] as PontoLido) as number;
    let iBase = -1;
    for (let i = b.i0; i < iPico; i++) {
      const v = temp(serie[i] as PontoLido);
      if (v !== null && (iBase < 0 || v <= (temp(serie[iBase] as PontoLido) ?? Infinity))) iBase = i;
    }
    if (iBase < 0) continue;
    const subida = pico - (temp(serie[iBase] as PontoLido) as number);
    if (subida >= SUBIDA_DISCO_C && (!melhor || subida > melhor.subida)) {
      melhor = { inicio: (serie[iBase] as PontoLido).t, fim: (serie[iPico] as PontoLido).t, subida };
    }
  }
  return melhor;
}

/**
 * Acha o trecho de cada teste no log (v0.8.0):
 * - `parado`: o primeiro bloco de ≥ 30 s com CPU < 15% e GPU < 15% (a base de temperatura);
 * - `cpuz`: blocos de ≥ 10 s com CPU ≥ 80% e GPU < 30%; o mais longo (stress) e o anterior mais
 *   curto (bench) entram juntos;
 * - `furmark`: blocos de ≥ 20 s com GPU ≥ 85% (depois do CPU-Z);
 * - `crystaldiskmark`: depois dos outros (o parado incluído), o bloco com CPU < 50% e GPU < 30% em
 *   que algum disco esquenta ≥ 3 °C.
 * Quedas curtas (< 5 s, descontado o intervalo do log) não quebram um bloco. As `marcas` desempatam:
 * ganha o trecho que começou antes da marca e mais perto dela. Sem marca, a confiança é baixa.
 * Início e fim arredondados pra 0,1 s (o que vai pra rodada).
 * v0.12.0: na bateria Blender, o bloco de carga da CPU vira `blender-cpu` e o da GPU `blender-gpu`
 * (achados com as mesmas regras do CPU-Z e do FurMark 2, desempatados pelas marcas com esses nomes).
 */
export function acharTrechos(
  serie: readonly PontoLido[],
  marcas: MarcasTrechos = {},
  bateria: TipoBateria = 'classica',
): TrechoBateria[] {
  return trechosBrutos(serie, marcas, intervaloDe(serie), bateria).map((t) => ({
    ...t,
    inicio: arredondar(t.inicio, 1),
    fim: arredondar(t.fim, 1),
  }));
}

/** O `acharTrechos` sem arredondar: os limites caem em cima dos pontos (pra tirar os números). */
function trechosBrutos(
  serie: readonly PontoLido[],
  marcas: MarcasTrechos,
  intervalo: number,
  bateria: TipoBateria,
): TrechoBateria[] {
  const trechos: TrechoBateria[] = [];
  const carga = TRECHOS_DE_CARGA[bateria];

  // CPU-Z (ou o Blender na CPU): o stress (o mais longo) e o bench (o bloco anterior, mais curto, até
  // 10 min antes).
  const blocosCpu = blocos(serie, (p) => acima(p.cpuUso, 80) && abaixo(p.gpuUso, 30), MIN_CPUZ_S, intervalo);
  let cpuz: TrechoBateria | null = null;
  const stress = escolherStress(blocosCpu, marcas[carga.cpu]);
  if (stress) {
    const i = blocosCpu.indexOf(stress.bloco);
    const anterior = i > 0 ? blocosCpu[i - 1] : undefined;
    const bench =
      anterior &&
      duracao(anterior) < duracao(stress.bloco) &&
      stress.bloco.inicio - anterior.fim <= BENCH_ANTES_MAX_S
        ? anterior
        : undefined;
    cpuz = {
      teste: carga.cpu,
      inicio: (bench ?? stress.bloco).inicio,
      fim: stress.bloco.fim,
      confianca: stress.confianca,
    };
  }

  // FurMark 2 (ou o Blender na GPU): sem marca, o mais longo depois do CPU-Z (sem nenhum depois, o mais
  // longo de todos).
  const blocosGpu = blocos(serie, (p) => acima(p.gpuUso, 85), MIN_FURMARK_S, intervalo);
  const furmarkEscolhido = escolher(blocosGpu, marcas[carga.gpu], (c) => {
    const depois = cpuz ? c.filter((b) => b.inicio >= (cpuz as TrechoBateria).fim) : c;
    return maisLongo(depois.length > 0 ? depois : c);
  });
  const furmark: TrechoBateria | null = furmarkEscolhido
    ? { teste: carga.gpu, inicio: furmarkEscolhido.bloco.inicio, fim: furmarkEscolhido.bloco.fim, confianca: furmarkEscolhido.confianca }
    : null;

  // Parado: o primeiro bloco calmo. Confiança alta quando vem antes dos testes de carga.
  const parado = blocos(serie, (p) => abaixo(p.cpuUso, 15) && abaixo(p.gpuUso, 15), MIN_PARADO_S, intervalo)[0];
  if (parado) {
    const cargas = [cpuz, furmark].filter((t): t is TrechoBateria => t !== null);
    const antesDeTudo = cargas.length > 0 && cargas.every((t) => parado.fim <= t.inicio);
    trechos.push({ teste: 'parado', inicio: parado.inicio, fim: parado.fim, confianca: antesDeTudo ? 'alta' : 'baixa' });
  }
  if (cpuz) trechos.push(cpuz);
  if (furmark) trechos.push(furmark);

  // CrystalDiskMark: depois dos outros, o parado incluído (a deriva da temperatura do disco com o PC
  // parado não vira CrystalDiskMark). Sem marca, o primeiro que achar.
  const depoisDe = trechos.reduce((m, t) => Math.max(m, t.fim), -Infinity);
  const calmos = blocos(
    serie,
    (p) => (marcas.crystaldiskmark !== undefined || p.t > depoisDe) && abaixo(p.cpuUso, 50) && abaixo(p.gpuUso, 30),
    MIN_CALMO_S,
    intervalo,
  );
  const subidas = calmos
    .map((b) => subidaDeDisco(serie, b))
    .filter((s): s is { inicio: number; fim: number; subida: number } => s !== null);
  const cdm = escolher(subidas, marcas.crystaldiskmark, (c) => c[0]);
  if (cdm) trechos.push({ teste: 'crystaldiskmark', inicio: cdm.bloco.inicio, fim: cdm.bloco.fim, confianca: cdm.confianca });

  return trechos;
}

/**
 * O stress do CPU-Z. Sem marca, o bloco mais longo (confiança baixa). Com marca, o grupo bench +
 * stress (blocos a até 10 min um do outro) que começou antes da marca e mais perto dela (a marca
 * pode cair entre o bench e o stress, ou no meio do stress), e dentro dele o bloco mais longo.
 */
function escolherStress(candidatos: readonly Bloco[], marca: number | undefined): { bloco: Bloco; confianca: 'alta' | 'baixa' } | null {
  if (candidatos.length === 0) return null;
  if (marca === undefined) {
    const bloco = maisLongo(candidatos);
    return bloco ? { bloco, confianca: 'baixa' } : null;
  }
  const grupos: Bloco[][] = [];
  for (const b of candidatos) {
    const grupo = grupos[grupos.length - 1];
    const ultimo = grupo?.[grupo.length - 1];
    if (grupo && ultimo && b.inicio - ultimo.fim <= BENCH_ANTES_MAX_S) grupo.push(b);
    else grupos.push([b]);
  }
  const comeco = (g: readonly Bloco[]) => (g[0] as Bloco).inicio;
  const antes = grupos.filter((g) => comeco(g) <= marca);
  const grupo =
    antes.length > 0
      ? (antes[antes.length - 1] as Bloco[])
      : grupos.reduce((a, b) => (Math.abs(comeco(b) - marca) < Math.abs(comeco(a) - marca) ? b : a));
  const bloco = maisLongo(grupo);
  return bloco ? { bloco, confianca: antes.length > 0 ? 'alta' : 'baixa' } : null;
}

/* ------------------------------------------------------------------ */
/* Números                                                             */
/* ------------------------------------------------------------------ */

type CampoNumerico = Exclude<keyof PontoSerie, 't' | 'estrangCpu'>;

function noTrecho(serie: readonly PontoLido[], t: TrechoBateria | undefined): PontoLido[] {
  return t ? serie.filter((p) => p.t >= t.inicio && p.t <= t.fim) : [];
}

function numerosDe(pontos: readonly PontoLido[], campo: CampoNumerico): number[] {
  return pontos.map((p) => p[campo]).filter((v): v is number => v !== null);
}

/** O maior valor (sem `Math.max(...lista)`: um trecho longo passa do limite de argumentos). */
function maiorDaLista(v: readonly number[]): number | null {
  let maior: number | null = null;
  for (const n of v) if (maior === null || n > maior) maior = n;
  return maior;
}

function maximo(pontos: readonly PontoLido[], campo: CampoNumerico): number | null {
  const v = maiorDaLista(numerosDe(pontos, campo));
  return v === null ? null : arredondar(v, 1);
}

function media(pontos: readonly PontoLido[], campo: CampoNumerico): number | null {
  const v = numerosDe(pontos, campo);
  return v.length ? arredondar(v.reduce((a, b) => a + b, 0) / v.length, 1) : null;
}

/** Série reduzida: no máximo `max` pontos, cada um a média da sua janela (estrangulamento: se houve). */
export function reduzirSerie(serie: readonly PontoLido[], max = MAX_PONTOS_SERIE): PontoSerie[] {
  const janela = Math.max(1, Math.ceil(serie.length / max));
  const saida: PontoSerie[] = [];
  for (let i = 0; i < serie.length; i += janela) {
    const grupo = serie.slice(i, i + janela);
    const primeiro = grupo[0] as PontoLido;
    const ponto: PontoSerie = {
      t: arredondar(primeiro.t, 1),
      cpuUso: media(grupo, 'cpuUso'),
      gpuUso: media(grupo, 'gpuUso'),
      tempCpu: media(grupo, 'tempCpu'),
      tempGpu: media(grupo, 'tempGpu'),
      hotspot: media(grupo, 'hotspot'),
      pptCpu: media(grupo, 'pptCpu'),
      potGpu: media(grupo, 'potGpu'),
      tempDiscoMax: media(grupo, 'tempDiscoMax'),
      estrangCpu: grupo.some((p) => p.estrangCpu),
    };
    saida.push(ponto);
  }
  return saida;
}

const NOME_TRECHO: Record<Exclude<TesteTrecho, 'parado'>, string> = {
  cpuz: 'do CPU-Z',
  furmark: 'do FurMark 2',
  crystaldiskmark: 'do CrystalDiskMark',
  'blender-cpu': 'do Blender no processador',
  'blender-gpu': 'do Blender na placa de vídeo',
};

const QUEDA_TEXTO: Record<Exclude<TesteTrecho, 'parado'>, string> = {
  cpuz: 'CPU acima de 80% com a GPU quieta',
  furmark: 'GPU acima de 85% por pelo menos 20 s',
  crystaldiskmark: 'um disco esquentando pelo menos 3 °C com a CPU e a GPU quietas',
  'blender-cpu': 'CPU acima de 80% com a GPU quieta',
  'blender-gpu': 'GPU acima de 85% por pelo menos 20 s',
};

export interface OpcoesHwinfo {
  /**
   * Hora em que cada teste foi marcado como feito na Nova rodada (desempata os trechos). v0.12.0: na
   * bateria Blender, as marcas `blender-cpu` e `blender-gpu`.
   */
  marcas?: Partial<Record<Exclude<TesteTrecho, 'parado'>, Date>>;
  /**
   * v0.8.0 (Parte 2): os trechos conferidos à mão ("Confirmar trechos"), em segundos desde o início
   * do log. No lugar dos achados: os números saem deles, com a confiança alta. v0.12.0: na bateria
   * Blender, os do `trechosDaBateriaBlender` (juntos com os achados por `juntarTrechosDoBlender`).
   */
  trechos?: readonly TrechoBateria[];
  /**
   * v0.12.0: a bateria do log. Blender: os trechos de carga são `blender-cpu` e `blender-gpu` (os
   * números da CPU e da GPU saem deles). Sem a opção: a Blender quando os `trechos` dados têm um trecho
   * do Blender; senão a Clássica.
   */
  bateria?: TipoBateria;
  /**
   * v1.5.0: a temperatura da GPU e o hotspot de cada linha saem da MAIOR entre todas as colunas com o
   * apelido (não da primeira). Pro log que ainda está sendo gravado (a parada por temperatura): sem a
   * linha de grupos do rodapé, não dá pra saber qual coluna é a da placa dedicada, e a integrada pode vir
   * antes no cabeçalho; a maior é a da placa em carga.
   */
  temperaturaGpuMaxima?: boolean;
  /**
   * v1.5.0: as linhas valem na ordem do arquivo, mesmo com o relógio voltando (sem a opção, a linha com a
   * hora antes da anterior fica de fora). Pra leitura ao vivo do fim do log: depois de o relógio do PC
   * voltar (horário de verão, acerto do Windows), a última linha do arquivo é a mais nova, e não a última
   * que veio antes do acerto. Junto, o `ultimaDataHora` nos detalhes.
   */
  ordemDoArquivo?: boolean;
}

/** v0.12.0: a bateria da leitura: a das opções; sem ela, a dos trechos conferidos (com Blender, a Blender). */
function bateriaDaLeitura(opcoes: OpcoesHwinfo): TipoBateria {
  if (opcoes.bateria) return opcoes.bateria;
  const doBlender = opcoes.trechos?.some((t) => t.teste === 'blender-cpu' || t.teste === 'blender-gpu');
  return doBlender ? 'blender' : 'classica';
}

/**
 * Lê o CSV de sensores do HWiNFO. Codificação pelo BOM (ou UTF-8 com reserva em windows-1252),
 * separador pela 1ª linha, decimal pelos valores; rodapé (cabeçalho repetido e linha de grupos)
 * fora dos dados. Coluna que não existe: o valor fica de fora, com aviso.
 */
export function lerHwinfo(bytes: Uint8Array, nome: string, opcoes: OpcoesHwinfo = {}): Leitura<DetalhesHwinfo> {
  void nome;
  const lido = decodificar(bytes);
  if (!lido.ok) return lido;
  const linhas = linhasDe(lido.texto);
  const primeira = linhas[0];
  if (primeira === undefined) return falha('O arquivo está vazio.');
  const separador = separadorDe(primeira);
  const cabecalho = dividirCsv(primeira, separador);
  if (!/^(date|data)$/i.test(cabecalho[0] ?? '') || !/^(time|hora)$/i.test(cabecalho[1] ?? '')) {
    return falha(ERRO_FORMATO);
  }

  // A linha de grupos do rodapé ("Sistema: …", "CPU [#0]: …") fica no fim: separa as colunas de nome
  // repetido. Procurada de trás pra frente, até a última linha de medição.
  let grupos: string[] = [];
  for (let i = linhas.length - 1; i >= 1; i--) {
    const campos = dividirCsv(linhas[i] as string, separador);
    const primeiro = campos[0] ?? '';
    if (DATA.test(primeiro)) break;
    if (primeiro === '' && (campos[1] ?? '') === '' && campos.slice(2).some((c) => c !== '')) {
      grupos = campos;
      break;
    }
  }

  // Linha de medição inteira (a cortada fica de fora: o arquivo terminou no meio dela, ou o log
  // ainda estava gravando). O cabeçalho repetido no rodapé e o resto não são dado.
  const ehMedicao = (campos: readonly string[]) => DATA.test(campos[0] ?? '') && campos.length >= cabecalho.length - 1;
  const amostra: string[][] = [];
  for (let i = 1; i < linhas.length && amostra.length < 20; i++) {
    const campos = dividirCsv(linhas[i] as string, separador);
    if (ehMedicao(campos)) amostra.push(campos);
  }
  if (amostra.length === 0) return falha('O log do HWiNFO não tem nenhuma linha de medição.');

  const decimal = decimalDe(amostra);
  const colunas = acharColunas({ nomes: cabecalho, grupos });
  if (
    colunas.cpuUso.length === 0 &&
    colunas.gpuUso.length === 0 &&
    colunas.tempCpu.length === 0 &&
    colunas.tempGpu.length === 0
  ) {
    return falha(
      'Não achei as colunas da CPU e da GPU neste log do HWiNFO. Confira se os sensores da CPU e da GPU estavam ligados no log.',
    );
  }

  const valor = (campos: string[], idx: readonly number[]): number | null => {
    const i = idx[0];
    return i === undefined ? null : numeroDe(campos[i], decimal);
  };
  const maiorDe = (lista: readonly (number | null)[]): number | null =>
    maiorDaLista(lista.filter((n): n is number => n !== null));
  // v1.5.0: com `temperaturaGpuMaxima`, todas as colunas da temperatura da GPU e do hotspot (vale a maior).
  const todasTempGpu = opcoes.temperaturaGpuMaxima ? porApelido({ nomes: cabecalho, grupos }, apelidosDe('tempGpu')) : null;
  const todosHotspot = opcoes.temperaturaGpuMaxima ? porApelido({ nomes: cabecalho, grupos }, apelidosDe('hotspot')) : null;
  const maiorDasColunas = (campos: string[], idx: readonly number[]) => maiorDe(idx.map((i) => numeroDe(campos[i], decimal)));

  // Cada linha vira um ponto na hora, só com as colunas usadas (sem guardar as linhas inteiras).
  const serie: PontoLido[] = [];
  let inicio: Instante | null = null;
  let ultimoT = -Infinity;
  let ultimaDataHora: string | undefined;
  let cortadas = 0;
  for (let l = 1; l < linhas.length; l++) {
    const campos = dividirCsv(linhas[l] as string, separador);
    if (!DATA.test(campos[0] ?? '')) continue;
    if (!ehMedicao(campos)) {
      cortadas++;
      continue;
    }
    const instante = instanteDe(campos[0] ?? '', campos[1] ?? '');
    if (!instante) continue;
    inicio ??= instante;
    const t = (instante.ms - inicio.ms) / 1000;
    // Relógio voltando (horário mudou no meio do log): a linha fica de fora (menos na ordem do arquivo).
    if (t < ultimoT && !opcoes.ordemDoArquivo) continue;
    ultimoT = t;
    if (opcoes.ordemDoArquivo) ultimaDataHora = `${campos[0] ?? ''} ${campos[1] ?? ''}`;
    const tempDiscos = colunas.tempDisco.map((i) => numeroDe(campos[i], decimal));
    serie.push({
      t,
      cpuUso: valor(campos, colunas.cpuUso),
      gpuUso: valor(campos, colunas.gpuUso),
      tempCpu: valor(campos, colunas.tempCpu),
      tempGpu: todasTempGpu ? maiorDasColunas(campos, todasTempGpu) : valor(campos, colunas.tempGpu),
      hotspot: todosHotspot ? maiorDasColunas(campos, todosHotspot) : valor(campos, colunas.hotspot),
      pptCpu: valor(campos, colunas.pptCpu),
      potGpu: maiorDe(colunas.potGpu.map((i) => numeroDe(campos[i], decimal))),
      tempDiscoMax: maiorDe(tempDiscos),
      estrangCpu: colunas.estrangCpu.some((i) => simNao(campos[i])),
      tempDiscos,
    });
  }
  if (!inicio || serie.length === 0) return falha('As linhas do log do HWiNFO não têm data e hora que dê pra ler.');

  const avisos: string[] = [];
  const faltam = (Object.keys(colunas) as CampoHwinfo[]).filter((c) => colunas[c].length === 0);
  if (faltam.length > 0) {
    avisos.push(
      `O log não tem ${faltam.length === 1 ? 'a coluna' : 'as colunas'} de ${faltam
        .map((c) => ROTULO_CAMPO_HWINFO[c])
        .join(', ')}: os números que dependem ${faltam.length === 1 ? 'dela' : 'delas'} ficam de fora.`,
    );
  }
  if (cortadas > 0) {
    avisos.push(
      cortadas === 1
        ? 'A última linha do log estava cortada e ficou de fora.'
        : `${cortadas} linhas do log estavam cortadas e ficaram de fora.`,
    );
  }

  const inicioMs = inicio.ms;
  const marcas: MarcasTrechos = {};
  for (const [teste, quando] of Object.entries(opcoes.marcas ?? {}) as [keyof MarcasTrechos, Date][]) {
    // A marca é hora local; o log também (contado como UTC no instanteDe).
    const local = Date.UTC(
      quando.getFullYear(),
      quando.getMonth(),
      quando.getDate(),
      quando.getHours(),
      quando.getMinutes(),
      quando.getSeconds(),
      quando.getMilliseconds(),
    );
    marcas[teste] = (local - inicioMs) / 1000;
  }
  const intervalo = serie.length > 1 ? intervaloDe(serie) : null;
  // v0.12.0: de que trechos saem os números da CPU e da GPU (CPU-Z e FurMark 2, ou o Blender).
  const bateria = bateriaDaLeitura(opcoes);
  const carga = TRECHOS_DE_CARGA[bateria];
  // Os números saem com os limites sem arredondar (o ponto da ponta, como o pico do disco no fim do
  // CrystalDiskMark, fica dentro); a rodada guarda os limites arredondados.
  const brutos = opcoes.trechos
    ? trechosConferidos(opcoes.trechos, (serie[serie.length - 1] as PontoLido).t)
    : trechosBrutos(serie, marcas, intervalo ?? 0, bateria);
  const trechos = brutos.map((t) => ({ ...t, inicio: arredondar(t.inicio, 1), fim: arredondar(t.fim, 1) }));
  const trecho = (t: TesteTrecho) => brutos.find((x) => x.teste === t);

  for (const teste of [carga.cpu, carga.gpu, 'crystaldiskmark'] as const) {
    if (!trecho(teste)) {
      avisos.push(
        `Não achei o trecho ${NOME_TRECHO[teste]} no log (${QUEDA_TEXTO[teste]}): os números dele ficam de fora.`,
      );
    }
  }
  if (!trecho('parado')) {
    avisos.push('Não achei um trecho parado de pelo menos 30 s no log: a temperatura parada fica de fora.');
  }

  const valores: Record<string, number> = {};
  const por = (chave: string, v: number | null) => {
    if (v !== null) valores[chave] = v;
  };
  const parado = noTrecho(serie, trecho('parado'));
  por('tempParadoCpu', media(parado, 'tempCpu'));
  por('tempParadoGpu', media(parado, 'tempGpu'));
  // CPU: do CPU-Z (Clássica) ou do render na CPU (Blender).
  const naCpu = noTrecho(serie, trecho(carga.cpu));
  por('tempMaxCpu', maximo(naCpu, 'tempCpu'));
  por('tempMediaCpu', media(naCpu, 'tempCpu'));
  por('pptMaxCpu', maximo(naCpu, 'pptCpu'));
  // GPU: do FurMark 2 (Clássica) ou do render na GPU (Blender).
  const naGpu = noTrecho(serie, trecho(carga.gpu));
  por('tempMaxGpu', maximo(naGpu, 'tempGpu'));
  por('hotspotMaxGpu', maximo(naGpu, 'hotspot'));
  por('potMaxGpu', maximo(naGpu, 'potGpu'));
  por('tempMaxDisco', maximo(noTrecho(serie, trecho('crystaldiskmark')), 'tempDiscoMax'));
  // Estrangulamento: só nos trechos de carga. Sem nenhum trecho de carga achado, não há base pra
  // dizer que não estrangulou: fica ausente (como sem a coluna).
  const temCarga = trecho(carga.cpu) || trecho(carga.gpu) || trecho('crystaldiskmark');
  if (colunas.estrangCpu.length > 0 && temCarga) {
    const pontosDeCarga = [...naCpu, ...naGpu, ...noTrecho(serie, trecho('crystaldiskmark'))];
    valores.estrangulou = pontosDeCarga.some((p) => p.estrangCpu) ? 1 : 0;
  }

  const discos: string[] = [];
  for (const i of colunas.tempDisco) {
    const nomeDisco = nomeDoDisco(grupos[i] ?? '');
    if (nomeDisco && !discos.includes(nomeDisco)) discos.push(nomeDisco);
  }
  const nomeColuna = (idx: readonly number[]) => (idx[0] === undefined ? null : (cabecalho[idx[0]] ?? null));

  return {
    ok: true,
    valores,
    avisos,
    detalhes: {
      serie: reduzirSerie(serie),
      trechos,
      inicio: inicio.iso,
      duracaoS: arredondar((serie[serie.length - 1] as PontoLido).t, 1),
      pontos: serie.length,
      intervaloS: intervalo === null ? null : arredondar(intervalo, 1),
      colunas: {
        cpuUso: nomeColuna(colunas.cpuUso),
        tempCpu: nomeColuna(colunas.tempCpu),
        pptCpu: nomeColuna(colunas.pptCpu),
        estrangCpu: nomeColuna(colunas.estrangCpu),
        gpuUso: nomeColuna(colunas.gpuUso),
        tempGpu: nomeColuna(colunas.tempGpu),
        hotspot: nomeColuna(colunas.hotspot),
        potGpu: nomeColuna(colunas.potGpu),
        tempDisco: nomeColuna(colunas.tempDisco),
      },
      discos,
      ...(ultimaDataHora !== undefined ? { ultimaDataHora } : {}),
    },
  };
}

/**
 * Os trechos conferidos à mão: um por teste (o último vence), dentro do log, com início antes do fim,
 * na ordem do log e com a confiança alta (a pessoa conferiu).
 */
function trechosConferidos(trechos: readonly TrechoBateria[], duracao: number): TrechoBateria[] {
  const porTeste = new Map<TesteTrecho, TrechoBateria>();
  for (const t of trechos) {
    const inicio = Math.max(0, Math.min(t.inicio, duracao));
    const fim = Math.max(0, Math.min(t.fim, duracao));
    if (!Number.isFinite(inicio) || !Number.isFinite(fim) || fim <= inicio) continue;
    porTeste.set(t.teste, { teste: t.teste, inicio, fim, confianca: 'alta' });
  }
  return [...porTeste.values()].sort((a, b) => a.inicio - b.inicio);
}

/** O arquivo tem cara de log do HWiNFO (1ª linha "Date,Time,…")? Pro `reconhecer`. */
export function pareceHwinfo(texto: string): boolean {
  const primeira = linhasDe(texto.slice(0, 64 * 1024))[0] ?? '';
  const campos = dividirCsv(primeira, separadorDe(primeira));
  return /^(date|data)$/i.test(campos[0] ?? '') && /^(time|hora)$/i.test(campos[1] ?? '') && campos.length > 3;
}
