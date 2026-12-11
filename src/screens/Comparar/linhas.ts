/** Linhas da tabela "valores medidos" do Comparar (exemplo e dados reais). */
import { valorBench } from '../../data/derivados';
import { avisoBateriasDiferentes } from '../../domain/blender/resultado';
import { bateriaDe } from '../../domain/perfil';
import { BENCH_DO_ALVO } from '../../domain/rodada';
import type { IdBench, Rodada, TipoNota } from '../../domain/tipos';

export interface LinhaComparacao {
  rotulo: string;
  unidade: string;
  /** Temperatura: menor é melhor. */
  menorMelhor?: boolean;
  /** De onde vem o valor (bench e chave do campo); a nota geral não tem. */
  campo?: { bench: IdBench; chave: string };
  valor: (r: Rodada) => number | null;
  /**
   * v0.12.0: a diferença em % só vale entre rodadas da mesma bateria (CPU, GPU e a nota geral: a
   * Clássica e a Blender medem com testes diferentes). Disco e temperatura não têm.
   */
  soMesmaBateria?: boolean;
  /**
   * v0.12.0, só nas linhas que juntam as duas baterias (CPU e GPU): o teste de cada rodada e a unidade
   * dele ("CPU-Z" em pts, "Blender" em amostras/min), mostrados antes do número.
   */
  teste?: (r: Rodada) => { nome: string; unidade: string };
}

function linha(
  rotulo: string,
  unidade: string,
  bench: IdBench,
  chave: string,
  opcoes: { menorMelhor?: boolean; soMesmaBateria?: boolean } = {},
): LinhaComparacao {
  return {
    rotulo,
    unidade,
    ...(opcoes.menorMelhor ? { menorMelhor: true } : {}),
    ...(opcoes.soMesmaBateria ? { soMesmaBateria: true } : {}),
    campo: { bench, chave },
    valor: (r) => valorBench(r, bench, chave),
  };
}

const CPUZ: readonly LinhaComparacao[] = [
  linha('CPU-Z multi', 'pts', 'cpuz', 'multi', { soMesmaBateria: true }),
  linha('CPU-Z single', 'pts', 'cpuz', 'single', { soMesmaBateria: true }),
];

/** v0.8.0: o Cinebench 2024 saiu da bateria; as linhas dele só aparecem pra rodada antiga que tem. */
export const LINHAS_CINEBENCH: readonly LinhaComparacao[] = [
  linha('Cinebench 2024 multi', 'pts', 'cinebench2024', 'multi', { soMesmaBateria: true }),
  linha('Cinebench 2024 single', 'pts', 'cinebench2024', 'single', { soMesmaBateria: true }),
];

const TEMPERATURAS: readonly LinhaComparacao[] = [
  linha('Temperatura máx. CPU', '°C', 'hwinfo', 'tempMaxCpu', { menorMelhor: true }),
  linha('Temperatura máx. GPU', '°C', 'hwinfo', 'tempMaxGpu', { menorMelhor: true }),
];

const DISCO_SEQ: readonly LinhaComparacao[] = [
  linha('CrystalDiskMark leitura seq.', 'MB/s', 'crystaldiskmark', 'leituraSeq'),
  linha('CrystalDiskMark escrita seq.', 'MB/s', 'crystaldiskmark', 'escritaSeq'),
];

const DISCO: readonly LinhaComparacao[] = [
  ...DISCO_SEQ,
  linha('CrystalDiskMark leitura 4K', 'MB/s', 'crystaldiskmark', 'leitura4k'),
  linha('CrystalDiskMark escrita 4K', 'MB/s', 'crystaldiskmark', 'escrita4k'),
];

/** Com dados de exemplo: como na v0.6.0, sem o Cinebench (v0.8.0). A nota geral entra no fim (`linhaNotaGeral`). */
export const LINHAS: readonly LinhaComparacao[] = [
  ...CPUZ,
  linha('FurMark 2 pontos', 'pts', 'furmark2', 'pontos', { soMesmaBateria: true }),
  ...DISCO_SEQ,
  ...TEMPERATURAS,
];

/**
 * v0.9.0: a linha "Nota geral" (a última da tabela, nos dois modos), com a nota calculada de cada
 * rodada (`nota`; null quando não há). v0.12.0: sem a % entre baterias diferentes (a nota de CPU e GPU
 * de cada uma sai de testes diferentes).
 */
export function linhaNotaGeral(nota: (r: Rodada) => number | null): LinhaComparacao {
  return { rotulo: 'Nota geral', unidade: '', valor: nota, soMesmaBateria: true };
}

/**
 * Com dados reais (v0.7.0): todos os valores que a bateria Clássica pede pra digitar, inclusive o FPS
 * médio do FurMark 2 e o 4K do CrystalDiskMark. A nota geral entra no fim (`linhaNotaGeral`).
 */
