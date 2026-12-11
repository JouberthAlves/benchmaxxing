/**
 * Dados de exemplo (chave "Dados de exemplo"): as peças do PC de exemplo, as rodadas e a série
 * sintética de temperatura do Comparar. Nada aqui é medição real: toda tela que mostra algo deste
 * arquivo põe o selo EXEMPLO no painel. v0.9.0: nenhuma nota, build, FPS nem desempenho de peça mora
 * aqui; tudo isso sai das contas (`domain/nota.ts`, `domain/builds.ts`) com a base de peças.
 * v0.11.0: o FPS medido nos jogos fica perto do publicado da RX 9060 XT 16 GB (Cyberpunk 2077 em
 * 1080p no Alto, por volta de 110; Counter-Strike 2 em 1080p no Muito alto, por volta de 220), como
 * num PC de verdade; o FPS estimado sai da conta (`domain/fps.ts`).
 */
import type { Condicoes, Peca, Perfil, Rodada, Specs, TipoPeca } from '../domain/tipos';
import { sugerirJogo } from '../domain/jogos';

function peca(tipo: TipoPeca, nome: string, detalhes: Record<string, string>, baseId?: string): Peca {
  return { tipo, nome, detalhes, ...(baseId ? { baseId } : {}) };
}

/* ------------------------------------------------------------------ */
/* Seu PC                                                              */
/* ------------------------------------------------------------------ */

/**
 * O PC de exemplo. CPU, GPU e o primeiro disco têm o id da base de peças (como se fossem lidos do PC
 * e casados); a KODAK de 512 GB não está na base (fica "fora da base", como na vida real).
 */
