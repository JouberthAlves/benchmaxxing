/** Eixo de tempo do gráfico de temperatura (em minutos). */

/** Passo das marcas do eixo X: o menor que deixa no máximo 8 marcas (30 min → de 5 em 5, como sempre). */
export function passoMarcasX(duracaoMin: number): number {
  for (const passo of [1, 2, 5, 10, 15, 30, 60, 120]) if (duracaoMin / passo <= 8) return passo;
  return Math.ceil(duracaoMin / 8 / 60) * 60;
}

/** Duração do eixo: o fim do log arredondado pra cima até uma marca (a última marca diz "min"). */
export function duracaoDoEixo(minutos: number): number {
  if (!(minutos > 0)) return 1;
  const passo = passoMarcasX(minutos);
  return Math.max(passo, Math.ceil(minutos / passo) * passo);
}
