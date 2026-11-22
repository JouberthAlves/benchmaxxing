/**
 * Geometria do gráfico de linha do Ranking (v0.7.0), em funções puras (testadas no Vitest, sem DOM).
 * Eixo X = rodadas em ordem de data, uma posição por rodada; eixo Y com 4 marcas "redondas".
 */

/** Área do desenho, em px do SVG: x0/x1 = esquerda/direita, topo/base = y de cima/de baixo. */
export interface AreaLinha {
  x0: number;
  x1: number;
  topo: number;
  base: number;
}

export interface EscalaY {
  min: number;
  max: number;
  /** 4 marcas, de baixo pra cima (a primeira = min, a última = max). */
  marcas: number[];
}

export interface PontoLinha {
  /** Posição da rodada no eixo X (0 = a mais antiga). */
  indice: number;
  x: number;
  y: number;
  valor: number;
}

/** Passos "redondos": 1, 2, 2,5 e 5 × 10^k. */
function passoRedondo(minimo: number): number {
  const base = 10 ** Math.floor(Math.log10(minimo));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * base >= minimo - 1e-9) return m * base;
  return 10 * base;
}

function proximoPasso(passo: number): number {
  return passoRedondo(passo * 1.0001);
}

function arredondar(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

/**
 * Escala do eixo Y com 4 marcas igualmente espaçadas, em passos redondos, cobrindo todos os
 * valores. `passoMinimo` evita uma escala de 1 em 1 quando os valores são quase iguais (ou um só);
 * `teto` (a nota máxima) puxa a escala pra baixo quando ela passaria do teto sem precisar.
 */
export function escalaY(valores: readonly number[], passoMinimo: number, teto?: number): EscalaY {
  const finitos = valores.filter((v) => Number.isFinite(v));
  const lo = finitos.length ? Math.min(...finitos) : 0;
  const hi = finitos.length ? Math.max(...finitos) : passoMinimo * 3;
  let passo = passoRedondo(Math.max((hi - lo) / 3, passoMinimo));
  let ini = Math.floor(lo / passo) * passo;
  // Aumenta o passo até as 3 faixas cobrirem do menor ao maior valor.
  for (let i = 0; i < 20 && ini + 3 * passo < hi - 1e-9; i++) {
    passo = proximoPasso(passo);
    ini = Math.floor(lo / passo) * passo;
  }
  if (teto !== undefined && ini + 3 * passo > teto && teto - 3 * passo <= lo) ini = teto - 3 * passo;
  const marcas = [0, 1, 2, 3].map((k) => arredondar(ini + k * passo));
  return { min: marcas[0] ?? 0, max: marcas[3] ?? 0, marcas };
}

/**
 * Pontos de uma série (uma posição por rodada; null = rodada sem o valor, ponto faltando) e o
 * caminho da linha, que liga só os pontos que existem, na ordem. Com 1 ponto só não há linha.
 */
export function pontosDaLinha(
  valores: readonly (number | null)[],
  area: AreaLinha,
  escala: Pick<EscalaY, 'min' | 'max'>,
): { pontos: PontoLinha[]; caminho: string } {
  const n = valores.length;
  const largura = area.x1 - area.x0;
  const altura = area.base - area.topo;
  const faixa = escala.max - escala.min || 1;
  const pontos: PontoLinha[] = [];
  valores.forEach((valor, indice) => {
    if (valor === null || !Number.isFinite(valor)) return;
    const x = n <= 1 ? area.x0 + largura / 2 : area.x0 + (indice / (n - 1)) * largura;
    const y = area.base - ((valor - escala.min) / faixa) * altura;
    pontos.push({ indice, x, y, valor });
  });
  const caminho =
    pontos.length < 2
      ? ''
      : pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
  return { pontos, caminho };
}

/** O melhor ponto da série: a maior nota ou a menor temperatura (no empate, o mais recente). */
export function melhorPonto(pontos: readonly PontoLinha[], melhor: 'maior' | 'menor'): PontoLinha | undefined {
  let escolhido: PontoLinha | undefined;
  for (const p of pontos) {
    if (!escolhido || (melhor === 'maior' ? p.valor >= escolhido.valor : p.valor <= escolhido.valor)) escolhido = p;
  }
  return escolhido;
}

/**
 * Afasta na vertical os rótulos que ficariam um em cima do outro (o valor ao lado do último ponto
 * de cada série: CPU 75 e GPU 75 caem no mesmo y). Quem está acima sobe e quem está abaixo desce,
 * até ficarem a `distancia` px; os que já cabem não mudam. Devolve os y na mesma ordem da entrada.
 */
export function afastarRotulos(ys: readonly number[], distancia: number): number[] {
  const ordem = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  const saida = [...ys];
  // Agrupa os vizinhos que colidem e espalha cada grupo em volta do meio dele.
  let grupo: { y: number; i: number }[] = [];
  const meioDo = (g: readonly { y: number }[]) => g.reduce((s, x) => s + x.y, 0) / g.length;
  const espalhar = () => {
    const topo = meioDo(grupo) - ((grupo.length - 1) * distancia) / 2;
    grupo.forEach((g, k) => {
      saida[g.i] = grupo.length > 1 ? topo + k * distancia : g.y;
    });
  };
  for (const item of ordem) {
    if (grupo.length > 0) {
      const fundo = meioDo(grupo) + ((grupo.length - 1) * distancia) / 2;
      if (item.y - fundo < distancia) {
        grupo.push(item);
        continue;
      }
      espalhar();
    }
    grupo = [item];
  }
  if (grupo.length > 0) espalhar();
  return saida;
}
