import type { TipoBateria, TipoDispositivoGpu } from './blender/tipos';

/** v0.12.0: a bateria de testes (a Clássica ou a Blender), daqui pra quem já importa os tipos da raiz. */
export type { TipoBateria } from './blender/tipos';

export type TipoPeca = 'cpu' | 'gpu' | 'armazenamento' | 'ram' | 'fonte' | 'placa';

/** Itens que recebem nota: as peças mais a temperatura. */
export type TipoNota = TipoPeca | 'temperatura';

export interface Peca {
  tipo: TipoPeca;
  nome: string;
  /**
   * Texto de cada linha do Meu PC. Chaves com papel na nota (v0.9.0): `deviceId` da GPU ("10DE:2504",
   * lido do Windows) e `chipset` da placa ("B550").
   */
  detalhes: Record<string, string>;
  /** v0.9.0: id da peça na base de peças (casado com o nome lido ou escolhido na busca). */
  baseId?: string;
}

export type TipoArmazenamento = 'NVMe' | 'SATA SSD' | 'HD';

export interface Armazenamento {
  nome: string;
  tipo: TipoArmazenamento;
  gb: number;
  /** v0.9.0: id do disco na base de peças (casado com o nome lido ou escolhido na busca). */
  baseId?: string;
}

/** v0.9.0: DDR4 e DDR5 têm nota (a RAM é pontuada por quantidade, velocidade e canais). */
export type TipoDdr = 'DDR4' | 'DDR5';

export interface Specs {
  cpu: Peca;
  gpu: Peca;
  placa: Peca;
  fonte: { watts: number; certificacao: string };
  ram: { gb: number; mhz: number; modulos: number; ddr: TipoDdr };
  armazenamento: Armazenamento[];
}

/** v0.12.0: o Blender no processador e na placa de vídeo (os `BENCH_BLENDER` de `blender/tipos.ts`). */
export type IdBenchBlender = 'blender-cpu' | 'blender-gpu';

/**
 * v0.4.0: o Cyberpunk 2077 saiu da bateria e virou um jogo acompanhado (ver MedicaoJogo).
 * v0.8.0: o Cinebench 2024 saiu da bateria (processador só com o CPU-Z); 'cinebench2024' continua
 * aqui só pra ler rodada antiga (exemplo ou salva).
 * v0.12.0: os dois do Blender, que só aparecem nas rodadas da bateria Blender.
 */
export type IdBench = 'cinebench2024' | 'cpuz' | 'furmark2' | 'crystaldiskmark' | 'hwinfo' | IdBenchBlender;

/**
 * Os testes que a Nova rodada pede na bateria Clássica (v0.8.0): sem o Cinebench. v0.12.0: e sem o
 * Blender (os mapas por teste da Clássica continuam os mesmos 4).
 */
export type IdBateria = Exclude<IdBench, 'cinebench2024' | IdBenchBlender>;

/** v0.12.0: os testes que uma rodada da bateria Blender guarda (o Blender vira dois: CPU e GPU). */
export type IdBateriaBlender = 'hwinfo' | IdBenchBlender | 'crystaldiskmark';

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

/**
 * O teste a que cada trecho do log do HWiNFO pertence (`parado` = a base de temperatura). v0.12.0: o
 * render do Blender no processador e na placa de vídeo (os números saem deles como do CPU-Z e do FurMark).
 */
export type TesteTrecho = 'parado' | 'cpuz' | 'furmark' | 'crystaldiskmark' | 'blender-cpu' | 'blender-gpu';

/** Trecho do log achado pra um teste, em segundos desde o início do log. */
export interface TrechoBateria {
  teste: TesteTrecho;
  inicio: number;
  fim: number;
  /** baixa = achado sem a marca do teste (ou fora do padrão esperado). */
  confianca: 'alta' | 'baixa';
}

/**
 * v0.12.0: de onde saiu um resultado do Blender rodado pelo app (`blender-cpu`/`blender-gpu`). O
 * digitado não tem (a pessoa só digita as amostras por minuto).
 */
export interface InfoBlender {
  /** O dispositivo como o launcher disse, sem " (Display)" ("AMD Ryzen 7 5700X 8-Core Processor"). */
  dispositivo: string;
  /** O `--device-type`: CPU no `blender-cpu`; OPTIX, HIP ou ONEAPI no `blender-gpu`. */
  backend: 'CPU' | TipoDispositivoGpu;
  /** A versão do Blender que rodou ("4.5.0"). */
  versao: string;
}