export const specsExemplo: Specs = {
  cpu: peca('cpu', 'Ryzen 7 5700X', { núcleos: '8 núcleos, 16 threads' }, 'amd-ryzen-7-5700x'),
  gpu: peca('gpu', 'Radeon RX 9060 XT 16 GB', { memória: '16 GB' }, 'amd-radeon-rx-9060-xt-16gb'),
  placa: peca('placa', 'B550M-A PRO', { chipset: 'B550' }),
  fonte: { watts: 600, certificacao: '80 Plus' },
  ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
  armazenamento: [
    { nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' },
    { nome: 'KODAK X120 PRO 512 GB', tipo: 'SATA SSD', gb: 512 },
  ],
};

/**
 * Perfil de exemplo: o PC acima e os 2 jogos acompanhados das rodadas de exemplo. É o perfil que
 * vale enquanto a boas-vindas não foi concluída (boasVindasConcluida: false abre a boas-vindas).
 */
export const perfilExemplo: Perfil = {
  iniciais: 'JBA',
  specs: specsExemplo,
  jogos: [sugerirJogo('Cyberpunk 2077'), sugerirJogo('Counter-Strike 2')],
  boasVindasConcluida: false,
  specsDeExemplo: true,
};

/* ------------------------------------------------------------------ */
/* Rodadas                                                             */
/* ------------------------------------------------------------------ */

const condicoesBase: Condicoes = {
  gabineteFechado: true,
  planoEnergia: 'Alto desempenho',
  versaoDriverGpu: 'Adrenalin 25.10.2',
  perfilBios: 'Padrão com XMP',
  ambienteC: 24,
  programasFechados: true,
};

export const rodadasExemplo: Rodada[] = [
  {
    id: 'r1',
    data: '2026-11-16',
    nome: 'Rodada 1 · antes da pasta térmica',
    condicoes: condicoesBase,
    completa: true,
    pecas: specsExemplo,
    mudancas: { tipo: 'linhaDeBase' },
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        arquivo: 'sensores-rodada1.csv',
        // v0.9.0: com as potências que o log do HWiNFO dá (a nota da fonte usa).
        valores: { tempMaxCpu: 86, tempMaxGpu: 78, pptMaxCpu: 76, potMaxGpu: 158 },
      },
      { bench: 'cpuz', origem: 'digitado', valores: { single: 641, multi: 6040 } },
      {
        bench: 'furmark2',
        origem: 'importado',
        arquivo: 'furmark2-rodada1.csv',
        valores: { pontos: 11580, fpsMedio: 193 },
      },
      {
        bench: 'crystaldiskmark',
        origem: 'importado',
        arquivo: 'cdm-rodada1.txt',
        valores: { leituraSeq: 5980, escritaSeq: 5190, leitura4k: 76, escrita4k: 240 },
      },
    ],
    jogos: [
      {
        jogoId: 'cyberpunk-2077',
        nome: 'Cyberpunk 2077',
        origem: 'importado',
        arquivo: 'summary.json',
        resolucao: '1080p',
        preset: 'Alto',
        // v0.11.0: o summary.json diz High sem ray tracing: vira a segunda estimativa dos outros jogos.
        presetDoArquivo: 'High',
        rayTracing: false,
        fpsMedio: 104,
        low1: 79,
        low01: 65,
        minimo: 59,
      },
      {
        jogoId: 'counter-strike-2',
        nome: 'Counter-Strike 2',
        origem: 'importado',
        arquivo: 'capframex-cs2-rodada1.json',
        resolucao: '1080p',
        preset: 'Muito alto',
        fpsMedio: 210,
        low1: 130,
        low01: 101,
        minimo: 87,
      },
    ],
  },
  {
    id: 'r2',
    data: '2026-11-18',
    nome: 'Rodada 2 · depois da pasta térmica',
    condicoes: condicoesBase,
    completa: true,
    pecas: specsExemplo,
    mudancas: {
      tipo: 'lista',
      itens: [{ tipo: 'pastaTermica', pecas: ['cpu'], detalhes: 'Arctic MX-6 no lugar da pasta de fábrica' }],
    },
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        arquivo: 'sensores-rodada2.csv',
        valores: { tempMaxCpu: 74, tempMaxGpu: 75, pptMaxCpu: 75, potMaxGpu: 160 },
      },
      { bench: 'cpuz', origem: 'digitado', valores: { single: 652, multi: 6310 } },
      {
        bench: 'furmark2',
        origem: 'importado',
        arquivo: 'furmark2-rodada2.csv',
        valores: { pontos: 12120, fpsMedio: 202 },
      },
      {
        bench: 'crystaldiskmark',
        origem: 'importado',
        arquivo: 'cdm-rodada2.txt',
        valores: { leituraSeq: 6060, escritaSeq: 5300, leitura4k: 78, escrita4k: 246 },
      },
    ],
    jogos: [
      {
        jogoId: 'cyberpunk-2077',
        nome: 'Cyberpunk 2077',
        origem: 'importado',
        arquivo: 'summary.json',
        resolucao: '1080p',
        preset: 'Alto',
        presetDoArquivo: 'High',
        rayTracing: false,
        fpsMedio: 112,
        low1: 86,
        low01: 70,
        minimo: 63,
      },
      {
        jogoId: 'counter-strike-2',
        nome: 'Counter-Strike 2',
        origem: 'importado',
        arquivo: 'capframex-cs2-rodada2.json',
        resolucao: '1080p',
        preset: 'Muito alto',
        fpsMedio: 221,
        low1: 141,
        low01: 109,
        minimo: 93,
      },
    ],
  },
  {
    id: 'r3',
    data: '2026-11-19',
    nome: 'Rodada 3 · driver novo da GPU',
    condicoes: { ...condicoesBase, versaoDriverGpu: 'Adrenalin 25.11.1', ambienteC: 25 },
    completa: false,
    pecas: specsExemplo,
    mudancas: { tipo: 'lista', itens: [{ tipo: 'driverWindows', pecas: ['gpu'], detalhes: 'Adrenalin 25.10.2 → 25.11.1' }] },
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        arquivo: 'sensores-rodada3.csv',
        // Sem o FurMark 2, o log não tem o trecho dele (nem a potência da placa de vídeo).
        valores: { tempMaxCpu: 75, tempMaxGpu: 71, pptMaxCpu: 75 },
      },
      { bench: 'cpuz', origem: 'digitado', valores: { single: 650, multi: 6290 } },
      {
        bench: 'crystaldiskmark',
        origem: 'importado',
        arquivo: 'cdm-rodada3.txt',
        valores: { leituraSeq: 6040, escritaSeq: 5280, leitura4k: 77, escrita4k: 244 },
      },
    ],
    jogos: [
      {
        jogoId: 'cyberpunk-2077',
        nome: 'Cyberpunk 2077',
        origem: 'importado',
        arquivo: 'summary.json',
        resolucao: '1080p',
        preset: 'Alto',
        presetDoArquivo: 'High',
        rayTracing: false,
        fpsMedio: 110,
        low1: 85,
        low01: 68,
        minimo: 61,
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Temperatura da CPU ao longo da bateria (log do HWiNFO)              */
/* ------------------------------------------------------------------ */

export interface FaixaBateria {
  nome: string;
  /** Nome curto para quando a faixa fica estreita no gráfico. */
  curto?: string;
  inicio: number;
  fim: number;
}

export const DURACAO_BATERIA_MIN = 30;
export const PONTOS_SERIE = 180;

export const faixasBateria: FaixaBateria[] = [
  { nome: 'CPU-Z', inicio: 1, fim: 12 },
  { nome: 'FurMark 2', inicio: 12, fim: 20 },
  { nome: 'CrystalDiskMark', curto: 'CDM', inicio: 20, fim: 24 },
  { nome: 'Jogos acompanhados', curto: 'Jogos', inicio: 24, fim: 30 },
];

function geradorAleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gerarSerie(pico: number, semente: number, semFurmark = false): number[] {
  const aleatorio = geradorAleatorio(semente);
  const serie: number[] = [];
  let t = 41;
  for (let i = 0; i < PONTOS_SERIE; i++) {
    const minuto = (i / PONTOS_SERIE) * DURACAO_BATERIA_MIN;
    let alvo: number;
    if (minuto < 1) alvo = 42;
    else if (minuto < 12) alvo = pico + 1;
    else if (minuto < 20) alvo = semFurmark ? 44 : 57;
    else if (minuto < 24) alvo = 47;
    else alvo = pico - 13;
    t += (alvo - t) * 0.3 + (aleatorio() - 0.5) * 1.8;
    serie.push(Math.round(Math.min(t, pico) * 10) / 10);
  }
  return serie;
}

export const temperaturaPorRodada: Record<string, number[]> = {
  r1: gerarSerie(86, 11),
  r2: gerarSerie(74, 22),
  r3: gerarSerie(75, 33, true),
};

export const CERTIFICACOES = [
  'Sem certificação',
  '80 Plus',
  '80 Plus Bronze',
  '80 Plus Silver',
  '80 Plus Gold',
  '80 Plus Platinum',
  '80 Plus Titanium',
] as const;
