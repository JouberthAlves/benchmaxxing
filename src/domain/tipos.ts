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

/**
 * v0.4.0: o Cyberpunk 2077 saiu da bateria e virou um jogo acompanhado (ver MedicaoJogo).
 * v0.8.0: o Cinebench 2024 saiu da bateria (processador só com o CPU-Z); 'cinebench2024' continua
 * aqui só pra ler rodada antiga (exemplo ou salva).
 */
export type IdBench = 'cinebench2024' | 'cpuz' | 'furmark2' | 'crystaldiskmark' | 'hwinfo' | IdBlender;

/** Os testes que a Nova rodada pede (v0.8.0): a bateria sem o Cinebench. */
export type IdBateria = 'cpuz' | 'furmark2' | 'crystaldiskmark' | 'hwinfo';

/** v0.9.0: Blender Benchmark rodado pelo app, na CPU ou na GPU (opcional; fora da regra de rodada completa). */
export type IdBlender = 'blenderCpu' | 'blenderGpu';

/** v0.9.0: de onde veio a medição do Blender (pra comparar com a base certa). */
export interface MedicaoBlender {
  /** CPU, OPTIX, HIP ou ONEAPI. */
  backend: string;
  versao: string;
  /** Nome do dispositivo como o Blender viu. */
  dispositivo: string;
}

/**
 * Um ponto do log do HWiNFO (v0.8.0): `t` em segundos desde o início do log; cada sensor em null
 * quando a coluna não existe no log (ou a célula veio vazia).
 */
export interface PontoSerie {
  t: number;
  cpuUso: number | null;
  gpuUso: number | null;
  tempCpu: number | null;
  tempGpu: number | null;
  hotspot: number | null;
  pptCpu: number | null;
  potGpu: number | null;
  tempDiscoMax: number | null;
  /** Estrangulamento térmico da CPU (HTC ou PROCHOT) nesse ponto. */
  estrangCpu: boolean;
}

/** O teste a que cada trecho do log do HWiNFO pertence (`parado` = a base de temperatura). */
export type TesteTrecho = 'parado' | 'cpuz' | 'furmark' | 'crystaldiskmark';

/** Trecho do log achado pra um teste, em segundos desde o início do log. */
export interface TrechoBateria {
  teste: TesteTrecho;
  inicio: number;
  fim: number;
  /** baixa = achado sem a marca do teste (ou fora do padrão esperado). */
  confianca: 'alta' | 'baixa';
}

export interface ResultadoBench {
  bench: IdBench;
  /** v0.9.0: `executado` = rodado pelo próprio app. */
  origem: 'importado' | 'digitado' | 'executado';
  valores: Record<string, number>;
  arquivo?: string;
  /** v0.8.0, só do HWiNFO importado: a série reduzida do log (pro Comparar). */
  serie?: PontoSerie[];
  /** v0.8.0, só do HWiNFO importado: o trecho de cada teste no log. */
  trechos?: TrechoBateria[];
  /** v0.9.0, só do Blender executado. */
  blender?: MedicaoBlender;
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

/** v0.8.0 (Parte 3): o tipo de cada mudança no "O que você mudou?" (rótulos em `domain/mudancas.ts`). */
export type TipoMudanca =
  | 'pastaTermica'
  | 'disco'
  | 'overclockBios'
  | 'driverWindows'
  | 'refrigeracao'
  | 'pecaNova'
  | 'limpeza'
  | 'outro';

/** As peças que uma mudança pode afetar (a pasta térmica pode ter sido trocada só na GPU). */
export type PecaAfetada = 'cpu' | 'gpu' | 'disco' | 'ram' | 'placa' | 'fonte' | 'fans';

export interface Mudanca {
  tipo: TipoMudanca;
  /** Ao menos uma, sem repetir. */
  pecas: PecaAfetada[];
  /** Texto livre, até 300 caracteres; obrigatório só no tipo "Outro". */
  detalhes?: string;
}

/**
 * O que mudou desde a última rodada. `linhaDeBase` = a primeira rodada; `nada` = "Nada mudou, só
 * quero medir de novo"; `lista` = de 1 a 10 mudanças.
 */
export type Mudancas = { tipo: 'linhaDeBase' } | { tipo: 'nada' } | { tipo: 'lista'; itens: Mudanca[] };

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
  /** v0.8.0 (Parte 3): o que mudou desde a última rodada. Rodadas antigas não têm; as novas sempre têm. */
  mudancas?: Mudancas;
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

/** Os programas da tela "Preparar a bateria" (v0.8.0). O Cyberpunk 2077 só aparece se for acompanhado. */
export type IdPreparacao = IdBateria | 'cyberpunk';

/**
 * O que a pessoa já deixou pronto na "Preparar a bateria" (v0.8.0). Campo opcional do perfil: a
 * versão do perfil continua 1.
 */
export interface Preparacao {
  /** Os programas marcados como "Já fiz". */
  feitos: IdPreparacao[];
  /** Pasta onde o log do HWiNFO é salvo (e onde a Nova rodada procura o log e o CrystalDiskMark). */
  pastaLogHwinfo?: string;
  /** "Concluir" na Preparar: ela não abre mais sozinha antes da primeira rodada. */
  concluida: boolean;
}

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
  /** v0.8.0: o que já foi preparado na "Preparar a bateria". */
  preparacao?: Preparacao;
}
