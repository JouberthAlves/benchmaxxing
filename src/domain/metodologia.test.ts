import { describe, expect, it } from 'vitest';
import {
  avaliarPeca,
  avaliarRodada,
  harmonia,
  nivelMundial,
  percentilMesmoModelo,
  posicaoEntreModelos,
  rankingDaPeca,
} from './metodologia';
import { acharModelo, chaveDoNome, REFERENCIAS, type BaseReferencias, type ModeloReferencia } from './referencias';

/** 21 quantis de `de` a `ate`, em passos iguais. */
const reta = (de: number, ate: number) => Array.from({ length: 21 }, (_, i) => de + ((ate - de) * i) / 20);

const modelo = (backend: ModeloReferencia['backend'], nome: string, de: number, ate: number, n = 50): ModeloReferencia => ({
  backend,
  modelo: nome,
  n,
  quantis: reta(de, ate),
});

const BASE: BaseReferencias = {
  versao: 1,
  fonte: { nome: 'teste', url: 'https://exemplo', licenca: 'CC0-1.0', snapshot: '2026-12-08' },
  versaoBlender: '4.5.0',
  cenas: ['monster', 'junkshop', 'classroom'],
  metrica: 'amostras por minuto (soma das 3 cenas)',
  modelos: [
    modelo('CPU', 'Rapida 9000', 900, 1100), // mediana 1000 = âncora
    modelo('CPU', 'Media 5000', 400, 600), // mediana 500
    modelo('CPU', 'Rara 1', 5000, 5000, 2), // amostra insuficiente: fora do ranking
    modelo('HIP', 'AMD Radeon RX 9060 XT', 1500, 1700),
    modelo('OPTIX', 'NVIDIA GeForce RTX 4090', 3000, 5000),
  ],
};

describe('percentilMesmoModelo', () => {
  const q = reta(100, 300);
  it('vai de 0 a 100 nos limites e fora deles', () => {
    expect(percentilMesmoModelo(50, q)).toBe(0);
    expect(percentilMesmoModelo(100, q)).toBe(0);
    expect(percentilMesmoModelo(300, q)).toBe(100);
    expect(percentilMesmoModelo(999, q)).toBe(100);
  });
  it('interpola entre os quantis', () => {
    expect(percentilMesmoModelo(200, q)).toBe(50);
    expect(percentilMesmoModelo(150, q)).toBe(25);
  });
  it('é monotônico', () => {
    let anterior = -1;
    for (let v = 90; v <= 310; v += 7) {
      const p = percentilMesmoModelo(v, q);
      expect(p).toBeGreaterThanOrEqual(anterior);
      anterior = p;
    }
  });
});

describe('ranking', () => {
  it('ordena pela mediana e deixa de fora quem tem amostra insuficiente', () => {
    expect(rankingDaPeca('cpu', BASE).map((m) => m.modelo)).toEqual(['Rapida 9000', 'Media 5000']);
    expect(rankingDaPeca('gpu', BASE).map((m) => m.modelo)).toEqual(['NVIDIA GeForce RTX 4090', 'AMD Radeon RX 9060 XT']);
  });
  it('posição conta quem tem mediana maior', () => {
    const r = rankingDaPeca('cpu', BASE);
    expect(posicaoEntreModelos(2000, r)).toBe(1);
    expect(posicaoEntreModelos(700, r)).toBe(2);
    expect(posicaoEntreModelos(100, r)).toBe(3);
  });
  it('escala absoluta: quanto dos modelos a pontuação supera, de 0 a 100', () => {
    const r = rankingDaPeca('cpu', BASE);
    expect(nivelMundial(2000, r)).toBe(100);
    expect(nivelMundial(700, r)).toBe(50);
    expect(nivelMundial(100, r)).toBe(0);
    expect(nivelMundial(700, [])).toBe(0);
  });
});

describe('nomes', () => {
  it('casa o nome do Windows com o do Open Data', () => {
    expect(chaveDoNome('AMD Ryzen 7 5700X 8-Core Processor             ')).toBe(chaveDoNome('AMD Ryzen 7 5700X 8-Core Processor'));
    expect(chaveDoNome('13th Gen Intel(R) Core(TM) i7-13700H')).toBe(chaveDoNome('13th Gen Intel Core i7-13700H'));
    expect(chaveDoNome('AMD Radeon RX 9060 XT 16 GB')).toBe(chaveDoNome('Radeon RX 9060 XT'));
  });
  it('acha só no backend pedido', () => {
    expect(acharModelo('AMD Radeon RX 9060 XT 16 GB', ['HIP'], BASE)?.modelo).toBe('AMD Radeon RX 9060 XT');
    expect(acharModelo('AMD Radeon RX 9060 XT', ['CPU'], BASE)).toBeUndefined();
  });
  it('a base real tem as peças do PC da fixture', () => {
    expect(acharModelo('AMD Ryzen 7 5700X 8-Core Processor             ', ['CPU'])?.n).toBeGreaterThanOrEqual(5);
    expect(acharModelo('AMD Radeon RX 9060 XT 16 GB', ['HIP'])?.n).toBeGreaterThanOrEqual(5);
  });
});