export interface ResultadoBench {
  bench: IdBench;
  /** v0.12.0: o Blender rodado pelo app grava `importado` (os números saem da saída do launcher). */
  origem: 'importado' | 'digitado';
  /**
   * v0.12.0, no Blender: as amostras por minuto de cada cena que terminou (`monster`, `junkshop`,
   * `classroom`) e `pontos` (a soma das 3), como o `valoresDoResultado`.
   */
  valores: Record<string, number>;
  arquivo?: string;
  /** v0.8.0, só do HWiNFO importado: a série reduzida do log (pro Comparar). */
  serie?: PontoSerie[];
  /** v0.8.0, só do HWiNFO importado: o trecho de cada teste no log. */
  trechos?: TrechoBateria[];
  /** v0.12.0, só no Blender rodado pelo app: o dispositivo, o backend e a versão do Blender. */
  blender?: InfoBlender;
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
  /**
   * v0.9.0: cópia das peças do perfil na hora de salvar (a nota é sempre recalculada com elas).
   * Rodadas de antes da 0.9.0 não têm: a nota usa o perfil atual.
   */
  pecas?: SpecsPerfil;
  /**
   * v0.12.0: a bateria da rodada (a do perfil na hora de salvar). Sem o campo: a Clássica (as rodadas
   * de antes da 0.12.0). Os resultados são sempre da bateria da rodada (a conferência recusa misturar).
   */
  bateria?: TipoBateria;
  /**
   * v0.14.0: os avisos da classe A (validade) aceitos com "Usar mesmo assim", pelo id (a Nota mostra
   * "rodada com ressalva"). Rodadas de antes da 0.14.0 não têm.
   */
  ressalvas?: string[];
  /** v0.14.0: as dicas com IA guardadas (pra não cobrar de novo); "Pedir de novo" troca. */
  dicasIa?: DicasIa;
}

/* ------------------------------------------------------------------ */
/* v0.14.0: avisos dispensados e dicas com IA                          */
/* ------------------------------------------------------------------ */

/**
 * v0.14.0: um aviso da classe B dispensado neste PC ("Já sei, não avisar de novo"): o id do aviso, o
 * número que o motivou na hora (null quando o aviso não tem número), a data ISO da dispensa e a peça
 * (um "o que mudou" que marca essa peça zera a dispensa; null = nenhuma).
 */
export interface AvisoDispensado {
  id: string;
  valor: number | null;
  data: string;
  peca: PecaAfetada | null;
}

/** v0.14.0: o quanto a IA confia num item (honesta: 'baixa' quando falta dado). */
export type ConfiancaIa = 'alta' | 'media' | 'baixa';

/** v0.14.0: um item das dicas com IA: o que viu → por que importa → o que fazer. */
export interface ItemDicaIa {
  titulo: string;
  viu: string;
  porque: string;
  fazer: string;
  confianca: ConfiancaIa;
}

/** v0.14.0: a peça que a IA aponta como gargalo. */
export type PecaGargalo = 'cpu' | 'gpu' | 'ram' | 'disco' | 'fonte' | 'placa' | 'refrigeracao';

/** v0.14.0: a resposta das dicas com IA, já conferida (`validarRespostaIa`). */
export interface RespostaIa {
  /** De 0 a 3 itens, do mais importante pro menos. */
  itens: ItemDicaIa[];
  gargalo: { peca: PecaGargalo; explicacao: string } | null;
  /** O id de um dos candidatos de upgrade enviados (`candidatosDeUpgrade`), ou null. */
  upgrade: { id: string; motivo: string } | null;
}

/**
 * v0.15.0: de quem é a IA das dicas (cada um com a sua chave, guardada à parte). A tabela com o nome, o
 * modelo e onde criar a chave é a `PROVEDORES_IA` (`domain/ia/provedor.ts`).
 */
export type ProvedorIa = 'anthropic' | 'openai' | 'google';

/** v0.14.0: as dicas guardadas na rodada: o modelo que respondeu, a data ISO e a resposta. */
export interface DicasIa {
  modelo: string;
  data: string;
  resposta: RespostaIa;
  /** v0.15.0: quem respondeu. Sem o campo (as dicas da 0.14.0): a Anthropic (`provedorDasDicas`). */
  provedor?: ProvedorIa;
}

/**
 * De onde veio a nota de uma peça (v0.9.0). medida = das medições da rodada (ou, em RAM, placa e
 * fonte, do perfil); pela-base = o teste faltou e o valor é a mediana pública do modelo; estimativa =
 * pela base, mas a métrica é estimativa; referencia = só nas builds (temperatura); sem-dado = nem
 * medição nem base: a peça fica fora da conta.
 */
export type SeloNota = 'medida' | 'pela-base' | 'estimativa' | 'referencia' | 'sem-dado';

