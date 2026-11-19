/**
 * TODOS os dados de exemplo da v1. Nada aqui é medição real: toda tela que mostra
 * algo deste arquivo põe o selo EXEMPLO no painel.
 */
import type {
  Build,
  Condicoes,
  FaixaBuild,
  NotaPeca,
  Peca,
  Perfil,
  Rodada,
  Specs,
  TipoNota,
  TipoPeca,
} from '../domain/tipos';
import { PESOS } from '../domain/nota';
import type { JogoFps } from '../domain/fps';
import { JOGOS_CONHECIDOS, sugerirJogo } from '../domain/jogos';

function peca(tipo: TipoPeca, nome: string, detalhes: Record<string, string> = {}): Peca {
  return { tipo, nome, detalhes };
}

/* ------------------------------------------------------------------ */
/* Seu PC                                                              */
/* ------------------------------------------------------------------ */

export const specsExemplo: Specs = {
  cpu: peca('cpu', 'Ryzen 7 5700X', { núcleos: '8 núcleos, 16 threads' }),
  gpu: peca('gpu', 'RX 9060 XT 16 GB', { memória: '16 GB GDDR6' }),
  placa: peca('placa', 'B550M-A PRO', { chipset: 'AMD B550, PCIe 4.0' }),
  fonte: { watts: 600, certificacao: '80 Plus' },
  ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
  armazenamento: [
    { nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000 },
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

/** Modelo mostrado ao lado de cada item na aba Nota. */
export const modelosSeuPc: Record<TipoNota, string> = {
  cpu: 'Ryzen 7 5700X',
  gpu: 'RX 9060 XT 16 GB',
  armazenamento: 'Kingston NV3 1 TB',
  ram: '2×16 GB DDR4 3200 MHz',
  fonte: '600 W · 80 Plus',
  placa: 'B550M-A PRO',
  temperatura: 'Sensores do HWiNFO',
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
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        arquivo: 'sensores-rodada1.csv',
        valores: { tempMaxCpu: 86, tempMaxGpu: 78 },
      },
      { bench: 'cinebench2024', origem: 'digitado', valores: { multi: 842, single: 99 } },
      { bench: 'cpuz', origem: 'importado', arquivo: 'cpuz-rodada1.txt', valores: { single: 641, multi: 6040 } },
      {
        bench: 'furmark2',
        origem: 'importado',
        arquivo: 'furmark2-rodada1.csv',
        valores: { pontos: 8640, fpsMedio: 144 },
      },
      {
        bench: 'crystaldiskmark',
        origem: 'importado',
        arquivo: 'cdm-rodada1.txt',
        valores: { leituraSeq: 5860, escritaSeq: 3920, leitura4k: 61, escrita4k: 178 },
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
        fpsMedio: 58,
        low1: 44,
        low01: 36,
        minimo: 33,
      },
      {
        jogoId: 'counter-strike-2',
        nome: 'Counter-Strike 2',
        origem: 'importado',
        arquivo: 'capframex-cs2-rodada1.json',
        resolucao: '1080p',
        preset: 'Muito alto',
        fpsMedio: 290,
        low1: 180,
        low01: 140,
        minimo: 120,
      },
    ],
  },
  {
    id: 'r2',
    data: '2026-11-18',
    nome: 'Rodada 2 · depois da pasta térmica',
    condicoes: condicoesBase,
    completa: true,
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        arquivo: 'sensores-rodada2.csv',
        valores: { tempMaxCpu: 74, tempMaxGpu: 75 },
      },
      { bench: 'cinebench2024', origem: 'digitado', valores: { multi: 888, single: 101 } },
      { bench: 'cpuz', origem: 'importado', arquivo: 'cpuz-rodada2.txt', valores: { single: 652, multi: 6310 } },
      {
        bench: 'furmark2',
        origem: 'importado',
        arquivo: 'furmark2-rodada2.csv',
        valores: { pontos: 9210, fpsMedio: 153 },
      },
      {
        bench: 'crystaldiskmark',
        origem: 'importado',
        arquivo: 'cdm-rodada2.txt',
        valores: { leituraSeq: 5990, escritaSeq: 4010, leitura4k: 63, escrita4k: 182 },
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
        fpsMedio: 62,
        low1: 48,
        low01: 39,
        minimo: 35,
      },
      {
        jogoId: 'counter-strike-2',
        nome: 'Counter-Strike 2',
        origem: 'importado',
        arquivo: 'capframex-cs2-rodada2.json',
        resolucao: '1080p',
        preset: 'Muito alto',
        fpsMedio: 305,
        low1: 195,
        low01: 150,
        minimo: 128,
      },
    ],
  },
  {
    id: 'r3',
    data: '2026-11-19',
    nome: 'Rodada 3 · driver novo da GPU',
    condicoes: { ...condicoesBase, versaoDriverGpu: 'Adrenalin 25.11.1', ambienteC: 25 },
    completa: false,
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        arquivo: 'sensores-rodada3.csv',
        valores: { tempMaxCpu: 75, tempMaxGpu: 71 },
      },
      { bench: 'cinebench2024', origem: 'digitado', valores: { multi: 884, single: 101 } },
      { bench: 'cpuz', origem: 'importado', arquivo: 'cpuz-rodada3.txt', valores: { single: 650, multi: 6290 } },
      {
        bench: 'crystaldiskmark',
        origem: 'importado',
        arquivo: 'cdm-rodada3.txt',
        valores: { leituraSeq: 5970, escritaSeq: 3990, leitura4k: 62, escrita4k: 180 },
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
        fpsMedio: 61,
        low1: 47,
        low01: 38,
        minimo: 34,
      },
    ],
  },
];

