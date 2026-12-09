import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { enviosFurmark, pontuacaoDoEnvio, textoDosEnvios } from '../../scripts/envios-furmark.mjs';
import { gerarBase, quantisDe } from '../../scripts/gerar-base.mjs';
import { BASE, ehBase, gpuPorId, igpuPorId, type PecaBaseGpu } from './base';
import { notaGpu, percentilEntreIguais, TEXTO_POUCOS_RESULTADOS, textoEntreIguais } from './nota';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const FURMARK_MINI = path.join(RAIZ, 'scripts', 'fixtures', 'furmark-mini');
const PESQUISA_MINI = path.join(RAIZ, 'scripts', 'fixtures', 'pesquisa-mini');

const pastas: string[] = [];
afterEach(() => {
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

describe('scripts/envios-furmark.mjs sobre a fixture pequena', () => {
  const { dados, avisos } = enviosFurmark(path.join(FURMARK_MINI, 'envios'), path.join(FURMARK_MINI, 'pesquisa'));

  it('pega a pontuação de cada envio listado (idsEnvios e idsEnviosUsados), em ordem crescente', () => {
    expect(dados['geforce-teste-a']).toEqual([5900, 6200, 6350]);
    expect(avisos.some((a) => a.startsWith('geforce-teste-a'))).toBe(false);
  });

  it('envio sem página ou sem pontuação: a placa não entra, mesmo com a mediana do resto batendo', () => {
    // 303 sem página e 304 com a página de outro envio. A mediana dos dois que sobram (3600) até bate
    // com os 3600,5 da pesquisa, mas a lista parcial não é a amostra da pesquisa.
    expect(dados['amd-radeon-teste-c']).toBeUndefined();
    expect(
      avisos.some((a) => a.startsWith('amd-radeon-teste-c: 2 de 4 envios') && a.endsWith('a placa não entra.')),
    ).toBe(true);
  });

  it('quantidade diferente do n da pesquisa: avisa e a placa não entra', () => {
    expect(dados['geforce-teste-d']).toBeUndefined();
    expect(avisos).toContain('geforce-teste-d: 3 pontuações contra n=5 da pesquisa; a placa não entra.');
  });

  it('mediana que não bate com o valor da pesquisa: avisa e a placa não entra', () => {
    expect(dados['geforce-teste-b']).toBeUndefined();
    expect(avisos.some((a) => a.startsWith('geforce-teste-b:') && a.includes('não bate'))).toBe(true);
  });

  it('placa sem lista de envios fica de fora sem aviso', () => {
    expect(dados['geforce-sem-envios']).toBeUndefined();
    expect(avisos.some((a) => a.startsWith('geforce-sem-envios'))).toBe(false);
  });

  it('o texto é ordenado por id, uma placa por linha, e volta igual pelo JSON', () => {
    const texto = textoDosEnvios(dados);
    expect(texto).toBe('{\n "geforce-teste-a": [5900,6200,6350]\n}\n');
    expect(textoDosEnvios({ b: [2], a: [1, 3] })).toBe('{\n "a": [1,3],\n "b": [2]\n}\n');
    expect(JSON.parse(texto)).toEqual(dados);
    expect(textoDosEnvios({})).toBe('{}\n');
  });

  it('pontuacaoDoEnvio confere o id da página', () => {
    const html = fs.readFileSync(path.join(FURMARK_MINI, 'envios', '101.html'), 'utf8');
    expect(pontuacaoDoEnvio(html, 101)).toBe(6350);
    expect(pontuacaoDoEnvio(html, 102)).toBeNull();
    expect(pontuacaoDoEnvio('<html>sem nada</html>', 1)).toBeNull();
  });
});

describe('quantis no gerador da base', () => {
  /** A mini pesquisa com um furmark-envios.json ao lado. */
  function miniComEnvios(envios: Record<string, number[]>): string {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing envios-'));
    pastas.push(pasta);
    for (const nome of fs.readdirSync(PESQUISA_MINI)) fs.copyFileSync(path.join(PESQUISA_MINI, nome), path.join(pasta, nome));
    fs.writeFileSync(path.join(pasta, 'furmark-envios.json'), JSON.stringify(envios));
    return pasta;
  }

  const trinta = Array.from({ length: 30 }, (_, i) => 1000 + i * 10);

  it('30 envios ou mais: 21 quantis (0% a 100%) e a amostra; menos de 30: nada', () => {
    const base = gerarBase(miniComEnvios({ 'geforce-rtx-5090': trinta, 'amd-radeon-rx-580': trinta.slice(0, 29) }));
    const g5090 = base.gpus.find((g) => g.id === 'geforce-rtx-5090');
    const rx580 = base.gpus.find((g) => g.id === 'amd-radeon-rx-580');
    expect(g5090?.quantis).toHaveLength(21);
    expect(g5090?.quantis?.[0]).toBe(1000);
    expect(g5090?.quantis?.[20]).toBe(1290);
    expect(g5090?.quantis?.[10]).toBe(1145);
    expect(g5090?.amostra).toBe(30);
    expect(rx580?.quantis).toBeUndefined();
    expect(rx580?.amostra).toBeUndefined();
    expect(ehBase(base)).toBe(true);
  });

  it('sem o arquivo de envios, nenhuma GPU ganha quantis', () => {
    expect(gerarBase(PESQUISA_MINI).gpus.every((g) => g.quantis === undefined && g.amostra === undefined)).toBe(true);
  });

  it('quantisDe: interpolação linear, em ordem, e recusa lista estranha', () => {
    const q = quantisDe([...trinta].reverse());
    expect(q?.[1]).toBe(1014.5); // 5% de 29 passos = 1,45 → 1000 + 14,5
    expect(quantisDe(trinta.slice(0, 29))).toBeNull();
    expect(quantisDe([...trinta.slice(0, 29), -1])).toBeNull();
    expect(quantisDe('x')).toBeNull();
  });

  it('a base versionada: GPUs com quantis têm 21 valores crescentes e amostra de 30 ou mais', () => {
    const comQuantis = BASE.gpus.filter((g) => g.quantis);
    expect(comQuantis.length).toBeGreaterThan(0);
    for (const g of comQuantis) {
      expect(g.quantis).toHaveLength(21);
      expect(g.amostra).toBeGreaterThanOrEqual(30);
    }
    expect(ehBase({ ...BASE, gpus: [{ ...comQuantis[0], amostra: undefined }] })).toBe(false);
    expect(ehBase({ ...BASE, gpus: [{ ...comQuantis[0], quantis: [1, 2, 3] }] })).toBe(false);
  });
});

describe('percentilEntreIguais', () => {
  // 21 quantis de 0 a 2.000, de 100 em 100.
  const quantis = Array.from({ length: 21 }, (_, i) => i * 100);

  it('presa nas pontas', () => {
    expect(percentilEntreIguais(-50, quantis)).toBe(0);
    expect(percentilEntreIguais(0, quantis)).toBe(0);
    expect(percentilEntreIguais(2000, quantis)).toBe(100);
    expect(percentilEntreIguais(99999, quantis)).toBe(100);
  });

  it('no meio e em cima de um quantil', () => {
    expect(percentilEntreIguais(1000, quantis)).toBe(50);
    expect(percentilEntreIguais(500, quantis)).toBe(25);
  });

  it('interpolação linear entre dois quantis', () => {
    expect(percentilEntreIguais(1050, quantis)).toBeCloseTo(52.5);
    expect(percentilEntreIguais(130, [100, 200, 300])).toBeCloseTo(15);
  });

  it('quantis repetidos: o valor igual a eles fica no meio do degrau', () => {
    expect(percentilEntreIguais(200, [100, 200, 200, 200, 300])).toBe(50);
    expect(percentilEntreIguais(250, [100, 200, 200, 200, 300])).toBeCloseTo(87.5);
  });

  it('sem quantis suficientes: NaN', () => {
    expect(percentilEntreIguais(10, [])).toBeNaN();
  });
});

describe('linha "entre iguais" da GPU', () => {
  const gpu: PecaBaseGpu = {
    id: 'teste',
    nome: 'GeForce RTX 3060 12 GB',
    apelidos: [],
    fabricante: 'NVIDIA',
    metricas: { furmark: { valor: 1000, selo: 'firme', fontes: 3 } },
    quantis: Array.from({ length: 21 }, (_, i) => 500 + i * 50),
    amostra: 300,
  };

  it('com quantis: "Melhor que N% das … (N resultados)"; sem: "Poucos resultados…"', () => {
    expect(textoEntreIguais(1120, gpu)).toBe('Melhor que 62% das GeForce RTX 3060 12 GB (300 resultados)');
    expect(textoEntreIguais(1120, { ...gpu, quantis: undefined, amostra: undefined })).toBe(TEXTO_POUCOS_RESULTADOS);
  });

  it('0% e 100% só fora da faixa: dentro dela, entre 1% e 99%', () => {
    const pct = (pontos: number) => /Melhor que (\d+)%/.exec(textoEntreIguais(pontos, gpu))?.[1];
    expect(pct(1499)).toBe('99'); // logo abaixo do maior envio
    expect(pct(1500)).toBe('99'); // empata com o maior: não é "melhor que 100%"
    expect(pct(1501)).toBe('100');
    expect(pct(501)).toBe('1'); // logo acima do menor
    expect(pct(500)).toBe('0');
    expect(pct(499)).toBe('0');
  });

  it('notaGpu: só com o FurMark medido numa placa dedicada da base', () => {
    const real = BASE.gpus.find((g) => g.quantis && g.amostra);
    if (!real) throw new Error('nenhuma GPU com quantis na base');
    expect(notaGpu({ pontos: real.metricas.furmark?.valor, gpu: real, modelo: 'x' }).entreIguais).toMatch(
      new RegExp(`^Melhor que 50% das ${real.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(\\d+ resultados\\)$`),
    );
    // Pela base (a rodada não mediu), em build, fora da base ou vídeo integrado: nada.
    expect(notaGpu({ gpu: real, modelo: 'x' }).entreIguais).toBeUndefined();
    expect(notaGpu({ pontos: 5000, gpu: real, modelo: 'x', build: true }).entreIguais).toBeUndefined();
    expect(notaGpu({ pontos: 5000, gpu: null, modelo: 'x' }).entreIguais).toBeUndefined();
    const igpu = igpuPorId(BASE.igpus[0]?.id);
    expect(notaGpu({ pontos: 500, gpu: igpu, modelo: 'x' }).entreIguais).toBeUndefined();
    // Placa com poucos envios na base.
    const poucos = BASE.gpus.find((g) => !g.quantis && g.metricas.furmark);
    if (poucos) expect(notaGpu({ pontos: 5000, gpu: gpuPorId(poucos.id), modelo: 'x' }).entreIguais).toBe(TEXTO_POUCOS_RESULTADOS);
  });
});
