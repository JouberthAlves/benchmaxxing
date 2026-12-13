import { describe, expect, it } from 'vitest';
import type { PecaBaseGpu, PecaBaseIgpu } from '../base';
import {
  backendDoFabricante,
  escolherDispositivoGpu,
  lerDispositivos,
  suporteGpuBlender,
  type DispositivoListado,
} from './suporte';
import { TEXTO_IGPU_FORA_DA_BASE, TEXTO_IGPU_SEM_SUPORTE, TEXTO_POLARIS_SEM_SUPORTE, type TipoDispositivo } from './tipos';

/** Peças e listas SINTÉTICAS (montadas a partir da spec; a saída real do `devices` é conferida no PC de casa). */
function gpu(id: string, nome: string, fabricante: string): PecaBaseGpu {
  return { id, nome, fabricante, apelidos: [], metricas: {} };
}

const igpu: PecaBaseIgpu = {
  id: 'radeon-graphics-ryzen-5-5600g',
  nome: 'Radeon Graphics (Ryzen 5 5600G)',
  cpu: 'Ryzen 5 5600G',
  apelidos: [],
  metricas: {},
};

/** Um item da lista; `nomeLauncher` (o nome como o launcher imprimiu) igual ao `nome` quando não vem. */
const d = (nome: string, tipo: TipoDispositivo, nomeLauncher = nome): DispositivoListado => ({ nome, tipo, nomeLauncher });

describe('lerDispositivos', () => {
  it('uma linha por dispositivo, CRLF ou LF, nome normalizado', () => {
    const texto =
      'AMD Ryzen 7 5700X 8-Core Processor\tCPU\r\n' +
      'NVIDIA GeForce RTX 3060 (Display)\tOPTIX\r\n' +
      'NVIDIA   GeForce RTX 3060\tCUDA\n' +
      'AMD Radeon RX 9060 XT\tHIP\n';
    expect(lerDispositivos(texto)).toEqual([
      d('AMD Ryzen 7 5700X 8-Core Processor', 'CPU'),
      d('NVIDIA GeForce RTX 3060', 'OPTIX', 'NVIDIA GeForce RTX 3060 (Display)'),
      d('NVIDIA GeForce RTX 3060', 'CUDA', 'NVIDIA   GeForce RTX 3060'),
      d('AMD Radeon RX 9060 XT', 'HIP'),
    ]);
  });

  it('guarda o nome exato do launcher (pro --device-name), só sem espaço nas pontas', () => {
    expect(lerDispositivos('NVIDIA GeForce RTX 3060 (Display)\tOPTIX')).toEqual([
      { nome: 'NVIDIA GeForce RTX 3060', tipo: 'OPTIX', nomeLauncher: 'NVIDIA GeForce RTX 3060 (Display)' },
    ]);
    expect(lerDispositivos('  AMD Radeon RX 9060 XT  (Display) \tHIP\r\n')).toEqual([
      { nome: 'AMD Radeon RX 9060 XT', tipo: 'HIP', nomeLauncher: 'AMD Radeon RX 9060 XT  (Display)' },
    ]);
  });

  it('deixa de fora: sem TAB, nome vazio, tipo fora da lista', () => {
    const texto = [
      'Fetching metadata from server',
      'Sem tab CPU',
      '\tCPU',
      '   (Display)\tHIP',
      'Placa\tVULKAN',
      'Placa\toptix',
      'Placa\t',
      'Intel(R) Arc(TM) A770 Graphics\tONEAPI',
      'Apple M2\tMETAL',
      '',
    ].join('\n');
    expect(lerDispositivos(texto)).toEqual([d('Intel(R) Arc(TM) A770 Graphics', 'ONEAPI'), d('Apple M2', 'METAL')]);
  });

  it('apara o tipo', () => {
    expect(lerDispositivos('Placa\t HIP \r\n')).toEqual([d('Placa', 'HIP')]);
  });

  it('vazio → lista vazia', () => {
    expect(lerDispositivos('')).toEqual([]);
  });
});

describe('backendDoFabricante', () => {
  it('NVIDIA, AMD, Intel, sem diferença de maiúsculas', () => {
    expect(backendDoFabricante('NVIDIA')).toBe('OPTIX');
    expect(backendDoFabricante('nvidia')).toBe('OPTIX');
    expect(backendDoFabricante('AMD')).toBe('HIP');
    expect(backendDoFabricante('amd')).toBe('HIP');
    expect(backendDoFabricante('Intel')).toBe('ONEAPI');
    expect(backendDoFabricante('INTEL')).toBe('ONEAPI');
  });

  it('resto: null', () => {
    expect(backendDoFabricante('Matrox')).toBeNull();
    expect(backendDoFabricante('')).toBeNull();
    expect(backendDoFabricante('Apple')).toBeNull();
  });
});

