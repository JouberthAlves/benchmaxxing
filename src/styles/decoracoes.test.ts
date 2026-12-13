import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// v0.12.0: as artes por aba da Garagem, da Cerejeira e da Natureza, e a da tela cheia do Blender.
const CSS = readFileSync(path.resolve(import.meta.dirname, 'decoracoes.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const PASTA = path.resolve(import.meta.dirname, '../assets/temas');
const ABAS = ['ranking', 'nota', 'nova-rodada', 'comparar', 'fps', 'meu-pc', 'rodadas', 'configuracoes'];

/** A arte que a regra de um tema numa aba põe no `--deco`. */
function arteDaAba(tema: string, aba: string): string | null {
  const regra = new RegExp(`\\[data-tema='${tema}'\\] \\.area-tela\\[data-aba='${aba}'\\]\\s*\\{([^}]*)\\}`).exec(CSS);
  return regra ? (/--deco:\s*url\('\.\.\/assets\/temas\/([\w-]+\.webp)'\)/.exec(regra[1])?.[1] ?? null) : null;
}

describe('decoracoes.css: uma arte por aba nos temas com arte (v0.12.0)', () => {
  it.each(['garagem', 'cerejeira', 'natureza'])('%s: cada uma das 8 abas tem uma arte, e nenhuma se repete', (tema) => {
    const artes = ABAS.map((aba) => arteDaAba(tema, aba));
    expect(artes.every((a) => a !== null)).toBe(true);
    expect(new Set(artes).size).toBe(ABAS.length);
  });

  it('todo arquivo citado existe em src/assets/temas', () => {
    const citados = [...CSS.matchAll(/url\('\.\.\/assets\/temas\/([\w-]+\.webp)'\)/g)].map((m) => m[1]);
    expect(citados.length).toBeGreaterThan(24);
    for (const arq of citados) expect(existsSync(path.join(PASTA, arq)), arq).toBe(true);
  });

  it('nenhuma arte de carro, cerejeira, vinha ou da garota no Blender fica sem uso', () => {
    const arquivos = readdirSync(PASTA).filter((a) => /^(carro|cerejeira|vinha|mascote-manga-blender)/.test(a));
    expect(arquivos.length).toBe(29);
    for (const arq of arquivos) expect(CSS.includes(`/assets/temas/${arq}'`), arq).toBe(true);
  });

  it('a garota animada do Blender fica parada com movimento reduzido (o do sistema e o da tela)', () => {
    expect(CSS).toMatch(/\.blender-tela\.sem-movimento \.blender-cartoes > \.blender-cartao:last-child::before \{\s*background-image: url\('\.\.\/assets\/temas\/mascote-manga-blender\.webp'\)/);
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*mascote-manga-blender\.webp/);
  });

  it('o carrinho da Garagem não é cortado pelo chanfro: o recorte das âncoras inclui a faixa de cima', () => {
    expect(CSS).toMatch(/\)\.painel \{\s*clip-path: polygon\(\s*0 calc\(-1 \* var\(--deco-a\) - 8px\)/);
  });
});

/** As variáveis da regra de um tema numa aba (`--deco-top`, `--deco-a`...). */
function varsDaAba(tema: string, aba: string): Map<string, string> {
  const corpo = new RegExp(`\\[data-tema='${tema}'\\] \\.area-tela\\[data-aba='${aba}'\\]\\s*\\{([^}]*)\\}`).exec(CSS)?.[1] ?? '';
  return new Map(
    corpo
      .split(';')
      .map((d) => d.split(/:(.*)/s).map((x) => x.trim()))
      .filter((d): d is [string, string] => !!d[0] && d[1] !== undefined),
  );
}

/** Um valor em px: `-106px`, `calc(-1 * var(--deco-a) + 6px)` ou `calc(var(--deco-a) - 8px)`. */
function px(valor: string | undefined, a: number): number {
  if (valor === undefined) throw new Error('sem valor');
  const simples = /^(-?\d+(?:\.\d+)?)px$/.exec(valor);
  if (simples) return Number(simples[1]);
  const conta = /^calc\((-1 \* )?var\(--deco-a\) ([+-]) (\d+)px\)$/.exec(valor);
  if (!conta) throw new Error(`valor que o teste não lê: ${valor}`);
  return (conta[1] ? -a : a) + (conta[2] === '+' ? 1 : -1) * Number(conta[3]);
}

describe('v0.13.0: arte nenhuma em cima de texto', () => {
  // As abas da Natureza em que a vinha caía em cima de texto, de célula ou de campo (auditoria da 0.13).
  it.each(['nota', 'nova-rodada', 'comparar', 'fps', 'meu-pc', 'configuracoes'])(
    'Natureza, %s: a vinha fica no espaço em cima do card e só encosta na borda dele (≤ 8 px)',
    (aba) => {
      const v = varsDaAba('natureza', aba);
      expect(v.has('--deco-baixo')).toBe(false);
      const a = px(v.get('--deco-a'), 0);
      const l = px(v.get('--deco-l'), 0);
      // Girada 90°, a caixa gira em volta do centro: a altura que aparece é a largura.
      const girada = /rotate\(-?90deg\)/.test(v.get('--deco-giro') ?? '');
      const altura = girada ? l : a;
      const topo = px(v.get('--deco-top'), a) + (girada ? (a - l) / 2 : 0);
      expect(topo + altura, 'quanto entra no card').toBeLessThanOrEqual(8);
      // E cabe no espaço guardado em cima do card (mais o vão de 16 px da tela), sem subir no cabeçalho.
      expect(-topo, 'quanto sobe').toBeLessThanOrEqual(px(v.get('--deco-espaco'), a) + 16);
    },
  );

  it('Cerejeira: o galho forte (0,55) só na Nota; no Ranking ele caía atrás do cabeçalho (temas.css)', () => {
    const temas = readFileSync(path.resolve(import.meta.dirname, 'temas.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const fortes = [...temas.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.tema-galho/.test(m[1] ?? '') && /opacity:\s*0\.55/.test(m[2] ?? ''));
    expect(fortes.map((m) => (m[1] ?? '').trim())).toEqual([".area-tela[data-aba='nota'] .tema-galho"]);
  });

  it('telas estreitas (≤ 760 px): somem as artes do fundo, as do Mangá e o espaço que elas pediam', () => {
    const bloco = CSS.split('@media (max-width: 760px) {')[1] ?? '';
    expect(bloco).toMatch(/\[data-tema\] \.area-tela\[data-aba\] \{\s*--deco-espaco: 0px;/);
    const escondidos = [...bloco.matchAll(/([^{}]+)\{\s*display: none;\s*\}/g)].map((m) => (m[1] ?? '').replace(/\s+/g, ' '));
    const todos = escondidos.join(' | ');
    for (const parte of [
      '.tema-fundo :is(.tema-arte, .tema-friso)',
      ".manga-pontuacao :is(.manga-mascote, .manga-balao, .manga-sfx)",
      ".area-tela[data-aba='fps'] .fps-tabela-painel",
      ".area-tela[data-aba='configuracoes'] .tela > section.painel:first-of-type",
      ".area-tela[data-aba='rodadas'] .tela-cab > button::after",
    ]) {
      expect(todos, parte).toContain(parte);
    }
  });
});
