import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * v1.0.0: o que o detector do Impeccable conferiu na versão de navegador (docs/bateria-0.13.md) e dá pra
 * conferir no CSS: nenhuma palavra sozinha na última linha (títulos e texto corrido), a linha de leitura
 * da Nota abaixo de 80 letras e nenhum texto abaixo de 11 px.
 */

const SRC = path.resolve(import.meta.dirname, '..');

function semComentarios(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function ler(relativo: string): string {
  return semComentarios(readFileSync(path.join(SRC, relativo), 'utf8'));
}

/** Todos os .css de src/, com o caminho relativo. */
function arquivosCss(pasta = SRC): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) return arquivosCss(caminho);
    return item.name.endsWith('.css') ? [path.relative(SRC, caminho).replaceAll('\\', '/')] : [];
  });
}

/** Os blocos `seletores { corpo }` sem chaves aninhadas (o conteúdo de um @media entra como bloco solto). */
function regras(css: string): { seletores: string; corpo: string }[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, seletores = '', corpo = '']) => ({
    seletores: seletores.trim().replace(/\s+/g, ' '),
    corpo,
  }));
}

/** O corpo da regra cujo seletor (sem espaços extras) é exatamente `seletor`. */
function corpoDe(css: string, seletor: string): string {
  return regras(css).find((r) => r.seletores.split(',').map((s) => s.trim()).includes(seletor))?.corpo ?? '';
}

describe('palavra sozinha na última linha (v1.0.0)', () => {
  const tokens = ler('styles/tokens.css');

  it('os títulos (h1 a h4) quebram equilibrados', () => {
    for (const h of ['h1', 'h2', 'h3', 'h4']) expect(corpoDe(tokens, h), h).toMatch(/text-wrap:\s*balance/);
  });

  it('o texto corrido (p e li) quebra com "pretty"', () => {
    for (const el of ['p', 'li']) expect(corpoDe(tokens, el), el).toMatch(/text-wrap:\s*pretty/);
  });

  it('nenhuma regra devolve o texto corrido ao "wrap" comum', () => {
    for (const arquivo of arquivosCss()) {
      expect(ler(arquivo), arquivo).not.toMatch(/text-wrap:\s*(wrap|stable)\b/);
    }
  });
});

describe('linha de leitura (v1.0.0)', () => {
  it('a explicação de cada item da Nota fica em até 65 ch (abaixo de 80 letras por linha)', () => {
    const corpo = corpoDe(ler('screens/Nota/Nota.css'), '.nota-item-expl');
    const ch = Number(/max-width:\s*(\d+)ch/.exec(corpo)?.[1]);
    expect(ch).toBeGreaterThan(0);
    expect(ch).toBeLessThanOrEqual(65);
  });
});

describe('texto abaixo de 11 px (v1.0.0)', () => {
  /*
   * Exceções: o texto das marcas do conta-giros da Garagem está em unidades do SVG (viewBox de 150 de
   * largura desenhado com até 260 px: 8 viram ~14 px na tela).
   */
  const EXCECOES = new Set(['.giro-marca text']);

  it('nenhum font-size fixo (px ou rem) abaixo de 11 px nos .css de src/', () => {
    const achados: string[] = [];
    for (const arquivo of arquivosCss()) {
      for (const { seletores, corpo } of regras(ler(arquivo))) {
        if (EXCECOES.has(seletores)) continue;
        for (const [, valor = '', unidade = ''] of corpo.matchAll(/font-size:\s*([\d.]+)(px|rem)\b/g)) {
          const px = Number(valor) * (unidade === 'rem' ? 16 : 1);
          if (px < 11) achados.push(`${arquivo}: ${seletores} (${px} px)`);
        }
      }
    }
    expect(achados).toEqual([]);
  });

  it('Mangá: os microrrótulos em katakana dos títulos (em "em") têm piso de 11 px', () => {
    const temas = ler('styles/temas.css');
    const katakana = regras(temas).filter((r) => /::after/.test(r.seletores) && /font-size:/.test(r.corpo) && /\[data-tema='manga'\]/.test(r.seletores) && /titulo|pontuacao-rotulo/.test(r.seletores));
    expect(katakana.length).toBeGreaterThanOrEqual(2);
    for (const { seletores, corpo } of katakana) {
      expect(corpo, seletores).toMatch(/font-size:\s*max\(11px,\s*[\d.]+em\)/);
    }
  });
});
