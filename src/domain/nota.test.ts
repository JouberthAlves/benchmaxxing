import { describe, expect, it } from 'vitest';
import { BASE, cpuPorId, discoPorId, gpuPorId, igpuPorId } from './base';
import {
  AVISO_DISCO_MUITO_ABAIXO,
  AVISO_FURMARK,
  AVISO_MUITO_ABAIXO,
  AVISO_PECAS_ANTIGAS,
  AVISO_TJMAX,
  avisoDiscoMuitoAbaixo,
  avisoNotaIncompleta,
  calcularNotaGeral,
  chipsetDaPlaca,
  compararComMedia,
  fator80Plus,
  fatorCanais,
  fatorCapacidade,
  fatorFolga,
  fatorVelocidade,
  faixaDoDelta,
  LIMITES_DISCO_4K,
  LIMITES_DISCO_SEQUENCIAL,
  LIMITES_MEDIA,
  medidasDaRodada,
  NOTA_MAXIMA,
  notaArmazenamento,
  notaCpu,
  notaDaRodada,
  notaFonte,
  notaGpu,
  notaPlaca,
  notaRam,
  notaTemperatura,
  NOTA_DISCO_4K,
  notaTemperaturaReferencia,
  ORDEM_NOTA,
  PESOS,
  raiz,
  TEXTO_SEM_CHIPSET,
  TEXTO_SEM_FONTE,
  TEXTO_TEMPERATURA_REFERENCIA,
  textoMedia,
  textoNotaGeral,
} from './nota';
import type { Peca, Rodada, SpecsPerfil } from './tipos';

const cpu5700x = cpuPorId('amd-ryzen-7-5700x');
const ancora = BASE.ancoras;

describe('PESOS', () => {
  it('somam 100 e cobrem todos os itens da ordem', () => {
    expect(Object.values(PESOS).reduce((a, b) => a + b, 0)).toBe(100);
    expect([...ORDEM_NOTA].sort()).toEqual(Object.keys(PESOS).sort());
    expect(PESOS).toEqual({ cpu: 25, gpu: 30, armazenamento: 10, ram: 10, temperatura: 15, fonte: 5, placa: 5 });
  });
});

describe('raiz (escala comprimida)', () => {
  it('metade do topo dá 0,7071 (não 0,5); sem teto passa de 1; com teto 1 para em 1', () => {
    expect(raiz(5000, 10000)).toBeCloseTo(0.70711, 5);
    expect(raiz(40000, 10000)).toBe(2);
    expect(raiz(40000, 10000, 1)).toBe(1);
    expect(raiz(0, 10000)).toBe(0);
    expect(raiz(10, 0)).toBe(0);
  });
});

describe('2.1 CPU', () => {
  it('5.000 × r(single) + 5.000 × r(multi): o topo dá 10.000, um quarto do topo dá 5.000', () => {
    expect(notaCpu({ single: ancora.cpuzSingle.valor, multi: ancora.cpuzMulti.valor, cpu: null, modelo: 'x' }).nota).toBe(10000);
    expect(notaCpu({ single: 869 / 4, multi: 17182 / 4, cpu: null, modelo: 'x' }).nota).toBe(5000);
  });

  it('sem teto: 4× o multi do topo (um Threadripper) dá 10.000 só nessa metade', () => {
    const n = notaCpu({ single: 869, multi: 17182 * 4, cpu: null, modelo: 'x' });
    expect(n.nota).toBe(15000);
    expect(n.selo).toBe('medida');
  });

  it('mínimo 1: uma CPU que funciona nunca tira 0', () => {
    expect(notaCpu({ single: 0.0000001, multi: 0.0000001, cpu: null, modelo: 'x' }).nota).toBe(1);
  });

  it('faltando o CPU-Z, o modelo da base: Ryzen 7 5700X (625 e 5.898) dá 4.240 + 2.929 = 7.170, pela base', () => {
    const n = notaCpu({ cpu: cpu5700x, modelo: 'AMD Ryzen 7 5700X 8-Core Processor' });
    expect(n.nota).toBe(7170);
    expect(n.selo).toBe('pela-base');
    expect(n.seloBase).toBeUndefined(); // firme (3 fontes)
    expect(n.medias).toBeUndefined(); // sem medição, sem comparação
    expect(n.explicacao).toContain('a rodada não tem o CPU-Z');
  });

  it('métrica estimativa na base: selo estimativa', () => {
    // 9950X3D: 2 fontes = estimativa.
    const n = notaCpu({ cpu: cpuPorId('topo-amd-ryzen-9-9950x3d'), modelo: 'x' });
    expect(n.selo).toBe('estimativa');
    expect(n.seloBase).toBe('estimativa');
  });

  it('medido e casado: a média de single e multi, separadas', () => {
    const n = notaCpu({ single: 631, multi: 5000, cpu: cpu5700x, modelo: 'x' });
    expect(n.medias?.map((m) => [m.rotulo, m.faixa, m.texto])).toEqual([
      ['Single', 'na-media', 'Na média do Ryzen 7 5700X (+1%)'],
      ['Multi', 'muito-abaixo', '15% abaixo da média'],
    ]);
    expect(n.medias?.[1]?.aviso).toBe(AVISO_MUITO_ABAIXO);
  });

  it('sem CPU-Z e fora da base: sem-dado', () => {
    const n = notaCpu({ cpu: null, modelo: 'Core i5-12400F' });
    expect(n.selo).toBe('sem-dado');
    expect(n.nota).toBe(0);
  });
});