/** A rodada que vale para o ranking (a última completa). */
export const ID_RODADA_ATUAL = 'r2';

/** O que falta em cada rodada incompleta. */
export const testesFaltando: Record<string, string[]> = {
  r3: ['FurMark 2'],
};

function notas(valores: Record<TipoNota, number>, explicacoes: Record<TipoNota, string>): NotaPeca[] {
  return (Object.keys(PESOS) as TipoNota[]).map((tipo) => ({
    tipo,
    nota: valores[tipo],
    peso: PESOS[tipo],
    explicacao: explicacoes[tipo],
  }));
}

/** Nota por item em cada rodada. Nota geral: 7.051, 7.482 e 6.990. */
export const notasPorRodada: Record<string, NotaPeca[]> = {
  r1: notas(
    { cpu: 7650, gpu: 6510, armazenamento: 8800, ram: 6100, fonte: 7100, placa: 6110, temperatura: 6900 },
    {
      cpu: 'Cinebench 2024: 842 multi, 99 single',
      gpu: 'FurMark 2: 8.640 pontos, 144 FPS médio',
      armazenamento: 'NVMe PCIe 4.0: 5.860 MB/s de leitura sequencial',
      ram: 'Dual channel a 3200 MHz',
      fonte: '600 W para ~370 W estimados: folga de 38%',
      placa: 'PCIe 4.0; VRM chegou a 78 °C no pico',
      temperatura: 'pico de 86 °C na CPU no Cinebench',
    },
  ),
  r2: notas(
    { cpu: 8120, gpu: 6940, armazenamento: 9010, ram: 6300, fonte: 7100, placa: 6880, temperatura: 7600 },
    {
      cpu: 'Cinebench 2024: 888 multi, 101 single',
      gpu: 'FurMark 2: 9.210 pontos, 153 FPS médio',
      armazenamento: 'NVMe PCIe 4.0',
      ram: 'Dual channel a 3200 MHz',
      fonte: '600 W para ~370 W estimados: folga de 38%',
      placa: 'PCIe 4.0; VRM chegou a 66 °C no pico',
      temperatura: 'pico de 74 °C na CPU no Cinebench',
    },
  ),
  r3: notas(
    { cpu: 8080, gpu: 5380, armazenamento: 8990, ram: 6300, fonte: 7100, placa: 6880, temperatura: 7520 },
    {
      cpu: 'Cinebench 2024: 884 multi, 101 single',
      gpu: 'Nota parcial: falta o FurMark 2, único teste de GPU da nota',
      armazenamento: 'NVMe PCIe 4.0',
      ram: 'Dual channel a 3200 MHz',
      fonte: '600 W para ~370 W estimados: folga de 38%',
      placa: 'PCIe 4.0; VRM chegou a 67 °C no pico',
      temperatura: 'pico de 75 °C na CPU no Cinebench',
    },
  ),
};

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
  { nome: 'Cinebench 2024', curto: 'Cinebench', inicio: 1, fim: 12 },
  { nome: 'CPU-Z', inicio: 12, fim: 14 },
  { nome: 'FurMark 2', inicio: 14, fim: 20 },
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
    else if (minuto < 14) alvo = pico - 7;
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

