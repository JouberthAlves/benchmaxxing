import { describe, expect, it } from 'vitest';
import { BASE } from './base';
import { BASE_BLENDER } from './blender/baseBlenderDados';
import { notaDaRodadaBlender } from './blender/notaBlender';
import type { BaseBlender } from './blender/tipos';
import { notaDaRodada } from './nota';
import { notaDaRodadaPelaBateria } from './notaRodada';
import type { Rodada, SpecsPerfil } from './tipos';

/** v0.12.0: a nota de cada rodada sai pela bateria dela. Números SINTÉTICOS, perto das médias da base. */
const pecas: SpecsPerfil = {
  cpu: { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: {}, baseId: 'amd-ryzen-7-5700x' },
  gpu: { tipo: 'gpu', nome: 'Radeon RX 9060 XT 16 GB', detalhes: { deviceId: '1002:7590' }, baseId: 'amd-radeon-rx-9060-xt-16gb' },
  placa: { tipo: 'placa', nome: 'MSI B550M-A PRO', detalhes: { chipset: 'B550' } },
  fonte: { watts: 600, certificacao: '80 Plus Bronze' },
  ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
  armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' }],
};

const comum = {
  id: 'f00dbabe-1111-4222-8333-944455556666',
  data: '2026-12-10T21:30:00-03:00',
  nome: 'Rodada 1',
  condicoes: {
    gabineteFechado: true,
    planoEnergia: 'Alto desempenho',
    versaoDriverGpu: 'Adrenalin 25.11.1',
    perfilBios: 'Padrão',
    programasFechados: true,
  },
  completa: true,
  pecas,
} as const;

const hwinfo = { bench: 'hwinfo', origem: 'digitado', valores: { tempMaxCpu: 78, pptMaxCpu: 90, potMaxGpu: 150 } } as const;
const cdm = {
  bench: 'crystaldiskmark',
  origem: 'digitado',
  valores: { leituraSeq: 5388, escritaSeq: 1154, leitura4k: 48, escrita4k: 158 },
} as const;

const classica: Rodada = {
  ...comum,
  resultados: [
    hwinfo,
    { bench: 'cpuz', origem: 'digitado', valores: { single: 641, multi: 6040 } },
    { bench: 'furmark2', origem: 'digitado', valores: { pontos: 10731 } },
    cdm,
  ],
  bateria: 'classica',
};

const blender: Rodada = {
  ...comum,
  resultados: [
    hwinfo,
    { bench: 'blender-cpu', origem: 'importado', valores: { monster: 84.6, junkshop: 57.9, classroom: 47.8, pontos: 190.3 } },
    {
      bench: 'blender-gpu',
      origem: 'importado',
      valores: { monster: 900.12, junkshop: 450.5, classroom: 264.53, pontos: 1615.15 },
    },
    cdm,
  ],
  bateria: 'blender',
};

describe('notaDaRodadaPelaBateria', () => {
  it('Clássica, com o campo ou sem ele (rodadas de antes da 0.12.0): a nota de sempre', () => {
    expect(notaDaRodadaPelaBateria(classica, pecas)).toEqual(notaDaRodada(classica, pecas));
    const antiga: Rodada = { ...classica };
    delete antiga.bateria;
    expect(notaDaRodadaPelaBateria(antiga, pecas)).toEqual(notaDaRodada(antiga, pecas));
  });

  it('Blender: a nota do Blender, com a base Blender do app', () => {
    const n = notaDaRodadaPelaBateria(blender, pecas);
    expect(n).toEqual(notaDaRodadaBlender(blender, pecas, BASE_BLENDER));
    const cpu = n.pecas.find((p) => p.tipo === 'cpu');
    expect(cpu?.selo).toBe('medida');
    expect(cpu?.explicacao).toMatch(/^Blender 4\.5\.0 desta rodada: 190,3 amostras por minuto/);
    expect(n.pecas.find((p) => p.tipo === 'gpu')?.explicacao).toContain('1.615,15 amostras por minuto');
    // A nota de sempre não sabe ler o Blender: a da bateria é outra.
    expect(n.geral).not.toBe(notaDaRodada(blender, pecas).geral);
  });

  it('Blender sem o Blender na rodada: CPU e GPU pela base Blender, nunca pela base da Clássica', () => {
    const soDisco: Rodada = { ...blender, resultados: [hwinfo, cdm] };
    const n = notaDaRodadaPelaBateria(soDisco, pecas);
    const cpu = n.pecas.find((p) => p.tipo === 'cpu');
    expect(cpu?.selo).toBe('pela-base');
    expect(cpu?.explicacao).toContain('Média pública do Ryzen 7 5700X no Blender 4.5.0: 190,29');
    expect(n.aviso).toBe('Nota incompleta: faltou o Blender no processador e o Blender na placa de vídeo');
  });

  it('as bases vêm por parâmetro (a base Blender dada vale no lugar da do app)', () => {
    const outra: BaseBlender = {
      ...BASE_BLENDER,
      ancoras: { ...BASE_BLENDER.ancoras, cpu: { ...BASE_BLENDER.ancoras.cpu, valor: BASE_BLENDER.ancoras.cpu.valor * 4 } },
    };
    const comOutra = notaDaRodadaPelaBateria(blender, pecas, BASE, outra);
    expect(comOutra).toEqual(notaDaRodadaBlender(blender, pecas, outra, BASE));
    const cpu = (n: typeof comOutra) => n.pecas.find((p) => p.tipo === 'cpu')?.nota ?? 0;
    // Âncora 4× maior: a nota da CPU sai da âncora dada (e fica perto da metade, pela raiz quadrada).
    expect(cpu(comOutra)).toBe(Math.round(10000 * Math.sqrt(190.3 / (BASE_BLENDER.ancoras.cpu.valor * 4))));
    expect(cpu(comOutra)).toBeCloseTo(cpu(notaDaRodadaPelaBateria(blender, pecas)) / 2, -1);
  });
});