describe('2.2 GPU', () => {
  it('10.000 × r(pontos ÷ RTX 5090), sem teto; o aviso do FurMark sempre na explicação', () => {
    expect(notaGpu({ pontos: 30172.5, gpu: null, modelo: 'x' }).nota).toBe(10000);
    expect(notaGpu({ pontos: 30172.5 / 4, gpu: null, modelo: 'x' }).nota).toBe(5000);
    const acima = notaGpu({ pontos: 30172.5 * 4, gpu: null, modelo: 'x' });
    expect(acima.nota).toBe(20000);
    expect(acima.explicacao).toContain(AVISO_FURMARK);
  });

  it('faltando o FurMark: a média da placa (RX 9060 XT 16 GB, 11.915, estimativa)', () => {
    const n = notaGpu({ gpu: gpuPorId('amd-radeon-rx-9060-xt-16gb'), modelo: 'x' });
    // √(11.915 ÷ 30.172,5) = 0,6284
    expect(n.nota).toBe(6284);
    expect(n.selo).toBe('estimativa');
  });

  it('vídeo integrado pela base: o grupo de 2 pentes da iGPU (Vega 7 do 5600G, 941)', () => {
    const n = notaGpu({ gpu: igpuPorId('radeon-vega-7-ryzen-5-5600g'), modelo: 'AMD Radeon(TM) Graphics' });
    expect(n.nota).toBe(1766);
    expect(n.explicacao).toContain('Vídeo integrado');
  });

  it('vídeo integrado com 1 pente: a média é a do grupo de 1 pente (428,5), não a de 2 pentes', () => {
    const igpu = igpuPorId('radeon-vega-7-ryzen-5-5600g');
    const um = notaGpu({ pontos: 430, gpu: igpu, modelo: 'AMD Radeon(TM) Graphics', pentes: 1 });
    expect(um.medias?.[0]).toMatchObject({ faixa: 'na-media', texto: 'Na média do Radeon Vega 7 (Ryzen 5 5600G) com 1 pente (0%) (média estimada)' });
    expect(um.medias?.[0]?.aviso).toBeUndefined();
    const dois = notaGpu({ pontos: 430, gpu: igpu, modelo: 'AMD Radeon(TM) Graphics', pentes: 2 });
    expect(dois.medias?.[0]?.faixa).toBe('muito-abaixo');
    // Sem o grupo de 1 pente na base, não há média para comparar.
    const semGrupo = notaGpu({ pontos: 430, gpu: igpu ? { ...igpu, umPente: undefined } : null, modelo: 'x', pentes: 1 });
    expect(semGrupo.medias).toBeUndefined();
  });

  it('medido contra a média: 14% acima', () => {
    const n = notaGpu({ pontos: 6272 * 1.14, gpu: gpuPorId('geforce-rtx-3060-12gb'), modelo: 'x' });
    expect(n.medias?.[0]?.texto).toBe('14% acima da média');
  });
});

