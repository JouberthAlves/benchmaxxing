import { describe, expect, it } from 'vitest';
import { perfilExemplo, rodadasExemplo } from '../../data/exemplo';
import { ehPerfil, migrarPerfil, perfilDaBoasVindas, perfilNosLimites } from '../perfil';
import { conferirRodada, ehRodada, limparRodada, rodadaNosLimites } from '../rodada';
import type { DicasIa, Perfil, Rodada } from '../tipos';
import {
  chaveComPrefixoDoProvedor,
  ehProvedorIa,
  IDS_PROVEDORES_IA,
  PROVEDOR_PADRAO,
  PROVEDORES_IA,
  provedorDasDicas,
  provedorDoPerfil,
} from './provedor';
import { ehDicasIa, LIMITES_IA, limparDicasIa, validarRespostaIa } from './resposta';
import { ESQUEMA_DICAS, esquemaDoProvedor, MODELO_DICAS, NOME_ESQUEMA_DICAS } from './sistema';

/** v0.15.0: os provedores das dicas com IA (Anthropic, OpenAI, Google) e os campos novos. */

const comId = (r: Rodada, i: number): Rodada => ({ ...r, id: `0f8e2c1a-1111-4222-8333-94445555000${i}` });
const rodada = comId(rodadasExemplo[2] as Rodada, 2);
const perfil: Perfil = { ...perfilExemplo, iniciais: 'JBA', boasVindasConcluida: true, versao: 1 };

const dicas: DicasIa = {
  modelo: MODELO_DICAS,
  data: '2026-12-13T02:00:00.000Z',
  resposta: {
    itens: [{ titulo: 'Hotspot', viu: 'Viu.', porque: 'Porque.', fazer: 'Faça.', confianca: 'media' }],
    gargalo: null,
    upgrade: null,
  },
};

describe('PROVEDORES_IA', () => {
  it('os três, na ordem da tela, com a Anthropic de padrão e o modelo da 0.14.0', () => {
    expect(IDS_PROVEDORES_IA).toEqual(['anthropic', 'openai', 'google']);
    expect(PROVEDOR_PADRAO).toBe('anthropic');
    expect(IDS_PROVEDORES_IA[0]).toBe(PROVEDOR_PADRAO);
    expect(Object.keys(PROVEDORES_IA).sort()).toEqual([...IDS_PROVEDORES_IA].sort());
    expect(MODELO_DICAS).toBe('claude-opus-5-5');
    expect(PROVEDORES_IA.anthropic.modelo).toBe(MODELO_DICAS);
    expect(PROVEDORES_IA.openai.modelo).toBe('gpt-6.3-astra');
    expect(PROVEDORES_IA.google.modelo).toBe('gemini-4-carbon');
  });

  it('cada um: id igual à chave, textos preenchidos, modelo que cabe nas dicas, link https da chave', () => {
    for (const id of IDS_PROVEDORES_IA) {
      const p = PROVEDORES_IA[id];
      expect(p.id).toBe(id);
      for (const t of [p.nome, p.empresa, p.nomeModelo, p.ondeCriar, p.exemploChave, p.custo]) expect(t.trim()).not.toBe('');
      expect(p.modelo.length).toBeLessThanOrEqual(LIMITES_IA.modelo);
      expect(p.modelo).toMatch(/^[a-z0-9.-]+$/);
      expect(new URL(p.urlChave).protocol).toBe('https:');
      if (p.prefixoObrigatorio) expect(p.prefixosChave.length).toBeGreaterThan(0);
    }
  });

  it('ehProvedorIa: só os três, como texto exato', () => {
    for (const id of IDS_PROVEDORES_IA) expect(ehProvedorIa(id)).toBe(true);
    for (const v of ['Anthropic', 'mistral', '', null, undefined, 1, {}, ['openai']]) expect(ehProvedorIa(v)).toBe(false);
  });
});

