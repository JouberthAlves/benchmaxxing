import { describe, expect, it } from 'vitest';
import { ehSiteOficial, SITES_OFICIAIS } from '../domain/sitesOficiais';
import { ID_CYBERPUNK } from '../screens/NovaRodada/estadoJogo';
import { cartoesDaPreparar, COMO_PEGAR, comPastaLog, pedacosDoTexto, PREPARAR } from './passos';

describe('textos dos tutoriais', () => {
  it('quebra negrito e código; marca sem par fica como texto', () => {
    expect(pedacosDoTexto('Clique em **All** e salve o `_scores.csv`.')).toEqual([
      { tipo: 'texto', texto: 'Clique em ' },
      { tipo: 'negrito', texto: 'All' },
      { tipo: 'texto', texto: ' e salve o ' },
      { tipo: 'codigo', texto: '_scores.csv' },
      { tipo: 'texto', texto: '.' },
    ]);
    expect(pedacosDoTexto('sem marca')).toEqual([{ tipo: 'texto', texto: 'sem marca' }]);
    expect(pedacosDoTexto('**aberto')).toEqual([{ tipo: 'texto', texto: '**aberto' }]);
  });

  it('{pastaLog} vira a pasta escolhida, senão Documentos\\logs', () => {
    expect(comPastaLog('salve em {pastaLog}', 'D:\\logs')).toBe('salve em D:\\logs');
    expect(comPastaLog('salve em {pastaLog}', undefined)).toBe('salve em Documentos\\logs');
  });

  it('a Preparar tem os 5 programas na ordem da bateria, e os sites são da lista oficial', () => {
    expect(PREPARAR.map((c) => c.id)).toEqual(['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark', 'cyberpunk']);
    for (const c of PREPARAR) if (c.site) expect(ehSiteOficial(SITES_OFICIAIS[c.site])).toBe(true);
    expect(PREPARAR.find((c) => c.id === 'cyberpunk')?.opcional).toBe(true);
  });

  it('os nomes exatos dos programas (prints de 2026-11-26) estão nos passos', () => {
    const tudo = (id: keyof typeof COMO_PEGAR) => COMO_PEGAR[id].passos.map((p) => p.texto).join(' ');
    expect(tudo('hwinfo')).toContain('folha com o "+" verde');
    expect(tudo('crystaldiskmark')).toContain('Save (text)');
    expect(tudo('crystaldiskmark')).toContain('Ctrl+T');
    expect(tudo('furmark2')).toContain('BENCHMARK Preset 1920x1080');
    expect(tudo('furmark2')).toContain('RUN TEST');
    expect(tudo('cpuz')).toContain('Stress CPU');
    expect(tudo('cpuz')).toContain('10 minutos');
    expect(tudo('cpuz')).toContain('CPUID Benchmark Version');
  });

  it('os nomes exatos também na Preparar (e os passos da bateria no "Como pegar")', () => {
    const cartao = (id: string) => {
      const c = PREPARAR.find((x) => x.id === id);
      return c ? c.passos.map((p) => p.texto).join(' ') : '';
    };
    expect(cartao('hwinfo')).toContain('Estado dos sensores');
    expect(cartao('hwinfo')).toContain('folha com o "+" verde');
    expect(PREPARAR.find((c) => c.id === 'hwinfo')?.passos.find((p) => p.escolherPasta)?.texto).toContain(
      'Escolha uma vez a pasta do log',
    );
    expect(cartao('cpuz')).toContain('Bench CPU');
    expect(cartao('cpuz')).toContain('This Processor');
    expect(cartao('cpuz')).toContain('Stress CPU');
    expect(cartao('cpuz')).toContain('10 minutos');
    expect(cartao('cpuz')).toContain('CPUID Benchmark Version');
    expect(PREPARAR.find((c) => c.id === 'cpuz')?.passos.some((p) => p.versaoCpuz)).toBe(true);
    expect(cartao('furmark2')).toContain('3D API: OpenGL');
    expect(cartao('furmark2')).toContain('BENCHMARK Preset 1920x1080');
    expect(cartao('furmark2')).toContain('RUN TEST');
    expect(cartao('crystaldiskmark')).toContain('1GiB');
    expect(cartao('cyberpunk')).toContain('Executar benchmark');
    const tudo = (id: keyof typeof COMO_PEGAR) => COMO_PEGAR[id].passos.map((p) => p.texto).join(' ');
    expect(tudo('hwinfo')).toContain('Marcar início da bateria');
    expect(tudo('cpuz')).toContain('Bench CPU');
    expect(tudo('cpuz')).toContain('This Processor');
    expect(tudo('furmark2')).toContain('3D API: OpenGL');
    expect(tudo('crystaldiskmark')).toContain('1GiB');
    expect(tudo('crystaldiskmark')).toContain('All');
  });

  it('desenho em todo cartão da Preparar com o que clicar', () => {
    for (const id of ['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark']) {
      expect(PREPARAR.find((c) => c.id === id)?.desenho).toBeDefined();
    }
  });

  it('o cartão do Cyberpunk 2077 só aparece pra quem acompanha o jogo', () => {
    expect(cartoesDaPreparar([]).map((c) => c.id)).toEqual(['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark']);
    expect(cartoesDaPreparar([{ id: 'outro-jogo' }]).some((c) => c.id === 'cyberpunk')).toBe(false);
    expect(cartoesDaPreparar([{ id: ID_CYBERPUNK }]).map((c) => c.id)).toContain('cyberpunk');
  });
});
