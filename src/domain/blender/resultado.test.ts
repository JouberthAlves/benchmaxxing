import { describe, expect, it } from 'vitest';
import { avisoBateriasDiferentes, bateriaDaRodada, montarResultado, valoresDoResultado } from './resultado';
import type { CenaBlender, CenaMedida } from './tipos';

/** Cenas SINTÉTICAS (números inventados, só pra conta). */
function cena(c: CenaBlender, amostras: number, mudar: Partial<CenaMedida> = {}): CenaMedida {
  return {
    cena: c,
    amostrasPorMinuto: amostras,
    versaoBlender: '4.5.0',
    tipoDispositivo: 'CPU',
    dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
    ...mudar,
  };
}

const M = cena('monster', 112.431);
const J = cena('junkshop', 75.222);
const C = cena('classroom', 55.111);

describe('montarResultado', () => {
  it('lista vazia → null', () => {
    expect(montarResultado('cpu', [])).toBeNull();
  });

  it('nenhuma cena conhecida (dado de fora sem validação) → null, sem lançar', () => {
    expect(montarResultado('cpu', [{ ...M, cena: 'outra' as CenaBlender }])).toBeNull();
    expect(montarResultado('gpu', [{ ...M, cena: 'outra' as CenaBlender }, { ...J, cena: 'x' as CenaBlender }])).toBeNull();
  });

  it('cena desconhecida junto de uma conhecida: fica de fora', () => {
    const r = montarResultado('cpu', [{ ...C, cena: 'outra' as CenaBlender }, M]);
    expect(r?.cenas).toEqual([M]);
    expect(r?.avisos).toEqual(['Faltaram as cenas junkshop e classroom']);
  });

  it('completa: soma arredondada a 2 casas, na ordem das cenas, sem aviso', () => {
    const r = montarResultado('cpu', [C, M, J]);
    expect(r).toEqual({
      alvo: 'cpu',
      tipoDispositivo: 'CPU',
      dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
      versaoBlender: '4.5.0',
      cenas: [M, J, C],
      pontuacao: 242.76,
      avisos: [],
    });
  });

  it('arredonda a soma (não cada cena)', () => {
    const r = montarResultado('cpu', [cena('monster', 0.004), cena('junkshop', 0.004), cena('classroom', 0.004)]);
    expect(r?.pontuacao).toBe(0.01);
  });

  it('o alvo vem do parâmetro', () => {
    const g = (c: CenaBlender) => cena(c, 1000, { tipoDispositivo: 'OPTIX', dispositivo: 'NVIDIA GeForce RTX 3060' });
    const r = montarResultado('gpu', [g('monster'), g('junkshop'), g('classroom')]);
    expect(r?.alvo).toBe('gpu');
    expect(r?.tipoDispositivo).toBe('OPTIX');
    expect(r?.pontuacao).toBe(3000);
  });

  it('cena repetida: vale a última, um aviso por cena', () => {
    const r = montarResultado('cpu', [cena('junkshop', 10), M, cena('junkshop', 20), C, cena('junkshop', 30)]);
    expect(r?.cenas.map((c) => c.amostrasPorMinuto)).toEqual([112.431, 30, 55.111]);
    expect(r?.pontuacao).toBe(197.54);
    expect(r?.avisos).toEqual(['A cena junkshop rodou mais de uma vez: valeu a última.']);
  });

  it('faltou uma cena', () => {
    const r = montarResultado('cpu', [M, C]);
    expect(r?.pontuacao).toBeNull();
    expect(r?.cenas).toEqual([M, C]);
    expect(r?.avisos).toEqual(['Faltou a cena junkshop']);
  });

  it('faltaram duas cenas', () => {
    const r = montarResultado('cpu', [J]);
    expect(r?.pontuacao).toBeNull();
    expect(r?.avisos).toEqual(['Faltaram as cenas monster e classroom']);
  });

  for (const [campo, valor] of [
    ['dispositivo', 'Outro processador'],
    ['tipoDispositivo', 'OPTIX'],
    ['versaoBlender', '4.2.0'],
  ] as const) {
    it(`${campo} diferente entre as cenas: sem pontuação, campos da primeira cena`, () => {
      const r = montarResultado('cpu', [cena('junkshop', 75, { [campo]: valor }), C, M]);
      expect(r?.pontuacao).toBeNull();
      expect(r?.avisos).toEqual(['As cenas não rodaram todas no mesmo dispositivo: a pontuação não vale.']);
      expect(r?.dispositivo).toBe(M.dispositivo);
      expect(r?.tipoDispositivo).toBe('CPU');
      expect(r?.versaoBlender).toBe('4.5.0');
    });
  }

  it('campos do resultado = os da primeira cena na ordem (não a primeira da lista)', () => {
    const r = montarResultado('gpu', [
      cena('classroom', 1, { dispositivo: 'B' }),
      cena('monster', 1, { dispositivo: 'A' }),
    ]);
    expect(r?.dispositivo).toBe('A');
  });

  it('avisos juntos: repetida, dispositivo e falta', () => {
    const r = montarResultado('cpu', [M, cena('monster', 1, { dispositivo: 'X' }), J]);
    // A repetida (a última, "X") vale e difere da junkshop.
    expect(r?.avisos).toEqual([
      'A cena monster rodou mais de uma vez: valeu a última.',
      'As cenas não rodaram todas no mesmo dispositivo: a pontuação não vale.',
      'Faltou a cena classroom',
    ]);
  });

  describe('threads do Windows', () => {
    const com = (t: number | undefined) => [
      cena('monster', 1, { threadsCpu: t }),
      cena('junkshop', 1, { threadsCpu: 128 }),
      cena('classroom', 1),
    ];

    it('alguma cena com menos threads que o Windows: aviso', () => {
      const r = montarResultado('cpu', com(64), { threadsWindows: 128 });
      expect(r?.avisos).toEqual([
        'O Blender usou 64 de 128 threads do processador (no Windows 10, só 64 por programa): a pontuação pode sair menor.',
      ]);
      expect(r?.pontuacao).toBe(3);
    });

    it('várias cenas abaixo: o aviso diz o menor', () => {
      const r = montarResultado(
        'cpu',
        [
          cena('monster', 1, { threadsCpu: 64 }),
          cena('junkshop', 1, { threadsCpu: 32 }),
          cena('classroom', 1, { threadsCpu: 48 }),
        ],
        { threadsWindows: 128 },
      );
      expect(r?.avisos).toEqual([
        'O Blender usou 32 de 128 threads do processador (no Windows 10, só 64 por programa): a pontuação pode sair menor.',
      ]);
    });

    it('igual ou mais: sem aviso', () => {
      expect(montarResultado('cpu', com(128), { threadsWindows: 128 })?.avisos).toEqual([]);
      expect(montarResultado('cpu', com(256), { threadsWindows: 128 })?.avisos).toEqual([]);
    });

    it('sem threadsWindows ou sem threads nas cenas: sem aviso', () => {
      expect(montarResultado('cpu', com(64))?.avisos).toEqual([]);
      expect(montarResultado('cpu', [cena('monster', 1)], { threadsWindows: 128 })?.avisos).toEqual([
        'Faltaram as cenas junkshop e classroom',
      ]);
    });

    it('só no alvo cpu', () => {
      expect(montarResultado('gpu', com(64), { threadsWindows: 128 })?.avisos).toEqual([]);
    });
  });
});

