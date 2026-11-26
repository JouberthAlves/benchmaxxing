import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { limparGuardados, useEstadoGuardado, useValorGuardado } from './estadoGuardado';

afterEach(() => limparGuardados('teste.'));

describe('estado guardado entre as visitas da tela', () => {
  it('useValorGuardado: o valor calculado na primeira montagem continua nas seguintes', () => {
    let n = 0;
    function Tela() {
      const v = useValorGuardado('teste.inicio', () => `v${++n}`);
      return createElement('span', null, v);
    }
    expect(renderToString(createElement(Tela))).toBe('<span>v1</span>');
    expect(renderToString(createElement(Tela))).toBe('<span>v1</span>');
    limparGuardados('teste.');
    expect(renderToString(createElement(Tela))).toBe('<span>v2</span>');
  });

  it('useEstadoGuardado: sem chamar o setter, o inicial é recalculado (por isso o useValorGuardado)', () => {
    let n = 0;
    function Tela() {
      const [v] = useEstadoGuardado('teste.outro', () => `v${++n}`);
      return createElement('span', null, v);
    }
    expect(renderToString(createElement(Tela))).toBe('<span>v1</span>');
    expect(renderToString(createElement(Tela))).toBe('<span>v2</span>');
  });
});