describe('prefixo da chave por provedor', () => {
  it('Anthropic: começa com sk-ant-', () => {
    expect(chaveComPrefixoDoProvedor('anthropic', 'sk-ant-api03-abcd')).toBe(true);
    expect(chaveComPrefixoDoProvedor('anthropic', 'sk-proj-abcd')).toBe(false);
  });

  it('OpenAI: começa com sk-, mas não a da Anthropic', () => {
    expect(chaveComPrefixoDoProvedor('openai', 'sk-proj-abcd')).toBe(true);
    expect(chaveComPrefixoDoProvedor('openai', 'sk-abcd')).toBe(true);
    expect(chaveComPrefixoDoProvedor('openai', 'sk-ant-api03-abcd')).toBe(false);
    expect(chaveComPrefixoDoProvedor('openai', 'AIzaSyabcd')).toBe(false);
  });

  it('Google: o prefixo é só dica (AQ., AIza ou outro passam), mas chave sk- é de outro', () => {
    expect(chaveComPrefixoDoProvedor('google', 'AQ.Ab8abcd')).toBe(true);
    expect(chaveComPrefixoDoProvedor('google', 'AIzaSyabcd')).toBe(true);
    expect(chaveComPrefixoDoProvedor('google', 'outra-forma-qualquer')).toBe(true);
    expect(chaveComPrefixoDoProvedor('google', 'sk-proj-abcd')).toBe(false);
  });
});

describe('esquemaDoProvedor', () => {
  it('Anthropic: o ESQUEMA_DICAS igual, sem maxItems', () => {
    const e = esquemaDoProvedor('anthropic');
    expect(e).toEqual(JSON.parse(JSON.stringify(ESQUEMA_DICAS)));
    expect(JSON.stringify(e)).not.toContain('maxItems');
  });

  it('OpenAI e Gemini: o mesmo com maxItems nos itens; nunca maxLength', () => {
    for (const p of ['openai', 'google'] as const) {
      const e = esquemaDoProvedor(p) as { properties: { itens: Record<string, unknown> } };
      expect(e.properties.itens.maxItems).toBe(LIMITES_IA.itens);
      const semMax = JSON.parse(JSON.stringify(e)) as { properties: { itens: Record<string, unknown> } };
      delete semMax.properties.itens.maxItems;
      expect(semMax).toEqual(JSON.parse(JSON.stringify(ESQUEMA_DICAS)));
      expect(JSON.stringify(e)).not.toContain('maxLength');
    }
  });

  it('regras do modo estrito da OpenAI: raiz objeto, todo campo em required e additionalProperties false', () => {
    const objetos: Record<string, unknown>[] = [];
    const visitar = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(visitar);
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        if (o.type === 'object') objetos.push(o);
        Object.values(o).forEach(visitar);
      }
    };
    const e = esquemaDoProvedor('openai');
    expect(e.type).toBe('object');
    expect(e).not.toHaveProperty('anyOf');
    visitar(e);
    expect(objetos.length).toBeGreaterThanOrEqual(4);
    for (const o of objetos) {
      expect(o.additionalProperties).toBe(false);
      expect([...(o.required as string[])].sort()).toEqual(Object.keys(o.properties as object).sort());
    }
    for (const chave of ['allOf', 'not', 'if', 'then', 'else', 'dependentRequired', 'dependentSchemas']) {
      expect(JSON.stringify(e)).not.toContain(`"${chave}":`);
    }
    expect(NOME_ESQUEMA_DICAS).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
  });

  it('cada chamada é uma cópia nova (mexer numa não muda o ESQUEMA_DICAS nem a próxima)', () => {
    const a = esquemaDoProvedor('google') as { properties: { itens: Record<string, unknown> } };
    a.properties.itens.maxItems = 99;
    expect((esquemaDoProvedor('google') as typeof a).properties.itens.maxItems).toBe(LIMITES_IA.itens);
    expect(ESQUEMA_DICAS.properties.itens).not.toHaveProperty('maxItems');
  });

  it('a resposta conferida é a mesma qualquer que seja o provedor (o validarRespostaIa decide)', () => {
    const quatro = { ...dicas.resposta, itens: Array.from({ length: 4 }, () => dicas.resposta.itens[0]) };
    expect(validarRespostaIa(JSON.stringify(dicas.resposta), []).ok).toBe(true);
    expect(validarRespostaIa(JSON.stringify(quatro), []).ok).toBe(false);
  });
});

