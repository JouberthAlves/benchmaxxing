import { describe, expect, it } from 'vitest';
import { COMO_PEGAR, PREPARAR, type DesenhoTutorial, type PassoTutorial } from './passos';
import { IMAGENS, POSICOES, printsDoTutorial, temPrint } from './prints';

/** A tabela do spec v0.9.1 (tamanho de cada print e posição de cada alvo, em %). */
const TABELA = {
  hwinfo: { tamanho: [564, 346], alvos: { log: [79, 94] } },
  cpuzBench: {
    tamanho: [417, 425],
    alvos: { aba: [67, 14], bench: [17, 63], numeros: [60, 40], stress: [42, 63], versao: [72, 89] },
  },
  furmark: { tamanho: [543, 760], alvos: { api: [35, 10], preset: [77, 17] } },
  cdmResultado: { tamanho: [486, 345], alvos: { campos: [54, 19], all: [10, 23] } },
  cdmMenu: { tamanho: [486, 345], alvos: { salvar: [14, 24] } },
} as const;

/** O que o texto do passo precisa citar pra cada alvo (o número do alvo é o do passo). */
const CITADO: Record<string, string> = {
  log: 'folha com o "+" verde',
  aba: 'Bench',
  bench: 'Bench CPU',
  numeros: 'This Processor',
  stress: 'Stress CPU',
  versao: 'CPUID Benchmark Version',
  api: '3D API',
  preset: 'BENCHMARK Preset 1920x1080',
  campos: '1GiB',
  all: 'All',
  salvar: 'Save (text)',
  benchmark: 'Executar benchmark',
};

const TUTORIAIS: { nome: string; desenho: DesenhoTutorial; passos: readonly PassoTutorial[] }[] = [
  ...Object.entries(COMO_PEGAR).flatMap(([id, t]) =>
    t.desenho ? [{ nome: `Como pegar · ${id}`, desenho: t.desenho, passos: t.passos }] : [],
  ),
  ...PREPARAR.flatMap((c) => (c.desenho ? [{ nome: `Preparar · ${c.id}`, desenho: c.desenho, passos: c.passos }] : [])),
];

describe('prints reais dos tutoriais', () => {
  it('cada print tem o tamanho real da tabela e os alvos nas posições dela', () => {
    for (const [chave, linha] of Object.entries(TABELA)) {
      const imagem = IMAGENS[chave as keyof typeof IMAGENS];
      expect([imagem.largura, imagem.altura], chave).toEqual(linha.tamanho);
      expect(imagem.src, chave).toBeTruthy();
      expect(POSICOES[chave as keyof typeof POSICOES], chave).toEqual(linha.alvos);
    }
    expect(Object.keys(IMAGENS).sort()).toEqual(Object.keys(TABELA).sort());
  });

  it('o print escolhe os alvos com número do tutorial, na posição da tabela', () => {
    const cpuz = printsDoTutorial({
      programa: 'cpuz',
      alvos: { aba: 1, bench: 1, numeros: 2, stress: 3, versao: 4 },
    });
    expect(cpuz).toHaveLength(1);
    expect(cpuz[0]?.chave).toBe('cpuzBench');
    expect(cpuz[0]?.alvos).toEqual([
      { n: 1, left: 67, top: 14 },
      { n: 1, left: 17, top: 63 },
      { n: 2, left: 60, top: 40 },
      { n: 3, left: 42, top: 63 },
      { n: 4, left: 72, top: 89 },
    ]);
    // Na Preparar, só a aba e a versão (passo 2).
    expect(printsDoTutorial({ programa: 'cpuz', alvos: { aba: 2, versao: 2 } })[0]?.alvos).toEqual([
      { n: 2, left: 67, top: 14 },
      { n: 2, left: 72, top: 89 },
    ]);
    expect(printsDoTutorial({ programa: 'hwinfo', alvos: { log: 1 } })[0]?.alvos).toEqual([{ n: 1, left: 79, top: 94 }]);
    expect(printsDoTutorial({ programa: 'furmark', alvos: { api: 1, preset: 2 } })[0]?.alvos).toEqual([
      { n: 1, left: 35, top: 10 },
      { n: 2, left: 77, top: 17 },
    ]);
  });

  it('CrystalDiskMark: as duas imagens quando o passo cita salvar; senão só o resultado', () => {
    const comSalvar = printsDoTutorial({ programa: 'crystaldiskmark', alvos: { campos: 1, all: 2, salvar: 3 } });
    expect(comSalvar.map((p) => p.chave)).toEqual(['cdmResultado', 'cdmMenu']);
    expect(comSalvar[0]?.alvos).toEqual([
      { n: 1, left: 54, top: 19 },
      { n: 2, left: 10, top: 23 },
    ]);
    expect(comSalvar[1]?.alvos).toEqual([{ n: 3, left: 14, top: 24 }]);
    const semSalvar = printsDoTutorial({ programa: 'crystaldiskmark', alvos: { campos: 2 } });
    expect(semSalvar.map((p) => p.chave)).toEqual(['cdmResultado']);
    expect(semSalvar[0]?.alvos).toEqual([{ n: 2, left: 54, top: 19 }]);
  });

  it('o Desenho escolhe print pros 4 programas e desenho só pro Cyberpunk 2077', () => {
    expect(temPrint({ programa: 'hwinfo', alvos: { log: 1 } })).toBe(true);
    expect(temPrint({ programa: 'cpuz', alvos: {} })).toBe(true);
    expect(temPrint({ programa: 'furmark', alvos: {} })).toBe(true);
    expect(temPrint({ programa: 'crystaldiskmark', alvos: {} })).toBe(true);
    expect(temPrint({ programa: 'cyberpunk', alvos: { benchmark: 1 } })).toBe(false);
    for (const t of TUTORIAIS) expect(temPrint(t.desenho), t.nome).toBe(t.desenho.programa !== 'cyberpunk');
  });

  it('alt descritivo em português, com o número de cada alvo marcado', () => {
    for (const t of TUTORIAIS) {
      if (!temPrint(t.desenho)) continue;
      for (const p of printsDoTutorial(t.desenho)) {
        expect(p.alt.length, t.nome).toBeGreaterThan(40);
        for (const a of p.alvos) expect(p.alt, t.nome).toContain(`(número ${a.n})`);
      }
    }
    const [cpuz] = printsDoTutorial({ programa: 'cpuz', alvos: { aba: 1 } });
    expect(cpuz?.alt).toContain('CPU-Z na aba Bench, com Bench CPU, Stress CPU e os números de This Processor');
  });

  it('cada número de alvo é um passo que existe e cita o que o alvo marca', () => {
    for (const t of TUTORIAIS) {
      for (const [alvo, n] of Object.entries(t.desenho.alvos) as [string, number | undefined][]) {
        if (n === undefined) continue;
        const passo = t.passos[n - 1];
        expect(passo, `${t.nome}: alvo ${alvo} → passo ${n}`).toBeDefined();
        expect(passo?.texto, `${t.nome}: alvo ${alvo} → passo ${n}`).toContain(CITADO[alvo] ?? '?');
      }
    }
  });
});
