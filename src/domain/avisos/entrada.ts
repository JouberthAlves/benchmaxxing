/**
 * v0.14.0: a entrada dos avisos montada com a base de peças (o TjMax do processador). Só no renderer: o
 * processo principal não importa a base.
 */
import { BASE, type BaseDePecas } from '../base';
import { pecasNaBase } from '../nota';
import type { Rodada, SpecsPerfil } from '../tipos';
import { avisosDaRodada, rodadaAnteriorDoPc, type EntradaAvisos } from './avisos';
import type { Aviso } from './sinais';

/**
 * v0.14.0: a entrada dos avisos de uma rodada: a anterior do mesmo PC entre `rodadas`, as peças da rodada
 * (ou as do perfil numa rodada antiga) e o TjMax do processador casado na base.
 */
export function entradaDosAvisos(
  rodada: Rodada,
  rodadas: readonly Rodada[],
  pecasDoPerfil: SpecsPerfil,
  base: BaseDePecas = BASE,
): EntradaAvisos {
  const specs = rodada.pecas ?? pecasDoPerfil;
  return {
    rodada,
    anterior: rodadaAnteriorDoPc(rodada, rodadas),
    specs,
    tjmaxC: pecasNaBase(specs, base).cpu?.tjmaxC ?? null,
  };
}

/** v0.14.0: os avisos de uma rodada, já ordenados (`avisosDaRodada` com a `entradaDosAvisos`). */
export function avisosDaRodadaNoApp(
  rodada: Rodada,
  rodadas: readonly Rodada[],
  pecasDoPerfil: SpecsPerfil,
  base: BaseDePecas = BASE,
): Aviso[] {
  return avisosDaRodada(entradaDosAvisos(rodada, rodadas, pecasDoPerfil, base));
}