describe('DicasIa: o provedor (v0.15.0)', () => {
  it('dicas da 0.14.0, sem o campo, continuam válidas e são da Anthropic', () => {
    expect(ehDicasIa(dicas)).toBe(true);
    expect(provedorDasDicas(dicas)).toBe('anthropic');
    expect(limparDicasIa(dicas)).not.toHaveProperty('provedor');
  });

  it('com o provedor: confere, limpa e guarda na rodada', () => {
    const doGemini: DicasIa = { ...dicas, modelo: PROVEDORES_IA.google.modelo, provedor: 'google' };
    expect(ehDicasIa(doGemini)).toBe(true);
    expect(provedorDasDicas(doGemini)).toBe('google');
    expect(limparDicasIa({ ...doGemini, extra: 1 } as DicasIa)).toEqual(doGemini);
    const r = { ...rodada, dicasIa: doGemini };
    expect(ehRodada(r)).toBe(true);
    expect(rodadaNosLimites(r)).toBe(true);
    expect(limparRodada(r).dicasIa).toEqual(doGemini);
    expect(conferirRodada(r)?.dicasIa).toEqual(doGemini);
  });

  it('provedor desconhecido (de um app mais novo): as dicas saem, a rodada fica', () => {
    const estranha = { ...dicas, provedor: 'mistral' };
    expect(ehDicasIa(estranha)).toBe(false);
    expect(ehDicasIa({ ...dicas, provedor: null })).toBe(false);
    const lida = conferirRodada({ ...rodada, dicasIa: estranha });
    expect(lida).not.toBeNull();
    expect(lida).not.toHaveProperty('dicasIa');
  });
});

describe('Perfil: provedorIa (v0.15.0)', () => {
  it('perfil sem o campo continua válido e usa a Anthropic', () => {
    expect(ehPerfil(perfil)).toBe(true);
    expect(provedorDoPerfil(perfil)).toBe('anthropic');
    expect(provedorDoPerfil(null)).toBe('anthropic');
    expect(provedorDoPerfil(undefined)).toBe('anthropic');
  });

  it('com o campo: confere e migra igual', () => {
    for (const id of IDS_PROVEDORES_IA) {
      const com = { ...perfil, provedorIa: id };
      expect(ehPerfil(com)).toBe(true);
      expect(perfilNosLimites(com)).toBe(true);
      expect(migrarPerfil(com)?.provedorIa).toBe(id);
      expect(provedorDoPerfil(com)).toBe(id);
    }
  });

  it('provedor desconhecido sai sozinho no migrarPerfil (volta à Anthropic, o resto do perfil fica)', () => {
    expect(ehPerfil({ ...perfil, provedorIa: 'mistral' })).toBe(false);
    const lido = migrarPerfil({ ...perfil, provedorIa: 'mistral' });
    expect(lido).not.toBeNull();
    expect(lido).not.toHaveProperty('provedorIa');
    expect(lido?.iniciais).toBe('JBA');
    expect(provedorDoPerfil(lido)).toBe('anthropic');
  });

  it('a boas-vindas mantém o provedor escolhido', () => {
    expect(perfilDaBoasVindas({ ...perfil, provedorIa: 'openai' }, { ...perfil }).provedorIa).toBe('openai');
    expect(perfilDaBoasVindas(perfil, { ...perfil })).not.toHaveProperty('provedorIa');
  });
});
