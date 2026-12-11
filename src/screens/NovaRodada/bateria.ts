import { VERSAO_BLENDER } from '../../domain/blender/tipos';
import type { IdBateria, IdBench, TipoBateria } from '../../domain/tipos';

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
  /** v0.9.1: a descrição curta, na linha do item fora da vez. */
  curta: string;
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
    curta: 'Log de sensores durante a bateria',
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
    curta: 'Processador, single e multi thread',
    importa: null,
    comoDigitar:
      'O CPU-Z não grava a pontuação do Bench em arquivo: na aba Bench, rode o "Bench CPU", anote os números de "This Processor" (single e multi), faça o "Stress CPU" de 10 minutos e só então digite os números.',
    campos: [
      { chave: 'single', rotulo: 'Single', unidade: 'pts' },
      { chave: 'multi', rotulo: 'Multi', unidade: 'pts' },
    ],
  },
  {
    id: 'furmark2',
    nome: 'FurMark 2',
    mede: 'Desempenho e temperatura da GPU sob carga pesada (OpenGL, 1920×1080, 60 s).',
    curta: 'Placa de vídeo, OpenGL 1080p, 60 s',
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
    curta: 'Disco, 1 GiB',
    importa: { rotulo: 'TXT', aceita: '.txt' },
    campos: [
      { chave: 'leituraSeq', rotulo: 'Leitura sequencial', unidade: 'MB/s' },
      { chave: 'escritaSeq', rotulo: 'Escrita sequencial', unidade: 'MB/s' },
      { chave: 'leitura4k', rotulo: 'Leitura 4K', unidade: 'MB/s' },
      { chave: 'escrita4k', rotulo: 'Escrita 4K', unidade: 'MB/s' },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* v0.12.0: a bateria do perfil (Clássica ou Blender)                  */
/* ------------------------------------------------------------------ */

/**
 * v0.12.0: um item do passo 2. Os da Clássica são os de `BATERIA`; na Blender, o CPU-Z e o FurMark 2
 * saem e entra o `blender` (um item na tela, dois resultados na rodada: `blender-cpu` e `blender-gpu`).
 */
export type IdItemBateria = IdBateria | 'blender';

/** v0.12.0: os itens de cada bateria, na ordem em que rodam (o "teste da vez" segue esta ordem). */
export const ITENS_DA_BATERIA: Readonly<Record<TipoBateria, readonly IdItemBateria[]>> = {
  classica: ['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark'],
  blender: ['hwinfo', 'blender', 'crystaldiskmark'],
};

/** v0.12.0: o item Blender (o app roda as cenas; no navegador e com os dados de exemplo, digitado). */
export const ITEM_BLENDER = {
  id: 'blender',
  nome: `Blender ${VERSAO_BLENDER}`,
  // Sem o "o app roda sozinho": no navegador e com os dados de exemplo, digita-se (o item põe a frase no desktop).
  mede: 'O processador e a placa de vídeo renderizando as 3 cenas do Blender Benchmark (monster, junkshop e classroom).',
  curta: 'Processador e placa de vídeo, 3 cenas em cada',
} as const;

/** v0.12.0: o título do passo 2 ("Bateria" na Clássica, como antes). */
export const TITULO_DO_PASSO_BATERIA: Readonly<Record<TipoBateria, string>> = {
  classica: 'Bateria',
  blender: 'Bateria Blender',
};

/** v0.12.0: o que cada bateria roda, numa linha (o passo 2 e a aba Configurações). */
export const TESTES_DA_BATERIA: Readonly<Record<TipoBateria, string>> = {
  classica: 'HWiNFO, CPU-Z, FurMark 2 e CrystalDiskMark.',
  blender: 'HWiNFO, Blender (processador e placa de vídeo) e CrystalDiskMark.',
};

/** v0.12.0: os itens de arquivo ou digitados da bateria (os de `BATERIA`; o Blender tem item próprio). */
export function itensDeArquivo(bateria: TipoBateria): readonly ItemBateria[] {
  const ids = ITENS_DA_BATERIA[bateria];
  return BATERIA.filter((b) => ids.includes(b.id));
}

/** v0.12.0: o nome de um item do passo 2 na tela ("Blender 4.5.0", "CPU-Z bench"…). */
export function nomeDoItem(id: IdItemBateria): string {
  if (id === 'blender') return ITEM_BLENDER.nome;
  return BATERIA.find((b) => b.id === id)?.nome ?? id;
}

/**
 * v0.12.0: o nome de um teste guardado na rodada: os da Clássica como no passo 2 e os dois do Blender
 * pelo alvo (o Cinebench 2024 só aparece em rodada antiga).
 */
export function nomeDoTeste(id: IdBench): string {
  switch (id) {
    case 'blender-cpu':
      return 'Blender no processador';
    case 'blender-gpu':
      return 'Blender na placa de vídeo';
    case 'cinebench2024':
      return 'Cinebench 2024';
    default:
      return nomeDoItem(id);
  }
}
