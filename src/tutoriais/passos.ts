/**
 * Textos dos tutoriais da bateria (v0.8.0), um lugar só, por programa, fáceis de ajustar:
 * - `PREPARAR`: os cartões da tela "Preparar a bateria" (A), o que baixar e acertar uma vez só;
 * - `COMO_PEGAR`: o bloco "Como pegar o arquivo" de cada teste da Nova rodada (B).
 *
 * Marcação dos textos: `**negrito**` e `` `código` `` (caminho, nome de arquivo). `{pastaLog}` vira a
 * pasta do log escolhida na Preparar (padrão `Documentos\logs`).
 *
 * Nomes dos botões e menus conferidos nos prints do usuário (2026-11-26): HWiNFO 8.60 em português,
 * CrystalDiskMark 9.0.3, FurMark 2.11 e CPU-Z (edição MSI 2.20.2; a da CPUID tem as mesmas abas).
 */
import type { IdBateria, IdPreparacao } from '../domain/tipos';
import type { PastaPrograma } from '../platform/ponte';
import { ID_CYBERPUNK } from '../screens/NovaRodada/estadoJogo';

/** A pasta do log quando a pessoa ainda não escolheu outra na Preparar. */
export const PASTA_LOG_PADRAO = 'Documentos\\logs';
export const PASTA_FURMARK = 'C:\\Program Files\\Geeks3D\\FurMark2_x64';
export const PASTA_CYBERPUNK = 'Documentos\\CD Projekt Red\\Cyberpunk 2077\\benchmarkResults\\benchmark_<data>';

/**
 * O que ilustra o tutorial e o número de cada alvo marcado (o número do passo que cita o alvo).
 * v0.9.1: HWiNFO, CPU-Z, FurMark 2 e CrystalDiskMark são prints reais (posições em `prints.ts`); o
 * Cyberpunk 2077 é desenho (`DesenhoJanela.tsx`).
 */
export type DesenhoTutorial =
  | { programa: 'hwinfo'; alvos: { log: number } }
  | { programa: 'cpuz'; alvos: { aba?: number; bench?: number; numeros?: number; stress?: number; versao?: number } }
  | { programa: 'furmark'; alvos: { api?: number; preset?: number } }
  | { programa: 'crystaldiskmark'; alvos: { campos?: number; all?: number; salvar?: number } }
  | { programa: 'cyberpunk'; alvos: { benchmark: number } };

export interface PassoTutorial {
  texto: string;
  /** Caminho mostrado embaixo do texto, em fonte mono (`{pastaLog}` = a pasta do log). */
  caminho?: string;
  /** HWiNFO na Preparar: o passo ganha o botão de escolher a pasta do log (desktop). */
  escolherPasta?: true;
  /** CPU-Z na Preparar: o passo mostra a versão do benchmark da última rodada, se houver. */
  versaoCpuz?: true;
}

export interface CartaoPreparar {
  id: IdPreparacao;
  nome: string;
  mede: string;
  passos: readonly PassoTutorial[];
  desenho?: DesenhoTutorial;
  /** O programa do site oficial (o Cyberpunk 2077 não tem: é o próprio jogo). */
  site?: IdBateria;
  /** Só aparece pra quem acompanha o jogo, e não conta como obrigatório. */
  opcional?: true;
}

