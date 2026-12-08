/**
 * Metodologia da comparação real (v0.9.0). Funções puras: a mesma pontuação com a mesma base e a
 * mesma versão da metodologia dá sempre o mesmo resultado.
 *
 * Por peça não existe nota de 0 a 10.000: cada peça tem a pontuação do próprio benchmark (CPU e GPU
 * pelo Blender Open Data) em duas escalas. Absoluta: a posição entre todos os modelos do mundo.
 * Relativa: a sua peça contra outras do mesmo modelo. A nota de 0 a 10.000 é a harmonia do PC
 * (README, "Como a nota funciona"), que não é calculada aqui.
 */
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

/**
 * Escala absoluta: de 0 a 100, quanto dos modelos do ranking a pontuação supera ("acima de X% dos
 * modelos"). Uma casa decimal; ranking vazio dá 0.
 */
export function nivelMundial(pontuacao: number, ranking: readonly ModeloReferencia[]): number {
  if (ranking.length === 0 || !Number.isFinite(pontuacao)) return 0;
  const abaixo = ranking.filter((m) => mediana(m) < pontuacao).length;
  return Math.round((abaixo / ranking.length) * 1000) / 10;
}

export interface AvaliacaoPeca {
  peca: PecaPontuada;
  pontuacao: number;
  backend: BackendBlender;
  /** O modelo da base que casou com o nome da peça (undefined = modelo fora da base). */
  modelo?: ModeloReferencia;
  /** "Melhor que X% das rodadas do mesmo modelo"; null sem modelo ou com amostra insuficiente. */
  percentil: number | null;
  /** Escala absoluta: posição (1 = o mais rápido) entre os modelos e o nível de 0 a 100. */
  posicao: number;
  totalModelos: number;
  nivel: number;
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
  const modelo = acharModelo(medicao.nomePeca, [medicao.backend], base);
  const avisos: string[] = [];
  let percentil: number | null = null;
  if (!modelo) avisos.push('Esse modelo não aparece na base do Blender Open Data: dá pra ver a posição entre os modelos, mas não a comparação com PCs iguais.');
  else if (modelo.n < AMOSTRA_MINIMA) avisos.push(`Só ${modelo.n} resultado(s) desse modelo na base: poucos pra comparar com PCs iguais.`);
  else percentil = percentilMesmoModelo(medicao.pontuacao, modelo.quantis);
  if (peca === 'gpu') avisos.push('Cada fabricante usa um modo de renderização diferente (OptiX, HIP, oneAPI): a comparação entre marcas é aproximada.');
  return {
    peca,
    pontuacao: medicao.pontuacao,
    backend: medicao.backend,
    modelo,
    percentil,
    posicao: posicaoEntreModelos(medicao.pontuacao, ranking),
    totalModelos: ranking.length,
    nivel: nivelMundial(medicao.pontuacao, ranking),
    avisos,
  };
}

/** O teste do Blender que mede cada peça. */
export const BENCH_DA_PECA: Readonly<Record<PecaPontuada, 'blenderCpu' | 'blenderGpu'>> = { cpu: 'blenderCpu', gpu: 'blenderGpu' };

/** Avaliação de cada peça de uma rodada salva, pelo Blender rodado pelo app; sem Blender, a peça fica de fora. */
export function avaliarRodada(
  rodada: Pick<Rodada, 'resultados'>,
  base: BaseReferencias = REFERENCIAS,
): { pecas: Partial<Record<PecaPontuada, AvaliacaoPeca>> } {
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
  return { pecas };
}
