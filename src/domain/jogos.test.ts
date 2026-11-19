import { describe, expect, it } from 'vitest';
import { conferirMetricas, descricaoJogo, idDoJogo, idNovoJogo, mesmasCondicoes, mesmoNome, presetsPara } from './jogos';

describe('idDoJogo', () => {
  it('vira slug sem acento', () => {
    expect(idDoJogo('Counter-Strike 2')).toBe('counter-strike-2');
    expect(idDoJogo('  Pokémon: Edição Ouro ')).toBe('pokemon-edicao-ouro');
  });

  it('nome sem a–z nem 0–9 dá vazio', () => {
    expect(idDoJogo('???')).toBe('');
    expect(idDoJogo('ゼルダ')).toBe('');
  });
});

describe('idNovoJogo', () => {
  it('não colide com os ids ocupados', () => {
    expect(idNovoJogo('Elden Ring', new Set())).toBe('elden-ring');
    expect(idNovoJogo('Elden Ring', new Set(['elden-ring']))).toBe('elden-ring-2');
    expect(idNovoJogo('Elden Ring', new Set(['elden-ring', 'elden-ring-2']))).toBe('elden-ring-3');
  });

  it('nome sem id vira jogo-2, jogo-3…', () => {
    expect(idNovoJogo('???', new Set())).toBe('jogo-2');
    expect(idNovoJogo('ゼルダ', new Set(['jogo-2']))).toBe('jogo-3');
  });
});

describe('conferirMetricas', () => {
  it('aceita métricas em ordem', () => {
    expect(conferirMetricas({ fpsMedio: 62, low1: 48, low01: 39, minimo: 35 })).toBeUndefined();
  });

  it('acusa 1% low maior que o médio e 0,1% low maior que o 1%, cada um com a sua mensagem', () => {
    expect(conferirMetricas({ fpsMedio: 60, low1: 70 })).toBe('Confira: o 1% low não pode ser maior que o FPS médio.');
    expect(conferirMetricas({ low1: 40, low01: 45 })).toBe('Confira: o 0,1% low não pode ser maior que o 1% low.');
  });

  it('valor igual não é problema', () => {
    expect(conferirMetricas({ fpsMedio: 60, low1: 60, low01: 60 })).toBeUndefined();
  });

  it('ignora campo vazio', () => {
    expect(conferirMetricas({ fpsMedio: null, low1: 70 })).toBeUndefined();
  });
});

describe('textos e comparação', () => {
  it('descricaoJogo não deixa "· " sobrando sem trecho', () => {
    expect(descricaoJogo({ resolucao: '1080p', preset: 'Alto' }, ' benchmark do jogo ')).toBe(
      '1080p · Alto · benchmark do jogo',
    );
    expect(descricaoJogo({ resolucao: '1080p', preset: 'Alto' }, '   ')).toBe('1080p · Alto');
  });

  it('mesmoNome ignora caixa e espaços nas pontas', () => {
    expect(mesmoNome(' Fortnite ', 'fortnite')).toBe(true);
    expect(mesmoNome('Fortnite', 'Fortnight')).toBe(false);
  });

  it('mesmasCondicoes exige resolução e preset iguais', () => {
    expect(mesmasCondicoes({ resolucao: '1080p', preset: 'Alto' }, { resolucao: '1080p', preset: 'Alto' })).toBe(true);
    expect(mesmasCondicoes({ resolucao: '1080p', preset: 'Alto' }, { resolucao: '1440p', preset: 'Alto' })).toBe(false);
  });

  it('presetsPara põe o preset da tabela primeiro, sem repetir', () => {
    expect(presetsPara('Minecraft')[0]).toBe('Java, 16 chunks, sem shaders');
    const p = presetsPara('Fortnite', 'Épico');
    expect(p[0]).toBe('Épico');
    expect(new Set(p).size).toBe(p.length);
  });

  it('presetsPara inclui o preset gravado que não está na lista', () => {
    expect(presetsPara('Elden Ring', 'Personalizado')).toContain('Personalizado');
  });
});
