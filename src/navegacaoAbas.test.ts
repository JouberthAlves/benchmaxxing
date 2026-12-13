import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONSULTA_ESTREITA, novaRodadaPedePreparacao, proximaAba, rolagemParaMostrar } from './navegacaoAbas';

describe('a barra das abas nas telas estreitas (v0.13.0)', () => {
  const css = readFileSync(path.resolve(import.meta.dirname, 'styles/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('o App.tsx (aria-orientation) e o tokens.css (o layout) usam a mesma largura', () => {
    const bloco = css.split(`@media ${CONSULTA_ESTREITA} {`)[1] ?? '';
    expect(bloco).not.toBe('');
    // Só uma coluna: a das abas vira a barra de cima, com as abas numa faixa que rola pro lado.
    expect(bloco).toMatch(/--largura-abas:\s*0px/);
    expect(bloco).toMatch(/\.app \{\s*grid-template-columns: minmax\(0, 1fr\);/);
    expect(bloco).toMatch(/\.abas \{[^}]*flex-direction: row;[^}]*overflow-x: auto;/);
  });
});

describe('proximaAba (v0.13.0)', () => {
  it('as setas andam uma aba e dão a volta nas pontas (vertical e horizontal)', () => {
    expect(proximaAba(1, 'ArrowDown', 8)).toBe(2);
    expect(proximaAba(1, 'ArrowRight', 8)).toBe(2);
    expect(proximaAba(7, 'ArrowDown', 8)).toBe(0);
    expect(proximaAba(1, 'ArrowUp', 8)).toBe(0);
    expect(proximaAba(0, 'ArrowLeft', 8)).toBe(7);
  });

  it('Home e End vão pras pontas; outra tecla não mexe', () => {
    expect(proximaAba(4, 'Home', 8)).toBe(0);
    expect(proximaAba(4, 'End', 8)).toBe(7);
    expect(proximaAba(4, 'Enter', 8)).toBeNull();
    expect(proximaAba(4, ' ', 8)).toBeNull();
    expect(proximaAba(0, 'ArrowDown', 0)).toBeNull();
  });
});

describe('novaRodadaPedePreparacao (v0.13.0, WCAG 3.2.1)', () => {
  it('pelas setas a Nova rodada abre sem trocar a tela inteira pela preparação', () => {
    expect(novaRodadaPedePreparacao('nova-rodada', true)).toBe(false);
  });

  it('no clique, no Enter, no Espaço ou pelos botões das telas, a preparação pode abrir', () => {
    expect(novaRodadaPedePreparacao('nova-rodada', false)).toBe(true);
  });

  it('nas outras abas, nunca', () => {
    expect(novaRodadaPedePreparacao('ranking', false)).toBe(false);
    expect(novaRodadaPedePreparacao('comparar', true)).toBe(false);
  });
});

describe('rolagemParaMostrar (v0.13.0, a barra das abas nas telas estreitas)', () => {
  const caixa = { esquerda: 0, direita: 375 };

  it('aba inteira na faixa: não rola', () => {
    expect(rolagemParaMostrar({ esquerda: 100, direita: 200 }, caixa)).toBe(0);
  });

  it('cortada à direita: rola pra direita até ela aparecer, com a folga', () => {
    expect(rolagemParaMostrar({ esquerda: 330, direita: 450 }, caixa)).toBe(83);
  });

  it('cortada à esquerda: rola pra esquerda', () => {
    expect(rolagemParaMostrar({ esquerda: -40, direita: 60 }, caixa)).toBe(-48);
  });

  it('mais larga que a faixa: mostra o começo dela', () => {
    expect(rolagemParaMostrar({ esquerda: 300, direita: 800 }, caixa, 0)).toBe(300);
  });
});
