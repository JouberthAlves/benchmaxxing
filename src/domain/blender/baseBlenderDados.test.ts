import { afterEach, describe, expect, it, vi } from 'vitest';
import pacote from '../../../package.json';
import dados from '../../data/base/blender.json';
import { validarBaseBlender } from './baseBlender';
import { BASE_BLENDER } from './baseBlenderDados';
import { VERSAO_BLENDER } from './tipos';

/** v0.12.0: a base Blender do app, carregada do `blender.json` e conferida na carga. */
describe('BASE_BLENDER', () => {
  afterEach(() => {
    vi.doUnmock('../../data/base/blender.json');
    vi.resetModules();
  });

  it('é o blender.json conferido pelo validarBaseBlender (Blender 4.5.0, com as âncoras na base)', () => {
    const v = validarBaseBlender(dados);
    if (!v.ok) throw new Error(v.erro);
    expect(BASE_BLENDER).toEqual(v.base);
    expect(BASE_BLENDER.versaoBlender).toBe(VERSAO_BLENDER);
    expect(BASE_BLENDER.cpus[BASE_BLENDER.ancoras.cpu.id]?.valor).toBe(BASE_BLENDER.ancoras.cpu.valor);
    expect(BASE_BLENDER.gpus[BASE_BLENDER.ancoras.gpu.id]?.valor).toBe(BASE_BLENDER.ancoras.gpu.valor);
  });

  it('blender.json que não vale: a carga lança com o problema e o comando que gera a base', async () => {
    vi.resetModules();
    vi.doMock('../../data/base/blender.json', () => ({ default: { ...dados, versaoBlender: '5.1.1' } }));
    await expect(import('./baseBlenderDados')).rejects.toThrow(
      'src/data/base/blender.json não tem a forma da base Blender (rode `npm run base:blender`): ' +
        'A base Blender é do Blender 5.1.1; a bateria usa o 4.5.0.',
    );
  });

  it('blender.json que não é objeto também lança', async () => {
    vi.resetModules();
    vi.doMock('../../data/base/blender.json', () => ({ default: [] }));
    await expect(import('./baseBlenderDados')).rejects.toThrow(/rode `npm run base:blender`.*não é um objeto/);
  });

  it('o comando da mensagem existe no package.json', () => {
    expect(pacote.scripts['base:blender']).toBe('node scripts/gerar-base-blender.mjs');
  });
});