describe('valoresDoResultado', () => {
  it('as cenas que existem e os pontos', () => {
    const r = montarResultado('cpu', [M, J, C]);
    expect(r && valoresDoResultado(r)).toEqual({ monster: 112.431, junkshop: 75.222, classroom: 55.111, pontos: 242.76 });
  });

  it('sem pontuação: sem pontos', () => {
    const r = montarResultado('cpu', [M, C]);
    expect(r && valoresDoResultado(r)).toEqual({ monster: 112.431, classroom: 55.111 });
  });
});

describe('bateriaDaRodada', () => {
  const rodada = (...benchs: string[]) => ({ resultados: benchs.map((bench) => ({ bench })) });

  it('Blender', () => {
    expect(bateriaDaRodada(rodada('blender-cpu'))).toBe('blender');
    expect(bateriaDaRodada(rodada('crystaldiskmark', 'blender-gpu', 'hwinfo'))).toBe('blender');
  });

  it('Clássica', () => {
    expect(bateriaDaRodada(rodada('cpuz'))).toBe('classica');
    expect(bateriaDaRodada(rodada('hwinfo', 'furmark2'))).toBe('classica');
  });

  it('as duas juntas: Blender', () => {
    expect(bateriaDaRodada(rodada('cpuz', 'blender-gpu'))).toBe('blender');
    expect(bateriaDaRodada(rodada('blender-cpu', 'furmark2'))).toBe('blender');
  });

  it('nenhuma: null', () => {
    expect(bateriaDaRodada(rodada())).toBeNull();
    expect(bateriaDaRodada(rodada('crystaldiskmark', 'hwinfo', 'blender', 'furmark'))).toBeNull();
  });
});

describe('avisoBateriasDiferentes', () => {
  const TEXTO = 'As duas rodadas usaram baterias diferentes (Clássica e Blender): CPU e GPU não se comparam.';

  it('conhecidas e diferentes', () => {
    expect(avisoBateriasDiferentes('classica', 'blender')).toBe(TEXTO);
    expect(avisoBateriasDiferentes('blender', 'classica')).toBe(TEXTO);
  });

  it('iguais ou alguma desconhecida: null', () => {
    expect(avisoBateriasDiferentes('blender', 'blender')).toBeNull();
    expect(avisoBateriasDiferentes('classica', 'classica')).toBeNull();
    expect(avisoBateriasDiferentes(null, 'blender')).toBeNull();
    expect(avisoBateriasDiferentes('classica', null)).toBeNull();
    expect(avisoBateriasDiferentes(null, null)).toBeNull();
  });
});
