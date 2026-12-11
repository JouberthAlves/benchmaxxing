import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ajustarDoisFatores,
  chaveDaBancada,
  ehComunidade,
  FAIXA,
  gerarFps,
  indiceDaResolucao,
  JOGOS,
  lerDominios,
  LIMITE_TOMS,
  LIMITE_TOMS_ABAIXO_4K,
  mediana,
  medianaPonderada,
  resumoDaValidacao,
  textoDoFps,
  type BaseParaFps,
} from '../../scripts/gerar-fps.mjs';
import baseVersionada from '../data/base/base.json';
import fpsVersionado from '../data/fps/fps.json';
import { BASE, gpuPorId } from './base';
import { DOMINIOS_FPS, ehFonteDeFps } from './fontesFps';
import { FAIXA_FPS } from './fps';
import { DADOS_FPS, ehDadosFps } from './fpsDados';
import { idDoJogo, JOGOS_CONHECIDOS } from './jogos';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const PESQUISA = path.join(RAIZ, 'docs', 'pesquisa-fps', 'verificado');
const JSON_FPS = path.join(RAIZ, 'src', 'data', 'fps', 'fps.json');

/* ------------------------------------------------------------------ */
/* Mini pesquisa (numa pasta temporária)                               */
/* ------------------------------------------------------------------ */

