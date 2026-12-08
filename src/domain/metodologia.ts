/**
 * Metodologia da nota real (v0.9.0). Funções puras: a mesma pontuação com a mesma base e a mesma
 * versão da metodologia dá sempre o mesmo resultado. Cada peça é pontuada pelo ranking do próprio
 * benchmark (CPU e GPU pelo Blender Open Data); o índice de 0 a 10.000 só traduz essa posição:
 * 10.000 = a mediana do modelo mais rápido do ranking (com amostra suficiente).
 */
import { NOTA_MAXIMA } from './nota';
import {
  AMOSTRA_MINIMA,
  BACKENDS_GPU,
  REFERENCIAS,
  acharModelo,
  mediana,
  type BackendBlender,
  type BaseReferencias,
  type ModeloReferencia,
} from './referencias';
import type { Rodada } from './tipos';

export const VERSAO_METODOLOGIA = 1;

export type PecaPontuada = 'cpu' | 'gpu';

/**
 * Pesos PROVISÓRIOS da nota do PC entre as peças que têm referência pública. RAM e armazenamento
 * ainda não têm base compatível e ficam fora (sem virar zero).
 */
export const PESOS_REAIS: Readonly<Record<PecaPontuada, number>> = { cpu: 50, gpu: 50 };

export function backendsDa(peca: PecaPontuada): readonly BackendBlender[] {
  return peca === 'cpu' ? ['CPU'] : BACKENDS_GPU;
}

/**
 * Em que posição da distribuição do próprio modelo a pontuação cai (0 a 100): "melhor que X% das
 * rodadas desse modelo". Interpola entre os 21 quantis.
 */
export function percentilMesmoModelo(pontuacao: number, quantis: readonly number[]): number {
  const n = quantis.length;
  if (n < 2 || !Number.isFinite(pontuacao)) return 0;
  if (pontuacao <= quantis[0]!) return 0;
  if (pontuacao >= quantis[n - 1]!) return 100;
  for (let i = 1; i < n; i++) {
    const alto = quantis[i]!;
    if (pontuacao <= alto) {
      const baixo = quantis[i - 1]!;
      const fracao = alto > baixo ? (pontuacao - baixo) / (alto - baixo) : 1;
      return Math.round(((i - 1 + fracao) / (n - 1)) * 100);
    }
  }
  return 100;
}

/** Os modelos da peça com amostra suficiente, do mais rápido pro mais lento (pela mediana). */
export function rankingDaPeca(peca: PecaPontuada, base: BaseReferencias = REFERENCIAS): ModeloReferencia[] {
  const backends = backendsDa(peca);
  return base.modelos
    .filter((m) => backends.includes(m.backend) && m.n >= AMOSTRA_MINIMA)
    .sort((a, b) => mediana(b) - mediana(a) || a.modelo.localeCompare(b.modelo));
}

/** Posição (1 = o mais rápido) que a pontuação teria entre as medianas do ranking. */
export function posicaoEntreModelos(pontuacao: number, ranking: readonly ModeloReferencia[]): number {
  return ranking.filter((m) => mediana(m) > pontuacao).length + 1;
}

/** Índice de 0 a 10.000 em relação à âncora (a mediana do modelo mais rápido). */
export function indicePeca(pontuacao: number, ancora: number): { indice: number; acimaDaAncora: boolean } {
  if (!(ancora > 0) || !Number.isFinite(pontuacao) || pontuacao <= 0) return { indice: 0, acimaDaAncora: false };
  const bruto = Math.round((NOTA_MAXIMA * pontuacao) / ancora);
  return { indice: Math.min(NOTA_MAXIMA, bruto), acimaDaAncora: bruto > NOTA_MAXIMA };
}

export interface AvaliacaoPeca {
  peca: PecaPontuada;
  pontuacao: number;
  backend: BackendBlender;
  /** O modelo da base que casou com o nome da peça (undefined = modelo fora da base). */
  modelo?: ModeloReferencia;
  /** "Melhor que X% das rodadas do mesmo modelo"; null sem modelo ou com amostra insuficiente. */
  percentil: number | null;
  posicao: number;
  totalModelos: number;
  indice: number;
  acimaDaAncora: boolean;
  /** Avisos em português simples, pra tela. */
  avisos: string[];
}

