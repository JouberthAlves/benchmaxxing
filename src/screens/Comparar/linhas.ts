/** Linhas da tabela "valores medidos" do Comparar (exemplo e dados reais). */
import { notaDaRodada, valorBench } from '../../data/derivados';
import type { IdBench, Rodada } from '../../domain/tipos';

export interface LinhaComparacao {
  rotulo: string;
  unidade: string;
  /** Temperatura: menor é melhor. */
  menorMelhor?: boolean;
  /** De onde vem o valor (bench e chave do campo); a nota geral não tem. */
  campo?: { bench: IdBench; chave: string };
  valor: (r: Rodada) => number | null;
}

function linha(rotulo: string, unidade: string, bench: IdBench, chave: string, menorMelhor?: boolean): LinhaComparacao {
  return {
    rotulo,
    unidade,
    ...(menorMelhor ? { menorMelhor } : {}),
    campo: { bench, chave },
    valor: (r) => valorBench(r, bench, chave),
  };
}

const CPUZ: readonly LinhaComparacao[] = [
  linha('CPU-Z multi', 'pts', 'cpuz', 'multi'),
  linha('CPU-Z single', 'pts', 'cpuz', 'single'),
];

/** v0.8.0: o Cinebench 2024 saiu da bateria; as linhas dele só aparecem pra rodada antiga que tem. */
export const LINHAS_CINEBENCH: readonly LinhaComparacao[] = [
  linha('Cinebench 2024 multi', 'pts', 'cinebench2024', 'multi'),
  linha('Cinebench 2024 single', 'pts', 'cinebench2024', 'single'),
];

const TEMPERATURAS: readonly LinhaComparacao[] = [
  linha('Temperatura máx. CPU', '°C', 'hwinfo', 'tempMaxCpu', true),
  linha('Temperatura máx. GPU', '°C', 'hwinfo', 'tempMaxGpu', true),
];

/** Com dados de exemplo: como na v0.6.0 (com a nota geral), sem o Cinebench (v0.8.0). */
export const LINHAS: readonly LinhaComparacao[] = [
  ...CPUZ,
  linha('FurMark 2 pontos', 'pts', 'furmark2', 'pontos'),
  linha('CrystalDiskMark leitura seq.', 'MB/s', 'crystaldiskmark', 'leituraSeq'),
  linha('CrystalDiskMark escrita seq.', 'MB/s', 'crystaldiskmark', 'escritaSeq'),
  ...TEMPERATURAS,
  { rotulo: 'Nota geral', unidade: '', valor: (r) => notaDaRodada(r.id) },
];

/**
 * Com dados reais (v0.7.0): todos os valores que a bateria pede pra digitar (a nota geral só existe
 * na 0.9.0), inclusive o FPS médio do FurMark 2 e o 4K do CrystalDiskMark.
 */
export const LINHAS_REAIS: readonly LinhaComparacao[] = [
  ...CPUZ,
  linha('Blender CPU', 'amostras/min', 'blenderCpu', 'pontuacao'),
  linha('Blender GPU', 'amostras/min', 'blenderGpu', 'pontuacao'),
  linha('FurMark 2 pontos', 'pts', 'furmark2', 'pontos'),
  linha('FurMark 2 FPS médio', 'FPS', 'furmark2', 'fpsMedio'),
  linha('CrystalDiskMark leitura seq.', 'MB/s', 'crystaldiskmark', 'leituraSeq'),
  linha('CrystalDiskMark escrita seq.', 'MB/s', 'crystaldiskmark', 'escritaSeq'),
  linha('CrystalDiskMark leitura 4K', 'MB/s', 'crystaldiskmark', 'leitura4k'),
  linha('CrystalDiskMark escrita 4K', 'MB/s', 'crystaldiskmark', 'escrita4k'),
  ...TEMPERATURAS,
];

/** As linhas reais pras rodadas escolhidas: com as do Cinebench na frente quando alguma é de antes da 0.8.0. */
export function linhasReaisPara(rodadas: readonly (Rodada | undefined)[]): readonly LinhaComparacao[] {
  const temCinebench = rodadas.some((r) => r?.resultados.some((x) => x.bench === 'cinebench2024'));
  return temCinebench ? [...LINHAS_CINEBENCH, ...LINHAS_REAIS] : LINHAS_REAIS;
}