/** A: "Preparar a bateria", na ordem da tela (a mesma da bateria). */
export const PREPARAR: readonly CartaoPreparar[] = [
  {
    id: 'hwinfo',
    nome: 'HWiNFO',
    mede: 'Grava a temperatura, o uso e o consumo do começo ao fim da bateria.',
    site: 'hwinfo',
    passos: [
      { texto: 'Baixe a versão grátis (instalador ou portátil).' },
      { texto: 'Abra em **Somente sensores**: a janela é a **Estado dos sensores**.' },
      { texto: 'Escolha uma vez a pasta do log:', escolherPasta: true },
      {
        texto:
          'O log começa e para no botão da **folha com o "+" verde**, na barra de baixo, à direita do relógio do tempo decorrido.',
      },
    ],
    desenho: { programa: 'hwinfo', alvos: { log: 4 } },
  },
  {
    id: 'cpuz',
    nome: 'CPU-Z',
    mede: 'Mede o processador. Use sempre a mesma versão do benchmark: trocar de versão muda a pontuação.',
    site: 'cpuz',
    passos: [
      { texto: 'Baixe o CPU-Z da CPUID. A edição da MSI também serve, se a versão do benchmark for a mesma.' },
      {
        texto:
          'Na aba **Bench**, a versão fica embaixo: **CPUID Benchmark Version**. É essa que precisa ser a mesma de uma rodada pra outra.',
        versaoCpuz: true,
      },
      {
        texto:
          'Na bateria: **Bench CPU** e digite no app os números de **This Processor**; depois **Stress CPU** por **10 minutos** e pare.',
      },
    ],
    desenho: { programa: 'cpuz', alvos: { aba: 2, versao: 2 } },
  },
  {
    id: 'furmark2',
    nome: 'FurMark 2',
    mede: 'Mede a placa de vídeo. Sempre no mesmo padrão.',
    site: 'furmark2',
    passos: [
      { texto: 'Baixe o FurMark 2.' },
      {
        texto:
          'À esquerda, deixe **Graphics Test: FurMark**, **3D API: OpenGL** e **Resolution: 1920x1080 (FHD)**.',
      },
      {
        texto:
          'A pontuação sai do botão laranja **BENCHMARK Preset 1920x1080** (60 s fixos). O **RUN TEST** é só stress e não grava pontuação.',
      },
    ],
    desenho: { programa: 'furmark', alvos: { api: 2, preset: 3 } },
  },
  {
    id: 'crystaldiskmark',
    nome: 'CrystalDiskMark',
    mede: 'Mede o disco onde o Windows está.',
    site: 'crystaldiskmark',
    passos: [
      { texto: 'Baixe a edição padrão.' },
      { texto: 'No topo, deixe **3** (passadas), **1GiB** e **C:** (o disco do Windows), em **MB/s**.' },
    ],
    desenho: { programa: 'crystaldiskmark', alvos: { campos: 2 } },
  },
  {
    id: 'cyberpunk',
    nome: 'Cyberpunk 2077',
    mede: 'Só se você acompanha o jogo. O benchmark do próprio jogo grava os arquivos sozinho.',
    opcional: true,
    passos: [{ texto: 'Configurações → Gráficos → **Executar benchmark**.' }],
  },
];

/** Os cartões que a Preparar mostra: o do Cyberpunk 2077 só pra quem acompanha o jogo. */
export function cartoesDaPreparar(jogos: readonly { id: string }[]): readonly CartaoPreparar[] {
  const acompanhaCyberpunk = jogos.some((j) => j.id === ID_CYBERPUNK);
  return PREPARAR.filter((c) => c.id !== 'cyberpunk' || acompanhaCyberpunk);
}

export interface ComoPegar {
  /** Título do bloco recolhível. */
  titulo: string;
  passos: readonly PassoTutorial[];
  desenho?: DesenhoTutorial;
  /** A pasta do "Abrir a pasta" (desktop). */
  pasta?: PastaPrograma;
  /** Texto do botão "Abrir a pasta …" (`{pastaLog}` = a pasta do log). */
  rotuloPasta?: string;
  /** Linha ao lado do botão (alternativa, cuidado). */
  nota?: string;
}