describe('2.3 Armazenamento', () => {
  const a = ancora.disco;
  const comoAncora = { leituraSeq: a.leituraSeq, escritaSeq: a.escritaSeq, leitura4k: a.leitura4k, escrita4k: a.escrita4k };

  it('o disco âncora dá 10.000; o teto por métrica segura um disco mais rápido em 10.000', () => {
    expect(notaArmazenamento({ medidos: comoAncora, disco: null, tipoLido: 'NVMe', modelo: 'x' }).nota).toBe(10000);
    const quatroVezes = Object.fromEntries(Object.entries(comoAncora).map(([k, v]) => [k, v * 4]));
    expect(notaArmazenamento({ medidos: quatroVezes, disco: null, tipoLido: 'NVMe', modelo: 'x' }).nota).toBe(10000);
  });

  it('pesos 25/15/40/20: só o 4K de leitura no topo e o resto em 1/4 do topo', () => {
    const medidos = {
      leituraSeq: a.leituraSeq / 4,
      escritaSeq: a.escritaSeq / 4,
      leitura4k: a.leitura4k,
      escrita4k: a.escrita4k / 4,
    };
    // 10.000 × (0,25 × 0,5 + 0,15 × 0,5 + 0,40 × 1 + 0,20 × 0,5) = 7.000
    expect(notaArmazenamento({ medidos, disco: null, tipoLido: 'NVMe', modelo: 'x' }).nota).toBe(7000);
  });

  it('faltando o teste: o disco casado (NV3 1 TB, 8.520) e, sem casar, a classe do tipo lido', () => {
    const nv3 = notaArmazenamento({ disco: discoPorId('kingston-nv3-1tb'), tipoLido: 'NVMe', modelo: 'x' });
    expect(nv3.nota).toBe(8520);
    expect(nv3.selo).toBe('pela-base');
    const nvme = notaArmazenamento({ disco: null, tipoLido: 'NVMe', modelo: 'KODAK' });
    expect(nvme.explicacao).toContain('Classe NVMe Gen3');
    expect(nvme.selo).toBe('pela-base');
    const sata = notaArmazenamento({ disco: null, tipoLido: 'SATA SSD', modelo: 'KODAK X120 PRO 512GB' });
    expect(sata.explicacao).toContain('Classe SATA SSD');
    expect(sata.selo).toBe('estimativa');
    const hd = notaArmazenamento({ disco: null, tipoLido: 'HD', modelo: 'x' });
    expect(hd.explicacao).toContain('Classe HD 7200 rpm');
  });

  it('a métrica que o disco não tem na base vem da classe dele (A400 960 GB sem leitura sequencial)', () => {
    const n = notaArmazenamento({ disco: discoPorId('kingston-a400-960gb'), tipoLido: 'SATA SSD', modelo: 'x' });
    expect(n.selo).toBe('estimativa');
    expect(n.explicacao).toContain('completada com a Classe SATA SSD');
  });

  it('v0.14.0: a média do disco sai em duas linhas (Sequencial e 4K); classe nunca é média do modelo', () => {
    const nv3 = discoPorId('kingston-nv3-1tb');
    const medidos = { leituraSeq: 6092.38 * 1.1, escritaSeq: 5337.51 * 1.1, leitura4k: 78.82 * 0.9, escrita4k: 247.72 * 0.9 };
    const n = notaArmazenamento({ medidos, disco: nv3, tipoLido: 'NVMe', modelo: 'x' });
    expect(n.selo).toBe('medida');
    expect(n.medias?.map((m) => [m.rotulo, m.faixa, m.texto])).toEqual([
      ['Sequencial', 'acima', '10% acima da média'],
      ['4K', 'na-media', 'Na média do Kingston NV3 1 TB (−10%)'],
    ]);
    expect(n.medias?.some((m) => m.rotulo === 'CrystalDiskMark')).toBe(false);
    expect(notaArmazenamento({ medidos, disco: null, tipoLido: 'NVMe', modelo: 'x' }).medias).toBeUndefined();
  });
});