describe('suporteGpuBlender', () => {
  const rtx = gpu('nvidia-geforce-rtx-3060', 'GeForce RTX 3060 12 GB', 'NVIDIA');
  const rx9060 = gpu('amd-radeon-rx-9060-xt', 'Radeon RX 9060 XT', 'AMD');
  const arc = gpu('intel-arc-a770', 'Arc A770', 'Intel');
  const rx580 = gpu('amd-radeon-rx-580', 'Radeon RX 580', 'AMD');
  const estranha = gpu('matrox-g200', 'Matrox G200', 'Matrox');
  const mapa = { 'amd-radeon-rx-580': TEXTO_POLARIS_SEM_SUPORTE, 'nvidia-geforce-rtx-3060': 'Motivo de teste.' };

  it('1. iGPU da base: sem suporte, mesmo com nome que pareça placa', () => {
    expect(suporteGpuBlender(igpu, 'NVIDIA GeForce RTX 3060', {})).toEqual({
      suportada: false,
      motivo: TEXTO_IGPU_SEM_SUPORTE,
    });
    // Vem antes do mapa.
    expect(suporteGpuBlender(igpu, '', { [igpu.id]: 'Outro motivo.' })).toEqual({
      suportada: false,
      motivo: TEXTO_IGPU_SEM_SUPORTE,
    });
  });

  it('2. id no mapa: o motivo do mapa (antes do fabricante)', () => {
    expect(suporteGpuBlender(rx580, 'Radeon RX 580', mapa)).toEqual({ suportada: false, motivo: TEXTO_POLARIS_SEM_SUPORTE });
    expect(suporteGpuBlender(rtx, 'NVIDIA GeForce RTX 3060', mapa)).toEqual({ suportada: false, motivo: 'Motivo de teste.' });
  });

  it('mapa: só chave própria (nada do protótipo)', () => {
    const peca = gpu('toString', 'Placa', 'NVIDIA');
    expect(suporteGpuBlender(peca, '', {})).toEqual({ suportada: true, tipo: 'OPTIX' });
  });

  it('3. peça da base: pelo fabricante (o nome lido não importa)', () => {
    expect(suporteGpuBlender(rtx, 'Radeon RX 580', {})).toEqual({ suportada: true, tipo: 'OPTIX' });
    expect(suporteGpuBlender(rx9060, '', {})).toEqual({ suportada: true, tipo: 'HIP' });
    expect(suporteGpuBlender(arc, '', {})).toEqual({ suportada: true, tipo: 'ONEAPI' });
    expect(suporteGpuBlender(rx580, '', {})).toEqual({ suportada: true, tipo: 'HIP' });
  });

  it('3. fabricante desconhecido: o nome da peça no texto', () => {
    expect(suporteGpuBlender(estranha, 'GeForce', {})).toEqual({
      suportada: false,
      motivo: 'Não sei se o Blender 4.5 consegue usar a Matrox G200.',
    });
  });

  describe('4. fora da base, pelo nome lido', () => {
    const casos: [string, ReturnType<typeof suporteGpuBlender>][] = [
      ['NVIDIA GeForce RTX 5090', { suportada: true, tipo: 'OPTIX' }],
      ['GeForce GTX 1060 6GB', { suportada: true, tipo: 'OPTIX' }],
      ['Quadro P2000', { suportada: true, tipo: 'OPTIX' }],
      // Sem "GeForce"/"NVIDIA" no nome: só o `rtx` e o `gtx` da regra pegam.
      ['RTX 4060', { suportada: true, tipo: 'OPTIX' }],
      ['GTX 1650', { suportada: true, tipo: 'OPTIX' }],
      ['NVIDIA RTX A4000', { suportada: true, tipo: 'OPTIX' }],
      ['NVIDIA T400', { suportada: true, tipo: 'OPTIX' }],
      ['AMD Radeon RX 470', { suportada: false, motivo: TEXTO_POLARIS_SEM_SUPORTE }],
      ['Radeon RX 580 2048SP', { suportada: false, motivo: TEXTO_POLARIS_SEM_SUPORTE }],
      ['AMD Radeon RX590', { suportada: false, motivo: TEXTO_POLARIS_SEM_SUPORTE }],
      ['AMD Radeon RX 5500 XT', { suportada: true, tipo: 'HIP' }],
      ['AMD Radeon RX 6600', { suportada: true, tipo: 'HIP' }],
      ['AMD Radeon RX 9060 XT', { suportada: true, tipo: 'HIP' }],
      ['Intel(R) Arc(TM) A770 Graphics', { suportada: true, tipo: 'ONEAPI' }],
      ['Arc B580', { suportada: true, tipo: 'ONEAPI' }],
      // "Radeon Graphics" pode ser RDNA (Ryzen 7000): o texto não diz Vega; só o nome com Vega diz.
      ['AMD Radeon(TM) Graphics', { suportada: false, motivo: TEXTO_IGPU_FORA_DA_BASE }],
      ['AMD Radeon RX Vega 11 Graphics', { suportada: false, motivo: TEXTO_IGPU_SEM_SUPORTE }],
      ['Radeon Graphics', { suportada: false, motivo: TEXTO_IGPU_FORA_DA_BASE }],
      // v1.0.0: vídeo integrado da Intel, "só placa dedicada" (não afirma que o Blender não roda nele).
      ['Intel(R) UHD Graphics 630', { suportada: false, motivo: TEXTO_IGPU_FORA_DA_BASE }],
      ['Intel(R) Graphics', { suportada: false, motivo: TEXTO_IGPU_FORA_DA_BASE }],
      // A regra da spec usa `\b` depois dos 4 dígitos: placa de notebook ("6600M") não casa.
      ['Radeon RX 6600M', { suportada: false, motivo: 'Não sei se o Blender 4.5 consegue usar esta placa de vídeo.' }],
      ['', { suportada: false, motivo: 'Não sei se o Blender 4.5 consegue usar esta placa de vídeo.' }],
      ['Microsoft Basic Display Adapter', { suportada: false, motivo: 'Não sei se o Blender 4.5 consegue usar esta placa de vídeo.' }],
    ];
    for (const [nome, esperado] of casos) {
      it(nome || '(vazio)', () => {
        expect(suporteGpuBlender(null, nome, {})).toEqual(esperado);
      });
    }

    it('o mapa não vale sem peça da base', () => {
      expect(suporteGpuBlender(null, 'Radeon RX 9060 XT', { 'amd-radeon-rx-9060-xt': 'x' })).toEqual({
        suportada: true,
        tipo: 'HIP',
      });
    });
  });
});

