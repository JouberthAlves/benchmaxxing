import { describe, expect, it } from 'vitest';
import { MAX_BYTES_MD } from '../src/platform/ponte';
import {
  comExtensao,
  conferirPedidoPdf,
  conferirTextoMd,
  destinoDoDialogo,
  enderecoDoRelatorio,
  flagDeGravacao,
  MARGEM_PDF_POL,
  nomeSugerido,
} from './exportar';

describe('conferirPedidoPdf', () => {
  it('aceita a rodada (randomUUID ou de exemplo) e a marca de exemplo', () => {
    expect(conferirPedidoPdf({ rodadaId: '0f8e2c1a-1111-4222-8333-944455556666', exemplo: false })).toEqual({
      rodadaId: '0f8e2c1a-1111-4222-8333-944455556666',
      exemplo: false,
    });
    expect(conferirPedidoPdf({ rodadaId: 'r3', exemplo: true })).toEqual({ rodadaId: 'r3', exemplo: true });
  });

  it('nunca leva um caminho que veio do renderer', () => {
    const pedido = conferirPedidoPdf({
      rodadaId: 'r1',
      exemplo: false,
      caminho: 'C:\\Windows\\System32\\drivers\\etc\\hosts',
      destino: '..\\..\\x.pdf',
    });
    expect(pedido).toEqual({ rodadaId: 'r1', exemplo: false });
    expect(Object.keys(pedido ?? {})).toEqual(['rodadaId', 'exemplo']);
  });

  it('recusa id com cara de caminho, vazio, comprido ou de outro tipo', () => {
    const ruins: unknown[] = [
      null,
      'r1',
      [],
      { rodadaId: '', exemplo: false },
      { rodadaId: '../r1', exemplo: false },
      { rodadaId: 'C:\\x', exemplo: false },
      { rodadaId: 'r1?x=1', exemplo: false },
      { rodadaId: 'r1&exemplo=1', exemplo: false },
      { rodadaId: 'a'.repeat(65), exemplo: false },
      { rodadaId: 7, exemplo: false },
      { rodadaId: 'r1' },
      { rodadaId: 'r1', exemplo: 'sim' },
    ];
    for (const ruim of ruins) expect(conferirPedidoPdf(ruim), JSON.stringify(ruim)).toBeNull();
  });
});

describe('conferirTextoMd', () => {
  it('aceita texto até 256 kB em UTF-8', () => {
    expect(conferirTextoMd('# Benchmaxxing · relatório')).toBe('# Benchmaxxing · relatório');
    expect(conferirTextoMd('a'.repeat(MAX_BYTES_MD))).not.toBeNull();
  });

  it('recusa acima de 256 kB, contando os bytes (não os caracteres)', () => {
    expect(conferirTextoMd('a'.repeat(MAX_BYTES_MD + 1))).toBeNull();
    // "°" tem 2 bytes: metade do teto em caracteres já passa.
    expect(conferirTextoMd('°'.repeat(MAX_BYTES_MD / 2 + 1))).toBeNull();
    expect(conferirTextoMd('°'.repeat(MAX_BYTES_MD / 2))).not.toBeNull();
  });

  it('recusa o que não é texto (um objeto com caminho, por exemplo) e texto vazio', () => {
    for (const ruim of [undefined, null, 3, '', '   \n', { texto: 'x', caminho: 'C:\\x.md' }, ['x']]) {
      expect(conferirTextoMd(ruim), JSON.stringify(ruim)).toBeNull();
    }
  });
});

describe('nomeSugerido e comExtensao', () => {
  it('sugere benchmaxxing-AAAA-MM-DD com a data local', () => {
    expect(nomeSugerido('pdf', new Date(2026, 11, 9, 23, 50))).toBe('benchmaxxing-2026-12-09.pdf');
    expect(nomeSugerido('md', new Date(2026, 0, 2))).toBe('benchmaxxing-2026-01-02.md');
  });

  it('garante a extensão do arquivo escolhido', () => {
    expect(comExtensao('C:\\Docs\\relatorio', 'pdf')).toBe('C:\\Docs\\relatorio.pdf');
    expect(comExtensao('C:\\Docs\\relatorio.PDF', 'pdf')).toBe('C:\\Docs\\relatorio.PDF');
    expect(comExtensao('C:\\Docs\\relatorio.pdf', 'md')).toBe('C:\\Docs\\relatorio.pdf.md');
    expect(comExtensao('C:\\Docs\\notas.md', 'md')).toBe('C:\\Docs\\notas.md');
  });

  it('não sobrescreve sem perguntar quando a extensão entra depois do diálogo', () => {
    // O diálogo conferiu "relatorio.txt"; o arquivo final é outro ("relatorio.txt.pdf").
    const trocado = destinoDoDialogo('C:\\Docs\\relatorio.txt', 'pdf');
    expect(trocado).toEqual({ caminho: 'C:\\Docs\\relatorio.txt.pdf', novo: true });
    expect(flagDeGravacao(trocado)).toBe('wx');
    // O nome que o diálogo conferiu (e, se já existia, perguntou se sobrescreve): grava por cima.
    const mesmo = destinoDoDialogo('C:\\Docs\\relatorio.pdf', 'pdf');
    expect(mesmo).toEqual({ caminho: 'C:\\Docs\\relatorio.pdf', novo: false });
    expect(flagDeGravacao(mesmo)).toBe('w');
  });
});

describe('enderecoDoRelatorio', () => {
  it('abre a página do app com ?relatorio e, no exemplo, &exemplo=1', () => {
    expect(enderecoDoRelatorio('file:///C:/app/index.html', { rodadaId: 'abc-123', exemplo: false })).toBe(
      'file:///C:/app/index.html?relatorio=abc-123',
    );
    expect(enderecoDoRelatorio('http://localhost:5173/?boas-vindas#x', { rodadaId: 'r2', exemplo: true })).toBe(
      'http://localhost:5173/?relatorio=r2&exemplo=1',
    );
  });

  it('margem de 14 mm', () => {
    expect(MARGEM_PDF_POL * 25.4).toBeCloseTo(14);
  });
});