describe('v0.14.0: média do disco em duas linhas (o NV3 1 TB do usuário)', () => {
  const nv3 = discoPorId('kingston-nv3-1tb');
  const disco = (medidos: Partial<Record<'leituraSeq' | 'escritaSeq' | 'leitura4k' | 'escrita4k', number>>) =>
    notaArmazenamento({ medidos, disco: nv3, tipoLido: 'NVMe', modelo: 'Kingston NV3 1 TB' });

  it('rodada real de 13/12: sequencial na média (−2%); 4K abaixo, sem aviso e dizendo que depende do processador', () => {
    const n = disco({ leituraSeq: 5945.051, escritaSeq: 5212.997, leitura4k: 72.452, escrita4k: 180.022 });
    const [seq, q1] = n.medias ?? [];
    expect(n.medias).toHaveLength(2);
    expect(seq).toMatchObject({ rotulo: 'Sequencial', faixa: 'na-media', texto: 'Na média do Kingston NV3 1 TB (−2%)' });
    expect(seq?.delta).toBeCloseTo(-0.0238, 3);
    expect(seq?.aviso).toBeUndefined();
    expect(q1).toMatchObject({
      rotulo: '4K',
      faixa: 'abaixo',
      texto: `18% abaixo da média (${NOTA_DISCO_4K})`,
    });
    expect(q1?.delta).toBeCloseTo(-0.177, 3);
    expect(q1?.aviso).toBeUndefined();
    expect(n.medias?.some((m) => m.texto.includes('10% abaixo'))).toBe(false);
  });

  it('rodada real de 08/12: sequencial na média (−4%), 4K abaixo sem aviso; nada de "muito abaixo"', () => {
    const n = disco({ leituraSeq: 5855.607, escritaSeq: 5069.249, leitura4k: 67.412, escrita4k: 187.868 });
    const [seq, q1] = n.medias ?? [];
    expect(seq).toMatchObject({ rotulo: 'Sequencial', faixa: 'na-media', texto: 'Na média do Kingston NV3 1 TB (−4%)' });
    expect(q1).toMatchObject({ rotulo: '4K', faixa: 'abaixo', texto: `19% abaixo da média (${NOTA_DISCO_4K})` });
    expect(n.medias?.map((m) => m.faixa)).not.toContain('muito-abaixo');
    expect(n.medias?.some((m) => m.aviso)).toBe(false);
  });

  it('sequencial abaixo de −5% é "abaixo"; abaixo de −15% é "muito abaixo", com o aviso de disco', () => {
    const abaixo = disco({ leituraSeq: 6092.38 * 0.92, escritaSeq: 5337.51 * 0.92 });
    expect(abaixo.medias).toEqual([
      { rotulo: 'Sequencial', delta: expect.closeTo(-0.08, 9), faixa: 'abaixo', texto: '8% abaixo da média' },
    ]);
    const muito = disco({ leituraSeq: 6092.38 * 0.5, escritaSeq: 5337.51 * 0.5, leitura4k: 78.82, escrita4k: 247.72 });
    expect(muito.medias?.[0]).toMatchObject({ rotulo: 'Sequencial', faixa: 'muito-abaixo', texto: '50% abaixo da média', aviso: AVISO_DISCO_MUITO_ABAIXO });
    expect(muito.medias?.[1]).toMatchObject({ rotulo: '4K', faixa: 'na-media', texto: 'Na média do Kingston NV3 1 TB (0%)' });
    expect(AVISO_DISCO_MUITO_ABAIXO).toContain('M.2');
    expect(AVISO_DISCO_MUITO_ABAIXO).not.toBe(AVISO_MUITO_ABAIXO);
  });

  describe('v0.14.0: o aviso do sequencial bem abaixo segue a classe do disco', () => {
    /** O disco a 70% da base nas quatro métricas: sequencial −30% (muito abaixo), 4K −30% (abaixo). */
    const a70 = (id: string) => {
      const d = discoPorId(id);
      if (!d) throw new Error(id);
      const medidos = {
        leituraSeq: (d.metricas.leituraSeq?.valor ?? 0) * 0.7,
        escritaSeq: (d.metricas.escritaSeq?.valor ?? 0) * 0.7,
        leitura4k: (d.metricas.leitura4k?.valor ?? 0) * 0.7,
        escrita4k: (d.metricas.escrita4k?.valor ?? 0) * 0.7,
      };
      return { d, n: notaArmazenamento({ medidos, disco: d, tipoLido: d.tipo, modelo: d.nome }) };
    };

    it('SSD SATA: fala de porta e cabo SATA, nada de M.2 nem PCIe', () => {
      const { d, n } = a70('adata-su650-480gb');
      expect(d.classe).toBe('sata');
      const [seq, q1] = n.medias ?? [];
      expect(seq).toMatchObject({ rotulo: 'Sequencial', faixa: 'muito-abaixo', aviso: avisoDiscoMuitoAbaixo('sata') });
      expect(seq?.aviso).toContain('SATA III');
      expect(seq?.aviso).not.toMatch(/M\.2|PCIe/);
      // O SU650 da base é estimativa: "(média estimada; …)".
      expect(q1?.texto).toBe(`30% abaixo da média (média estimada; ${NOTA_DISCO_4K})`);
    });

    it('HD (7200 e 5400): espaço livre e fragmentação, sem M.2/PCIe e sem a nota do processador no 4K', () => {
      for (const id of ['seagate-barracuda-1tb-st1000dm010', 'seagate-barracuda-2-5-1tb-st1000lm048']) {
        const { d, n } = a70(id);
        expect(d.classe).toMatch(/^hd_/);
        const [seq, q1] = n.medias ?? [];
        expect(seq).toMatchObject({ rotulo: 'Sequencial', faixa: 'muito-abaixo', aviso: avisoDiscoMuitoAbaixo(d.classe) });
        expect(seq?.aviso).toContain('fragmentação');
        expect(seq?.aviso).not.toMatch(/M\.2|PCIe|SSD/);
        // Os HDs da base são estimativa: só "(média estimada)", sem a nota do processador.
        expect(q1).toMatchObject({ rotulo: '4K', faixa: 'abaixo', texto: '30% abaixo da média (média estimada)' });
        expect(q1?.texto).not.toContain(NOTA_DISCO_4K);
      }
    });

    it('NVMe Gen3: fala das 4 linhas do slot, não de PCIe 4.0', () => {
      const { d, n } = a70('adata-legend-710-1tb');
      expect(d.classe).toBe('nvme_gen3');
      const aviso = n.medias?.[0]?.aviso;
      expect(aviso).toBe(avisoDiscoMuitoAbaixo('nvme_gen3'));
      expect(aviso).toContain('x4');
      expect(aviso).not.toMatch(/PCIe [45]\.0/);
    });

    it('NVMe Gen5: pede slot PCIe 5.0, não 4.0', () => {
      const { d, n } = a70('corsair-mp700-1tb');
      expect(d.classe).toBe('nvme_gen5');
      const aviso = n.medias?.[0]?.aviso;
      expect(aviso).toBe(avisoDiscoMuitoAbaixo('nvme_gen5'));
      expect(aviso).toContain('PCIe 5.0');
      expect(aviso).not.toContain('PCIe 4.0 (');
    });

    it('NVMe Gen4 mantém o texto de antes; sem classe, o aviso de sempre', () => {
      expect(avisoDiscoMuitoAbaixo('nvme_gen4')).toBe(AVISO_DISCO_MUITO_ABAIXO);
      expect(AVISO_DISCO_MUITO_ABAIXO).toContain('PCIe 4.0');
      expect(avisoDiscoMuitoAbaixo(undefined)).toBe(AVISO_MUITO_ABAIXO);
    });
  });

  it('os limites: sequencial ±5% e −15%; 4K ±15% e nunca "muito abaixo"', () => {
    expect(LIMITES_DISCO_SEQUENCIAL).toEqual({ naMediaAte: 0.05, muitoAbaixoDe: 0.15 });
    expect(LIMITES_DISCO_4K).toEqual({ naMediaAte: 0.15, muitoAbaixoDe: null });
    expect(faixaDoDelta(-0.05, LIMITES_DISCO_SEQUENCIAL)).toBe('na-media');
    expect(faixaDoDelta(-0.051, LIMITES_DISCO_SEQUENCIAL)).toBe('abaixo');
    expect(faixaDoDelta(-0.15, LIMITES_DISCO_SEQUENCIAL)).toBe('abaixo');
    expect(faixaDoDelta(-0.151, LIMITES_DISCO_SEQUENCIAL)).toBe('muito-abaixo');
    expect(faixaDoDelta(0.06, LIMITES_DISCO_SEQUENCIAL)).toBe('acima');
    expect(faixaDoDelta(-0.15, LIMITES_DISCO_4K)).toBe('na-media');
    expect(faixaDoDelta(-0.9, LIMITES_DISCO_4K)).toBe('abaixo');
    expect(faixaDoDelta(0.2, LIMITES_DISCO_4K)).toBe('acima');
    const q1 = disco({ leitura4k: 78.82 * 0.1, escrita4k: 247.72 * 0.1 });
    expect(q1.medias).toEqual([
      { rotulo: '4K', delta: expect.closeTo(-0.9, 9), faixa: 'abaixo', texto: `90% abaixo da média (${NOTA_DISCO_4K})` },
    ]);
  });

  it('só o sequencial medido: só a linha Sequencial', () => {
    const n = disco({ leituraSeq: 6092.38, escritaSeq: 5337.51 });
    expect(n.medias?.map((m) => m.rotulo)).toEqual(['Sequencial']);
    expect(n.medias?.[0]?.texto).toBe('Na média do Kingston NV3 1 TB (0%)');
  });

  it('média estimada: o texto avisa, num parêntese só junto com o do 4K', () => {
    if (!nv3) throw new Error('disco da base sumiu');
    const estimado = {
      ...nv3,
      metricas: {
        leituraSeq: { ...nv3.metricas.leituraSeq, selo: 'estimativa' as const, valor: 6000 },
        escritaSeq: { ...nv3.metricas.escritaSeq, selo: 'firme' as const, valor: 5000 },
        leitura4k: { ...nv3.metricas.leitura4k, selo: 'estimativa' as const, valor: 100 },
        escrita4k: { ...nv3.metricas.escrita4k, selo: 'firme' as const, valor: 200 },
      },
    } as NonNullable<typeof nv3>;
    const n = notaArmazenamento({
      medidos: { leituraSeq: 6000, escritaSeq: 5000, leitura4k: 70, escrita4k: 140 },
      disco: estimado,
      tipoLido: 'NVMe',
      modelo: 'x',
    });
    expect(n.medias?.map((m) => m.texto)).toEqual([
      'Na média do Kingston NV3 1 TB (0%) (média estimada)',
      `30% abaixo da média (média estimada; ${NOTA_DISCO_4K})`,
    ]);
  });

  it('CPU e GPU continuam na faixa de sempre (±3%, −10% com o aviso de CPU)', () => {
    expect(LIMITES_MEDIA).toEqual({ naMediaAte: 0.03, muitoAbaixoDe: 0.1 });
    expect(compararComMedia(95, 100)?.faixa).toBe('abaixo');
    expect(compararComMedia(95, 100, LIMITES_DISCO_SEQUENCIAL)?.faixa).toBe('na-media');
    const c = notaCpu({ single: 631, multi: 5000, cpu: cpu5700x, modelo: 'x' });
    expect(c.medias?.map((m) => [m.rotulo, m.faixa, m.texto, m.aviso])).toEqual([
      ['Single', 'na-media', 'Na média do Ryzen 7 5700X (+1%)', undefined],
      ['Multi', 'muito-abaixo', '15% abaixo da média', AVISO_MUITO_ABAIXO],
    ]);
    const g = notaGpu({ pontos: 6272 * 0.95, gpu: gpuPorId('geforce-rtx-3060-12gb'), modelo: 'x' });
    expect(g.medias?.map((m) => [m.rotulo, m.faixa, m.texto])).toEqual([['FurMark', 'abaixo', '5% abaixo da média']]);
  });
});