/** Faixa da peça contra a média pública do modelo (v0.9.0). */
export type FaixaMedia = 'acima' | 'na-media' | 'abaixo' | 'muito-abaixo';

/**
 * Uma linha "acima ou abaixo da média" (CPU: single e multi; GPU; v0.14.0: disco em duas linhas, a
 * média dos deltas do sequencial e a do 4K, cada uma com os limites dela).
 */
export interface LinhaMedia {
  /** "Single", "Multi", "FurMark", "Blender", "Sequencial", "4K". */
  rotulo: string;
  delta: number;
  faixa: FaixaMedia;
  /** "Na média do Ryzen 7 5700X (+1%)", "14% acima da média"… */
  texto: string;
  /** Só em 'muito-abaixo' (o 4K do disco nunca chega lá). */
  aviso?: string;
}

export interface NotaPeca {
  tipo: TipoNota;
  /** 0 a 10.000 na escala; CPU e GPU passam de 10.000 (sem teto). Mínimo 1, exceto a temperatura. */
  nota: number;
  peso: number;
  explicacao: string;
  selo: SeloNota;
  detalhes: { rotulo: string; valor: string }[];
  /** Nome do modelo usado na conta (o do perfil, ou o da base). */
  modelo?: string;
  /** O selo mais fraco das métricas da base usadas ('fonte-unica' ou 'estimativa'); ausente se firme ou sem base. */
  seloBase?: 'fonte-unica' | 'estimativa';
  /** CPU, GPU e disco medidos e casados na base: a comparação com a média pública. */
  medias?: LinhaMedia[];
  /**
   * v0.9.1, só GPU dedicada medida e casada na base: "Melhor que 62% das GeForce RTX 3060 12 GB (300
   * resultados)" ou "Poucos resultados desta placa para comparar.".
   */
  entreIguais?: string;
  /** Avisos da peça ("Limite do processador não confirmado (usei 95 °C)"). */
  avisos?: string[];
  /**
   * De onde veio o número quando não foi a média pública do modelo: a linha "Classe …" do disco
   * (disco fora da base), o TDP/TBP das peças na base (fonte) ou a folga neutra (fonte, consumo
   * desconhecido). O `title` dos selos usa isso.
   */
  origemBase?: 'classe' | 'tdp' | 'folga-neutra';
}

/** v0.9.0: 'acima' = a build Threadripper, fora da escala ("+10.000"). */
export type FaixaBuild = 'entrada' | 'médio' | 'alto' | 'entusiasta' | 'topo' | 'acima';

export type Resolucao = '1080p' | '1440p' | '4K';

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
  /**
   * v0.11.0: o preset que o arquivo diz (o `presetName` do summary.json do Cyberpunk 2077: "High",
   * "Custom"…), que pode não ser o `preset` escolhido na Nova rodada. Digitado, só com o frames.csv ou
   * de antes da 0.11.0: não tem.
   */
  presetDoArquivo?: string;
  /** v0.11.0: o `rayTracingEnabled` do summary.json do Cyberpunk 2077. Sem o summary.json: não tem. */
  rayTracing?: boolean;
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

/**
 * Os temas (v0.10.0): mesmo layout, muda a cor, a logo e os detalhes. Padrão, Claro e OCCT só trocam as
 * cores; Cerejeira, Mangá, Garagem e Natureza têm arte, logo própria e um efeito no "maxx".
 */
export type IdTema = 'padrao' | 'claro' | 'occt' | 'cerejeira' | 'manga' | 'garagem' | 'natureza';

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
  /** v0.10.0: o tema escolhido no Meu PC (sem o campo: 'padrao'). Campo opcional: a versão continua 1. */
  tema?: IdTema;
  /**
   * v0.12.0: a bateria escolhida na aba Configurações (sem o campo: 'classica'). Campo opcional: a
   * versão continua 1.
   */
  bateria?: TipoBateria;
  /**
   * v0.14.0: os avisos da classe B dispensados neste PC ("Já sei, não avisar de novo"). Campo
   * opcional: a versão continua 1.
   */
  avisosDispensados?: AvisoDispensado[];
  /**
   * v0.15.0: a IA escolhida pras dicas, nas Configurações (sem o campo: a Anthropic, `provedorDoPerfil`).
   * Campo opcional: a versão continua 1.
   */
  provedorIa?: ProvedorIa;
  /**
   * v1.5.0: a chave "O Claude pode pedir testes" do cartão "Claude (MCP)" das Configurações (sem o campo:
   * desligada). Ligada, o Claude pode pedir o FurMark 2 pelo MCP, sempre com a confirmação no app. Campo
   * opcional: a versão continua 1.
   */
  claudePodePedirTestes?: boolean;
}
