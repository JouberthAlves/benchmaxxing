import { describe, expect, it } from 'vitest';
import { BASE, cpuPorId, discoPorId, type BaseDePecas } from '../base';
import {
  AVISO_MUITO_ABAIXO,
  AVISO_PECAS_ANTIGAS,
  AVISO_TJMAX,
  calcularNotaGeral,
  notaArmazenamento,
  notaPlaca,
  notaRam,
  ORDEM_NOTA,
  PESOS,
  TEXTO_TEMPERATURA_REFERENCIA,
} from '../nota';
import type { NotaPeca, SpecsPerfil } from '../tipos';
import {
  AVISO_BLENDER_GPU,
  AVISO_COMPARTILHADA,
  AVISO_LINUX,
  avisoNotaIncompletaBlender,
  medidasBlenderDaRodada,
  notaCpuBlender,
  notaDaRodadaBlender,
  notaGpuBlender,
  notasDoPcBlender,
  notaTemperaturaBlender,
  TEXTO_GPU_SEM_SUPORTE,
} from './notaBlender';
import { TEXTO_IGPU_FORA_DA_BASE, TEXTO_IGPU_SEM_SUPORTE, TEXTO_POLARIS_SEM_SUPORTE, type BaseBlender } from './tipos';

/**
 * Base Blender SINTÉTICA (valores inventados pra teste, não vêm do Open Data), com ids reais da base
 * de peças. Âncoras: CPU 1.600 e GPU 16.000 (um quarto da âncora dá nota 5.000).
 */