const pastas: string[] = [];
afterEach(() => {
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

const BASE_MINI: BaseParaFps = {
  gpus: ['A', 'B', 'C', 'D', 'E', 'F'].map((x) => ({ id: `placa-${x.toLowerCase()}`, nome: `Placa ${x}` })).concat({
    id: 'geforce-rtx-3060-12gb',
    nome: 'GeForce RTX 3060 12 GB',
  }),
  igpus: [{ nome: 'Radeon Vega 8 (Ryzen 3 3200G)' }],
};
const DOMINIOS_MINI = ['www.techspot.com', 'www.computerbase.de', 'www.techpowerup.com', 'nemez.net'];

interface FonteMini {
  url: string;
  fonte: string;
  data: string;
  fps: number;
  presetDaFonte: string;
  presetDiferente: boolean;
}
type Celula = { fpsMedio: number; nFontes: number; estimativa: boolean; fontes: FonteMini[] } | null;
type Arquivo = { jogo: string; placas: { placa: string; resolucoes: Record<'1080p' | '1440p' | '4k', Celula> }[] };

function fonte(url: string, fps: number, site = 'Site', presetDiferente = false): FonteMini {
  return { url, fonte: site, data: '2023-09-26', fps, presetDaFonte: 'Alto', presetDiferente };
}

const TS = 'https://www.techspot.com/review/2743-cyberpunk-phantom-liberty/';
const CB = 'https://www.computerbase.de/artikel/gaming/cyberpunk-2077-benchmark-test.74617';
const CB_COMUNIDADE = 'https://www.computerbase.de/artikel/grafikkarten/cyberpunk-2077-community-benchmarks-2022.79707/';
const TPU = 'https://www.techpowerup.com/review/counter-strike-2-benchmark-test-performance-analysis';
const PUBG = 'https://www.computerbase.de/artikel/gaming/pubg-battlegrounds-benchmark-test.87841/';

/**
 * A mini pesquisa: dados exatos (fps = fator da bancada × força), com a força A 100, B 80, C 60,
 * D 50, E 40, F 30. A Tom's tem A, B, C e D (a D, errada em 1080p: 80). E e F só pelo índice interno.
 */
function miniPesquisa(mudar?: (arquivos: Record<string, Arquivo>) => void): string {
  const celula = (...fontes: FonteMini[]): Celula => ({ fpsMedio: 0, nFontes: fontes.length, estimativa: fontes.length < 3, fontes });
  const vazio = (): Record<'1080p' | '1440p' | '4k', Celula> => ({ '1080p': null, '1440p': null, '4k': null });
  const arquivos: Record<string, Arquivo> = {};
  for (const j of JOGOS) {
    arquivos[j.arquivo] = {
      jogo: j.arquivo,
      placas: [...BASE_MINI.gpus.map((g) => g.nome), 'Radeon Vega 8 (Ryzen 3 3200G)'].map((placa) => ({ placa, resolucoes: vazio() })),
    };
  }
  const em = (arquivo: string, placa: string) => {
    const p = arquivos[arquivo]?.placas.find((x) => x.placa === placa);
    if (!p) throw new Error(placa);
    return p.resolucoes;
  };
  // Cyberpunk 1080p: TechSpot (fator 1), ComputerBase em duas páginas (fator 0,9) e a comunidade.
  em('cyberpunk-2077', 'Placa A')['1080p'] = celula(
    fonte(TS, 100, 'TechSpot'),
    fonte(`${CB}/seite-2`, 90, 'ComputerBase', true),
    fonte(CB_COMUNIDADE, 200, 'ComputerBase Community Benchmark'),
  );
  em('cyberpunk-2077', 'Placa B')['1080p'] = celula(fonte(TS, 80, 'TechSpot'), fonte(`${CB}/seite-3#grafik`, 72, 'ComputerBase'), fonte(CB_COMUNIDADE, 10));
  em('cyberpunk-2077', 'Placa C')['1080p'] = celula(fonte(TS, 60, 'TechSpot'));
  em('cyberpunk-2077', 'Placa E')['1080p'] = celula(fonte(TS, 40, 'TechSpot'));
  em('cyberpunk-2077', 'Placa D')['1080p'] = celula(fonte(`${CB}/seite-2`, 45, 'ComputerBase'));
  em('cyberpunk-2077', 'Placa F')['1080p'] = celula(fonte(`${CB}/seite-2?x=1`, 27, 'ComputerBase'));
  em('cyberpunk-2077', 'Radeon Vega 8 (Ryzen 3 3200G)')['1080p'] = celula(fonte(TS, 9, 'TechSpot'));
  // CS2: TechPowerUp em páginas (fator 3), em 1080p e em 4K.
  for (const [placa, forca] of [['Placa A', 100], ['Placa B', 80], ['Placa C', 60]] as const) {
    em('cs2', placa)['1080p'] = celula(fonte(`${TPU}/5.html`, 3 * forca, 'TechPowerUp'));
    em('cs2', placa)['4k'] = celula(fonte(`${TPU}/6.html`, 1.2 * forca, 'TechPowerUp'));
  }
  // PUBG 1080p: só 2 placas (a bancada não vale, mas o teto sim).
  em('pubg', 'Placa A')['1080p'] = celula(fonte(PUBG, 200, 'ComputerBase'));
  em('pubg', 'Placa B')['1080p'] = celula(fonte(PUBG, 160, 'ComputerBase'));
  // Minecraft: um número (que não entra).
  em('minecraft', 'Placa A')['1440p'] = celula(fonte('https://nemez.net/posts/minecraft/', 100, 'Nemez', true));
  mudar?.(arquivos);

  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing fps-'));
  pastas.push(pasta);
  for (const [nome, dado] of Object.entries(arquivos)) fs.writeFileSync(path.join(pasta, `${nome}.verificado.json`), JSON.stringify(dado));
  const toms = (f: number, d: number) => ({ 'Placa A': 100 * f, 'Placa B': 80 * f, 'Placa C': 60 * f, 'Placa D': d });
  fs.writeFileSync(
    path.join(pasta, 'indice_toms.json'),
    JSON.stringify({ '1080p': toms(1, 80), '1440p': toms(0.7, 35), '4k': toms(0.4, 20) }),
  );
  return pasta;
}

describe('contas do gerador', () => {
  it('chave da bancada: sem esquema, www, #, ? nem o final de página; artigos diferentes continuam diferentes', () => {
    const k = 'computerbase.de/artikel/gaming/counter-strike-2-benchmark-test.85654';
    expect(chaveDaBancada('https://www.computerbase.de/artikel/gaming/counter-strike-2-benchmark-test.85654/seite-2')).toBe(k);
    expect(chaveDaBancada('https://www.computerbase.de/artikel/gaming/counter-strike-2-benchmark-test.85654/seite-3#abschnitt')).toBe(k);
    expect(chaveDaBancada('http://computerbase.de/artikel/gaming/counter-strike-2-benchmark-test.85654/?x=1')).toBe(k);
    expect(chaveDaBancada('https://www.techpowerup.com/review/death-stranding-benchmark-test-performance-analysis/5.html')).toBe(
      'techpowerup.com/review/death-stranding-benchmark-test-performance-analysis',
    );
    expect(chaveDaBancada('https://www.tomshardware.com/pc-components/gpus/amd-radeon-rx-9070-gre-review/4')).toBe(
      'tomshardware.com/pc-components/gpus/amd-radeon-rx-9070-gre-review',
    );
    expect(chaveDaBancada('https://www.purepc.pl/death-stranding-test?page=0,8')).toBe('purepc.pl/death-stranding-test');
    expect(chaveDaBancada('https://www.purepc.pl/teste/page2.html')).toBe('purepc.pl/teste');
    expect(chaveDaBancada('https://www.techspot.com/review/2743-cyberpunk-phantom-liberty/')).toBe('techspot.com/review/2743-cyberpunk-phantom-liberty');
    expect(chaveDaBancada('https://www.computerbase.de/artikel/gaming/counter-strike-2-benchmark-test.85654/')).not.toBe(
      chaveDaBancada('https://www.computerbase.de/artikel/gaming/counter-strike-2-benchmark-test.87904/'),
    );
    expect(ehComunidade(CB_COMUNIDADE)).toBe(true);
    expect(ehComunidade(`${CB}/seite-2`)).toBe(false);
  });

  it('mediana e mediana ponderada (pesos iguais = mediana comum; a metade exata faz a média com o próximo)', () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
    expect(() => mediana([])).toThrow();
    expect(medianaPonderada([{ valor: 1, peso: 10 }, { valor: 2, peso: 3 }, { valor: 3, peso: 3 }])).toBe(1);
    expect(medianaPonderada([{ valor: 3, peso: 1 }, { valor: 1, peso: 1 }])).toBe(2);
    expect(medianaPonderada([{ valor: 1, peso: 2 }, { valor: 2, peso: 1 }, { valor: 5, peso: 1 }])).toBe(1.5);
    expect(medianaPonderada([{ valor: 1, peso: 1 }, { valor: 2, peso: 5 }, { valor: 3, peso: 1 }])).toBe(2);
  });

  it('ajuste de dois fatores: acha a força exata (a menos da constante) e larga o componente sem placa da Tom', () => {
    const forca: Record<string, number> = { a: 100, b: 80, c: 60, d: 50 };
    const grupo = (fator: number, ids: string[]) => new Map(ids.map((id) => [id, Math.log(fator * (forca[id] as number))]));
    const isolado = new Map([
      ['x', Math.log(10)],
      ['y', Math.log(20)],
    ]);
    const b = ajustarDoisFatores([grupo(1, ['a', 'b', 'c']), grupo(2.5, ['b', 'c', 'd']), new Map([['a', 0]]), isolado], new Set(['a', 'b']));
    expect([...b.keys()]).toEqual(['a', 'b', 'c', 'd']);
    expect((b.get('a') as number) - (b.get('d') as number)).toBeCloseTo(Math.log(2), 9);
    expect((b.get('b') as number) - (b.get('c') as number)).toBeCloseTo(Math.log(80 / 60), 9);
    // Começar de outro lugar dá o mesmo ajuste.
    const outro = ajustarDoisFatores([grupo(1, ['a', 'b', 'c']), grupo(2.5, ['b', 'c', 'd'])], new Set(['a']), new Map([['a', 5]]));
    for (const id of ['a', 'b', 'c', 'd']) expect(outro.get(id)).toBeCloseTo(b.get(id) as number, 9);
    expect(ajustarDoisFatores([isolado], new Set(['a'])).size).toBe(0);
  });

  it('índice: a Tom onde ela existe, o interno na escala dela nas outras; Tom a mais de 35% do interno vira o interno', () => {
    const forca: Record<string, number> = { a: 100, b: 80, c: 60, d: 50, e: 40 };
    const grupo = (fator: number, ids: string[]) => new Map(ids.map((id) => [id, Math.log(fator * (forca[id] as number))]));
    const { indice } = indiceDaResolucao([grupo(1, ['a', 'b', 'c', 'e']), grupo(0.5, ['a', 'd', 'e'])], {
      a: 100,
      b: 80,
      c: 60,
      d: 70, // 40% acima do interno (50)
      z: 12, // sem dado na pesquisa: fica a da Tom
    });
    expect(indice.a).toEqual({ valor: 100, origem: 'toms' });
    expect(indice.d).toEqual({ valor: 50, origem: 'interno', toms: 70 });
    expect(indice.e).toEqual({ valor: 40, origem: 'interno' });
    expect(indice.z).toEqual({ valor: 12, origem: 'toms' });
    // Até 35% fica a da Tom.
    const perto = indiceDaResolucao([grupo(1, ['a', 'b', 'c', 'd'])], { a: 100, b: 80, c: 60, d: 66 }).indice;
    expect(perto.d).toEqual({ valor: 66, origem: 'toms' });
  });

  it('índice em 4K: para baixo a troca começa em 15% (interno ÷ Tom acima de 1,15); para cima continua em 35%', () => {
    const forca: Record<string, number> = { a: 100, b: 80, c: 60, d: 50 };
    const grupo = new Map(['a', 'b', 'c', 'd'].map((id) => [id, Math.log(forca[id] as number)]));
    // O índice da D (interno: 50) com a Tom dizendo `d`, com o limite de baixo de quem chama (ou sem ele).
    const daD = (d: number, abaixo?: number) => indiceDaResolucao([grupo], { a: 100, b: 80, c: 60, d }, undefined, abaixo).indice.d;
    expect(LIMITE_TOMS).toBe(1.35);
    expect(LIMITE_TOMS_ABAIXO_4K).toBe(1.15);
    // A Tom em 40 (o interno 25% acima dela): em 4K vira o interno; nas outras resoluções fica a Tom.
    expect(daD(40, LIMITE_TOMS_ABAIXO_4K)).toEqual({ valor: 50, origem: 'interno', toms: 40 });
    expect(daD(40, LIMITE_TOMS)).toEqual({ valor: 40, origem: 'toms' });
    expect(daD(40)).toEqual({ valor: 40, origem: 'toms' });
    // A borda de 4K: 50 ÷ 44 = 1,14 fica; 50 ÷ 43 = 1,16 troca.
    expect(daD(44, LIMITE_TOMS_ABAIXO_4K)).toEqual({ valor: 44, origem: 'toms' });
    expect(daD(43, LIMITE_TOMS_ABAIXO_4K)).toEqual({ valor: 50, origem: 'interno', toms: 43 });
    // Para cima o limite de 4K não mexe: a Tom 30% acima do interno fica; 40% acima, troca.
    expect(daD(65, LIMITE_TOMS_ABAIXO_4K)).toEqual({ valor: 65, origem: 'toms' });
    expect(daD(70, LIMITE_TOMS_ABAIXO_4K)).toEqual({ valor: 50, origem: 'interno', toms: 70 });
    // Sem o limite de 4K, para baixo também são 35%: 50 ÷ 38 = 1,32 fica; 50 ÷ 36 = 1,39 troca.
    expect(daD(38)).toEqual({ valor: 38, origem: 'toms' });
    expect(daD(36)).toEqual({ valor: 50, origem: 'interno', toms: 36 });
  });

  it('validação: erro mediano, p80 e a fração dentro de ÷ 1,22 a × 1,22', () => {
    const v = resumoDaValidacao([0.1, -0.05, 0.3, -0.25, 0.22, 0.02, -0.1, 0.15, 0.05, -0.18]);
    expect(v.casos).toBe(10);
    expect(v.erroMediano).toBe(0.125);
    expect(v.p80).toBe(0.22);
    // -0,25 (÷ 1,33) e 0,3 ficam fora; 0,22 (a borda) e -0,18 (÷ 1,22 = -0,1803) ficam dentro.
    expect(v.dentro).toBe(0.8);
    expect(resumoDaValidacao([])).toEqual({ casos: 0, erroMediano: 0, p80: 0, dentro: 0 });
    expect(FAIXA).toBe(FAIXA_FPS);
  });
});

describe('gerador do FPS (scripts/gerar-fps.mjs) sobre a mini pesquisa', () => {
  const gerar = (mudar?: (a: Record<string, Arquivo>) => void) => gerarFps(miniPesquisa(mudar), BASE_MINI, DOMINIOS_MINI);

  it('a saída passa no ehDadosFps, é determinística e tem os 7 jogos (o Minecraft sem dado)', () => {
    const pasta = miniPesquisa();
    const dados = gerarFps(pasta, BASE_MINI, DOMINIOS_MINI);
    expect(ehDadosFps(dados)).toBe(true);
    expect(textoDoFps(gerarFps(pasta, BASE_MINI, DOMINIOS_MINI))).toBe(textoDoFps(dados));
    expect(dados.versao).toBe('2026-12-09');
    expect(dados.referencia).toBe('geforce-rtx-3060-12gb');
    expect(dados.jogos.map((j) => j.id)).toEqual([
      'fortnite',
      'cyberpunk-2077',
      'pubg-battlegrounds',
      'call-of-duty-warzone',
      'counter-strike-2',
      'minecraft',
      'death-stranding',
    ]);
    expect(dados.publicado.minecraft).toBeUndefined();
    expect(dados.bancadas.minecraft).toBeUndefined();
    expect(textoDoFps(dados)).not.toContain('nemez.net');
  });

  it('publicado: mediana das fontes (com a da comunidade), sites distintos, preset diferente e a lista', () => {
    const dados = gerar();
    const a = dados.publicado['cyberpunk-2077']?.['1080p']?.['placa-a'];
    expect(a).toMatchObject({ fps: 100, fontes: 3, sites: 2, presetDiferente: true });
    expect(a?.lista.map((f) => f.fps).sort((x, y) => x - y)).toEqual([90, 100, 200]);
    const sites = a?.lista.map((f) => dados.fontes[f.fonte]?.site).sort();
    expect(sites).toEqual(['ComputerBase', 'ComputerBase Community Benchmark', 'TechSpot']);
    // '4k' vira '4K'; integrada fica de fora.
    expect(dados.publicado['counter-strike-2']?.['4K']?.['placa-a']?.fps).toBe(120);
    expect(Object.keys(dados.publicado['counter-strike-2'] ?? {})).toEqual(['1080p', '4K']);
    expect(JSON.stringify(dados.publicado)).not.toContain('vega');
  });

  it('bancadas: páginas do mesmo artigo juntas, sem a comunidade, peso = exp(mediana(ln fps − ln índice))', () => {
    const dados = gerar();
    const cp = dados.bancadas['cyberpunk-2077']?.['1080p'] ?? [];
    expect(cp).toHaveLength(2);
    expect(cp.find((b) => b.site === 'TechSpot')).toEqual({ url: TS, site: 'TechSpot', data: '2023-09-26', placas: 4, peso: 1 });
    // A ComputerBase (A, B, D e F em 3 endereços do mesmo artigo), com o índice interno da D e da F; o
    // endereço é o mais frequente.
    expect(cp.find((b) => b.site === 'ComputerBase')).toEqual({
      url: `${CB}/seite-2`,
      site: 'ComputerBase',
      data: '2023-09-26',
      placas: 4,
      peso: 0.9,
    });
    expect(dados.bancadas['counter-strike-2']?.['1080p']).toEqual([
      { url: `${TPU}/5.html`, site: 'TechPowerUp', data: '2023-09-26', placas: 3, peso: 3 },
    ]);
    // PUBG com 2 placas: sem bancada.
    expect(dados.bancadas['pubg-battlegrounds']?.['1080p']).toBeUndefined();
  });

  it('índice: E e F pelo interno, a D da Tom errada em 1080p trocada; teto só no CS2 e no PUBG em 1080p/1440p', () => {
    const dados = gerar();
    expect(dados.indice['1080p']['placa-e']).toEqual({ valor: 40, origem: 'interno' });
    expect(dados.indice['1080p']['placa-f']).toEqual({ valor: 30, origem: 'interno' });
    expect(dados.indice['1080p']['placa-d']).toEqual({ valor: 50, origem: 'interno', toms: 80 });
    expect(dados.indice['1080p']['placa-a']).toEqual({ valor: 100, origem: 'toms' });
    expect(dados.indice['4K']['placa-d']).toEqual({ valor: 20, origem: 'toms' });
    expect(dados.teto).toEqual({ 'pubg-battlegrounds': { '1080p': 200 }, 'counter-strike-2': { '1080p': 300 } });
    expect(dados.validacao['1080p'].casos).toBeGreaterThan(0);
    expect(dados.validacao['1080p'].dentro).toBeGreaterThan(0);
  });

  it('o interno 24% acima da Tom: em 4K vira o interno (no índice e na validação); em 1440p fica a Tom', () => {
    // A D rende 62 nos reviews (A 100, B 80, C 60) e a Tom diz 50 (35 em 1440p, 20 em 4K): 62 ÷ 50 = 1,24.
    // Dois jogos por resolução: na validação, tirada de um jogo, a D ainda tem o índice interno do outro.
    const forcaNosReviews = [['Placa A', 100], ['Placa B', 80], ['Placa C', 60], ['Placa D', 62]] as const;
    const dados = gerar((a) => {
      const por = (arquivo: string, res: '1440p' | '4k', url: string, fator: number) => {
        for (const [placa, forca] of forcaNosReviews) {
          const p = a[arquivo]?.placas.find((x) => x.placa === placa);
          if (!p) throw new Error(`${arquivo}: ${placa}`);
          p.resolucoes[res] = { fpsMedio: 0, nFontes: 1, estimativa: true, fontes: [fonte(url, fator * forca)] };
        }
      };
      por('cs2', '4k', `${TPU}/6.html`, 1.2);
      por('cyberpunk-2077', '4k', TS, 0.5);
      // Em 1440p, dois jogos sem teto do processador (o teto cortaria a estimativa da placa mais forte).
      por('fortnite', '1440p', TS, 1);
      por('cyberpunk-2077', '1440p', TS, 0.7);
    });
    expect(dados.indice['4K']['placa-d']).toEqual({ valor: 24.8, origem: 'interno', toms: 20 });
    expect(dados.indice['1440p']['placa-d']).toEqual({ valor: 35, origem: 'toms' });
    for (const id of ['placa-a', 'placa-b', 'placa-c']) {
      expect(dados.indice['4K'][id]?.origem, id).toBe('toms');
      expect(dados.indice['1440p'][id]?.origem, id).toBe('toms');
    }
    // A validação refaz o índice com a mesma regra: em 4K a D (sem o número dela) sai pelo interno e
    // acerta; em 1440p ela continua na Tom e as duas estimativas dela ficam 19% abaixo, fora da faixa.
    expect(dados.validacao['4K']).toEqual({ casos: 8, erroMediano: 0, p80: 0, dentro: 1 });
    expect(dados.validacao['1440p']).toEqual({ casos: 8, erroMediano: 0, p80: 0.194, dentro: 0.75 });
  });

  it('falha com fonte fora da lista de domínios, com http e com placa que não está na base', () => {
    const fora = (url: string) =>
      gerar((a) => {
        const p = a.fortnite?.placas[0];
        if (p) p.resolucoes['1080p'] = { fpsMedio: 1, nFontes: 1, estimativa: true, fontes: [fonte(url, 50)] };
      });
    expect(() => fora('https://example.com/review/1')).toThrow(/fora da lista de domínios/);
    expect(() => fora('http://www.techspot.com/review/1')).toThrow(/fora da lista de domínios/);
    // Também na integrada e no Minecraft.
    expect(() =>
      gerar((a) => {
        const vega = a.minecraft?.placas.find((p) => p.placa.includes('Vega'));
        if (vega) vega.resolucoes['1080p'] = { fpsMedio: 1, nFontes: 1, estimativa: true, fontes: [fonte('https://outro.site/x', 9)] };
      }),
    ).toThrow(/outro\.site/);
    expect(() => gerar((a) => a.cs2?.placas.push({ placa: 'Placa Z', resolucoes: { '1080p': null, '1440p': null, '4k': null } }))).toThrow(
      /Placa Z/,
    );
  });

  it('lê a lista de domínios do texto do fontesFps.ts', () => {
    const texto = fs.readFileSync(path.join(RAIZ, 'src', 'domain', 'fontesFps.ts'), 'utf8');
    expect(lerDominios(texto)).toEqual([...DOMINIOS_FPS]);
    expect(() => lerDominios('export const OUTRA = [];')).toThrow(/DOMINIOS_FPS/);
  });
});

describe('fps.json versionado', () => {
  it('passa no ehDadosFps, fica abaixo de 400 kB e os jogos são os JOGOS_CONHECIDOS (id, nome e preset)', () => {
    expect(ehDadosFps(fpsVersionado)).toBe(true);
    expect(Buffer.byteLength(fs.readFileSync(JSON_FPS, 'utf8'))).toBeLessThan(400 * 1024);
    expect(DADOS_FPS.jogos.map((j) => [j.id, j.nome, j.preset])).toEqual(
      JOGOS_CONHECIDOS.map((j) => [idDoJogo(j.nome), j.nome, j.preset]),
    );
    expect(DADOS_FPS.jogos.filter((j) => j.ressalva).map((j) => j.id)).toEqual([
      'fortnite',
      'cyberpunk-2077',
      'call-of-duty-warzone',
      'counter-strike-2',
    ]);
    // O CS2 publicado é a mediana de duas cenas de teste diferentes: a ressalva avisa.
    expect(DADOS_FPS.jogos.find((j) => j.id === 'counter-strike-2')?.ressalva).toBe(
      'Mistura duas cenas de teste: a da TechPowerUp dá de 30% a 60% mais FPS que a da ComputerBase.',
    );
  });

  it('as placas são ids de placa dedicada da base (nenhuma integrada) e a referência é a RTX 3060 12 GB', () => {
    const placas = new Set<string>();
    for (const r of Object.values(DADOS_FPS.indice)) for (const id of Object.keys(r)) placas.add(id);
    for (const j of Object.values(DADOS_FPS.publicado)) for (const r of Object.values(j)) for (const id of Object.keys(r ?? {})) placas.add(id);
    for (const id of placas) expect(gpuPorId(id), id).not.toBeNull();
    expect(gpuPorId(DADOS_FPS.referencia)?.nome).toBe('GeForce RTX 3060 12 GB');
    expect(BASE.gpus.length).toBe(83);
  });

  it('bancadas com chave normalizada única por jogo e resolução, sem a comunidade; fontes nos domínios da lista', () => {
    for (const [jogo, porRes] of Object.entries(DADOS_FPS.bancadas)) {
      for (const [r, lista] of Object.entries(porRes)) {
        const chaves = (lista ?? []).map((b) => chaveDaBancada(b.url));
        expect(new Set(chaves).size, `${jogo} ${r}`).toBe(chaves.length);
        for (const c of chaves) expect(c).toMatch(/^[a-z0-9.-]+\.[a-z]+\/[^?#]*[^/]$/);
        expect((lista ?? []).every((b) => !ehComunidade(b.url) && b.placas >= 3)).toBe(true);
      }
    }
    for (const f of DADOS_FPS.fontes) expect(ehFonteDeFps(f.url), f.url).toBe(true);
    for (const f of DADOS_FPS.fontes) expect(DOMINIOS_FPS).toContain(new URL(f.url).hostname);
  });

  it('teto só no CS2 e no PUBG, em 1080p e 1440p; validação com centenas de casos por resolução', () => {
    expect(Object.keys(DADOS_FPS.teto).sort()).toEqual(['counter-strike-2', 'pubg-battlegrounds']);
    for (const t of Object.values(DADOS_FPS.teto)) expect(Object.keys(t)).toEqual(['1080p', '1440p']);
    for (const v of Object.values(DADOS_FPS.validacao)) {
      expect(v.casos).toBeGreaterThan(100);
      expect(v.dentro).toBeGreaterThan(0.6);
      expect(v.erroMediano).toBeLessThan(0.2);
    }
  });

  it('o índice cobre as 44 placas da Tom (direto ou trocadas pelo interno) e a maioria das outras', () => {
    for (const indice of Object.values(DADOS_FPS.indice)) {
      const valores = Object.values(indice);
      expect(valores.filter((v) => v.origem === 'toms' || v.toms !== undefined)).toHaveLength(44);
      expect(valores.length).toBeGreaterThanOrEqual(75);
    }
  });

  it('em 4K o índice segue a ordem das placas irmãs: a mais rápida não fica abaixo da mais lenta', () => {
    // Com 35% dos dois lados, parte das placas de 8 GB ficava em 4K com a Tom e parte com o interno
    // (mais alto): a RTX 5060 Ti 8 GB saía abaixo da RTX 5060. Em 4K a troca para baixo começa com o
    // interno 15% acima da Tom (com 20% sobrava a RX 6650 XT abaixo da RX 6600 XT).
    const valor = (id: string) => {
      const i = DADOS_FPS.indice['4K'][id];
      if (!i) throw new Error(`${id} sem índice em 4K`);
      return i.valor;
    };
    const ordens = [
      ['geforce-rtx-4060', 'geforce-rtx-4060-ti-8gb'],
      ['geforce-rtx-5060', 'geforce-rtx-5060-ti-8gb'],
      ['geforce-rtx-3060-ti', 'geforce-rtx-3070', 'geforce-rtx-3070-ti'],
      ['amd-radeon-rx-6600', 'amd-radeon-rx-6600-xt'],
    ];
    for (const ordem of ordens) {
      for (let i = 1; i < ordem.length; i++) {
        const lenta = ordem[i - 1] as string;
        const rapida = ordem[i] as string;
        expect(gpuPorId(lenta), lenta).not.toBeNull();
        expect(gpuPorId(rapida), rapida).not.toBeNull();
        expect(valor(lenta), `${lenta} < ${rapida}`).toBeLessThan(valor(rapida));
      }
    }
    // A RX 6650 XT (refresh da RX 6600 XT) fica no máximo 1% abaixo dela: as duas saem pelo interno, empatadas.
    expect(valor('amd-radeon-rx-6650-xt')).toBeGreaterThanOrEqual(valor('amd-radeon-rx-6600-xt') * 0.99);
  });

  // A pesquisa (docs/pesquisa-fps/) não vai pro CI: lá o teste é pulado.
  it.skipIf(!fs.existsSync(path.join(PESQUISA, 'cs2.verificado.json')))('é o que o gerador escreve hoje (rode `npm run fps` se mudou)', () => {
    const texto = fs.readFileSync(JSON_FPS, 'utf8');
    const base: BaseParaFps = baseVersionada;
    expect(textoDoFps(gerarFps(PESQUISA, base, DOMINIOS_FPS))).toBe(texto.replace(/\r\n/g, '\n'));
  });
});