describe('avaliarPeca', () => {
  const medicao = { pontuacao: 500, backend: 'CPU' as const, versaoBlender: '4.5.0', nomePeca: 'Media 5000' };

  it('dá a escala relativa (percentil no mesmo modelo) e a absoluta (posição e nível)', () => {
    const a = avaliarPeca('cpu', medicao, BASE)!;
    expect(a.percentil).toBe(50);
    expect(a.posicao).toBe(2);
    expect(a.totalModelos).toBe(2);
    expect(a.nivel).toBe(0);
    expect(a).not.toHaveProperty('indice');
  });

  it('mesma entrada, mesmo resultado', () => {
    expect(avaliarPeca('cpu', medicao, BASE)).toEqual(avaliarPeca('cpu', medicao, BASE));
  });

  it('recusa versão do Blender diferente e backend de outra peça', () => {
    expect(avaliarPeca('cpu', { ...medicao, versaoBlender: '4.2.0' }, BASE)).toBeNull();
    expect(avaliarPeca('gpu', medicao, BASE)).toBeNull();
    expect(avaliarPeca('cpu', { ...medicao, pontuacao: 0 }, BASE)).toBeNull();
  });

  it('sinaliza amostra insuficiente e modelo fora da base, sem inventar percentil', () => {
    const rara = avaliarPeca('cpu', { ...medicao, nomePeca: 'Rara 1' }, BASE)!;
    expect(rara.percentil).toBeNull();
    expect(rara.avisos.join(' ')).toMatch(/poucos/);
    const fora = avaliarPeca('cpu', { ...medicao, nomePeca: 'Desconhecida' }, BASE)!;
    expect(fora.percentil).toBeNull();
    expect(fora.posicao).toBe(2);
  });

  it('GPU avisa que a comparação entre marcas é aproximada', () => {
    const a = avaliarPeca('gpu', { pontuacao: 1600, backend: 'HIP', versaoBlender: '4.5.0', nomePeca: 'AMD Radeon RX 9060 XT 16 GB' }, BASE)!;
    expect(a.percentil).toBe(50);
    expect(a.avisos.join(' ')).toMatch(/aproximada/);
  });

  it('a base real é da versão que o app roda', () => {
    expect(REFERENCIAS.versaoBlender).toBe('4.5.0');
    expect(REFERENCIAS.fonte.licenca).toBe('CC0-1.0');
  });
});

describe('harmonia', () => {
  it('peças no mesmo nível = 10.000, sem gargalo', () => {
    expect(harmonia([{ peca: 'cpu', nivel: 70 }, { peca: 'gpu', nivel: 70 }])).toEqual({ nota: 10000, gargalo: null });
  });
  it('a peça mais fraca segura o PC: nível fraco ÷ forte', () => {
    expect(harmonia([{ peca: 'cpu', nivel: 90 }, { peca: 'gpu', nivel: 45 }])).toEqual({ nota: 5000, gargalo: 'gpu' });
    expect(harmonia([{ peca: 'cpu', nivel: 0 }, { peca: 'gpu', nivel: 100 }])).toEqual({ nota: 0, gargalo: 'cpu' });
  });
  it('sem CPU e GPU medidas não dá pra falar de equilíbrio', () => {
    expect(harmonia([{ peca: 'cpu', nivel: 80 }])).toBeNull();
    expect(harmonia([])).toBeNull();
  });
});

describe('avaliarRodada', () => {
  const blender = (bench: 'blenderCpu' | 'blenderGpu', pontuacao: number, backend: string, dispositivo: string, versao = '4.5.0') => ({
    bench,
    valores: { pontuacao },
    origem: 'executado' as const,
    blender: { backend, versao, dispositivo },
  });

  it('avalia CPU e GPU e calcula a harmonia com as duas', () => {
    const r = avaliarRodada(
      { resultados: [blender('blenderCpu', 500, 'CPU', 'Media 5000'), blender('blenderGpu', 1600, 'HIP', 'AMD Radeon RX 9060 XT')] },
      BASE,
    );
    expect(r.pecas.cpu?.percentil).toBe(50);
    expect(r.pecas.gpu?.modelo?.modelo).toBe('AMD Radeon RX 9060 XT');
    expect(r.harmonia).not.toBeNull();
  });

  it('sem Blender ou noutra versão a peça fica de fora, e sem as duas não tem harmonia', () => {
    const r = avaliarRodada(
      { resultados: [blender('blenderCpu', 500, 'CPU', 'Media 5000'), blender('blenderGpu', 1600, 'HIP', 'AMD Radeon RX 9060 XT', '4.2.0')] },
      BASE,
    );
    expect(r.pecas.gpu).toBeUndefined();
    expect(r.pecas.cpu).toBeDefined();
    expect(r.harmonia).toBeNull();
    expect(avaliarRodada({ resultados: [] }, BASE).harmonia).toBeNull();
  });
});