const BB: BaseBlender = {
  versao: '2026-12-10',
  versaoBlender: '4.5.0',
  snapshot: { arquivo: 'opendata-2026-12-10.jsonl', sha256: 'a'.repeat(64) },
  ancoras: { cpu: { id: 'topo-amd-ryzen-9-9950x3d2', valor: 1600 }, gpu: { id: 'geforce-rtx-5090', valor: 16000 } },
  cpus: {
    'topo-amd-ryzen-9-9950x3d2': { valor: 1600, amostra: 12, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 9 9950X3D2 16-Core Processor' },
    'amd-ryzen-7-5700x': { valor: 400, amostra: 5, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor' },
    'amd-ryzen-3-3200g': { valor: 100, amostra: 4, selo: 'estimativa', sistema: 'linux', nomeOpenData: 'AMD Ryzen 3 3200G with Radeon Vega Graphics' },
  },
  gpus: {
    'geforce-rtx-5090': { valor: 16000, amostra: 200, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'NVIDIA GeForce RTX 5090', tipoDispositivo: 'OPTIX' },
    'amd-radeon-rx-9060-xt-16gb': {
      valor: 4000,
      amostra: 1,
      selo: 'estimativa',
      sistema: 'windows',
      nomeOpenData: 'AMD Radeon RX 9060 XT',
      tipoDispositivo: 'HIP',
      compartilhadaCom: ['amd-radeon-rx-9060-xt-8gb'],
    },
    // Uma referência pra RX 580 que nunca pode ser usada (a placa está em semSuporteGpu).
    'amd-radeon-rx-580': { valor: 900, amostra: 9, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Radeon RX 580', tipoDispositivo: 'HIP' },
  },
  semSuporteGpu: { 'radeon-vega-8-ryzen-3-3200g': 'Motivo do mapa pra Vega 8.', 'amd-radeon-rx-580': TEXTO_POLARIS_SEM_SUPORTE },
};

const ref5700x = BB.cpus['amd-ryzen-7-5700x'] ?? null;
const ref3200g = BB.cpus['amd-ryzen-3-3200g'] ?? null;
const ref5090 = BB.gpus['geforce-rtx-5090'] ?? null;
const ref9060 = BB.gpus['amd-radeon-rx-9060-xt-16gb'] ?? null;
const CENAS = '(soma de monster, junkshop e classroom)';

describe('medidasBlenderDaRodada', () => {
  it('Blender na CPU e na GPU, CrystalDiskMark e HWiNFO', () => {
    const m = medidasBlenderDaRodada({
      resultados: [
        { bench: 'blender-cpu', valores: { pontos: 408, monster: 100 } },
        { bench: 'blender-gpu', valores: { pontos: 4000 } },
        { bench: 'crystaldiskmark', valores: { leituraSeq: 3500, escritaSeq: 3000, leitura4k: 60, escrita4k: 200 } },
        { bench: 'hwinfo', valores: { tempMaxCpu: 74, pptMaxCpu: 76, potMaxGpu: 160 } },
      ],
    });
    expect(m).toEqual({
      pontosCpu: 408,
      pontosGpu: 4000,
      leituraSeq: 3500,
      escritaSeq: 3000,
      leitura4k: 60,
      escrita4k: 200,
      tempMaxCpu: 74,
      pptMaxCpu: 76,
      potMaxGpu: 160,
    });
  });

  it('não lê a bateria Clássica (CPU-Z e FurMark) nem a chave errada', () => {
    const m = medidasBlenderDaRodada({
      resultados: [
        { bench: 'cpuz', valores: { single: 625, multi: 5898, pontos: 1 } },
        { bench: 'furmark2', valores: { pontos: 11000 } },
        { bench: 'blender-cpu', valores: { monster: 100, junkshop: 100, classroom: 100 } },
      ],
    });
    expect(m).toEqual({});
  });

  it('pontos e disco só maiores que 0; tudo só finito; o HWiNFO aceita qualquer número finito', () => {
    for (const ruim of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const m = medidasBlenderDaRodada({
        resultados: [
          { bench: 'blender-cpu', valores: { pontos: ruim } },
          { bench: 'blender-gpu', valores: { pontos: ruim } },
          { bench: 'crystaldiskmark', valores: { leituraSeq: ruim, escritaSeq: 1, leitura4k: ruim, escrita4k: ruim } },
        ],
      });
      expect(m).toEqual({ escritaSeq: 1 });
    }
    expect(
      medidasBlenderDaRodada({ resultados: [{ bench: 'hwinfo', valores: { tempMaxCpu: Number.NaN, pptMaxCpu: Number.POSITIVE_INFINITY, potMaxGpu: 0 } }] }),
    ).toEqual({ potMaxGpu: 0 });
    // O HWiNFO só precisa ser finito (0 e negativo passam; a nota de temperatura e a fonte decidem).
    expect(medidasBlenderDaRodada({ resultados: [{ bench: 'hwinfo', valores: { tempMaxCpu: 0, pptMaxCpu: -1 } }] })).toEqual({
      tempMaxCpu: 0,
      pptMaxCpu: -1,
    });
  });
});

describe('notaCpuBlender', () => {
  it('10.000 × r(pontos, âncora CPU), sem teto, mínimo 1', () => {
    const n = (pontos: number) => notaCpuBlender({ pontos, ref: null, modelo: 'x' }, BB).nota;
    expect(n(1600)).toBe(10000);
    expect(n(400)).toBe(5000);
    expect(n(6400)).toBe(20000);
    expect(n(0.000001)).toBe(1);
    // √(408 ÷ 1.600) = 0,50498
    expect(n(408)).toBe(5050);
  });

  it('medido: selo medida, texto da rodada, detalhes e a linha "Blender" contra a média', () => {
    const n = notaCpuBlender({ pontos: 408, ref: ref5700x, modelo: 'AMD Ryzen 7 5700X 8-Core Processor', nomeBase: 'Ryzen 7 5700X' }, BB);
    expect(n).toMatchObject({ tipo: 'cpu', nota: 5050, peso: PESOS.cpu, selo: 'medida', modelo: 'AMD Ryzen 7 5700X 8-Core Processor' });
    expect(n.explicacao).toBe(`Blender 4.5.0 desta rodada: 408 amostras por minuto ${CENAS}. Topo: 1.600.`);
    expect(n.detalhes).toEqual([
      { rotulo: 'Blender (CPU)', valor: '408' },
      { rotulo: 'Topo', valor: '1.600' },
    ]);
    expect(n.seloBase).toBeUndefined();
    expect(n.avisos).toBeUndefined();
    expect(n.medias).toEqual([{ rotulo: 'Blender', delta: 0.02, faixa: 'na-media', texto: 'Na média do Ryzen 7 5700X (+2%)' }]);
  });

  it('números em pt-BR com até 2 casas', () => {
    const n = notaCpuBlender({ pontos: 1234.567, ref: null, modelo: 'x' }, BB);
    expect(n.explicacao).toBe(`Blender 4.5.0 desta rodada: 1.234,57 amostras por minuto ${CENAS}. Topo: 1.600.`);
    expect(n.detalhes[0]?.valor).toBe('1.234,57');
    expect(n.medias).toBeUndefined();
  });

  it('medido bem abaixo da média: aviso; média estimada no texto; sem nomeBase usa o modelo', () => {
    const abaixo = notaCpuBlender({ pontos: 340, ref: ref5700x, modelo: 'x', nomeBase: 'Ryzen 7 5700X' }, BB);
    expect(abaixo.medias?.[0]).toMatchObject({ faixa: 'muito-abaixo', texto: '15% abaixo da média', aviso: AVISO_MUITO_ABAIXO });
    const estimada = notaCpuBlender({ pontos: 100, ref: ref3200g, modelo: 'Meu 3200G' }, BB);
    expect(estimada.medias?.[0]?.texto).toBe('Na média do Meu 3200G (0%) (média estimada)');
    expect(estimada.selo).toBe('medida');
  });

  it('pela base (Windows, fonte única): selo pela-base, seloBase e o texto da média pública', () => {
    const n = notaCpuBlender({ ref: ref5700x, modelo: 'AMD Ryzen 7 5700X 8-Core Processor', nomeBase: 'Ryzen 7 5700X' }, BB);
    expect(n).toMatchObject({ nota: 5000, selo: 'pela-base', seloBase: 'fonte-unica' });
    expect(n.explicacao).toBe(
      'Média pública do Ryzen 7 5700X no Blender 4.5.0: 400 (5 execuções no Open Data) (a rodada não tem o Blender no processador). Topo: 1.600.',
    );
    expect(n.detalhes).toEqual([
      { rotulo: 'Blender (CPU)', valor: '400' },
      { rotulo: 'Topo', valor: '1.600' },
    ]);
    expect(n.medias).toBeUndefined();
    expect(n.avisos).toBeUndefined();
  });

  it('pela base estimativa do Linux: selo estimativa, "no Linux" e o aviso; build não diz "a rodada não tem"', () => {
    const n = notaCpuBlender({ ref: ref3200g, modelo: 'x', nomeBase: 'Ryzen 3 3200G', build: true }, BB);
    expect(n).toMatchObject({ nota: 2500, selo: 'estimativa', seloBase: 'estimativa', avisos: [AVISO_LINUX] });
    expect(n.explicacao).toBe('Média pública do Ryzen 3 3200G no Blender 4.5.0: 100 (4 execuções no Open Data, no Linux). Topo: 1.600.');
    expect(n.explicacao).not.toContain('todos os sistemas');
    // Amostra 1: "execução", no singular; 1.234 com o separador do pt-BR.
    const uma = notaCpuBlender({ ref: { ...ref3200g, amostra: 1 } as NonNullable<typeof ref3200g>, modelo: 'x', nomeBase: 'Ryzen 3 3200G', build: true }, BB);
    expect(uma.explicacao).toBe('Média pública do Ryzen 3 3200G no Blender 4.5.0: 100 (1 execução no Open Data, no Linux). Topo: 1.600.');
    const muitas = notaCpuBlender({ ref: { ...ref5700x, amostra: 1234 } as NonNullable<typeof ref5700x>, modelo: 'x', nomeBase: 'Ryzen 7 5700X', build: true }, BB);
    expect(muitas.explicacao).toBe('Média pública do Ryzen 7 5700X no Blender 4.5.0: 400 (1.234 execuções no Open Data). Topo: 1.600.');
    // Windows com 1 execução: sem "no Linux" e sem o aviso.
    const win1 = notaCpuBlender({ ref: { ...ref5700x, amostra: 1, selo: 'estimativa' } as NonNullable<typeof ref5700x>, modelo: 'x', nomeBase: 'Ryzen 7 5700X', build: true }, BB);
    expect(win1.explicacao).toBe('Média pública do Ryzen 7 5700X no Blender 4.5.0: 400 (1 execução no Open Data). Topo: 1.600.');
    expect(win1.avisos).toBeUndefined();
  });

  it('referência compartilhada usada pela base: aviso; medida, sem o aviso', () => {
    const comp = { ...ref5700x, compartilhadaCom: ['amd-ryzen-7-5800x'] } as NonNullable<typeof ref5700x>;
    expect(notaCpuBlender({ ref: comp, modelo: 'x' }, BB).avisos).toEqual([AVISO_COMPARTILHADA]);
    expect(notaCpuBlender({ pontos: 400, ref: comp, modelo: 'x' }, BB).avisos).toBeUndefined();
    expect(notaCpuBlender({ ref: { ...comp, compartilhadaCom: [] }, modelo: 'x' }, BB).avisos).toBeUndefined();
  });

  it('referência do Linux: aviso só pela base (fonte única também); medida, sem o aviso nem "no Linux"', () => {
    const linux = { ...ref5700x, sistema: 'linux' } as NonNullable<typeof ref5700x>;
    const pelaBase = notaCpuBlender({ ref: linux, modelo: 'x', nomeBase: 'Ryzen 7 5700X' }, BB);
    expect(pelaBase).toMatchObject({ selo: 'pela-base', seloBase: 'fonte-unica', avisos: [AVISO_LINUX] });
    expect(pelaBase.explicacao).toBe(
      'Média pública do Ryzen 7 5700X no Blender 4.5.0: 400 (5 execuções no Open Data, no Linux) (a rodada não tem o Blender no processador). Topo: 1.600.',
    );
    const medida = notaCpuBlender({ pontos: 400, ref: linux, modelo: 'x', nomeBase: 'Ryzen 7 5700X' }, BB);
    expect(medida.selo).toBe('medida');
    expect(medida.avisos).toBeUndefined();
    expect(medida.explicacao).not.toContain('Linux');
    // Linux e compartilhada: os dois avisos, compartilhada primeiro.
    const ambos = notaCpuBlender({ ref: { ...linux, compartilhadaCom: ['amd-ryzen-7-5800x'] }, modelo: 'x' }, BB);
    expect(ambos.avisos).toEqual([AVISO_COMPARTILHADA, AVISO_LINUX]);
  });

  it('sem medição e sem referência: sem-dado (peso mantido, nota 0)', () => {
    const naBase = notaCpuBlender({ ref: null, modelo: 'AMD Ryzen 5 2600', nomeBase: 'Ryzen 5 2600' }, BB);
    expect(naBase).toMatchObject({ nota: 0, peso: 25, selo: 'sem-dado', modelo: 'AMD Ryzen 5 2600', detalhes: [] });
    expect(naBase.explicacao).toBe('Falta o Blender no processador: a rodada não tem e a base Blender não tem o Ryzen 5 2600.');
    const fora = notaCpuBlender({ pontos: 0, ref: null, modelo: 'Core i5-12400F' }, BB);
    expect(fora.selo).toBe('sem-dado');
    expect(fora.explicacao).toBe('Falta o Blender no processador, e o processador está fora da base Blender.');
  });

  it('build (ou o seu PC pela base) sem referência: o texto não fala de rodada', () => {
    const naBase = notaCpuBlender({ ref: null, modelo: 'x', nomeBase: 'Ryzen 5 2600', build: true }, BB);
    expect(naBase.selo).toBe('sem-dado');
    expect(naBase.explicacao).toBe('A base Blender não tem o Ryzen 5 2600.');
    expect(notaCpuBlender({ ref: null, modelo: 'x', build: true }, BB).explicacao).toBe('O processador está fora da base Blender.');
  });
});

describe('notaGpuBlender', () => {
  it('10.000 × r(pontos, âncora GPU), sem teto, mínimo 1', () => {
    const n = (pontos: number) => notaGpuBlender({ pontos, ref: null, modelo: 'x' }, BB).nota;
    expect(n(16000)).toBe(10000);
    expect(n(4000)).toBe(5000);
    expect(n(64000)).toBe(20000);
    expect(n(0.00001)).toBe(1);
  });

  it('medido: diz o backend medido e termina com o aviso do Blender', () => {
    const n = notaGpuBlender(
      { pontos: 4000, ref: ref9060, tipoMedido: 'HIP', modelo: 'AMD Radeon RX 9060 XT', nomeBase: 'Radeon RX 9060 XT 16 GB' },
      BB,
    );
    expect(n).toMatchObject({ tipo: 'gpu', nota: 5000, peso: PESOS.gpu, selo: 'medida', modelo: 'AMD Radeon RX 9060 XT' });
    expect(n.explicacao).toBe(`Blender 4.5.0 desta rodada (HIP): 4.000 amostras por minuto ${CENAS}. Topo: 16.000. ${AVISO_BLENDER_GPU}`);
    expect(n.detalhes).toEqual([
      { rotulo: 'Blender (GPU)', valor: '4.000' },
      { rotulo: 'Topo', valor: '16.000' },
    ]);
    expect(n.medias).toEqual([
      { rotulo: 'Blender', delta: 0, faixa: 'na-media', texto: 'Na média do Radeon RX 9060 XT 16 GB (0%) (média estimada)' },
    ]);
    expect(n.avisos).toBeUndefined();
    expect(n.seloBase).toBeUndefined();
  });

  it('backend: o medido, senão o da referência; OptiX, HIP, oneAPI; sem nenhum, sem parênteses', () => {
    expect(notaGpuBlender({ pontos: 9000, ref: ref5090, modelo: 'x' }, BB).explicacao).toContain('desta rodada (OptiX):');
    expect(notaGpuBlender({ pontos: 9000, ref: null, tipoMedido: 'ONEAPI', modelo: 'x' }, BB).explicacao).toContain('desta rodada (oneAPI):');
    expect(notaGpuBlender({ pontos: 9000, ref: null, tipoMedido: 'OPTIX', modelo: 'x' }, BB).explicacao).toContain('desta rodada (OptiX):');
    expect(notaGpuBlender({ pontos: 9000, ref: null, modelo: 'x' }, BB).explicacao).toBe(
      `Blender 4.5.0 desta rodada: 9.000 amostras por minuto ${CENAS}. Topo: 16.000. ${AVISO_BLENDER_GPU}`,
    );
  });

  it('medido num backend diferente do da referência: não compara com a média', () => {
    const n = notaGpuBlender({ pontos: 1000, ref: ref5090, tipoMedido: 'HIP', modelo: 'x' }, BB);
    expect(n.medias).toBeUndefined();
    expect(n.selo).toBe('medida');
    expect(n.explicacao).toContain('(HIP)');
  });

  it('pela base: selo pela referência, aviso de compartilhada; o texto igual ao da CPU (sem backend nem aviso do Blender)', () => {
    const n = notaGpuBlender({ ref: ref9060, modelo: 'x', nomeBase: 'Radeon RX 9060 XT 16 GB' }, BB);
    expect(n).toMatchObject({ nota: 5000, selo: 'estimativa', seloBase: 'estimativa', avisos: [AVISO_COMPARTILHADA] });
    // Amostra 1 (no Windows): "execução", no singular.
    expect(n.explicacao).toBe(
      'Média pública da Radeon RX 9060 XT 16 GB no Blender 4.5.0: 4.000 (1 execução no Open Data) ' +
        '(a rodada não tem o Blender na placa de vídeo). Topo: 16.000.',
    );
    const build = notaGpuBlender({ ref: ref5090, modelo: 'x', nomeBase: 'GeForce RTX 5090', build: true }, BB);
    expect(build).toMatchObject({ nota: 10000, selo: 'pela-base', seloBase: 'fonte-unica' });
    expect(build.avisos).toBeUndefined();
    expect(build.explicacao).toBe('Média pública da GeForce RTX 5090 no Blender 4.5.0: 16.000 (200 execuções no Open Data). Topo: 16.000.');
  });

  it('pela base com referência do Linux: "no Linux" e o aviso (junto do de compartilhada); medida, sem', () => {
    const linux = { ...ref9060, sistema: 'linux' } as NonNullable<typeof ref9060>;
    const n = notaGpuBlender({ ref: linux, modelo: 'x', nomeBase: 'Radeon RX 9060 XT 16 GB', build: true }, BB);
    expect(n).toMatchObject({ nota: 5000, selo: 'estimativa', avisos: [AVISO_COMPARTILHADA, AVISO_LINUX] });
    expect(n.explicacao).toBe('Média pública da Radeon RX 9060 XT 16 GB no Blender 4.5.0: 4.000 (1 execução no Open Data, no Linux). Topo: 16.000.');
    const soLinux = notaGpuBlender({ ref: { ...linux, compartilhadaCom: [] }, modelo: 'x' }, BB);
    expect(soLinux.avisos).toEqual([AVISO_LINUX]);
    const medida = notaGpuBlender({ pontos: 4000, ref: linux, tipoMedido: 'HIP', modelo: 'x' }, BB);
    expect(medida.avisos).toBeUndefined();
    expect(medida.explicacao).not.toContain('Linux');
  });

  it('sem suporte e nada medido: sem-dado com o motivo, mesmo com referência', () => {
    const n = notaGpuBlender({ ref: ref9060, semSuporte: TEXTO_POLARIS_SEM_SUPORTE, modelo: 'Radeon RX 580' }, BB);
    expect(n).toMatchObject({ nota: 0, peso: 30, selo: 'sem-dado', modelo: 'Radeon RX 580', avisos: [TEXTO_GPU_SEM_SUPORTE] });
    expect(n.explicacao).toBe(`${TEXTO_POLARIS_SEM_SUPORTE} A bateria Blender não dá nota de placa de vídeo pra este PC.`);
    expect(TEXTO_GPU_SEM_SUPORTE).toBe('Placa de vídeo sem suporte no Blender 4.5');
    // Medido (a placa rodou): vale a medição.
    expect(notaGpuBlender({ pontos: 4000, semSuporte: 'x', ref: null, modelo: 'x' }, BB)).toMatchObject({ nota: 5000, selo: 'medida' });
  });

  it('sem medição e sem referência: sem-dado', () => {
    const naBase = notaGpuBlender({ ref: null, modelo: 'x', nomeBase: 'GeForce RTX 3060 12 GB' }, BB);
    expect(naBase).toMatchObject({ nota: 0, selo: 'sem-dado' });
    expect(naBase.explicacao).toBe('Falta o Blender na placa de vídeo: a rodada não tem e a base Blender não tem a GeForce RTX 3060 12 GB.');
    expect(naBase.avisos).toBeUndefined();
    expect(notaGpuBlender({ ref: null, modelo: 'x' }, BB).explicacao).toBe(
      'Falta o Blender na placa de vídeo, e a placa de vídeo está fora da base Blender.',
    );
    // Build (ou o seu PC pela base): sem rodada, o texto não fala dela.
    expect(notaGpuBlender({ ref: null, modelo: 'x', nomeBase: 'GeForce RTX 3060 12 GB', build: true }, BB).explicacao).toBe(
      'A base Blender não tem a GeForce RTX 3060 12 GB.',
    );
    expect(notaGpuBlender({ ref: null, modelo: 'x', build: true }, BB).explicacao).toBe('A placa de vídeo está fora da base Blender.');
  });

  it('as constantes de texto', () => {
    expect(AVISO_BLENDER_GPU).toBe('O Blender mede a placa renderizando cenas 3D, não em jogo: a ordem das placas pode mudar nos jogos.');
    expect(AVISO_COMPARTILHADA).toBe('O Open Data junta este modelo com outro parecido: a média vale para os dois.');
    expect(AVISO_LINUX).toBe('Nota feita com resultados do Linux: este modelo não tem resultados do Windows no Open Data.');
  });
});

describe('notaTemperaturaBlender', () => {
  const cpu5700x = cpuPorId('amd-ryzen-7-5700x'); // TjMax 90 °C

  it('folga até o TjMax do processador, com os textos do render', () => {
    const n = notaTemperaturaBlender({ pico: 74, cpu: cpu5700x });
    // d = 16 → 5.000 + 500 × 6
    expect(n).toMatchObject({ tipo: 'temperatura', nota: 8000, peso: 15, selo: 'medida' });
    expect(n.explicacao).toBe('Pico de 74 °C no render do Blender na CPU; o limite do Ryzen 7 5700X é 90 °C (16 °C de folga).');
    expect(n.detalhes).toEqual([
      { rotulo: 'Pico no render', valor: '74 °C' },
      { rotulo: 'Limite (TjMax)', valor: '90 °C' },
      { rotulo: 'Folga', valor: '16 °C' },
    ]);
    expect(n.avisos).toBeUndefined();
    // A folga é arredondada a 0,1 °C antes da nota (15,65 → 15,7; sem o arredondamento daria 7.825).
    expect(notaTemperaturaBlender({ pico: 74.35, cpu: cpu5700x }).nota).toBe(7850);
  });

  it('sem TjMax: 95 °C com aviso; acima do limite: 0', () => {
    const fora = notaTemperaturaBlender({ pico: 75, cpu: null });
    expect(fora.nota).toBe(10000);
    expect(fora.avisos).toEqual([AVISO_TJMAX]);
    expect(fora.explicacao).toBe('Pico de 75 °C no render do Blender na CPU; o limite do processador é 95 °C (20 °C de folga).');
    const semTj = notaTemperaturaBlender({ pico: 96.5, cpu: cpu5700x ? { ...cpu5700x, tjmaxC: undefined } : null });
    expect(semTj.nota).toBe(0);
    expect(semTj.explicacao).toBe('Pico de 96,5 °C no render do Blender na CPU; o limite do processador é 95 °C (1,5 °C acima do limite).');
    expect(semTj.avisos).toEqual([AVISO_TJMAX]);
  });

  it('sem pico: sem-dado', () => {
    for (const pico of [undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const n = notaTemperaturaBlender({ pico, cpu: cpu5700x });
      expect(n).toMatchObject({ selo: 'sem-dado', nota: 0, peso: 15 });
      expect(n.explicacao).toBe('Sem o pico de temperatura do processador no render do Blender nesta rodada.');
    }
  });
});

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

const specs5700x: SpecsPerfil = {
  cpu: { tipo: 'cpu', nome: 'AMD Ryzen 7 5700X 8-Core Processor', detalhes: {}, baseId: 'amd-ryzen-7-5700x' },
  gpu: { tipo: 'gpu', nome: 'AMD Radeon RX 9060 XT', detalhes: { memória: '16 GB' }, baseId: 'amd-radeon-rx-9060-xt-16gb' },
  placa: { tipo: 'placa', nome: 'MSI B550M-A PRO (MS-7C96)', detalhes: {} },
  fonte: { watts: 600, certificacao: '80 Plus' },
  ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
  armazenamento: [{ nome: 'KINGSTON SNV3S1000G', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' }],
};

const specs3200g: SpecsPerfil = {
  ...specs5700x,
  cpu: { tipo: 'cpu', nome: 'AMD Ryzen 3 3200G with Radeon Vega Graphics', detalhes: {}, baseId: 'amd-ryzen-3-3200g' },
  gpu: { tipo: 'gpu', nome: 'AMD Radeon(TM) Vega 8 Graphics', detalhes: {}, baseId: 'radeon-vega-8-ryzen-3-3200g' },
};

function porTipo(notas: readonly NotaPeca[]): Record<string, NotaPeca> {
  return Object.fromEntries(notas.map((n) => [n.tipo, n]));
}

describe('notasDoPcBlender', () => {
  it('as 7 notas na ORDEM_NOTA: Blender na CPU e na GPU; disco, RAM e placa como a Clássica', () => {
    const notas = notasDoPcBlender(specs5700x, { pontosCpu: 408, pontosGpu: 4000, tempMaxCpu: 74, pptMaxCpu: 76, potMaxGpu: 160 }, BB);
    expect(notas.map((n) => n.tipo)).toEqual(ORDEM_NOTA);
    const t = porTipo(notas);
    expect(t.cpu).toMatchObject({ nota: 5050, selo: 'medida', modelo: 'AMD Ryzen 7 5700X 8-Core Processor' });
    expect(t.cpu?.medias?.[0]?.texto).toBe('Na média do Ryzen 7 5700X (+2%)');
    expect(t.gpu).toMatchObject({ nota: 5000, selo: 'medida' });
    // O backend da referência (a medida não diz qual foi) e a média pelo nome da base.
    expect(t.gpu?.explicacao).toContain('(HIP)');
    expect(t.gpu?.medias?.[0]?.texto).toBe('Na média do Radeon RX 9060 XT 16 GB (0%) (média estimada)');
    expect(t.armazenamento).toEqual(
      notaArmazenamento({ medidos: {}, disco: discoPorId('kingston-nv3-1tb'), tipoLido: 'NVMe', modelo: 'KINGSTON SNV3S1000G' }),
    );
    expect(t.ram).toEqual(notaRam(specs5700x.ram));
    expect(t.placa).toEqual(notaPlaca(specs5700x.placa));
    // 76 + 160 + 75 = 311 W em 600 W: u = 0,52 → 1,00 × 0,80
    expect(t.fonte).toMatchObject({ nota: 8000, selo: 'medida' });
    expect(t.temperatura).toMatchObject({ nota: 8000, selo: 'medida' });
    expect(t.temperatura?.explicacao).toContain('no render do Blender na CPU');
  });

  it('o disco medido entra (CrystalDiskMark da rodada)', () => {
    const medidas = { leituraSeq: 3500, escritaSeq: 3000, leitura4k: 60, escrita4k: 200 };
    const t = porTipo(notasDoPcBlender(specs5700x, medidas, BB));
    expect(t.armazenamento).toEqual(
      notaArmazenamento({ medidos: medidas, disco: discoPorId('kingston-nv3-1tb'), tipoLido: 'NVMe', modelo: 'KINGSTON SNV3S1000G' }),
    );
    expect(t.armazenamento?.selo).toBe('medida');
  });

  it('nada medido: CPU e GPU pela base Blender; fonte pelo TDP e pela TBP da placa', () => {
    const t = porTipo(notasDoPcBlender(specs5700x, {}, BB));
    expect(t.cpu).toMatchObject({ nota: 5000, selo: 'pela-base', seloBase: 'fonte-unica' });
    expect(t.cpu?.explicacao).toContain('(a rodada não tem o Blender no processador)');
    expect(t.gpu).toMatchObject({ nota: 5000, selo: 'estimativa', avisos: [AVISO_COMPARTILHADA] });
    // 65 W + 160 W + 75 W
    expect(t.fonte?.detalhes[0]).toEqual({ rotulo: 'Consumo', valor: '300 W' });
    expect(t.temperatura?.selo).toBe('sem-dado');
  });

  it('vídeo integrado: sem nota de GPU com o motivo do mapa (ou o texto padrão); fonte sem a placa', () => {
    const t = porTipo(notasDoPcBlender(specs3200g, { pontosCpu: 100 }, BB));
    expect(t.gpu).toMatchObject({ selo: 'sem-dado', nota: 0, avisos: [TEXTO_GPU_SEM_SUPORTE] });
    expect(t.gpu?.explicacao).toBe('Motivo do mapa pra Vega 8. A bateria Blender não dá nota de placa de vídeo pra este PC.');
    expect(t.fonte?.explicacao).toContain('com o vídeo integrado');
    const semMapa = porTipo(notasDoPcBlender(specs3200g, {}, { ...BB, semSuporteGpu: {} }));
    expect(semMapa.gpu?.explicacao).toBe(`${TEXTO_IGPU_SEM_SUPORTE} A bateria Blender não dá nota de placa de vídeo pra este PC.`);
    // O 3200G da base sintética só tem referência do Linux: pela base, o aviso; medido, não.
    expect(semMapa.cpu).toMatchObject({ selo: 'estimativa', avisos: [AVISO_LINUX] });
    expect(semMapa.cpu?.explicacao).toContain('(4 execuções no Open Data, no Linux)');
    expect(t.cpu?.avisos).toBeUndefined();
    // Vídeo integrado fora da base de peças (só o nome lido, que pode ser RDNA): o texto que não diz Vega.
    const lido = notasDoPcBlender(
      { ...specs3200g, cpu: { tipo: 'cpu', nome: 'Processador X', detalhes: {} }, gpu: { tipo: 'gpu', nome: 'AMD Radeon(TM) Graphics', detalhes: {} } },
      {},
      BB,
    );
    expect(porTipo(lido).gpu?.explicacao).toBe(`${TEXTO_IGPU_FORA_DA_BASE} A bateria Blender não dá nota de placa de vídeo pra este PC.`);
  });

  it('placa em semSuporteGpu: o motivo, mesmo com referência na base', () => {
    const rx580: SpecsPerfil = { ...specs5700x, gpu: { tipo: 'gpu', nome: 'Radeon RX 580', detalhes: {}, baseId: 'amd-radeon-rx-580' } };
    const t = porTipo(notasDoPcBlender(rx580, {}, BB));
    expect(t.gpu).toMatchObject({ selo: 'sem-dado', avisos: [TEXTO_GPU_SEM_SUPORTE] });
    expect(t.gpu?.explicacao).toBe(`${TEXTO_POLARIS_SEM_SUPORTE} A bateria Blender não dá nota de placa de vídeo pra este PC.`);
    // Medida mesmo assim: vale a medição, sem comparar com a referência (a placa não tem referência válida).
    const medida = porTipo(notasDoPcBlender(rx580, { pontosGpu: 900 }, BB)).gpu;
    expect(medida).toMatchObject({ selo: 'medida', nota: 2372 });
    expect(medida?.medias).toBeUndefined();
    expect(medida?.explicacao).not.toContain('(HIP)');
  });

  it('placa da base de peças sem referência Blender, e processador fora da base de peças', () => {
    const outras: SpecsPerfil = {
      ...specs5700x,
      cpu: { tipo: 'cpu', nome: 'Processador Desconhecido 9000', detalhes: {} },
      gpu: { tipo: 'gpu', nome: 'GeForce RTX 3060', detalhes: {}, baseId: 'geforce-rtx-3060-12gb' },
    };
    const t = porTipo(notasDoPcBlender(outras, {}, BB));
    expect(t.gpu?.explicacao).toBe('Falta o Blender na placa de vídeo: a rodada não tem e a base Blender não tem a GeForce RTX 3060 12 GB.');
    expect(t.cpu?.explicacao).toBe('Falta o Blender no processador, e o processador está fora da base Blender.');
  });

  it('peças sem baseId, casadas pelo nome, e base de peças injetada', () => {
    const s: SpecsPerfil = {
      ...specs5700x,
      cpu: { tipo: 'cpu', nome: 'AMD Ryzen 7 5700X 8-Core Processor', detalhes: {} },
      gpu: { tipo: 'gpu', nome: 'NVIDIA GeForce RTX 5090', detalhes: {} },
    };
    const t = porTipo(notasDoPcBlender(s, {}, BB));
    expect(t.cpu).toMatchObject({ selo: 'pela-base', nota: 5000 });
    expect(t.gpu).toMatchObject({ selo: 'pela-base', nota: 10000 });
    // Base de peças injetada (nome inventado): vale ela, não a BASE.
    const base: BaseDePecas = { ...BASE, cpus: BASE.cpus.map((c) => (c.id === 'amd-ryzen-7-5700x' ? { ...c, nome: 'CPU Injetada' } : c)) };
    expect(notasDoPcBlender(specs5700x, {}, BB, {}, base)[0]?.explicacao).toContain('Média pública do CPU Injetada');
  });

  it('build: valores da base sem "a rodada não tem" e temperatura de referência (5.000)', () => {
    const t = porTipo(notasDoPcBlender(specs5700x, { tempMaxCpu: 99 }, BB, { build: true }));
    expect(t.cpu?.explicacao).not.toContain('a rodada não tem');
    expect(t.gpu?.explicacao).not.toContain('a rodada não tem');
    expect(t.temperatura).toMatchObject({ nota: 5000, selo: 'referencia', explicacao: TEXTO_TEMPERATURA_REFERENCIA });
  });
});

describe('avisoNotaIncompletaBlender', () => {
  const nota = (tipo: NotaPeca['tipo'], selo: NotaPeca['selo'], avisos?: string[]): NotaPeca => ({
    tipo,
    nota: 1,
    peso: 1,
    explicacao: '',
    selo,
    detalhes: [],
    ...(avisos ? { avisos } : {}),
  });

  it('nada faltando: null (medida e referência não contam)', () => {
    expect(avisoNotaIncompletaBlender([])).toBeNull();
    expect(avisoNotaIncompletaBlender([nota('cpu', 'medida'), nota('temperatura', 'referencia')])).toBeNull();
  });

  it('o que faltou, na ordem das notas, sem repetir', () => {
    expect(
      avisoNotaIncompletaBlender([
        nota('cpu', 'pela-base'),
        nota('cpu', 'sem-dado'),
        nota('gpu', 'estimativa'),
        nota('armazenamento', 'pela-base'),
        nota('ram', 'sem-dado'),
        nota('fonte', 'pela-base'),
        nota('placa', 'sem-dado'),
        nota('temperatura', 'sem-dado'),
      ]),
    ).toBe(
      'Nota incompleta: faltou o Blender no processador, o Blender na placa de vídeo, o CrystalDiskMark, a memória, ' +
        'o consumo do HWiNFO, o chipset da placa e a temperatura do HWiNFO',
    );
  });

  it('placa sem suporte e fonte sem dado', () => {
    expect(avisoNotaIncompletaBlender([nota('gpu', 'sem-dado', [TEXTO_GPU_SEM_SUPORTE]), nota('fonte', 'sem-dado')])).toBe(
      'Nota incompleta: faltou a placa de vídeo, sem suporte no Blender e a fonte no Meu PC',
    );
    expect(avisoNotaIncompletaBlender([nota('gpu', 'sem-dado')])).toBe('Nota incompleta: faltou o Blender na placa de vídeo');
  });
});

describe('notaDaRodadaBlender', () => {
  const resultados: { bench: string; valores: Record<string, number> }[] = [
    { bench: 'blender-cpu', valores: { monster: 150, junkshop: 100, classroom: 158, pontos: 408 } },
    { bench: 'hwinfo', valores: { tempMaxCpu: 74, pptMaxCpu: 76, potMaxGpu: 160 } },
  ];

  it('com as peças da rodada: as 7 notas, a geral e o aviso do que faltou', () => {
    const outro: SpecsPerfil = { ...specs5700x, cpu: { tipo: 'cpu', nome: 'Outro', detalhes: {} } };
    const n = notaDaRodadaBlender({ resultados, pecas: specs5700x }, outro, BB);
    expect(n.specs).toBe(specs5700x);
    expect(n.avisoPecas).toBeNull();
    expect(n.pecas.map((p) => p.tipo)).toEqual(ORDEM_NOTA);
    expect(porTipo(n.pecas).cpu).toMatchObject({ nota: 5050, selo: 'medida' });
    expect(n.geral).toBe(calcularNotaGeral(n.pecas));
    // Não é build: a temperatura é a medida no render e a GPU diz que a rodada não tem o Blender nela.
    expect(porTipo(n.pecas).temperatura).toMatchObject({ selo: 'medida', nota: 8000 });
    expect(porTipo(n.pecas).gpu?.explicacao).toContain('(a rodada não tem o Blender na placa de vídeo)');
    expect(n.acimaDoTopo).toBe(false);
    expect(n.aviso).toBe('Nota incompleta: faltou o Blender na placa de vídeo e o CrystalDiskMark');
  });

  it('rodada sem peças: o perfil atual, com aviso', () => {
    const n = notaDaRodadaBlender({ resultados }, specs5700x, BB);
    expect(n.avisoPecas).toBe(AVISO_PECAS_ANTIGAS);
    expect(n.specs).toBe(specs5700x);
  });

  it('acima do topo', () => {
    const n = notaDaRodadaBlender(
      { resultados: [{ bench: 'blender-cpu', valores: { pontos: 1600 * 100 } }, { bench: 'blender-gpu', valores: { pontos: 16000 * 100 } }] },
      specs5700x,
      BB,
    );
    expect(n.geral).toBeGreaterThan(10000);
    expect(n.acimaDoTopo).toBe(true);
  });
});
