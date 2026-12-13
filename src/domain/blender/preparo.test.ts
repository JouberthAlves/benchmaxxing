import { describe, expect, it } from 'vitest';
import {
  ESPACO_LIVRE_BYTES,
  estimativaPreparo,
  FAIXAS_MBPS,
  OCUPA_DEPOIS_BYTES,
  TAMANHOS_APROX,
  type FaltaPreparo,
} from './preparo';

const tudo: FaltaPreparo = { faltaLauncher: true, faltaBlender: true, faltaCenas: true, tipoDisco: 'NVMe' };
const TOTAL = 7_755_878 + 399_946_398 + 497_385_000;
/** v0.12.1: a frase do que fica no disco (o cache de 1,54 GB medido na conferência do launcher). */
const OCUPA = 'Depois de baixar, o Blender e as cenas ocupam cerca de 1,5 GB.';

describe('constantes do preparo', () => {
  it('tamanhos e espaço livre da spec (seção 13b, decisão 2)', () => {
    expect(TAMANHOS_APROX).toEqual({ launcher: 7_755_878, blender: 399_946_398, cenas: 497_385_000 });
    expect(ESPACO_LIVRE_BYTES).toBe(3_221_225_472);
    expect([...FAIXAS_MBPS]).toEqual([10, 50, 200]);
  });

  it('v0.12.1: o que o Blender e as cenas ocupam depois de baixados é o cache medido na conferência', () => {
    expect(OCUPA_DEPOIS_BYTES).toBe(1_544_114_363);
    // Ocupa mais que o download (vem compactado) e cabe nos 3 GB livres pedidos.
    expect(OCUPA_DEPOIS_BYTES).toBeGreaterThan(TAMANHOS_APROX.blender + TAMANHOS_APROX.cenas);
    expect(OCUPA_DEPOIS_BYTES).toBeLessThan(ESPACO_LIVRE_BYTES);
  });
});