/** B: "Como pegar o arquivo" em cada teste da bateria e no Cyberpunk 2077. */
export const COMO_PEGAR: Readonly<Record<IdBateria | 'cyberpunk', ComoPegar>> = {
  hwinfo: {
    titulo: 'Como pegar o arquivo',
    passos: [
      {
        texto:
          'Antes de começar a bateria, clique no botão da **folha com o "+" verde** (barra de baixo da janela **Estado dos sensores**) e salve o log em:',
        caminho: '{pastaLog}',
      },
      { texto: 'Aqui no app, clique em **Marcar início da bateria**.' },
      { texto: 'Rode os testes. Ao terminar tudo, clique de novo no mesmo botão pra parar o log.' },
      { texto: 'Solte o CSV aqui em cima, ou clique pra escolher.' },
    ],
    desenho: { programa: 'hwinfo', alvos: { log: 1 } },
    pasta: 'log',
    rotuloPasta: 'Abrir a pasta {pastaLog}',
    nota: 'Deixe o log ligado em todas as rodadas, do começo ao fim: o app acha sozinho o trecho de cada teste.',
  },
  cpuz: {
    titulo: 'Como pegar os números',
    passos: [
      { texto: 'Aba **Bench** → botão **Bench CPU**.' },
      { texto: 'Anote os números de **This Processor**: **CPU Single Thread** e **CPU Multi Thread**.' },
      {
        texto:
          'Depois, **Stress CPU** por **10 minutos** e pare: é o trecho do log que dá a temperatura de carga do processador.',
      },
      {
        texto:
          'Em **Digitar resultado**, digite os números e a **CPUID Benchmark Version** (embaixo da janela) em **Versão do benchmark**: ela precisa ser a mesma entre rodadas.',
      },
    ],
    desenho: { programa: 'cpuz', alvos: { aba: 1, bench: 1, numeros: 2, stress: 3, versao: 4 } },
    nota: 'O CPU-Z não grava a pontuação do Bench em arquivo: os números são digitados.',
  },
  furmark2: {
    titulo: 'Como pegar o arquivo',
    passos: [
      { texto: 'À esquerda: **Graphics Test: FurMark**, **3D API: OpenGL** e **Resolution: 1920x1080 (FHD)**.' },
      {
        texto:
          'Clique no botão laranja **BENCHMARK Preset 1920x1080** (60 s fixos). O **RUN TEST** é só stress: ele não grava pontuação.',
      },
      { texto: 'O resultado vai sozinho pro `_scores.csv`, na pasta do FurMark:', caminho: PASTA_FURMARK },
      { texto: 'Solte o `_scores.csv` aqui em cima: o app pega a última linha (a mais recente).' },
    ],
    desenho: { programa: 'furmark', alvos: { api: 1, preset: 2 } },
    pasta: 'furmark',
    rotuloPasta: 'Abrir a pasta do FurMark',
  },
  crystaldiskmark: {
    titulo: 'Como pegar o arquivo',
    passos: [
      { texto: 'No topo, confira os três campos: **3** (passadas), **1GiB** e **C:**, em **MB/s**.' },
      { texto: 'Clique no botão verde **All** e espere acabar.' },
      {
        texto:
          'Menu **Arquivo** → **Save (text)** (atalho **Ctrl+T**; esse menu fica em inglês) e salve em:',
        caminho: '{pastaLog}',
      },
      { texto: 'Solte o arquivo aqui em cima, ou clique pra escolher.' },
    ],
    desenho: { programa: 'crystaldiskmark', alvos: { campos: 1, all: 2, salvar: 3 } },
    pasta: 'log',
    rotuloPasta: 'Abrir a pasta {pastaLog}',
    nota: 'Também dá: **Arquivo** → **Copiar** (Ctrl+Shift+C), colar no Bloco de Notas e salvar como `.txt`.',
  },
  cyberpunk: {
    titulo: 'Como pegar o arquivo',
    passos: [
      { texto: 'No jogo: **Configurações** → **Gráficos** → **Executar benchmark**.' },
      { texto: 'Os arquivos saem numa pasta nova a cada benchmark:', caminho: PASTA_CYBERPUNK },
      { texto: 'Solte o `summary.json` e o `frames.csv` dessa pasta juntos.' },
    ],
    desenho: { programa: 'cyberpunk', alvos: { benchmark: 1 } },
    pasta: 'cyberpunk',
    rotuloPasta: 'Abrir a pasta dos benchmarks',
  },
};

/** Troca `{pastaLog}` pela pasta do log (a escolhida na Preparar, senão a padrão). */
export function comPastaLog(texto: string, pastaLog: string | undefined): string {
  return texto.split('{pastaLog}').join(pastaLog || PASTA_LOG_PADRAO);
}

/** Pedaço de um texto marcado: normal, `**negrito**` ou `` `código` ``. */
export interface PedacoTexto {
  tipo: 'texto' | 'negrito' | 'codigo';
  texto: string;
}

/** Quebra o texto marcado em pedaços (marca sem par fica como texto normal). */
export function pedacosDoTexto(texto: string): PedacoTexto[] {
  const saida: PedacoTexto[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g;
  let ultimo = 0;
  for (let m = re.exec(texto); m !== null; m = re.exec(texto)) {
    if (m.index > ultimo) saida.push({ tipo: 'texto', texto: texto.slice(ultimo, m.index) });
    if (m[1] !== undefined) saida.push({ tipo: 'negrito', texto: m[1] });
    else saida.push({ tipo: 'codigo', texto: m[2] as string });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < texto.length) saida.push({ tipo: 'texto', texto: texto.slice(ultimo) });
  return saida;
}
