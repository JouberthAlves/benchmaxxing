import type { NotaPeca, TipoNota } from './tipos';

export const NOTA_MAXIMA = 10000;

/**
 * Pesos PROVISÓRIOS de cada item na nota geral (em %, somam 100).
 * Vão mudar quando a base de peças estiver pronta.
 */
export const PESOS: Readonly<Record<TipoNota, number>> = {
  cpu: 25,
  gpu: 30,
  armazenamento: 10,
  ram: 10,
  fonte: 5,
  placa: 5,
  temperatura: 15,
};

export const ORDEM_NOTA: readonly TipoNota[] = ['cpu', 'gpu', 'armazenamento', 'ram', 'fonte', 'placa', 'temperatura'];

export const ROTULO_NOTA: Readonly<Record<TipoNota, string>> = {
  cpu: 'CPU',
  gpu: 'GPU',
  armazenamento: 'Armazenamento',
  ram: 'RAM',
  fonte: 'Fonte',
  placa: 'Placa-mãe',
  temperatura: 'Temperatura',
};

function limitar(n: number): number {
  return Math.min(NOTA_MAXIMA, Math.max(0, n));
}

/**
 * Nota geral = soma de (peso × nota da peça) ÷ soma dos pesos, arredondada, de 0 a 10.000.
 * Função pura.
 */
export function calcularNotaGeral(notas: readonly Pick<NotaPeca, 'nota' | 'peso'>[]): number {
  let soma = 0;
  let somaPesos = 0;
  for (const n of notas) {
    soma += n.peso * limitar(n.nota);
    somaPesos += n.peso;
  }
  if (somaPesos <= 0) return 0;
  return limitar(Math.round(soma / somaPesos));
}