describe('estimativaPreparo', () => {
  it('nada faltando → null (o disco não importa)', () => {
    expect(estimativaPreparo({ faltaLauncher: false, faltaBlender: false, faltaCenas: false, tipoDisco: 'HD' })).toBeNull();
    expect(estimativaPreparo({ faltaLauncher: false, faltaBlender: false, faltaCenas: false, tipoDisco: null })).toBeNull();
  });

  it('tudo faltando no SSD NVMe: bytes, tamanho, as 3 faixas e o texto inteiro', () => {
    const e = estimativaPreparo(tudo);
    expect(e).not.toBeNull();
    expect(e?.bytes).toBe(TOTAL);
    expect(e?.tamanhoTexto).toBe('0,9 GB');
    // 905.087.276 bytes × 8 = 7.240.698.208 bits: 724 s (12,07 min → 13), 144,8 s (2,41 → 3), 36,2 s.
    expect(e?.downloads).toEqual([
      { mbps: 10, texto: '13 min' },
      { mbps: 50, texto: '3 min' },
      { mbps: 200, texto: 'menos de 1 min' },
    ]);
    expect(e?.preparoTexto).toBe('menos de 1 min');
    expect(e?.texto).toBe(
      'Vamos baixar cerca de 0,9 GB (launcher, Blender 4.5.0 e as 3 cenas) e precisamos de 3 GB livres. ' +
        'Depois de baixar, o Blender e as cenas ocupam cerca de 1,5 GB. ' +
        'Download: uns 13 min a 10 Mbps, 3 min a 50 Mbps, menos de 1 min a 200 Mbps. ' +
        'Preparo no seu SSD NVMe: menos de 1 min.',
    );
  });

  it('download arredonda pra cima em minutos (64 s → 2 min; 6,63 min → 7 min; menos de 60 s à parte)', () => {
    // Só as cenas: 497.385.000 bytes → 397,9 s a 10 Mbps (6,63 min → 7), 79,6 s a 50 (→ 2), 19,9 s a 200.
    const e = estimativaPreparo({ faltaLauncher: false, faltaBlender: false, faltaCenas: true, tipoDisco: 'HD' });
    expect(e?.downloads.map((d) => d.texto)).toEqual(['7 min', '2 min', 'menos de 1 min']);
    // Só o Blender: 399.946.398 bytes → 319,96 s a 10 Mbps (5,33 → 6), 64 s a 50 (1,07 → 2), 16 s a 200.
    const b = estimativaPreparo({ faltaLauncher: false, faltaBlender: true, faltaCenas: false, tipoDisco: 'HD' });
    expect(b?.downloads.map((d) => d.texto)).toEqual(['6 min', '2 min', 'menos de 1 min']);
  });

  it('preparo pelo disco do sistema: SSD SATA, HD e desconhecido', () => {
    const sata = estimativaPreparo({ ...tudo, tipoDisco: 'SATA SSD' });
    expect(sata?.preparoTexto).toBe('1 a 2 min');
    expect(sata?.texto.endsWith(' Preparo no seu SSD SATA: 1 a 2 min.')).toBe(true);
    const hd = estimativaPreparo({ ...tudo, tipoDisco: 'HD' });
    expect(hd?.preparoTexto).toBe('3 a 6 min');
    expect(hd?.texto.endsWith(' Preparo no seu HD: 3 a 6 min.')).toBe(true);
    const nenhum = estimativaPreparo({ ...tudo, tipoDisco: null });
    expect(nenhum?.preparoTexto).toBe('1 a 6 min');
    expect(nenhum?.texto.endsWith(' Preparo no seu disco: 1 a 6 min.')).toBe(true);
  });

  it('só o launcher: sem preparo, tamanho em MB e "menos de 1 min" sem o "uns"', () => {
    const e = estimativaPreparo({ faltaLauncher: true, faltaBlender: false, faltaCenas: false, tipoDisco: 'HD' });
    expect(e?.bytes).toBe(7_755_878);
    expect(e?.tamanhoTexto).toBe('8 MB');
    expect(e?.preparoTexto).toBeNull();
    expect(e?.downloads.map((d) => d.texto)).toEqual(['menos de 1 min', 'menos de 1 min', 'menos de 1 min']);
    // Sem o Blender e as cenas pra baixar, nada da frase do que fica no disco (v0.12.1).
    expect(e?.texto).toBe(
      'Vamos baixar cerca de 8 MB (launcher) e precisamos de 3 GB livres. ' +
        'Download: menos de 1 min a 10 Mbps, menos de 1 min a 50 Mbps, menos de 1 min a 200 Mbps.',
    );
  });

  it('a lista do que falta: um, dois ou três itens, na ordem launcher, Blender, cenas', () => {
    const blenderECenas = estimativaPreparo({ ...tudo, faltaLauncher: false });
    expect(blenderECenas?.bytes).toBe(399_946_398 + 497_385_000);
    expect(blenderECenas?.texto.startsWith('Vamos baixar cerca de 0,9 GB (Blender 4.5.0 e as 3 cenas) e precisamos de 3 GB livres.')).toBe(true);
    const launcherEBlender = estimativaPreparo({ ...tudo, faltaCenas: false });
    expect(launcherEBlender?.texto.startsWith('Vamos baixar cerca de 0,4 GB (launcher e Blender 4.5.0) ')).toBe(true);
    // Falta só uma parte grande: ainda tem preparo (e a frase do que fica no disco).
    expect(launcherEBlender?.preparoTexto).toBe('menos de 1 min');
    expect(launcherEBlender?.texto).toContain(OCUPA);
    const cenas = estimativaPreparo({ ...tudo, faltaLauncher: false, faltaBlender: false });
    expect(cenas?.texto).toBe(
      'Vamos baixar cerca de 0,5 GB (as 3 cenas) e precisamos de 3 GB livres. ' +
        'Depois de baixar, o Blender e as cenas ocupam cerca de 1,5 GB. ' +
        'Download: uns 7 min a 10 Mbps, 2 min a 50 Mbps, menos de 1 min a 200 Mbps. ' +
        'Preparo no seu SSD NVMe: menos de 1 min.',
    );
  });

  it('v0.12.1: com o launcher no PC (o status sem o Blender pronto), o texto inteiro do Blender e das cenas', () => {
    // O caso do `prontoParaRodar` false: o launcher já está na pasta do app e não entra no download.
    expect(estimativaPreparo({ ...tudo, faltaLauncher: false, tipoDisco: 'SATA SSD' })?.texto).toBe(
      'Vamos baixar cerca de 0,9 GB (Blender 4.5.0 e as 3 cenas) e precisamos de 3 GB livres. ' +
        'Depois de baixar, o Blender e as cenas ocupam cerca de 1,5 GB. ' +
        'Download: uns 12 min a 10 Mbps, 3 min a 50 Mbps, menos de 1 min a 200 Mbps. ' +
        'Preparo no seu SSD SATA: 1 a 2 min.',
    );
  });

  it('o primeiro tempo leva "uns" só quando é em minutos', () => {
    const e = estimativaPreparo({ ...tudo, faltaCenas: false, tipoDisco: null });
    // 407.702.276 bytes: 326,2 s a 10 Mbps → 6 min; 65,2 s a 50 → 2 min; 16,3 s a 200.
    expect(e?.texto).toContain('Download: uns 6 min a 10 Mbps, 2 min a 50 Mbps, menos de 1 min a 200 Mbps.');
  });
});
