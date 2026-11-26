import type { IdBateria } from '../../domain/tipos';

/** O que já foi feito com um teste (ou jogo) nesta rodada. */
export type Estado = 'pendente' | 'importado' | 'digitado';

export const ROTULO_ESTADO: Record<Estado, string> = {
  pendente: 'pendente',
  importado: 'importado',
  digitado: 'digitado',
};

/**
 * Rótulo do estado. v0.8.0: os números do arquivo são lidos de verdade (no navegador e no desktop);
 * importado e corrigido à mão vira "importado · editado".
 */
export function rotuloEstado(estado: Estado, editado = false): string {
  return estado === 'importado' && editado ? 'importado · editado' : ROTULO_ESTADO[estado];
}

/** Campo numérico de "Digitar resultado". */
export interface CampoBench {
  chave: string;
  rotulo: string;
  unidade?: string;
  /** Explicação curta da métrica (title do rótulo e texto pra leitor de tela). */
  dica?: string;
}

export interface ItemBateria {
  id: IdBateria;
  nome: string;
  mede: string;
  /** Formato do arquivo que dá pra importar; null quando só dá pra digitar. */
  importa: { rotulo: string; aceita: string } | null;
  /** Sem arquivo (CPU-Z): onde ler os números pra digitar. */
  comoDigitar?: string;
  campos: readonly CampoBench[];
}

/**
 * A bateria, na ordem em que roda. O Cyberpunk 2077 saiu daqui na v0.4.0 (virou um jogo acompanhado)
 * e o Cinebench 2024 na v0.8.0 (o processador fica só com o CPU-Z).
 */
export const BATERIA: readonly ItemBateria[] = [
  {
    id: 'hwinfo',
    nome: 'HWiNFO',
    mede: 'Log de sensores (temperatura, uso e consumo) durante toda a bateria. Inicie antes de tudo e só pare depois do último teste.',
    importa: { rotulo: 'CSV', aceita: '.csv' },
    campos: [
      { chave: 'tempMaxCpu', rotulo: 'Temperatura máx. da CPU', unidade: '°C' },
      { chave: 'tempMaxGpu', rotulo: 'Temperatura máx. da GPU', unidade: '°C' },
    ],
  },
  {
    id: 'cpuz',
    nome: 'CPU-Z bench',
    mede: 'Desempenho da CPU em single e multi thread.',
    importa: null,
    comoDigitar:
      'O CPU-Z não grava a pontuação do Bench em arquivo: na aba Bench, rode o "Bench CPU" e digite os números de "This Processor" (single e multi).',
    campos: [
      { chave: 'single', rotulo: 'Single', unidade: 'pts' },
      { chave: 'multi', rotulo: 'Multi', unidade: 'pts' },
    ],
  },
  {
    id: 'furmark2',
    nome: 'FurMark 2',
    mede: 'Desempenho e temperatura da GPU sob carga pesada (OpenGL, 1920×1080, 60 s).',
    importa: { rotulo: '_scores.csv', aceita: '.csv' },
    campos: [
      { chave: 'pontos', rotulo: 'Pontos', unidade: 'pts' },
      { chave: 'fpsMedio', rotulo: 'FPS médio', unidade: 'FPS' },
    ],
  },
  {
    id: 'crystaldiskmark',
    nome: 'CrystalDiskMark',
    mede: 'Velocidade de leitura e escrita do armazenamento (1 GiB, 3 passadas).',
    importa: { rotulo: 'TXT', aceita: '.txt' },
    campos: [
      { chave: 'leituraSeq', rotulo: 'Leitura sequencial', unidade: 'MB/s' },
      { chave: 'escritaSeq', rotulo: 'Escrita sequencial', unidade: 'MB/s' },
      { chave: 'leitura4k', rotulo: 'Leitura 4K', unidade: 'MB/s' },
      { chave: 'escrita4k', rotulo: 'Escrita 4K', unidade: 'MB/s' },
    ],
  },
];

/**
 * Rótulo e unidade de cada número lido de um arquivo (os campos digitáveis e os que só vêm do
 * arquivo), na ordem em que aparecem embaixo do item. `estrangulou` é sim/não.
 */
export const NUMEROS_LIDOS: Partial<Record<IdBateria, readonly CampoBench[]>> = {
  hwinfo: [
    { chave: 'tempParadoCpu', rotulo: 'CPU parada', unidade: '°C' },
    { chave: 'tempParadoGpu', rotulo: 'GPU parada', unidade: '°C' },
    { chave: 'tempMaxCpu', rotulo: 'Temperatura máx. da CPU', unidade: '°C' },
    { chave: 'tempMediaCpu', rotulo: 'Temperatura média da CPU', unidade: '°C' },
    { chave: 'pptMaxCpu', rotulo: 'Potência máx. da CPU', unidade: 'W' },
    { chave: 'tempMaxGpu', rotulo: 'Temperatura máx. da GPU', unidade: '°C' },
    { chave: 'hotspotMaxGpu', rotulo: 'Hotspot máx. da GPU', unidade: '°C' },
    { chave: 'potMaxGpu', rotulo: 'Potência máx. da GPU', unidade: 'W' },
    { chave: 'tempMaxDisco', rotulo: 'Temperatura máx. do disco', unidade: '°C' },
    { chave: 'estrangulou', rotulo: 'Estrangulamento térmico' },
  ],
  furmark2: [
    { chave: 'pontos', rotulo: 'Pontos', unidade: 'pts' },
    { chave: 'fpsMedio', rotulo: 'FPS médio', unidade: 'FPS' },
    { chave: 'fpsMin', rotulo: 'FPS mínimo', unidade: 'FPS' },
    { chave: 'tempMaxGpu', rotulo: 'Temperatura máx. da GPU', unidade: '°C' },
  ],
  crystaldiskmark: [
    { chave: 'leituraSeq', rotulo: 'Leitura sequencial', unidade: 'MB/s' },
    { chave: 'escritaSeq', rotulo: 'Escrita sequencial', unidade: 'MB/s' },
    { chave: 'leitura4k', rotulo: 'Leitura 4K', unidade: 'MB/s' },
    { chave: 'escrita4k', rotulo: 'Escrita 4K', unidade: 'MB/s' },
  ],
};
