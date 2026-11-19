export type TipoPeca = 'cpu' | 'gpu' | 'armazenamento' | 'ram' | 'fonte' | 'placa';

/** Itens que recebem nota: as peças mais a temperatura. */
export type TipoNota = TipoPeca | 'temperatura';

export interface Peca {
  tipo: TipoPeca;
  nome: string;
  detalhes: Record<string, string>;
}

export type TipoArmazenamento = 'NVMe' | 'SATA SSD' | 'HD';

export interface Armazenamento {
  nome: string;
  tipo: TipoArmazenamento;
  gb: number;
}

export interface Specs {
  cpu: Peca;
  gpu: Peca;
  placa: Peca;
  fonte: { watts: number; certificacao: string };
  ram: { gb: number; mhz: number; modulos: number; ddr: 'DDR4' };
  armazenamento: Armazenamento[];
}

export type IdBench = 'cinebench2024' | 'cpuz' | 'furmark2' | 'crystaldiskmark' | 'hwinfo' | 'cyberpunk';

export interface ResultadoBench {
  bench: IdBench;
  origem: 'importado' | 'digitado';
  valores: Record<string, number>;
  /** Valores que não são número (preset e resolução do Cyberpunk). */
  textos?: Record<string, string>;
  arquivo?: string;
}

export interface Condicoes {
  gabineteFechado: boolean;
  planoEnergia: string;
  versaoDriverGpu: string;
  perfilBios: string;
  ambienteC?: number;
  programasFechados: boolean;
}

export interface Rodada {
  id: string;
  /** Data ISO (AAAA-MM-DD). */
  data: string;
  nome: string;
  condicoes: Condicoes;
  resultados: ResultadoBench[];
  completa: boolean;
}

export interface NotaPeca {
  tipo: TipoNota;
  /** 0 a 10.000 */
  nota: number;
  peso: number;
  explicacao: string;
}

export type FaixaBuild = 'entrada' | 'médio' | 'alto' | 'entusiasta' | 'topo';

export interface Build {
  id: string;
  nome: string;
  faixa: FaixaBuild;
  pecas: Peca[];
  nota: number;
  fontes: string[];
  /** Build que define o topo da escala (10.000). */
  referencia?: boolean;
}

export type Resolucao = '1080p' | '1440p' | '4K';

export interface FpsFaixa {
  jogo: string;
  resolucao: Resolucao;
  preset: string;
  min: number;
  max: number;
}