describe('2.4 RAM', () => {
  it('capacidade × velocidade × canais', () => {
    expect([4, 6, 8, 12, 16, 24, 32, 48, 64, 256].map(fatorCapacidade)).toEqual([0.25, 0.25, 0.45, 0.45, 0.7, 0.7, 0.9, 0.9, 1, 1]);
    expect(fatorVelocidade(6000)).toBe(1);
    expect(fatorVelocidade(6400)).toBe(1);
    expect(fatorVelocidade(3200)).toBeCloseTo(0.73, 2);
    expect(fatorCanais(1)).toBe(0.6);
    expect(fatorCanais(2)).toBe(1);
    expect(fatorCanais(4)).toBe(1);
  });

  it('32 GB DDR4-3200 em 2 pentes = 6.573; 8 GB DDR4-2400 em 1 pente = 1.708; 64 GB DDR5-6000 = 10.000', () => {
    expect(notaRam({ gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' }).nota).toBe(6573);
    expect(notaRam({ gb: 8, mhz: 2400, modulos: 1, ddr: 'DDR4' }).nota).toBe(1708);
    expect(notaRam({ gb: 64, mhz: 6000, modulos: 2, ddr: 'DDR5' }).nota).toBe(10000);
  });
});

describe('2.5 Placa-mãe', () => {
  const placa = (nome: string, detalhes: Record<string, string> = {}): Peca => ({ tipo: 'placa', nome, detalhes });

  it('pelo chipset do nome lido ou do escolhido: B550 = 8.200, X870E = 10.000, A320 = 4.500', () => {
    expect(notaPlaca(placa('MSI B550M-A PRO (MS-7C96)')).nota).toBe(8200);
    expect(notaPlaca(placa('ASUS ROG STRIX X870E-E GAMING WIFI')).nota).toBe(10000);
    expect(notaPlaca(placa('qualquer', { chipset: 'A320' })).nota).toBe(4500);
    expect(notaPlaca(placa('B550M-A PRO', { chipset: 'AMD B550, PCIe 4.0' })).explicacao).toContain('PCIe 4.0');
    expect(chipsetDaPlaca(placa('Gigabyte B650E AORUS'))).toBe('B650E');
    expect(chipsetDaPlaca(placa('ASUS Pro WS WRX90E-SAGE SE'))).toBe('WRX90');
  });

  it('chipset desconhecido (ou sem placa): sem-dado, com o texto pro Meu PC', () => {
    const n = notaPlaca(placa('Placa genérica'));
    expect(n.selo).toBe('sem-dado');
    expect(n.explicacao).toBe(TEXTO_SEM_CHIPSET);
    expect(notaPlaca(null).selo).toBe('sem-dado');
  });
});

describe('2.6 Fonte', () => {
  it('folga em 0,5 / 0,7 / 0,9 / 1,1 de uso', () => {
    expect(fatorFolga(0.5)).toBe(1);
    expect(fatorFolga(0.6)).toBe(1);
    expect(fatorFolga(0.7)).toBeCloseTo(0.9, 10);
    expect(fatorFolga(0.8)).toBeCloseTo(0.8, 10);
    expect(fatorFolga(0.9)).toBeCloseTo(0.55, 10);
    expect(fatorFolga(1)).toBeCloseTo(0.3, 10);
    expect(fatorFolga(1.1)).toBe(0.2);
  });

  it('selo 80 Plus', () => {
    expect(['Sem certificação', '80 Plus', '80 Plus Bronze', '80 Plus Silver', '80 Plus Gold', '80 Plus Platinum', '80 Plus Titanium'].map(fator80Plus)).toEqual([
      0.7, 0.8, 0.85, 0.88, 0.92, 0.96, 1,
    ]);
  });

  it('consumo do HWiNFO: 105 + 200 + 75 = 380 W numa de 650 W Gold = 9.200', () => {
    const n = notaFonte({ fonte: { watts: 650, certificacao: '80 Plus Gold' }, pptMaxCpu: 105, potMaxGpu: 200 });
    expect(n.nota).toBe(9200);
    expect(n.selo).toBe('medida');
  });

  it('sem HWiNFO: TDP + TBP da base (pela base); sem nada: folga neutra 0,80 (estimativa)', () => {
    // 65 + 250 + 75 = 390 W em 650 W: u = 0,6 → 1,00 × 0,85
    const base = notaFonte({ fonte: { watts: 650, certificacao: '80 Plus Bronze' }, tdpW: 65, tbpW: 250 });
    expect(base.nota).toBe(8500);
    expect(base.selo).toBe('pela-base');
    // 400 W sem selo, 65 + 75 W (vídeo integrado): u = 0,35 → 1,00 × 0,70
    expect(notaFonte({ fonte: { watts: 400, certificacao: 'Sem certificação' }, tdpW: 65, semPlacaDeVideo: true }).nota).toBe(7000);
    const neutra = notaFonte({ fonte: { watts: 600, certificacao: '80 Plus' } });
    expect(neutra.nota).toBe(6400);
    expect(neutra.selo).toBe('estimativa');
    expect(base.origemBase).toBe('tdp');
    expect(neutra.origemBase).toBe('folga-neutra');
    // A explicação diz o que falta na base (o TDP do processador existe; falta a potência da placa).
    const semTbp = notaFonte({ fonte: { watts: 600, certificacao: '80 Plus' }, tdpW: 65 });
    expect(semTbp.explicacao).toContain('sem a potência da placa de vídeo na base');
    expect(semTbp.explicacao).not.toContain('TDP do processador');
  });

  it('sem fonte no perfil: sem-dado', () => {
    const n = notaFonte({ fonte: null });
    expect(n.selo).toBe('sem-dado');
    expect(n.explicacao).toBe(TEXTO_SEM_FONTE);
  });
});

describe('2.7 Temperatura', () => {
  it('20 °C ou mais de folga = 10.000; 10 °C = 5.000; 5 °C = 2.500; no limite ou acima = 0 (a única nota 0)', () => {
    const nota = (pico: number) => notaTemperatura({ pico, cpu: cpu5700x }).nota;
    expect(nota(60)).toBe(10000);
    expect(nota(70)).toBe(10000);
    expect(nota(75)).toBe(7500);
    expect(nota(80)).toBe(5000);
    expect(nota(85)).toBe(2500);
    expect(nota(90)).toBe(0);
    expect(nota(96)).toBe(0);
  });

  it('explicação com o pico, o limite do modelo e a folga', () => {
    expect(notaTemperatura({ pico: 74, cpu: cpu5700x }).explicacao).toBe(
      'Pico de 74 °C no stress; o limite do Ryzen 7 5700X é 90 °C (16 °C de folga).',
    );
  });

  it('CPU fora da base: limite de 95 °C com aviso; sem pico: sem-dado; build: 5.000 de referência', () => {
    const fora = notaTemperatura({ pico: 75, cpu: null });
    expect(fora.nota).toBe(10000);
    expect(fora.avisos).toEqual([AVISO_TJMAX]);
    expect(notaTemperatura({ cpu: cpu5700x }).selo).toBe('sem-dado');
    expect(notaTemperaturaReferencia()).toMatchObject({ nota: 5000, selo: 'referencia', explicacao: TEXTO_TEMPERATURA_REFERENCIA });
  });
});

describe('2.8 compararComMedia', () => {
  it('as 4 faixas e os limites (±3%, −10%)', () => {
    expect(compararComMedia(100, 100)).toEqual({ delta: 0, faixa: 'na-media' });
    expect(compararComMedia(103, 100)?.faixa).toBe('na-media');
    expect(compararComMedia(97, 100)?.faixa).toBe('na-media');
    expect(compararComMedia(103.1, 100)?.faixa).toBe('acima');
    expect(compararComMedia(96.9, 100)?.faixa).toBe('abaixo');
    expect(compararComMedia(90, 100)?.faixa).toBe('abaixo');
    expect(compararComMedia(89.9, 100)?.faixa).toBe('muito-abaixo');
    expect(compararComMedia(114, 100)?.delta).toBeCloseTo(0.14, 9);
  });

  it('null sem medição ou sem a métrica na base', () => {
    expect(compararComMedia(undefined, 100)).toBeNull();
    expect(compararComMedia(100, undefined)).toBeNull();
    expect(compararComMedia(0, 100)).toBeNull();
  });

  it('textos', () => {
    expect(textoMedia({ delta: 0.01, faixa: 'na-media' }, 'Ryzen 7 5700X')).toBe('Na média do Ryzen 7 5700X (+1%)');
    expect(textoMedia({ delta: -0.02, faixa: 'na-media' }, 'Ryzen 7 5700X')).toBe('Na média do Ryzen 7 5700X (−2%)');
    expect(textoMedia({ delta: 0.14, faixa: 'acima' }, 'x')).toBe('14% acima da média');
    expect(textoMedia({ delta: -0.12, faixa: 'muito-abaixo' }, 'x', true)).toBe('12% abaixo da média (média estimada)');
  });
});

describe('2.9 Nota geral', () => {
  it('média ponderada; sem-dado sai e os pesos das outras são reescalados', () => {
    expect(
      calcularNotaGeral([
        { nota: 8000, peso: 25, selo: 'medida' },
        { nota: 4000, peso: 75, selo: 'medida' },
      ]),
    ).toBe(5000);
    // (25 × 8.000 + 10 × 4.000) ÷ 35 = 6.857
    expect(
      calcularNotaGeral([
        { nota: 8000, peso: 25, selo: 'medida' },
        { nota: 0, peso: 30, selo: 'sem-dado' },
        { nota: 4000, peso: 10, selo: 'pela-base' },
      ]),
    ).toBe(6857);
  });

  it('sem teto em 10.000 ("+10.000" na tela); sem peça com dado, 0', () => {
    expect(calcularNotaGeral([{ nota: 20000, peso: 1 }])).toBe(20000);
    expect(textoNotaGeral(10309)).toBe('+10.000');
    expect(textoNotaGeral(9167)).toBe('9.167');
    expect(calcularNotaGeral([])).toBe(0);
    expect(calcularNotaGeral([{ nota: 9000, peso: 30, selo: 'sem-dado' }])).toBe(0);
  });

  it('com os pesos, só a GPU no topo (e o resto medido em 0) dá 30% da escala', () => {
    const notas = ORDEM_NOTA.map((t) => ({ nota: t === 'gpu' ? NOTA_MAXIMA : 0, peso: PESOS[t], selo: 'medida' as const }));
    expect(calcularNotaGeral(notas)).toBe(3000);
  });
});

describe('notaDaRodada', () => {
  const specs: SpecsPerfil = {
    cpu: { tipo: 'cpu', nome: 'AMD Ryzen 7 5700X 8-Core Processor', detalhes: {} },
    gpu: { tipo: 'gpu', nome: 'AMD Radeon RX 9060 XT 16 GB', detalhes: { memória: '16 GB' } },
    placa: { tipo: 'placa', nome: 'MSI B550M-A PRO (MS-7C96)', detalhes: {} },
    fonte: { watts: 600, certificacao: '80 Plus' },
    ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
    armazenamento: [{ nome: 'KINGSTON SNV3S1000G', tipo: 'NVMe', gb: 1000 }],
  };
  const rodada: Rodada = {
    id: '0f8e2c1a-1111-4222-8333-944455556666',
    data: '2026-12-08T20:00:00-03:00',
    nome: 'Rodada 1',
    condicoes: { gabineteFechado: true, planoEnergia: 'Alto', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
    resultados: [
      { bench: 'cpuz', origem: 'digitado', valores: { single: 625, multi: 5898 } },
      { bench: 'hwinfo', origem: 'importado', valores: { tempMaxCpu: 74, pptMaxCpu: 76, potMaxGpu: 160 } },
    ],
    completa: false,
    pecas: specs,
  };

  it('medidas da rodada: CPU-Z, FurMark, CrystalDiskMark e HWiNFO', () => {
    expect(medidasDaRodada(rodada)).toEqual({ single: 625, multi: 5898, tempMaxCpu: 74, pptMaxCpu: 76, potMaxGpu: 160 });
  });

  it('monta as 7 notas com as peças da rodada; o que faltou vem da base e a nota avisa', () => {
    const n = notaDaRodada(rodada, { ...specs, cpu: { ...specs.cpu, nome: 'Outro' } });
    expect(n.pecas.map((p) => p.tipo)).toEqual(ORDEM_NOTA);
    expect(n.avisoPecas).toBeNull();
    const porTipo = Object.fromEntries(n.pecas.map((p) => [p.tipo, p]));
    expect(porTipo.cpu).toMatchObject({ nota: 7170, selo: 'medida' });
    expect(porTipo.cpu?.medias?.map((m) => m.texto)).toEqual(['Na média do Ryzen 7 5700X (0%)', 'Na média do Ryzen 7 5700X (0%)']);
    expect(porTipo.gpu).toMatchObject({ nota: 6284, selo: 'estimativa' });
    expect(porTipo.armazenamento).toMatchObject({ nota: 8520, selo: 'pela-base' });
    expect(porTipo.temperatura).toMatchObject({ nota: 8000, selo: 'medida' });
    // 76 + 160 + 75 = 311 W em 600 W: u = 0,52 → 1,00 × 0,80
    expect(porTipo.fonte).toMatchObject({ nota: 8000, selo: 'medida' });
    expect(porTipo.placa?.nota).toBe(8200);
    expect(n.aviso).toBe('Nota incompleta: faltou o FurMark 2 e o CrystalDiskMark');
    expect(n.geral).toBe(calcularNotaGeral(n.pecas));
    expect(n.acimaDoTopo).toBe(false);
  });

  it('rodada de antes da 0.9.0 (sem pecas): usa o perfil atual, com aviso', () => {
    const antiga = { ...rodada };
    delete antiga.pecas;
    const n = notaDaRodada(antiga, specs);
    expect(n.avisoPecas).toBe(AVISO_PECAS_ANTIGAS);
    expect(n.specs).toBe(specs);
  });

  it('PC sem placa de vídeo: a iGPU do processador, pela base', () => {
    const integrado: SpecsPerfil = {
      ...specs,
      cpu: { tipo: 'cpu', nome: 'AMD Ryzen 5 5600G with Radeon Graphics', detalhes: {} },
      gpu: { tipo: 'gpu', nome: 'AMD Radeon(TM) Graphics', detalhes: {} },
    };
    const gpu = notaDaRodada({ ...rodada, pecas: integrado }, specs).pecas.find((p) => p.tipo === 'gpu');
    expect(gpu?.nota).toBe(1766);
  });

  it('aviso de nota incompleta lista o que faltou, sem repetir', () => {
    expect(avisoNotaIncompleta([])).toBeNull();
  });
});