/* ------------------------------------------------------------------ */
/* Builds do ranking                                                   */
/* ------------------------------------------------------------------ */

interface DefBuild {
  id: string;
  nome: string;
  faixa: FaixaBuild;
  nota: number;
  cpu: string;
  gpu: string;
  ram: string;
  armazenamento: string;
  fonte: string;
  referencia?: boolean;
}

function montar(d: DefBuild): Build {
  const fontes = [
    `CPU: resultados públicos de Cinebench 2024 e CPU-Z do ${d.cpu}`,
    `GPU: resultados públicos de FurMark 2 da ${d.gpu}`,
    `Armazenamento: CrystalDiskMark do ${d.armazenamento}`,
    'Pesos provisórios da nota (ver a aba Nota)',
  ];
  if (d.referencia) fontes.unshift('Referência da escala: esta build vale 10.000 por definição');
  return {
    id: d.id,
    nome: d.nome,
    faixa: d.faixa,
    nota: d.nota,
    referencia: d.referencia,
    pecas: [
      peca('cpu', d.cpu),
      peca('gpu', d.gpu),
      peca('ram', d.ram),
      peca('armazenamento', d.armazenamento),
      peca('fonte', d.fonte),
    ],
    fontes,
  };
}

export const buildsExemplo: Build[] = [
  montar({
    id: 'topo',
    nome: 'Topo absoluto',
    faixa: 'topo',
    nota: 10000,
    referencia: true,
    cpu: 'Ryzen 7 9800X3D',
    gpu: 'GeForce RTX 5090 32 GB',
    ram: '2×32 GB DDR5 6000 MHz',
    armazenamento: 'Samsung 9100 PRO 2 TB (NVMe PCIe 5.0)',
    fonte: '1200 W, 80 Plus Platinum',
  }),
  montar({
    id: 'entusiasta',
    nome: 'Entusiasta',
    faixa: 'entusiasta',
    nota: 9120,
    cpu: 'Ryzen 7 5800X3D',
    gpu: 'GeForce RTX 4080 Super 16 GB',
    ram: '2×16 GB DDR4 3600 MHz',
    armazenamento: 'Samsung 990 PRO 2 TB (NVMe PCIe 4.0)',
    fonte: '850 W, 80 Plus Gold',
  }),
  montar({
    id: 'alto-mais',
    nome: 'Alto+',
    faixa: 'alto',
    nota: 8870,
    cpu: 'Core i7-12700K',
    gpu: 'Radeon RX 7900 XT 20 GB',
    ram: '2×16 GB DDR4 3600 MHz',
    armazenamento: 'WD Black SN850X 1 TB (NVMe PCIe 4.0)',
    fonte: '850 W, 80 Plus Gold',
  }),
  montar({
    id: 'alto',
    nome: 'Alto',
    faixa: 'alto',
    nota: 8540,
    cpu: 'Core i5-13600K',
    gpu: 'GeForce RTX 4070 Super 12 GB',
    ram: '2×16 GB DDR4 3600 MHz',
    armazenamento: 'Crucial P5 Plus 1 TB (NVMe PCIe 4.0)',
    fonte: '750 W, 80 Plus Gold',
  }),
  montar({
    id: 'alto-menos',
    nome: 'Alto−',
    faixa: 'alto',
    nota: 8210,
    cpu: 'Ryzen 5 5600X3D',
    gpu: 'Radeon RX 7800 XT 16 GB',
    ram: '2×16 GB DDR4 3600 MHz',
    armazenamento: 'Kingston KC3000 1 TB (NVMe PCIe 4.0)',
    fonte: '750 W, 80 Plus Gold',
  }),
  montar({
    id: 'medio-mais-mais',
    nome: 'Médio++',
    faixa: 'médio',
    nota: 8020,
    cpu: 'Core i5-12600K',
    gpu: 'GeForce RTX 4070 12 GB',
    ram: '2×16 GB DDR4 3200 MHz',
    armazenamento: 'WD Blue SN580 1 TB (NVMe PCIe 4.0)',
    fonte: '650 W, 80 Plus Gold',
  }),
  montar({
    id: 'medio-mais',
    nome: 'Médio+',
    faixa: 'médio',
    nota: 7910,
    cpu: 'Ryzen 7 5700X3D',
    gpu: 'Radeon RX 7700 XT 12 GB',
    ram: '2×16 GB DDR4 3200 MHz',
    armazenamento: 'Kingston NV3 1 TB (NVMe PCIe 4.0)',
    fonte: '650 W, 80 Plus Bronze',
  }),
  montar({
    id: 'medio',
    nome: 'Médio',
    faixa: 'médio',
    nota: 6880,
    cpu: 'Ryzen 5 5600',
    gpu: 'GeForce RTX 4060 Ti 8 GB',
    ram: '2×8 GB DDR4 3200 MHz',
    armazenamento: 'Crucial P3 1 TB (NVMe PCIe 3.0)',
    fonte: '600 W, 80 Plus Bronze',
  }),
  montar({
    id: 'medio-menos',
    nome: 'Médio−',
    faixa: 'médio',
    nota: 6240,
    cpu: 'Core i5-12400F',
    gpu: 'GeForce RTX 3060 12 GB',
    ram: '2×8 GB DDR4 3200 MHz',
    armazenamento: 'Kingston NV2 1 TB (NVMe PCIe 4.0)',
    fonte: '550 W, 80 Plus Bronze',
  }),
  montar({
    id: 'custo-beneficio',
    nome: 'Custo-benefício',
    faixa: 'médio',
    nota: 5710,
    cpu: 'Ryzen 5 5500',
    gpu: 'Radeon RX 6600 8 GB',
    ram: '2×8 GB DDR4 3200 MHz',
    armazenamento: 'Kingston NV2 500 GB (NVMe PCIe 4.0)',
    fonte: '550 W, 80 Plus Bronze',
  }),
  montar({
    id: 'entrada-mais',
    nome: 'Entrada+',
    faixa: 'entrada',
    nota: 4980,
    cpu: 'Core i3-12100F',
    gpu: 'GeForce GTX 1660 Super 6 GB',
    ram: '2×8 GB DDR4 3200 MHz',
    armazenamento: 'Kingston A400 480 GB (SATA SSD)',
    fonte: '500 W, 80 Plus Bronze',
  }),
  montar({
    id: 'entrada',
    nome: 'Entrada',
    faixa: 'entrada',
    nota: 4120,
    cpu: 'Ryzen 5 3600',
    gpu: 'GeForce GTX 1650 4 GB',
    ram: '2×8 GB DDR4 3000 MHz',
    armazenamento: 'Kingston A400 480 GB (SATA SSD)',
    fonte: '450 W, 80 Plus',
  }),
  montar({
    id: 'basico-mais',
    nome: 'Básico+',
    faixa: 'entrada',
    nota: 3300,
    cpu: 'Ryzen 5 5600G',
    gpu: 'Radeon Vega 7 (integrada)',
    ram: '2×8 GB DDR4 3200 MHz',
    armazenamento: 'Crucial BX500 240 GB (SATA SSD)',
    fonte: '400 W, 80 Plus',
  }),
  montar({
    id: 'basico',
    nome: 'Básico',
    faixa: 'entrada',
    nota: 2600,
    cpu: 'Ryzen 3 3200G',
    gpu: 'Radeon Vega 8 (integrada)',
    ram: '1×8 GB DDR4 2666 MHz',
    armazenamento: 'Kingston A400 240 GB (SATA SSD)',
    fonte: '350 W, sem certificação',
  }),
  montar({
    id: 'entrada-antiga',
    nome: 'Entrada antiga',
    faixa: 'entrada',
    nota: 1940,
    cpu: 'Core i3-6100',
    gpu: 'GeForce GTX 750 Ti 2 GB',
    ram: '1×8 GB DDR4 2133 MHz',
    armazenamento: 'Seagate Barracuda 1 TB (HD 7200 RPM)',
    fonte: '400 W, sem certificação',
  }),
];