export const LINHAS_REAIS: readonly LinhaComparacao[] = [
  ...CPUZ,
  linha('FurMark 2 pontos', 'pts', 'furmark2', 'pontos', { soMesmaBateria: true }),
  linha('FurMark 2 FPS médio', 'FPS', 'furmark2', 'fpsMedio', { soMesmaBateria: true }),
  ...DISCO,
  ...TEMPERATURAS,
];

/** v0.12.0: a unidade do Blender (a pontuação é a soma das amostras por minuto das 3 cenas). */
export const UNIDADE_BLENDER = 'amostras/min';

/**
 * v0.12.0: as linhas reais de duas rodadas da bateria Blender (ou de uma só): a pontuação do Blender no
 * processador e na placa de vídeo, o disco e as temperaturas. A nota geral entra no fim.
 */
export const LINHAS_REAIS_BLENDER: readonly LinhaComparacao[] = [
  linha('Blender no processador', UNIDADE_BLENDER, BENCH_DO_ALVO.cpu, 'pontos', { soMesmaBateria: true }),
  linha('Blender na placa de vídeo', UNIDADE_BLENDER, BENCH_DO_ALVO.gpu, 'pontos', { soMesmaBateria: true }),
  ...DISCO,
  ...TEMPERATURAS,
];

/**
 * v0.12.0, rodadas de baterias diferentes (artboard "Leitura"): uma linha por peça com o teste de cada
 * rodada (CPU: o CPU-Z multi ou o Blender no processador; GPU: os pontos do FurMark 2 ou o Blender na
 * placa de vídeo), sem a %.
 */
function linhaDaPeca(peca: 'cpu' | 'gpu'): LinhaComparacao {
  const classica =
    peca === 'cpu'
      ? { bench: 'cpuz' as const, chave: 'multi', nome: 'CPU-Z' }
      : { bench: 'furmark2' as const, chave: 'pontos', nome: 'FurMark 2' };
  const deCadaUma = (r: Rodada) =>
    bateriaDe(r) === 'blender'
      ? { bench: BENCH_DO_ALVO[peca], chave: 'pontos', nome: 'Blender', unidade: UNIDADE_BLENDER }
      : { ...classica, unidade: 'pts' };
  return {
    rotulo: peca === 'cpu' ? 'CPU' : 'GPU',
    // A unidade de cada rodada vem do `teste` (a da Clássica fica de padrão).
    unidade: 'pts',
    soMesmaBateria: true,
    valor: (r) => {
      const t = deCadaUma(r);
      return valorBench(r, t.bench, t.chave);
    },
    teste: (r) => {
      const t = deCadaUma(r);
      return { nome: t.nome, unidade: t.unidade };
    },
  };
}

/** v0.12.0: as linhas reais de duas rodadas de baterias diferentes. A nota geral entra no fim. */
export const LINHAS_REAIS_MISTAS: readonly LinhaComparacao[] = [
  linhaDaPeca('cpu'),
  linhaDaPeca('gpu'),
  ...DISCO,
  ...TEMPERATURAS,
];

/**
 * As linhas reais pras rodadas escolhidas (v0.12.0: pela bateria de cada uma). Todas da Clássica: as
 * dela, com as do Cinebench na frente quando alguma é de antes da 0.8.0. Todas da Blender: as dela.
 * Baterias diferentes: CPU e GPU numa linha só por peça.
 */
export function linhasReaisPara(rodadas: readonly (Rodada | undefined)[]): readonly LinhaComparacao[] {
  const escolhidas = rodadas.filter((r): r is Rodada => r !== undefined);
  const baterias = new Set(escolhidas.map(bateriaDe));
  if (baterias.size > 1) return LINHAS_REAIS_MISTAS;
  if (baterias.has('blender')) return LINHAS_REAIS_BLENDER;
  const temCinebench = escolhidas.some((r) => r.resultados.some((x) => x.bench === 'cinebench2024'));
  return temCinebench ? [...LINHAS_CINEBENCH, ...LINHAS_REAIS] : LINHAS_REAIS;
}

/**
 * v0.12.0: as duas rodadas usaram baterias diferentes? O aviso do `avisoBateriasDiferentes` (rodada
 * sem o campo `bateria`: a Clássica), ou null (mesma bateria, ou uma rodada só).
 */
export function avisoDasBaterias(a: Rodada | undefined, b: Rodada | undefined): string | null {
  return a && b ? avisoBateriasDiferentes(bateriaDe(a), bateriaDe(b)) : null;
}

/** v0.12.0: a diferença em % desta linha vale entre as duas rodadas? Não nas de CPU, GPU e nota geral entre baterias diferentes. */
export function comPorcentagem(l: LinhaComparacao, a: Rodada, b: Rodada): boolean {
  return !l.soMesmaBateria || bateriaDe(a) === bateriaDe(b);
}

/**
 * v0.12.0: as peças que cada bateria mede com o próprio teste (CPU e GPU): nas barras da nota por peça,
 * entre baterias diferentes, elas ficam sem a %.
 */
export const PECAS_DA_BATERIA: readonly TipoNota[] = ['cpu', 'gpu'];
