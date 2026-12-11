/**
 * v0.12.0: os cartões da "Preparar a bateria" seguem a bateria do perfil. Na Blender ficam o HWiNFO e
 * o CrystalDiskMark (no desktop, o Blender o app baixa no item dele, na Nova rodada, só depois do "sim";
 * no navegador, a pessoa digita os resultados); o Cyberpunk 2077, pra quem acompanha o jogo, fica nas
 * duas. Funções puras (testadas em cartoes.test.ts).
 */
import type { IdPreparacao, TipoBateria } from '../../domain/tipos';
import type { CartaoPreparar } from '../../tutoriais/passos';

/** Os programas que só a Clássica usa. */
const SO_NA_CLASSICA: readonly IdPreparacao[] = ['cpuz', 'furmark2'];

/** Os cartões que a Preparar mostra na bateria do perfil, na ordem de sempre. */
export function cartoesPelaBateria(cartoes: readonly CartaoPreparar[], bateria: TipoBateria): readonly CartaoPreparar[] {
  return bateria === 'blender' ? cartoes.filter((c) => !SO_NA_CLASSICA.includes(c.id)) : cartoes;
}

/**
 * A linha da Preparar na bateria Blender (onde o Blender entra): no desktop o app baixa e roda; no
 * navegador nada baixa nem roda, a pessoa roda o Blender Benchmark e digita os resultados.
 */
export function notaBlenderPreparar(desktop: boolean): string {
  return desktop
    ? 'Bateria Blender: aqui ficam o HWiNFO e o CrystalDiskMark. O Blender o app baixa na Nova rodada, no item dele, e só depois do seu "sim".'
    : 'Bateria Blender: aqui ficam o HWiNFO e o CrystalDiskMark. O Blender você roda no Blender Benchmark e digita os resultados na Nova rodada.';
}