/* ------------------------------------------------------------------ */
/* FPS estimado                                                        */
/* ------------------------------------------------------------------ */

/** Faixas de 1080p para o seu PC (fator 1), por jogo. O preset vem de JOGOS_CONHECIDOS (domain/jogos.ts). */
const FAIXAS_FPS: Record<string, Omit<JogoFps, 'jogo' | 'preset'>> = {
  Fortnite: { base1080: [110, 135], fator1440: 0.74, fator4k: 0.44 },
  'Cyberpunk 2077': { base1080: [55, 70], fator1440: 0.7, fator4k: 0.38 },
  'PUBG: Battlegrounds': { base1080: [120, 150], fator1440: 0.75, fator4k: 0.45 },
  'Call of Duty: Warzone': { base1080: [105, 130], fator1440: 0.74, fator4k: 0.43 },
  'Counter-Strike 2': { base1080: [260, 320], fator1440: 0.8, fator4k: 0.52 },
  Minecraft: { base1080: [180, 240], fator1440: 0.86, fator4k: 0.6 },
  'Death Stranding': { base1080: [95, 115], fator1440: 0.72, fator4k: 0.42 },
};

export const jogosFps: JogoFps[] = JOGOS_CONHECIDOS.flatMap((j) => {
  const faixa = FAIXAS_FPS[j.nome];
  return faixa ? [{ jogo: j.nome, preset: j.preset, ...faixa }] : [];
});