describe('escolherDispositivoGpu', () => {
  const lista = [
    d('AMD Ryzen 7 5700G with Radeon Graphics', 'CPU'),
    d('AMD Radeon RX 9060 XT', 'HIP'),
    d('AMD Radeon(TM) Graphics', 'HIP'),
  ];

  it('a mesma chave: ok (fabricante, (R), (TM), ®, ™, graphics e espaços não contam)', () => {
    expect(escolherDispositivoGpu(lista, 'HIP', 'Radeon RX 9060 XT')).toEqual({ ok: true, dispositivo: lista[1] });
    const intel = [d('Intel(R) Arc(TM) A770 Graphics', 'ONEAPI'), d('Intel Arc B580 Graphics', 'ONEAPI')];
    expect(escolherDispositivoGpu(intel, 'ONEAPI', 'Intel® Arc™  A770')).toEqual({ ok: true, dispositivo: intel[0] });
    expect(escolherDispositivoGpu(intel, 'ONEAPI', 'ARC B580')).toEqual({ ok: true, dispositivo: intel[1] });
  });

  it('escolhe a igual entre várias', () => {
    const nv = [d('NVIDIA GeForce RTX 3060', 'OPTIX'), d('NVIDIA GeForce RTX 4090', 'OPTIX')];
    expect(escolherDispositivoGpu(nv, 'OPTIX', 'NVIDIA GeForce RTX 4090')).toEqual({ ok: true, dispositivo: nv[1] });
    expect(escolherDispositivoGpu(nv, 'OPTIX', 'geforce rtx 3060')).toEqual({ ok: true, dispositivo: nv[0] });
  });

  it('nenhuma igual e um candidato só: ok com ele (o vídeo integrado não conta)', () => {
    expect(escolherDispositivoGpu(lista, 'HIP', 'Radeon RX 9060 XT 16 GB')).toEqual({ ok: true, dispositivo: lista[1] });
  });

  it('vídeo integrado nunca é candidato, nem com nome igual', () => {
    const so = [d('AMD Radeon(TM) Graphics', 'HIP'), d('AMD Radeon 780M Graphics', 'HIP'), d('AMD Radeon Vega 8 Graphics', 'HIP')];
    for (const nome of ['AMD Radeon(TM) Graphics', 'Radeon 780M', 'Radeon Vega 8']) {
      expect(escolherDispositivoGpu(so, 'HIP', nome)).toEqual({
        ok: false,
        motivo: 'nao-listada',
        texto: 'O Blender não achou a placa de vídeo. Atualize o driver e tente de novo.',
      });
    }
  });

  it('nome com "radeon" e mais coisa não é integrado', () => {
    const l = [d('AMD Radeon PRO W7600', 'HIP')];
    expect(escolherDispositivoGpu(l, 'HIP', 'qualquer')).toEqual({ ok: true, dispositivo: l[0] });
  });

  it('só o tipo pedido é candidato', () => {
    const l = [d('NVIDIA GeForce RTX 3060', 'CUDA'), d('NVIDIA GeForce RTX 3060', 'OPTIX')];
    expect(escolherDispositivoGpu(l, 'OPTIX', 'RTX 3060')).toEqual({ ok: true, dispositivo: l[1] });
  });

  it('nenhuma igual e vários candidatos: ambígua', () => {
    const nv = [d('NVIDIA GeForce RTX 3060', 'OPTIX'), d('NVIDIA GeForce RTX 4090', 'OPTIX')];
    expect(escolherDispositivoGpu(nv, 'OPTIX', 'GeForce RTX 5090')).toEqual({
      ok: false,
      motivo: 'ambigua',
      texto: 'Achei mais de uma placa de vídeo e não sei qual é a GeForce RTX 5090.',
    });
  });

  it('duas placas com a mesma chave do nome: ambígua (o mesmo --device-name não separa as duas)', () => {
    const duas = [d('NVIDIA GeForce RTX 3060', 'OPTIX'), d('NVIDIA GeForce RTX 3060', 'OPTIX')];
    expect(escolherDispositivoGpu(duas, 'OPTIX', 'GeForce RTX 3060')).toEqual({
      ok: false,
      motivo: 'ambigua',
      texto: 'Achei mais de uma placa de vídeo e não sei qual é a GeForce RTX 3060.',
    });
    // Mesmo com uma terceira, diferente, na lista.
    const tres = [...duas, d('NVIDIA GeForce RTX 4090', 'OPTIX')];
    expect(escolherDispositivoGpu(tres, 'OPTIX', 'GeForce RTX 3060')).toMatchObject({ ok: false, motivo: 'ambigua' });
    // A outra, que é única, continua ok.
    expect(escolherDispositivoGpu(tres, 'OPTIX', 'GeForce RTX 4090')).toEqual({ ok: true, dispositivo: tres[2] });
  });

  it('devolve o item com o nome exato do launcher', () => {
    const l = lerDispositivos('AMD Radeon RX 9060 XT  (Display)\tHIP\nAMD Radeon(TM) Graphics\tHIP\n');
    const escolha = escolherDispositivoGpu(l, 'HIP', 'Radeon RX 9060 XT');
    expect(escolha).toEqual({
      ok: true,
      dispositivo: { nome: 'AMD Radeon RX 9060 XT', tipo: 'HIP', nomeLauncher: 'AMD Radeon RX 9060 XT  (Display)' },
    });
  });

  it('nenhum candidato, OptiX e a placa em CUDA: driver antigo', () => {
    const l = [d('AMD Ryzen 7 5700X', 'CPU'), d('NVIDIA GeForce GTX 1060 6GB', 'CUDA')];
    expect(escolherDispositivoGpu(l, 'OPTIX', 'GeForce GTX 1060 6GB')).toEqual({
      ok: false,
      motivo: 'driver-antigo',
      texto: 'O Blender só achou a placa no modo CUDA. Atualize o driver da NVIDIA (535 ou mais novo) e tente de novo.',
    });
  });

  it('CUDA só conta pro OptiX', () => {
    const l = [d('NVIDIA GeForce GTX 1060 6GB', 'CUDA')];
    expect(escolherDispositivoGpu(l, 'HIP', 'Radeon RX 9060 XT')).toMatchObject({ ok: false, motivo: 'nao-listada' });
  });

  it('nenhum candidato e sem CUDA: não listada', () => {
    expect(escolherDispositivoGpu([d('AMD Ryzen 7 5700X', 'CPU')], 'OPTIX', 'RTX 3060')).toEqual({
      ok: false,
      motivo: 'nao-listada',
      texto: 'O Blender não achou a placa de vídeo. Atualize o driver e tente de novo.',
    });
    expect(escolherDispositivoGpu([], 'ONEAPI', 'Arc A770')).toMatchObject({ ok: false, motivo: 'nao-listada' });
  });
});
