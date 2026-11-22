import type { IdBench } from '../../domain/tipos';

/** O que já foi feito com um teste (ou jogo) nesta rodada. */
export type Estado = 'pendente' | 'importado' | 'digitado';

export const ROTULO_ESTADO: Record<Estado, string> = {
  pendente: 'pendente',
  importado: 'importado (exemplo)',
  digitado: 'digitado',
};

/**
 * Rótulo do estado. No navegador o arquivo não é guardado ("importado (exemplo)"); no desktop
 * (v0.7.0) o original vai pra pasta da rodada ("importado").
 */
export function rotuloEstado(estado: Estado, arquivoDeExemplo: boolean): string {
  return estado === 'importado' && !arquivoDeExemplo ? 'importado' : ROTULO_ESTADO[estado];
}

/** Desktop (v0.7.0): o arquivo fica guardado, mas os números dele só são lidos a partir da 0.8.0. */
export const NOTA_ARQUIVO_GUARDADO =
  'O arquivo original fica guardado na pasta da rodada. Os números dele entram na versão 0.8.0: por enquanto, digite o resultado também.';

/** Campo numérico de "Digitar resultado". */
export interface CampoBench {
  chave: string;
  rotulo: string;
  unidade?: string;
  /** Explicação curta da métrica (title do rótulo e texto pra leitor de tela). */
  dica?: string;
}

export interface ItemBateria {
  id: IdBench;
  nome: string;
  mede: string;
  /** Formato do arquivo que dá pra importar; null quando só dá pra digitar. */
  importa: { rotulo: string; aceita: string } | null;
  campos: readonly CampoBench[];
}

/** A bateria, na ordem em que roda. O Cyberpunk 2077 saiu daqui na v0.4.0: virou um jogo acompanhado. */
export const BATERIA: readonly ItemBateria[] = [
  {
    id: 'hwinfo',
    nome: 'HWiNFO',
    mede: 'Log de sensores (temperatura, clock e consumo) durante toda a bateria. Inicie antes de tudo.',
    importa: { rotulo: 'CSV', aceita: '.csv' },
    campos: [
      { chave: 'tempMaxCpu', rotulo: 'Temperatura máx. da CPU', unidade: '°C' },
      { chave: 'tempMaxGpu', rotulo: 'Temperatura máx. da GPU', unidade: '°C' },
    ],
  },
  {
    id: 'cinebench2024',
    nome: 'Cinebench 2024',
    mede: 'Desempenho da CPU renderizando, em multi e single.',
    importa: null,
    campos: [
      { chave: 'multi', rotulo: 'Pontos multi', unidade: 'pts' },
      { chave: 'single', rotulo: 'Pontos single', unidade: 'pts' },
    ],
  },
  {
    id: 'cpuz',
    nome: 'CPU-Z bench',
    mede: 'Desempenho da CPU em single e multi thread.',
    importa: { rotulo: 'TXT', aceita: '.txt' },
    campos: [
      { chave: 'single', rotulo: 'Single', unidade: 'pts' },
      { chave: 'multi', rotulo: 'Multi', unidade: 'pts' },
    ],
  },
  {
    id: 'furmark2',
    nome: 'FurMark 2',
    mede: 'Desempenho e temperatura da GPU sob carga pesada.',
    importa: { rotulo: 'CSV', aceita: '.csv' },
    campos: [
      { chave: 'pontos', rotulo: 'Pontos', unidade: 'pts' },
      { chave: 'fpsMedio', rotulo: 'FPS médio', unidade: 'FPS' },
    ],
  },
  {
    id: 'crystaldiskmark',
    nome: 'CrystalDiskMark',
    mede: 'Velocidade de leitura e escrita do armazenamento.',
    importa: { rotulo: 'TXT', aceita: '.txt' },
    campos: [
      { chave: 'leituraSeq', rotulo: 'Leitura sequencial', unidade: 'MB/s' },
      { chave: 'escritaSeq', rotulo: 'Escrita sequencial', unidade: 'MB/s' },
      { chave: 'leitura4k', rotulo: 'Leitura 4K', unidade: 'MB/s' },
      { chave: 'escrita4k', rotulo: 'Escrita 4K', unidade: 'MB/s' },
    ],
  },
];
