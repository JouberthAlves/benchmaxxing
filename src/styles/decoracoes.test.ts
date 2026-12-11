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
