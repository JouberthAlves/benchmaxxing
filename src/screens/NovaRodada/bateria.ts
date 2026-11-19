import type { IdBench } from '../../domain/tipos';

export interface CampoBench {
  chave: string;
  rotulo: string;
  tipo: 'numero' | 'select';
  unidade?: string;
  opcoes?: readonly string[];
  /** Opção já escolhida no select. */
  padrao?: string;
}

export interface ItemBateria {
  id: IdBench;
  nome: string;
  mede: string;
  /** Formato do arquivo que dá pra importar; null quando só dá pra digitar. */
  importa: { rotulo: string; aceita: string } | null;
  /** Fora da nota (Cyberpunk): não conta como teste faltando. */
  foraDaNota?: boolean;
  campos: readonly CampoBench[];
}

export const PRESETS_CYBERPUNK = ['Baixo', 'Médio', 'Alto', 'Ultra', 'Ray tracing: baixo', 'Ray tracing: ultra'] as const;
export const RESOLUCOES_CYBERPUNK = ['1080p', '1440p', '4K'] as const;

/** A bateria, na ordem em que roda. */
export const BATERIA: readonly ItemBateria[] = [
  {
    id: 'hwinfo',
    nome: 'HWiNFO',
    mede: 'Log de sensores (temperatura, clock e consumo) durante toda a bateria. Inicie antes de tudo.',
    importa: { rotulo: 'CSV', aceita: '.csv' },
    campos: [
      { chave: 'tempMaxCpu', rotulo: 'Temperatura máx. da CPU', tipo: 'numero', unidade: '°C' },
      { chave: 'tempMaxGpu', rotulo: 'Temperatura máx. da GPU', tipo: 'numero', unidade: '°C' },
    ],
  },
  {
    id: 'cinebench2024',
    nome: 'Cinebench 2024',
    mede: 'Desempenho da CPU renderizando, em multi e single.',
    importa: null,
    campos: [
      { chave: 'multi', rotulo: 'Pontos multi', tipo: 'numero', unidade: 'pts' },
      { chave: 'single', rotulo: 'Pontos single', tipo: 'numero', unidade: 'pts' },
    ],
  },
  {
    id: 'cpuz',
    nome: 'CPU-Z bench',
    mede: 'Desempenho da CPU em single e multi thread.',
    importa: { rotulo: 'TXT', aceita: '.txt' },
    campos: [
      { chave: 'single', rotulo: 'Single', tipo: 'numero', unidade: 'pts' },
      { chave: 'multi', rotulo: 'Multi', tipo: 'numero', unidade: 'pts' },
    ],
  },
  {
    id: 'furmark2',
    nome: 'FurMark 2',
    mede: 'Desempenho e temperatura da GPU sob carga pesada.',
    importa: { rotulo: 'CSV', aceita: '.csv' },
    campos: [
      { chave: 'pontos', rotulo: 'Pontos', tipo: 'numero', unidade: 'pts' },
      { chave: 'fpsMedio', rotulo: 'FPS médio', tipo: 'numero', unidade: 'FPS' },
    ],
  },
  {
    id: 'crystaldiskmark',
    nome: 'CrystalDiskMark',
    mede: 'Velocidade de leitura e escrita do armazenamento.',
    importa: { rotulo: 'TXT', aceita: '.txt' },
    campos: [
      { chave: 'leituraSeq', rotulo: 'Leitura sequencial', tipo: 'numero', unidade: 'MB/s' },
      { chave: 'escritaSeq', rotulo: 'Escrita sequencial', tipo: 'numero', unidade: 'MB/s' },
      { chave: 'leitura4k', rotulo: 'Leitura 4K', tipo: 'numero', unidade: 'MB/s' },
      { chave: 'escrita4k', rotulo: 'Escrita 4K', tipo: 'numero', unidade: 'MB/s' },
    ],
  },
  {
    id: 'cyberpunk',
    nome: 'Cyberpunk 2077',
    mede: 'FPS de verdade em jogo. Opcional e fora da nota: serve pra conferir o FPS estimado.',
    importa: { rotulo: 'summary.json', aceita: '.json' },
    foraDaNota: true,
    campos: [
      { chave: 'fpsMedio', rotulo: 'FPS médio', tipo: 'numero', unidade: 'FPS' },
      { chave: 'fpsMinimo', rotulo: 'FPS mínimo', tipo: 'numero', unidade: 'FPS' },
      { chave: 'preset', rotulo: 'Preset', tipo: 'select', opcoes: PRESETS_CYBERPUNK, padrao: 'Alto' },
      { chave: 'resolucao', rotulo: 'Resolução', tipo: 'select', opcoes: RESOLUCOES_CYBERPUNK, padrao: '1080p' },
    ],
  },
];
