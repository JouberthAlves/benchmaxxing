import { describe, expect, it } from 'vitest';
import { IDS_PROVEDORES_IA, PROVEDORES_IA } from '../../domain/ia/provedor';
import {
  avisoDaTrocaProvedor,
  cartoesDosProvedores,
  conferirChaveDigitada,
  dicaCampoChave,
  MAX_CHAVE,
  MIN_CHAVE,
  provedorDaChave,
  rotuloCampoChave,
  rotuloChaveSalva,
  TEXTO_O_QUE_VAI_IA,
  textoChaveSalva,
  textoModelo,
} from './chaveIa';

// Chaves de mentira (só a forma): nenhum teste chama API nenhuma.
const ANTHROPIC = 'sk-ant-api03-abc_DEF-123456789';
const OPENAI = 'sk-proj-abc_DEF-1234567890123';
const GOOGLE_NOVA = 'AQ.Ab8RN6abcdefghijklmnop';
const GOOGLE_ANTIGA = 'AIzaSyabcdefghijklmnopqrstu';

describe('conferirChaveDigitada (v0.14.0; v0.15.0 por provedor)', () => {
  it('aceita a chave de cada provedor, sem os espaços das pontas', () => {
    expect(conferirChaveDigitada('anthropic', `  ${ANTHROPIC}\n`)).toEqual({ ok: true, chave: ANTHROPIC });
    expect(conferirChaveDigitada('openai', ` ${OPENAI} `)).toEqual({ ok: true, chave: OPENAI });
    expect(conferirChaveDigitada('google', GOOGLE_NOVA)).toEqual({ ok: true, chave: GOOGLE_NOVA });
    expect(conferirChaveDigitada('google', GOOGLE_ANTIGA)).toEqual({ ok: true, chave: GOOGLE_ANTIGA });
  });

  it('recusa vazio, espaço no meio, longa e curta demais, em qualquer provedor', () => {
    for (const p of IDS_PROVEDORES_IA) {
      expect(conferirChaveDigitada(p, '   ')).toEqual({ ok: false, erro: expect.stringContaining('Cole a chave da API') });
      expect(conferirChaveDigitada(p, `${PROVEDORES_IA[p].prefixosChave[0] ?? ''}abc def`).ok).toBe(false);
      expect(conferirChaveDigitada(p, `${PROVEDORES_IA[p].prefixosChave[0] ?? ''}${'a'.repeat(MAX_CHAVE)}`).ok).toBe(false);
      expect(conferirChaveDigitada(p, `${PROVEDORES_IA[p].prefixosChave[0] ?? ''}abc`)).toEqual({
        ok: false,
        erro: expect.stringContaining('curto demais'),
      });
    }
    expect(MIN_CHAVE).toBe(20);
  });

  it('o vazio diz de quem é a chave ("da OpenAI", "do Google")', () => {
    expect(conferirChaveDigitada('openai', '')).toEqual({ ok: false, erro: 'Cole a chave da API da OpenAI no campo.' });
    expect(conferirChaveDigitada('google', '')).toEqual({ ok: false, erro: 'Cole a chave da API do Google no campo.' });
  });

  it('a chave de outro provedor no campo errado diz de quem ela parece ser', () => {
    expect(conferirChaveDigitada('openai', ANTHROPIC)).toEqual({
      ok: false,
      erro: 'Isso parece uma chave da Anthropic, não da OpenAI. Escolha Anthropic (Claude) acima ou cole a chave da OpenAI.',
    });
    expect(conferirChaveDigitada('anthropic', OPENAI)).toEqual({
      ok: false,
      erro: expect.stringContaining('parece uma chave da OpenAI, não da Anthropic'),
    });
    expect(conferirChaveDigitada('anthropic', GOOGLE_NOVA)).toEqual({
      ok: false,
      erro: expect.stringContaining('parece uma chave do Google'),
    });
    expect(conferirChaveDigitada('google', OPENAI)).toEqual({
      ok: false,
      erro: expect.stringContaining('parece uma chave da OpenAI, não do Google'),
    });
    expect(conferirChaveDigitada('google', ANTHROPIC)).toEqual({
      ok: false,
      erro: expect.stringContaining('parece uma chave da Anthropic, não do Google'),
    });
  });

  it('sem cara de chave nenhuma: o prefixo do provedor (no Google, o prefixo é só dica e passa)', () => {
    expect(conferirChaveDigitada('anthropic', 'chave-qualquer-123456789012')).toEqual({
      ok: false,
      erro: 'Isso não parece uma chave da API da Anthropic (ela começa com "sk-ant-").',
    });
    expect(conferirChaveDigitada('openai', 'chave-qualquer-123456789012')).toEqual({
      ok: false,
      erro: 'Isso não parece uma chave da API da OpenAI (ela começa com "sk-").',
    });
    expect(conferirChaveDigitada('google', 'chave-qualquer-123456789012').ok).toBe(true);
  });
});