/**
 * Avalia uma pontuação Blender medida no PC. Recusa (null) medição feita noutra versão do Blender ou
 * num backend que não é dessa peça: não dá pra comparar com a base.
 */
export function avaliarPeca(
  peca: PecaPontuada,
  medicao: { pontuacao: number; backend: BackendBlender; versaoBlender: string; nomePeca: string },
  base: BaseReferencias = REFERENCIAS,
): AvaliacaoPeca | null {
  if (medicao.versaoBlender !== base.versaoBlender || !backendsDa(peca).includes(medicao.backend)) return null;
  if (!(medicao.pontuacao > 0)) return null;
  const ranking = rankingDaPeca(peca, base);
  const ancora = ranking[0] ? mediana(ranking[0]) : 0;
  const modelo = acharModelo(medicao.nomePeca, [medicao.backend], base);
  const avisos: string[] = [];
  let percentil: number | null = null;
  if (!modelo) avisos.push('Esse modelo não aparece na base do Blender Open Data: dá pra ver a posição entre os modelos, mas não a comparação com PCs iguais.');
  else if (modelo.n < AMOSTRA_MINIMA) avisos.push(`Só ${modelo.n} resultado(s) desse modelo na base: poucos pra comparar com PCs iguais.`);
  else percentil = percentilMesmoModelo(medicao.pontuacao, modelo.quantis);
  if (peca === 'gpu') avisos.push('Cada fabricante usa um modo de renderização diferente (OptiX, HIP, oneAPI): a comparação entre marcas é aproximada.');
  const { indice, acimaDaAncora } = indicePeca(medicao.pontuacao, ancora);
  if (acimaDaAncora) avisos.push('A pontuação passou do modelo mais rápido da base: o índice para em 10.000.');
  return {
    peca,
    pontuacao: medicao.pontuacao,
    backend: medicao.backend,
    modelo,
    percentil,
    posicao: posicaoEntreModelos(medicao.pontuacao, ranking),
    totalModelos: ranking.length,
    indice,
    acimaDaAncora,
    avisos,
  };
}

/**
 * Nota do PC: média ponderada só das peças avaliadas (sem peça = fora da conta, nunca zero).
 * `parcial` = faltou alguma peça com referência.
 */
export function notaDoPc(avaliacoes: readonly Pick<AvaliacaoPeca, 'peca' | 'indice'>[]): { nota: number; parcial: boolean } | null {
  let soma = 0;
  let pesos = 0;
  for (const a of avaliacoes) {
    soma += PESOS_REAIS[a.peca] * a.indice;
    pesos += PESOS_REAIS[a.peca];
  }
  if (pesos === 0) return null;
  const pecas = new Set(avaliacoes.map((a) => a.peca));
  return { nota: Math.round(soma / pesos), parcial: pecas.size < Object.keys(PESOS_REAIS).length };
}

/** O teste do Blender que mede cada peça. */
export const BENCH_DA_PECA: Readonly<Record<PecaPontuada, 'blenderCpu' | 'blenderGpu'>> = { cpu: 'blenderCpu', gpu: 'blenderGpu' };

/** Avaliação de cada peça de uma rodada salva, pelo Blender rodado pelo app; sem Blender, a peça fica de fora. */
export function avaliarRodada(
  rodada: Pick<Rodada, 'resultados'>,
  base: BaseReferencias = REFERENCIAS,
): { pecas: Partial<Record<PecaPontuada, AvaliacaoPeca>>; nota: { nota: number; parcial: boolean } | null } {
  const pecas: Partial<Record<PecaPontuada, AvaliacaoPeca>> = {};
  for (const peca of Object.keys(BENCH_DA_PECA) as PecaPontuada[]) {
    const r = rodada.resultados.find((x) => x.bench === BENCH_DA_PECA[peca]);
    const pontuacao = r?.valores.pontuacao;
    if (!r?.blender || typeof pontuacao !== 'number') continue;
    const a = avaliarPeca(
      peca,
      { pontuacao, backend: r.blender.backend as BackendBlender, versaoBlender: r.blender.versao, nomePeca: r.blender.dispositivo },
      base,
    );
    if (a) pecas[peca] = a;
  }
  return { pecas, nota: notaDoPc(Object.values(pecas)) };
}
