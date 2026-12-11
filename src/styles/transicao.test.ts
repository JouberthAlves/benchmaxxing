import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEMAS, type TransicaoTema } from '../domain/temas';

/*
 * A transição entre temas (v0.11.0): cada tipo declarado em domain/temas.ts tem a sua regra
 * html[data-transicao='x'] e o seu keyframe em transicao.css, com o tempo da tabela da spec. O tema
 * antigo fica parado, e nada aqui mexe em view transition que não leve o data-transicao.
 */

const PASTA = import.meta.dirname;
const semComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = semComentarios(readFileSync(path.join(PASTA, 'transicao.css'), 'utf8'));

/** Os tipos que os temas declaram. */
const TIPOS = [...new Set(TEMAS.map((t) => t.transicao))];

/** A tabela da spec: o tempo e a curva de cada tipo. */
const TEMPOS: Record<TransicaoTema, { tempo: string; curva: string }> = {
  circulo: { tempo: '520ms', curva: 'cubic-bezier(0.3, 0.7, 0.2, 1)' },
  petalas: { tempo: '900ms', curva: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  reticula: { tempo: '480ms', curva: 'steps(5, end)' },
  faixa: { tempo: '340ms', curva: 'cubic-bezier(0.7, 0, 0.25, 1)' },
  broto: { tempo: '700ms', curva: 'cubic-bezier(0.25, 0.8, 0.3, 1)' },
};

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** As declarações da regra de um seletor (regra simples, sem chaves dentro). */
function regra(seletor: string): Map<string, string> | null {
  const corpo = new RegExp(`(?:^|\\})\\s*${escapar(seletor)}\\s*\\{([^{}]*)\\}`).exec(CSS)?.[1];
  if (corpo === undefined) return null;
  const declaracoes = new Map<string, string>();
  for (const decl of corpo.split(';')) {
    const i = decl.indexOf(':');
    if (i > 0) declaracoes.set(decl.slice(0, i).trim(), decl.slice(i + 1).trim().replace(/\s+/g, ' '));
  }
  return declaracoes;
}

/** Os dois quadros (from e to) de um @keyframes, ou null. */
function quadros(nome: string): { de: string; ate: string } | null {
  const quadro = String.raw`\s*\{([^{}]*)\}\s*`;
  const m = new RegExp(String.raw`@keyframes\s+${escapar(nome)}\s*\{\s*from${quadro}to${quadro}\}`).exec(CSS);
  return m ? { de: (m[1] ?? '').trim(), ate: (m[2] ?? '').trim() } : null;
}

/** A largura da máscara em px, numa janela: `N%` (da largura) ou `max(...)` de somas de `N%` e `Nvh`. */
function larguraDaMascara(expressao: string, largura: number, altura: number): number {
  const soma = (termos: string) =>
    termos.split('+').reduce((total, termo) => {
      const m = /^([\d.]+)(%|vh)$/.exec(termo.trim());
      if (!m) throw new Error(`largura de máscara que o teste não sabe medir: ${expressao}`);
      return total + (Number(m[1]) / 100) * (m[2] === '%' ? largura : altura);
    }, 0);
  const dentro = /^max\((.*)\)$/.exec(expressao)?.[1];
  return dentro === undefined ? soma(expressao) : Math.max(...dentro.split(',').map(soma));
}

/**
 * Onde um ponto da janela cai no degradê (0 a 1, como as paradas), pela conta do `linear-gradient` do
 * CSS: a imagem da máscara tem `larguraMascara` × `altura` e começa em `desloc` px (o mask-position).
 */
function posicaoNoDegrade(
  ponto: { x: number; y: number },
  angulo: number,
  larguraMascara: number,
  altura: number,
  desloc: number,
): number {
  const rad = (angulo * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const comprimento = Math.abs(larguraMascara * dx) + Math.abs(altura * dy);
  return 0.5 + ((ponto.x - desloc - larguraMascara / 2) * dx + (ponto.y - altura / 2) * dy) / comprimento;
}

/** Todo arquivo de `src` com uma das extensões. */
function arquivosDeSrc(...extensoes: string[]): string[] {
  const src = path.join(PASTA, '..');
  return readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((f) => extensoes.some((e) => f.endsWith(e)))
    .map((f) => path.join(src, f));
}

describe('transicao.css: a transição de cada tema (v0.11.0)', () => {
  it('cada tipo declarado em temas.ts tem a regra, com o tempo e a curva da spec, e o keyframe', () => {
    expect(TIPOS.length).toBeGreaterThan(0);
    for (const tipo of TIPOS) {
      const animacao = regra(`html[data-transicao='${tipo}']::view-transition-new(root)`)?.get('animation');
      expect(animacao, tipo).toBe(`transicao-${tipo} ${TEMPOS[tipo].tempo} ${TEMPOS[tipo].curva} both`);
      const q = quadros(`transicao-${tipo}`);
      expect(q, `@keyframes transicao-${tipo}`).not.toBeNull();
      expect(q?.de, tipo).not.toBe('');
      expect(q?.ate, tipo).not.toBe('');
      expect(q?.de, tipo).not.toBe(q?.ate);
    }
  });

  it('não sobra regra nem keyframe de um tipo que nenhum tema declara', () => {
    const nasRegras = [...CSS.matchAll(/\[data-transicao='([a-z]+)'\]/g)].map((m) => m[1]);
    const nosQuadros = [...CSS.matchAll(/@keyframes\s+transicao-([a-z]+)/g)].map((m) => m[1]);
    expect([...new Set(nasRegras)].sort()).toEqual([...TIPOS].sort());
    expect(nosQuadros.sort()).toEqual([...TIPOS].sort());
  });

  it('o tema antigo fica parado embaixo e o novo entra por cima, sem mistura', () => {
    const velho = regra('html[data-transicao]::view-transition-old(root)');
    expect(velho?.get('animation')).toBe('none');
    expect(velho?.get('mix-blend-mode')).toBe('normal');
    expect(regra('html[data-transicao]::view-transition-new(root)')?.get('mix-blend-mode')).toBe('normal');
  });

  it('o círculo abre da origem até o raio que o JS põe nas variáveis', () => {
    const q = quadros('transicao-circulo');
    const origem = String.raw`var\(--transicao-x[^)]*\) var\(--transicao-y[^)]*\)`;
    const raio = String.raw`var\(--transicao-raio[^)]*\)`;
    expect(q?.de).toMatch(new RegExp(String.raw`^clip-path:\s*circle\(0 at ${origem}\);$`));
    expect(q?.ate).toMatch(new RegExp(String.raw`^clip-path:\s*circle\(${raio} at ${origem}\);$`));
  });

  it('a varredura da Cerejeira começa com o tema antigo inteiro e acaba com o novo inteiro, em qualquer janela', () => {
    const mascara = regra("html[data-transicao='petalas']::view-transition-new(root)")?.get('mask') ?? '';
    const m = /^linear-gradient\((\d+)deg, #000 (\d+)%, transparent (\d+)%\) 100% 0 \/ (.+) 100% no-repeat$/.exec(mascara);
    expect(m, mascara).not.toBeNull();
    const angulo = Number(m?.[1]);
    const opaco = Number(m?.[2]) / 100;
    const transparente = Number(m?.[3]) / 100;
    const expressao = m?.[4] ?? '';
    // A conta abaixo é a destes dois quadros: a máscara encostada na direita e depois na esquerda.
    expect(quadros('transicao-petalas')).toEqual({ de: 'mask-position: 100% 0;', ate: 'mask-position: 0 0;' });

    // A faixa do degradê é inclinada: quanto mais alta a janela, mais larga a máscara precisa ser.
    const janelas = [
      [960, 640], // o mínimo da janela (electron/main.ts)
      [960, 1040], // meia tela de um 1080p
      [960, 1200],
      [1080, 1920], // monitor em pé
      [1280, 800], // o tamanho em que a janela nasce
      [1920, 1080],
      [3440, 1440],
    ] as const;
    for (const [largura, altura] of janelas) {
      const nome = `${largura}×${altura}`;
      const larguraMascara = larguraDaMascara(expressao, largura, altura);
      const cantos = [
        { x: 0, y: 0 },
        { x: largura, y: 0 },
        { x: 0, y: altura },
        { x: largura, y: altura },
      ];
      // 1º quadro (mask-position 100%): a janela toda depois da parada transparente, o novo não aparece.
      const noComeco = cantos.map((c) => posicaoNoDegrade(c, angulo, larguraMascara, altura, largura - larguraMascara));
      expect(Math.min(...noComeco), `${nome}, 1º quadro`).toBeGreaterThanOrEqual(transparente);
      // Último quadro (mask-position 0): a janela toda antes da parada opaca, o antigo não sobra.
      const noFim = cantos.map((c) => posicaoNoDegrade(c, angulo, larguraMascara, altura, 0));
      expect(Math.max(...noFim), `${nome}, último quadro`).toBeLessThanOrEqual(opaco);
    }
  });

  it('a retícula anima o tamanho do ponto numa propriedade registrada, em 5 quadros secos', () => {
    const registro = /@property\s+--transicao-ponto\s*\{([^{}]*)\}/.exec(CSS)?.[1] ?? '';
    expect(registro).toMatch(/syntax:\s*'<percentage>'/);
    expect(registro).toMatch(/inherits:\s*false/);
    expect(registro).toMatch(/initial-value:\s*0%/);
    const reticula = regra("html[data-transicao='reticula']::view-transition-new(root)");
    expect(reticula?.get('mask')).toMatch(/^radial-gradient\(circle, #000 var\(--transicao-ponto\),/);
    expect(reticula?.get('animation')).toContain('steps(5, end)');
    expect(quadros('transicao-reticula')).toEqual({ de: '--transicao-ponto: 0%;', ate: '--transicao-ponto: 75%;' });
  });

  it('só mexe em view transition que leva o data-transicao (as outras ficam com o padrão do navegador)', () => {
    const seletores = [...CSS.matchAll(/([^{}]+)\{/g)]
      .map((m) => (m[1] ?? '').trim())
      .filter((prelude) => prelude.includes('::view-transition'))
      .flatMap((prelude) => prelude.split(',').map((s) => s.trim()));
    expect(seletores.length).toBeGreaterThanOrEqual(TIPOS.length + 2);
    for (const s of seletores) {
      expect(s).toMatch(/^html\[data-transicao(='[a-z]+')?\]::view-transition-(old|new|group)\((root|\*)\)$/);
    }
  });

  it('com prefers-reduced-motion nada anima, mascara nem recorta (segunda linha de defesa)', () => {
    const bloco = /@media \(prefers-reduced-motion: reduce\)\s*\{\s*([^{}]+)\{([^{}]*)\}\s*\}/.exec(CSS);
    const seletores = (bloco?.[1] ?? '').split(',').map((s) => s.trim());
    expect(seletores.sort()).toEqual([
      'html[data-transicao]::view-transition-group(*)',
      'html[data-transicao]::view-transition-new(*)',
      'html[data-transicao]::view-transition-old(*)',
    ]);
    const corpo = (bloco?.[2] ?? '').replace(/\s+/g, ' ');
    expect(corpo).toContain('animation: none !important;');
    expect(corpo).toContain('mask: none !important;');
    expect(corpo).toContain('clip-path: none !important;');
  });

  it('nenhum elemento ganha view-transition-name: a transição é só a da raiz', () => {
    const css = arquivosDeSrc('.css');
    expect(css.length).toBeGreaterThan(5);
    for (const arquivo of css) {
      expect(semComentarios(readFileSync(arquivo, 'utf8')), arquivo).not.toContain('view-transition-name');
    }
    for (const arquivo of arquivosDeSrc('.tsx')) {
      expect(readFileSync(arquivo, 'utf8'), arquivo).not.toContain('viewTransitionName');
    }
  });

  it('o main.tsx importa o arquivo', () => {
    expect(readFileSync(path.join(PASTA, '..', 'main.tsx'), 'utf8')).toContain("import './styles/transicao.css';");
  });
});
