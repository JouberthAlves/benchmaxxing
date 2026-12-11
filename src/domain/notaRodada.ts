/**
 * A nota de uma rodada pela bateria dela (v0.12.0): a da bateria Blender sai do `notaDaRodadaBlender`
 * (com a base Blender conferida); a da Clássica (e a de toda rodada sem o campo `bateria`, de antes da
 * 0.12.0) continua a do `notaDaRodada`. Funções puras; nada é guardado.
 */
import { BASE, type BaseDePecas } from './base';
import { BASE_BLENDER } from './blender/baseBlenderDados';
import { notaDaRodadaBlender } from './blender/notaBlender';
import type { BaseBlender } from './blender/tipos';
import { notaDaRodada, type NotaDaRodada } from './nota';
import { bateriaDe } from './perfil';
import type { Rodada, SpecsPerfil } from './tipos';

/**
 * Nota de uma rodada pela `bateria` gravada nela: Blender → `notaDaRodadaBlender`; senão (Clássica ou
 * sem o campo) a de sempre. As peças são as da rodada (ou, sem elas, as do perfil, com o aviso).
 */
export function notaDaRodadaPelaBateria(
  rodada: Rodada,
  pecasDoPerfil: SpecsPerfil,
  base: BaseDePecas = BASE,
  baseBlender: BaseBlender = BASE_BLENDER,
): NotaDaRodada {
  return bateriaDe(rodada) === 'blender'
    ? notaDaRodadaBlender(rodada, pecasDoPerfil, baseBlender, base)
    : notaDaRodada(rodada, pecasDoPerfil, base);
}
