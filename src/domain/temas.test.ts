import { describe, expect, it } from 'vitest';
import { IDS_TEMAS, TEMAS, transicaoDoTema, type TransicaoTema } from './temas';
import type { IdTema } from './tipos';

/*
 * A transição de cada tema (v0.11.0): o tipo vem do tema de destino, declarado em TEMAS. A tabela é a
 * da spec ("transição entre temas"); o desenho de cada tipo está em styles/transicao.css.
 */

const TABELA: Record<IdTema, TransicaoTema> = {
  padrao: 'circulo',
  claro: 'circulo',
  occt: 'circulo',
  cerejeira: 'petalas',
  manga: 'reticula',
  garagem: 'faixa',
  natureza: 'broto',
};

const TIPOS: readonly string[] = ['circulo', 'petalas', 'reticula', 'faixa', 'broto'];

describe('transição de cada tema (v0.11.0)', () => {
  it('a tabela da spec: Padrão, Claro e OCCT em círculo; cada tema com arte com a sua', () => {
    for (const id of IDS_TEMAS) expect(transicaoDoTema(id), id).toBe(TABELA[id]);
  });

  it('todo tema de TEMAS declara a sua, e é um dos cinco tipos', () => {
    expect(TEMAS.map((t) => t.id)).toEqual(IDS_TEMAS);
    for (const t of TEMAS) {
      expect(TIPOS, t.id).toContain(t.transicao);
      expect(transicaoDoTema(t.id), t.id).toBe(t.transicao);
    }
  });

  it('os cinco tipos têm quem use', () => {
    expect([...new Set(TEMAS.map((t) => t.transicao))].sort()).toEqual([...TIPOS].sort());
  });
});
