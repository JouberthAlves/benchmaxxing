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

/** v0.7.0: DDR5 é aceita (lida do PC), mas ainda sem nota: a base é só DDR4. */
export type TipoDdr = 'DDR4' | 'DDR5';

export interface Specs {
  cpu: Peca;
  gpu: Peca;
  placa: Peca;
  fonte: { watts: number; certificacao: string };
  ram: { gb: number; mhz: number; modulos: number; ddr: TipoDdr };
  armazenamento: Armazenamento[];
}

/** v0.4.0: o Cyberpunk 2077 saiu da bateria e virou um jogo acompanhado (ver MedicaoJogo). */
export type IdBench = 'cinebench2024' | 'cpuz' | 'furmark2' | 'crystaldiskmark' | 'hwinfo';

export interface ResultadoBench {
  bench: IdBench;
  origem: 'importado' | 'digitado';
  valores: Record<string, number>;
  arquivo?: string;
}

export interface Condicoes {
  gabineteFechado: boolean;
  planoEnergia: string;
  versaoDriverGpu: string;
  perfilBios: string;
  ambienteC?: number;
  programasFechados: boolean;
  /** v0.7.0: versão e build do Windows, preenchida sozinha no desktop. */
  windows?: string;
  /** v0.7.0: "Versão do programa" de cada teste da bateria, quando a pessoa preencheu. */
  versoesProgramas?: Partial<Record<IdBench, string>>;
}

export interface Rodada {
  id: string;
  /** Data ISO: AAAA-MM-DD nos exemplos; com hora e fuso nas rodadas salvas (v0.7.0). */
  data: string;
  nome: string;
  condicoes: Condicoes;
  resultados: ResultadoBench[];
  completa: boolean;
  /** Jogos acompanhados medidos nesta rodada (fora da nota). */
  jogos?: MedicaoJogo[];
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

/* ------------------------------------------------------------------ */
/* v0.4.0: perfil e jogos acompanhados                                 */
/* ------------------------------------------------------------------ */

/** Jogo que o usuário acompanha de rodada em rodada (fora da nota). */
export interface JogoAcompanhado {
  id: string;
  nome: string;
  resolucao: Resolucao;
  preset: string;
  /** O que foi medido: "benchmark do jogo", "mapa de benchmark da comunidade"… (até 80 caracteres). */
  trecho: string;
}

/** FPS de um jogo acompanhado numa rodada. */
export interface MedicaoJogo {
  jogoId: string;
  /** Nome do jogo quando foi medido: o Comparar mostra esse nome mesmo depois de "Parar de acompanhar". */
  nome: string;
  origem: 'importado' | 'digitado';
  resolucao: Resolucao;
  preset: string;
  fpsMedio: number;
  /** 1% low: média do 1% de quadros mais lentos. */
  low1: number;
  /** 0,1% low: média do 0,1% de quadros mais lentos. */
  low01: number;
  minimo: number;
  arquivo?: string;
}

/**
 * Peças do perfil: o formato de `Specs` (com `armazenamento[]`), mas placa-mãe e fonte podem
 * ficar pra depois (null = "não sei"), como a boas-vindas permite.
 */
export type SpecsPerfil = Omit<Specs, 'placa' | 'fonte'> & {
  placa: Peca | null;
  fonte: Specs['fonte'] | null;
};

export interface Perfil {
  /** Versão do formato gravado (hoje 1). Perfil sem versão é migrado ao ler (ver migrarPerfil). */
  versao?: 1;
  /** 3 letras de A a Z. */
  iniciais: string;
  specs: SpecsPerfil;
  jogos: JogoAcompanhado[];
  boasVindasConcluida: boolean;
  /** true quando as peças vieram do PC de exemplo (mostra o selo EXEMPLO). */
  specsDeExemplo?: boolean;
}