describe('provedorDaChave (v0.15.0)', () => {
  it('pelo começo; sem começo conhecido, null', () => {
    expect(provedorDaChave(ANTHROPIC)).toBe('anthropic');
    expect(provedorDaChave(OPENAI)).toBe('openai');
    expect(provedorDaChave('sk-abc')).toBe('openai');
    expect(provedorDaChave(GOOGLE_NOVA)).toBe('google');
    expect(provedorDaChave(GOOGLE_ANTIGA)).toBe('google');
    expect(provedorDaChave('xyz')).toBeNull();
  });
});

describe('textos da chave (v0.14.0; v0.15.0 por provedor)', () => {
  it('"Chave salva, termina em ••••abcd" e o rótulo sem os pontos', () => {
    expect(textoChaveSalva({ final: 'abcd' })).toBe('Chave salva, termina em ••••abcd');
    expect(rotuloChaveSalva({ final: 'abcd' })).toBe('Chave salva, termina em abcd');
    expect(textoChaveSalva({ final: null })).toBe('Chave salva.');
  });

  it('o texto do que vai diz o que nunca vai', () => {
    expect(TEXTO_O_QUE_VAI_IA).toMatch(/nome de usuário, pasta ou número de série/);
  });

  it('o rótulo do campo, a dica (onde criar e o começo) e o modelo de cada provedor', () => {
    expect(rotuloCampoChave('anthropic')).toBe('Chave da API da Anthropic');
    expect(rotuloCampoChave('google')).toBe('Chave da API do Google');
    expect(dicaCampoChave('anthropic')).toBe('Crie a chave no console da Anthropic e cole aqui. Ela começa com "sk-ant-".');
    expect(dicaCampoChave('openai')).toBe('Crie a chave no painel da OpenAI e cole aqui. Ela começa com "sk-".');
    expect(dicaCampoChave('google')).toBe('Crie a chave no Google AI Studio e cole aqui. Ela costuma começar com "AQ." ou "AIza".');
    expect(textoModelo('anthropic')).toBe('Claude Opus 5.5 (claude-opus-5-5)');
    for (const p of IDS_PROVEDORES_IA) expect(textoModelo(p)).toContain(PROVEDORES_IA[p].modelo);
  });
});

describe('cartões da escolha do provedor (v0.15.0)', () => {
  const sem = { chaveSalva: false, final: null };

  it('os três, na ordem, com o modelo; lendo enquanto o status não veio', () => {
    const cartoes = cartoesDosProvedores(null);
    expect(cartoes.map((c) => c.id)).toEqual(['anthropic', 'openai', 'google']);
    expect(cartoes.map((c) => c.nome)).toEqual(['Anthropic (Claude)', 'OpenAI (GPT)', 'Google (Gemini)']);
    expect(cartoes[1]?.modelo).toBe(`Modelo: ${PROVEDORES_IA.openai.nomeModelo}`);
    expect(cartoes.every((c) => c.chave === 'Lendo a chave…' && !c.salva)).toBe(true);
  });

  it('o cartão com chave salva diz o final; os outros, "Sem chave salva"', () => {
    const cartoes = cartoesDosProvedores({ anthropic: sem, openai: { chaveSalva: true, final: 'wxyz' }, google: sem });
    expect(cartoes[0]).toMatchObject({ chave: 'Sem chave salva', chaveRotulo: 'Sem chave salva', salva: false });
    expect(cartoes[1]).toMatchObject({
      chave: 'Chave salva, termina em ••••wxyz',
      chaveRotulo: 'Chave salva, termina em wxyz',
      salva: true,
    });
    expect(cartoes[2]?.salva).toBe(false);
  });

  it('o aviso da troca diz se a chave do escolhido já está salva', () => {
    expect(avisoDaTrocaProvedor('openai', { chaveSalva: true, final: 'wxyz' })).toBe(
      'Dicas com a OpenAI (GPT): a chave já está salva neste PC.',
    );
    expect(avisoDaTrocaProvedor('google', sem)).toBe('Dicas com o Google (Gemini): salve a chave do Google abaixo pra pedir.');
    expect(avisoDaTrocaProvedor('anthropic', null)).toBe(
      'Dicas com a Anthropic (Claude): salve a chave da Anthropic abaixo pra pedir.',
    );
  });
});
