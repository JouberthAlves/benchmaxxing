import { describe, expect, it } from 'vitest';
import fpsVersionado from '../data/fps/fps.json';
import { gpuPorId } from './base';
import { DADOS_FPS, ehDadosFps, type DadosFps } from './fpsDados';

/** Cópia dos dados versionados com uma mudança; o ehDadosFps dela. */
function com(mudar: (d: DadosFps & Record<string, unknown>) => void): boolean {
  const copia = JSON.parse(JSON.stringify(DADOS_FPS)) as DadosFps & Record<string, unknown>;
  mudar(copia);
  return ehDadosFps(copia);
}

describe('dados do FPS (fpsDados)', () => {
  it('o fps.json passa no ehDadosFps: versão, referência, 7 jogos, as 3 resoluções e a tabela de fontes', () => {
    expect(ehDadosFps(fpsVersionado)).toBe(true);
    expect(DADOS_FPS.versao).toBe('2026-12-09');
    expect(gpuPorId(DADOS_FPS.referencia)).not.toBeNull();
    expect(DADOS_FPS.jogos).toHaveLength(7);
    expect(Object.keys(DADOS_FPS.indice)).toEqual(['1080p', '1440p', '4K']);
    expect(Object.keys(DADOS_FPS.validacao)).toEqual(['1080p', '1440p', '4K']);
    expect(DADOS_FPS.fontes.length).toBeGreaterThan(10);
    expect(com(() => undefined)).toBe(true);
  });

  it('recusa o que não é objeto, versão e referência ruins, jogos vazios ou repetidos', () => {
    expect(ehDadosFps(null)).toBe(false);
    expect(ehDadosFps([])).toBe(false);
    expect(ehDadosFps({})).toBe(false);
    expect(com((d) => (d.versao = 'ontem'))).toBe(false);
    expect(com((d) => (d.referencia = ''))).toBe(false);
    expect(com((d) => (d.jogos = []))).toBe(false);
    expect(com((d) => d.jogos.push({ ...(d.jogos[0] as DadosFps['jogos'][number]) }))).toBe(false);
    expect(com((d) => ((d.jogos[0] as unknown as Record<string, unknown>).preset = 3))).toBe(false);
  });

  it('recusa índice sem uma resolução, com "4k" minúsculo, origem desconhecida, valor zero ou Tom sem troca', () => {
    expect(com((d) => delete (d.indice as Partial<DadosFps['indice']>)['4K'])).toBe(false);
    expect(com((d) => ((d.indice as unknown as Record<string, unknown>)['4k'] = {}))).toBe(false);
    const placa = Object.keys(DADOS_FPS.indice['1080p'])[0] as string;
    expect(com((d) => ((d.indice['1080p'][placa] as unknown as Record<string, unknown>).origem = 'outra'))).toBe(false);
    expect(com((d) => ((d.indice['1080p'][placa] as { valor: number }).valor = 0))).toBe(false);
    expect(com((d) => (d.indice['1080p'][placa] = { valor: 50, origem: 'toms', toms: 60 }))).toBe(false);
    expect(com((d) => (d.indice['1080p'][placa] = { valor: 50, origem: 'interno', toms: 60 }))).toBe(true);
  });

  it('recusa teto e validação fora da forma (jogo desconhecido, resolução que não existe, fração acima de 1)', () => {
    expect(com((d) => (d.teto['elden-ring'] = { '1080p': 100 }))).toBe(false);
    expect(com((d) => ((d.teto['counter-strike-2'] as Record<string, number>)['720p'] = 100))).toBe(false);
    expect(com((d) => ((d.teto['counter-strike-2'] as Record<string, number>)['1080p'] = -1))).toBe(false);
    expect(com((d) => (d.validacao['1080p'].dentro = 1.5))).toBe(false);
    expect(com((d) => (d.validacao['1080p'].casos = 2.5))).toBe(false);
  });

  it('recusa bancada com endereço fora da lista, com menos de 3 placas ou sem peso, e lista vazia', () => {
    const bancada = () => (DADOS_FPS.bancadas['counter-strike-2']?.['1080p'] ?? [])[0];
    expect(bancada()).toBeDefined();
    const mudarBancada = (m: (b: Record<string, unknown>) => void) =>
      com((d) => m((d.bancadas['counter-strike-2']?.['1080p'] ?? [])[0] as unknown as Record<string, unknown>));
    expect(mudarBancada((b) => (b.url = 'https://example.com/review'))).toBe(false);
    expect(mudarBancada((b) => (b.url = 'http://www.techpowerup.com/review'))).toBe(false);
    expect(mudarBancada((b) => (b.placas = 2))).toBe(false);
    expect(mudarBancada((b) => (b.peso = 0))).toBe(false);
    expect(com((d) => ((d.bancadas['counter-strike-2'] as Record<string, unknown>)['1080p'] = []))).toBe(false);
  });

  it('recusa fonte fora da lista e publicado com fonte que não existe, contagem errada ou lista vazia', () => {
    expect(com((d) => ((d.fontes[0] as { url: string }).url = 'https://example.com/x'))).toBe(false);
    expect(com((d) => ((d.fontes[0] as unknown as Record<string, unknown>).presetDiferente = 'sim'))).toBe(false);
    const placa = Object.keys(DADOS_FPS.publicado['counter-strike-2']?.['1080p'] ?? {})[0] as string;
    const mudarPublicado = (m: (p: { fontes: number; lista: { fonte: number; fps: number }[] }) => void) =>
      com((d) => {
        const p = d.publicado['counter-strike-2']?.['1080p']?.[placa];
        if (p) m(p);
      });
    expect(mudarPublicado(() => undefined)).toBe(true);
    expect(mudarPublicado((p) => ((p.lista[0] as { fonte: number }).fonte = DADOS_FPS.fontes.length))).toBe(false);
    expect(mudarPublicado((p) => (p.fontes += 1))).toBe(false);
    expect(
      mudarPublicado((p) => {
        p.lista = [];
        p.fontes = 0;
      }),
    ).toBe(false);
    expect(com((d) => (d.publicado['elden-ring'] = {}))).toBe(false);
  });
});
