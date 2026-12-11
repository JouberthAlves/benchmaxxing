import { describe, expect, it } from 'vitest';
import { cartoesDaPreparar } from '../../tutoriais/passos';
import { cartoesPelaBateria, notaBlenderPreparar } from './cartoes';

describe('Preparar a bateria pela bateria do perfil (v0.12.0)', () => {
  const comCyberpunk = cartoesDaPreparar([{ id: 'cyberpunk-2077' }]);

  it('Clássica: os cartões de sempre', () => {
    expect(cartoesPelaBateria(comCyberpunk, 'classica').map((c) => c.id)).toEqual([
      'hwinfo',
      'cpuz',
      'furmark2',
      'crystaldiskmark',
      'cyberpunk',
    ]);
  });

  it('Blender: o HWiNFO e o CrystalDiskMark (e o Cyberpunk 2077 de quem acompanha); sem CPU-Z nem FurMark 2', () => {
    expect(cartoesPelaBateria(comCyberpunk, 'blender').map((c) => c.id)).toEqual(['hwinfo', 'crystaldiskmark', 'cyberpunk']);
    expect(cartoesPelaBateria(cartoesDaPreparar([]), 'blender').map((c) => c.id)).toEqual(['hwinfo', 'crystaldiskmark']);
  });

  it('a linha da Blender: no desktop o app baixa o Blender; no navegador, digita-se (nada baixa)', () => {
    expect(notaBlenderPreparar(true)).toBe(
      'Bateria Blender: aqui ficam o HWiNFO e o CrystalDiskMark. O Blender o app baixa na Nova rodada, no item dele, e só depois do seu "sim".',
    );
    const navegador = notaBlenderPreparar(false);
    expect(navegador).toBe(
      'Bateria Blender: aqui ficam o HWiNFO e o CrystalDiskMark. O Blender você roda no Blender Benchmark e digita os resultados na Nova rodada.',
    );
    expect(navegador).not.toMatch(/baixa/);
  });
});