export const ID_SEU_PC = 'seu-pc';

/** Desempenho de jogo de cada configuração em relação ao seu PC (a GPU é o que mais pesa). */
export const fatorFps: Record<string, number> = {
  [ID_SEU_PC]: 1,
  topo: 2.7,
  entusiasta: 1.95,
  'alto-mais': 1.75,
  alto: 1.5,
  'alto-menos': 1.4,
  'medio-mais-mais': 1.3,
  'medio-mais': 1.15,
  medio: 0.92,
  'medio-menos': 0.72,
  'custo-beneficio': 0.66,
  'entrada-mais': 0.5,
  entrada: 0.36,
  'basico-mais': 0.17,
  basico: 0.13,
  'entrada-antiga': 0.15,
};

/* ------------------------------------------------------------------ */
/* Base de peças (para "Trocar peça")                                  */
/* ------------------------------------------------------------------ */

export interface PecaBase {
  tipo: TipoPeca;
  nome: string;
  detalhe: string;
  /** Desempenho relativo, 0 a 10.000, usado para sugerir peças parecidas. */
  desempenho: number;
  watts?: number;
  certificacao?: string;
}

export const basePecas: PecaBase[] = [
  { tipo: 'cpu', nome: 'Ryzen 5 5500', detalhe: '6 núcleos, 12 threads', desempenho: 5600 },
  { tipo: 'cpu', nome: 'Ryzen 5 5600', detalhe: '6 núcleos, 12 threads', desempenho: 6300 },
  { tipo: 'cpu', nome: 'Ryzen 5 5600X', detalhe: '6 núcleos, 12 threads', desempenho: 6600 },
  { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhe: '8 núcleos, 16 threads', desempenho: 7600 },
  { tipo: 'cpu', nome: 'Ryzen 7 5700X3D', detalhe: '8 núcleos, 16 threads, 3D V-Cache', desempenho: 8100 },
  { tipo: 'cpu', nome: 'Ryzen 7 5800X3D', detalhe: '8 núcleos, 16 threads, 3D V-Cache', desempenho: 8600 },
  { tipo: 'cpu', nome: 'Core i5-12400F', detalhe: '6 núcleos, 12 threads', desempenho: 6400 },
  { tipo: 'cpu', nome: 'Core i5-12600K', detalhe: '10 núcleos, 16 threads', desempenho: 7800 },
  { tipo: 'cpu', nome: 'Core i5-13600K', detalhe: '14 núcleos, 20 threads', desempenho: 8500 },

  { tipo: 'gpu', nome: 'Radeon RX 6600 8 GB', detalhe: '8 GB GDDR6', desempenho: 4800 },
  { tipo: 'gpu', nome: 'GeForce RTX 3060 12 GB', detalhe: '12 GB GDDR6', desempenho: 5200 },
  { tipo: 'gpu', nome: 'Radeon RX 7600 8 GB', detalhe: '8 GB GDDR6', desempenho: 5700 },
  { tipo: 'gpu', nome: 'GeForce RTX 4060 8 GB', detalhe: '8 GB GDDR6', desempenho: 5900 },
  { tipo: 'gpu', nome: 'GeForce RTX 4060 Ti 8 GB', detalhe: '8 GB GDDR6', desempenho: 6600 },
  { tipo: 'gpu', nome: 'RX 9060 XT 16 GB', detalhe: '16 GB GDDR6', desempenho: 6900 },
  { tipo: 'gpu', nome: 'Radeon RX 7700 XT 12 GB', detalhe: '12 GB GDDR6', desempenho: 7300 },
  { tipo: 'gpu', nome: 'GeForce RTX 4070 12 GB', detalhe: '12 GB GDDR6X', desempenho: 7700 },
  { tipo: 'gpu', nome: 'Radeon RX 7800 XT 16 GB', detalhe: '16 GB GDDR6', desempenho: 8000 },

  { tipo: 'placa', nome: 'B550M-A PRO', detalhe: 'AMD B550, PCIe 4.0, DDR4', desempenho: 6900 },
  { tipo: 'placa', nome: 'B550 Tomahawk', detalhe: 'AMD B550, PCIe 4.0, DDR4', desempenho: 7600 },
  { tipo: 'placa', nome: 'B450M Steel Legend', detalhe: 'AMD B450, PCIe 3.0, DDR4', desempenho: 5600 },
  { tipo: 'placa', nome: 'X570 Aorus Elite', detalhe: 'AMD X570, PCIe 4.0, DDR4', desempenho: 7900 },
  { tipo: 'placa', nome: 'B660M DS3H DDR4', detalhe: 'Intel B660, PCIe 4.0, DDR4', desempenho: 6700 },
  { tipo: 'placa', nome: 'B760M-A WIFI DDR4', detalhe: 'Intel B760, PCIe 4.0, DDR4', desempenho: 7200 },

  { tipo: 'ram', nome: '2×8 GB DDR4 3200 MHz', detalhe: 'Dual channel', desempenho: 5600 },
  { tipo: 'ram', nome: '2×16 GB DDR4 3200 MHz', detalhe: 'Dual channel', desempenho: 6300 },
  { tipo: 'ram', nome: '2×16 GB DDR4 3600 MHz', detalhe: 'Dual channel', desempenho: 6900 },
  { tipo: 'ram', nome: '4×8 GB DDR4 3200 MHz', detalhe: 'Dual channel, 4 módulos', desempenho: 6200 },
  { tipo: 'ram', nome: '1×16 GB DDR4 3200 MHz', detalhe: 'Single channel', desempenho: 4700 },

  { tipo: 'armazenamento', nome: 'Kingston NV3 1 TB', detalhe: 'NVMe PCIe 4.0', desempenho: 8800 },
  { tipo: 'armazenamento', nome: 'Kingston NV2 1 TB', detalhe: 'NVMe PCIe 4.0', desempenho: 8200 },
  { tipo: 'armazenamento', nome: 'Crucial P3 1 TB', detalhe: 'NVMe PCIe 3.0', desempenho: 7600 },
  { tipo: 'armazenamento', nome: 'WD Blue SN580 1 TB', detalhe: 'NVMe PCIe 4.0', desempenho: 8700 },
  { tipo: 'armazenamento', nome: 'Samsung 990 PRO 2 TB', detalhe: 'NVMe PCIe 4.0', desempenho: 9600 },
  { tipo: 'armazenamento', nome: 'KODAK X120 PRO 512 GB', detalhe: 'SATA SSD', desempenho: 5200 },
  { tipo: 'armazenamento', nome: 'Kingston A400 480 GB', detalhe: 'SATA SSD', desempenho: 5000 },
  { tipo: 'armazenamento', nome: 'Crucial MX500 1 TB', detalhe: 'SATA SSD', desempenho: 5400 },
  { tipo: 'armazenamento', nome: 'Seagate Barracuda 1 TB', detalhe: 'HD 7200 RPM', desempenho: 1500 },

  {
    tipo: 'fonte',
    nome: '500 W · 80 Plus Bronze',
    detalhe: 'Fonte ATX',
    desempenho: 6000,
    watts: 500,
    certificacao: '80 Plus Bronze',
  },
  {
    tipo: 'fonte',
    nome: '600 W · 80 Plus',
    detalhe: 'Fonte ATX',
    desempenho: 7100,
    watts: 600,
    certificacao: '80 Plus',
  },
  {
    tipo: 'fonte',
    nome: '650 W · 80 Plus Bronze',
    detalhe: 'Fonte ATX',
    desempenho: 7600,
    watts: 650,
    certificacao: '80 Plus Bronze',
  },
  {
    tipo: 'fonte',
    nome: '750 W · 80 Plus Gold',
    detalhe: 'Fonte ATX',
    desempenho: 8600,
    watts: 750,
    certificacao: '80 Plus Gold',
  },
  {
    tipo: 'fonte',
    nome: '850 W · 80 Plus Gold',
    detalhe: 'Fonte ATX',
    desempenho: 9000,
    watts: 850,
    certificacao: '80 Plus Gold',
  },
];

export const CERTIFICACOES = [
  'Sem certificação',
  '80 Plus',
  '80 Plus Bronze',
  '80 Plus Silver',
  '80 Plus Gold',
  '80 Plus Platinum',
  '80 Plus Titanium',
] as const;
