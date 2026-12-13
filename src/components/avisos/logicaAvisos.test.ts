import { describe, expect, it } from 'vitest';
import { perfilExemplo, rodadasExemplo, specsExemplo } from '../../data/exemplo';
import { dispensar, MAX_AVISOS_VISIVEIS, type Aviso } from '../../domain/avisos';
import { BASE } from '../../domain/base';
import { PROVEDORES_IA } from '../../domain/ia/provedor';
import { ehDicasIa } from '../../domain/ia/resposta';
import type { Rodada } from '../../domain/tipos';
import {
  acaoDoAviso,
  avisosPorRodada,
  daEmpresa,
  dicasDoFim,
  linhaSemAvisos,
  listaDoPainel,
  mensagemDeErro,
  modoIa,
  nomeDoModelo,
  nomeDoUpgrade,
  oProvedor,
  respostaVazia,
  rodadaComDicas,
  rotuloDispensados,
  rotuloVerMais,
  seloDaRodada,
  seloDeAvisos,
  textoComChaveDicas,
  textoDasDicas,
  textoOutroProvedor,
  textoSemChaveDicas,
} from './logicaAvisos';

function aviso(p: Partial<Aviso> & Pick<Aviso, 'id' | 'classe'>): Aviso {
  return {
    gravidade: 'media',
    peca: null,
    valor: null,
    titulo: p.id,
    viu: 'viu',
    porque: 'porque',
    fazer: 'fazer',
    ...p,
  };
}

const rodada: Rodada = { ...rodadasExemplo[0], id: 'r-teste', data: '2026-11-16T21:00:00-03:00' };

describe('acaoDoAviso (v0.14.0)', () => {
  it('A: "Usar mesmo assim" até aceitar; aceito: só a marca', () => {
    const a = aviso({ id: 'condicoes-diferentes', classe: 'A' });
    expect(acaoDoAviso(a, undefined)).toBe('usar-mesmo-assim');
    expect(acaoDoAviso(a, ['sem-hwinfo'])).toBe('usar-mesmo-assim');
    expect(acaoDoAviso(a, ['condicoes-diferentes'])).toBe('aceito');
  });

  it('B dispensa e C só recolhe (a ressalva não muda nada nelas)', () => {
    expect(acaoDoAviso(aviso({ id: 'gpu-hotspot-diferenca', classe: 'B' }), ['gpu-hotspot-diferenca'])).toBe('dispensar');
    expect(acaoDoAviso(aviso({ id: 'cpu-no-limite', classe: 'C' }), undefined)).toBe('entendi');
  });
});

describe('listaDoPainel (v0.14.0)', () => {
  const muitos = [
    aviso({ id: 'gpu-hotspot-critico', classe: 'C', gravidade: 'grave' }),
    aviso({ id: 'cpu-no-limite', classe: 'C', gravidade: 'grave' }),
    aviso({ id: 'gpu-hotspot-diferenca', classe: 'B', gravidade: 'grave', peca: 'gpu', valor: 38 }),
    aviso({ id: 'cpu-perto-limite', classe: 'B', peca: 'cpu', valor: 88 }),
    aviso({ id: 'condicoes-diferentes', classe: 'A' }),
    aviso({ id: 'ram-um-pente', classe: 'B', peca: 'ram' }),
    aviso({ id: 'sem-hwinfo', classe: 'A' }),
  ];

  it('no máximo 5 sem o "ver mais", na ordem que veio; com ele, todos', () => {
    const l = listaDoPainel(muitos, undefined, rodada, [], false);
    expect(l.mostrados).toHaveLength(MAX_AVISOS_VISIVEIS);
    expect(l.mostrados.map((a) => a.id)).toEqual(muitos.slice(0, 5).map((a) => a.id));
    expect(l.escondidos).toBe(2);
    const todos = listaDoPainel(muitos, undefined, rodada, [], true);
    expect(todos.mostrados).toHaveLength(7);
    expect(todos.escondidos).toBe(0);
  });

  it('o dispensado sai da lista e vai pro "dispensados", e volta quando piora', () => {
    const b = muitos[2];
    const dispensas = dispensar(undefined, b, new Date('2026-11-10T12:00:00Z'));
    const l = listaDoPainel(muitos, dispensas, rodada, [], false);
    expect(l.dispensados.map((a) => a.id)).toEqual(['gpu-hotspot-diferenca']);
    expect(l.mostrados.map((a) => a.id)).not.toContain('gpu-hotspot-diferenca');
    expect(l.escondidos).toBe(1);
    const pior = [{ ...b, valor: 43 }];
    expect(listaDoPainel(pior, dispensas, rodada, [], false).dispensados).toHaveLength(0);
  });

  it('a classe C não se dispensa nem pela lista do perfil', () => {
    const c = muitos[0];
    const forcada = [{ id: c.id, valor: null, data: '2026-11-01T00:00:00Z', peca: 'gpu' as const }];
    expect(listaDoPainel([c], forcada, rodada, [], false).mostrados).toEqual([c]);
  });

  it('sem aviso: tudo vazio', () => {
    expect(listaDoPainel([], undefined, rodada, [], false)).toEqual({ mostrados: [], escondidos: 0, dispensados: [] });
  });
});

describe('textos do painel (v0.14.0)', () => {
  it('linha positiva, com e sem dispensados', () => {
    expect(linhaSemAvisos(0)).toMatch(/^Nenhum aviso nesta rodada/);
    expect(linhaSemAvisos(2)).toMatch(/já dispensou/);
  });

  it('ver mais e dispensados no singular e no plural', () => {
    expect(rotuloVerMais(1)).toBe('Ver mais 1 aviso');
    expect(rotuloVerMais(3)).toBe('Ver mais 3 avisos');
    expect(rotuloDispensados(2)).toBe('Dispensados (2)');
  });
});

describe('seloDeAvisos (v0.14.0)', () => {
  it('sem aviso, sem selo', () => {
    expect(seloDeAvisos([])).toBeNull();
  });

  it('conta e marca grave (grave ou classe C)', () => {
    expect(seloDeAvisos([{ classe: 'B', gravidade: 'media' }])).toEqual({
      texto: '1 aviso',
      grave: false,
      titulo: '1 aviso nesta rodada',
    });
    expect(seloDeAvisos([{ classe: 'C', gravidade: 'media' }, { classe: 'B', gravidade: 'grave' }, { classe: 'A', gravidade: 'media' }])).toEqual({
      texto: '3 avisos',
      grave: true,
      titulo: '3 avisos nesta rodada, 2 graves',
    });
  });

  it('seloDaRodada não conta os dispensados', () => {
    const b = aviso({ id: 'ram-um-pente', classe: 'B', peca: 'ram' });
    const dispensas = dispensar(undefined, b, new Date('2026-11-10T12:00:00Z'));
    expect(seloDaRodada([b], dispensas, rodada, [])).toBeNull();
    expect(seloDaRodada([b], undefined, rodada, [])?.texto).toBe('1 aviso');
  });
});

describe('avisosPorRodada com os dados de exemplo (v0.14.0)', () => {
  it('cada rodada do exemplo tem a lista dela; a r1 avisa o processador perto do limite', () => {
    const mapa = avisosPorRodada(rodadasExemplo, specsExemplo, BASE);
    expect([...mapa.keys()]).toEqual(rodadasExemplo.map((r) => r.id));
    expect(mapa.get('r1')?.map((a) => a.id)).toContain('cpu-no-limite');
    // O perfil de exemplo não dispensa nada: o selo da r1 aparece.
    const r1 = rodadasExemplo.find((r) => r.id === 'r1') as Rodada;
    expect(seloDaRodada(mapa.get('r1') ?? [], perfilExemplo.avisosDispensados, r1, rodadasExemplo)).not.toBeNull();
  });
});

describe('dicas com IA (v0.14.0)', () => {
  it('modoIa: navegador oculto, exemplo, carregando, sem e com chave', () => {
    expect(modoIa({ temIa: false, exemplo: false, status: { chaveSalva: true, final: 'abcd' } })).toBe('oculto');
    expect(modoIa({ temIa: false, exemplo: true, status: null })).toBe('oculto');
    expect(modoIa({ temIa: true, exemplo: true, status: { chaveSalva: true, final: 'abcd' } })).toBe('exemplo');
    expect(modoIa({ temIa: true, exemplo: false, status: null })).toBe('carregando');
    expect(modoIa({ temIa: true, exemplo: false, status: { chaveSalva: false, final: null } })).toBe('sem-chave');
    expect(modoIa({ temIa: true, exemplo: false, status: { chaveSalva: true, final: 'abcd' } })).toBe('com-chave');
  });

  const resposta = {
    itens: [{ titulo: 'Limpe a placa', viu: 'v', porque: 'p', fazer: 'f', confianca: 'media' as const }],
    gargalo: { peca: 'gpu' as const, explicacao: 'e' },
    upgrade: null,
  };

  it('dicasDoFim: o modelo, o provedor, a data local com fuso (passa no ehDicasIa) e a resposta', () => {
    const d = dicasDoFim(
      { ok: true, resposta, modelo: 'claude-opus-5-5', provedor: 'anthropic' },
      new Date(2026, 11, 13, 21, 40, 5),
    );
    expect(d.modelo).toBe('claude-opus-5-5');
    expect(d.provedor).toBe('anthropic');
    expect(d.data).toMatch(/^2026-12-13T21:40:05[+-]\d{2}:\d{2}$/);
    expect(d.resposta).toBe(resposta);
    expect(ehDicasIa(d)).toBe(true);
    expect(textoDasDicas(d)).toBe('Resposta de Claude Opus 5.5 (Anthropic), 13/12/2026 às 21:40.');
  });

  it('textoDasDicas (v0.15.0): o provedor e o modelo; as da 0.14.0, sem provedor, foram da Anthropic', () => {
    const data = '2026-12-13T21:40:05-03:00';
    expect(textoDasDicas({ modelo: 'claude-opus-5-5', data })).toBe(
      'Resposta de Claude Opus 5.5 (Anthropic), 13/12/2026 às 21:40.',
    );
    expect(textoDasDicas({ modelo: PROVEDORES_IA.openai.modelo, data, provedor: 'openai' })).toBe(
      `Resposta de ${PROVEDORES_IA.openai.nomeModelo} (OpenAI), 13/12/2026 às 21:40.`,
    );
    expect(textoDasDicas({ modelo: PROVEDORES_IA.google.modelo, data, provedor: 'google' })).toBe(
      `Resposta de ${PROVEDORES_IA.google.nomeModelo} (Google), 13/12/2026 às 21:40.`,
    );
    // Outro modelo (o fallback do servidor): o id como veio.
    expect(textoDasDicas({ modelo: 'claude-outro-1', data, provedor: 'anthropic' })).toBe(
      'Resposta de claude-outro-1 (Anthropic), 13/12/2026 às 21:40.',
    );
  });

  it('nomeDoModelo, oProvedor e daEmpresa (v0.15.0)', () => {
    expect(nomeDoModelo('openai', PROVEDORES_IA.openai.modelo)).toBe(PROVEDORES_IA.openai.nomeModelo);
    expect(nomeDoModelo('openai', 'gpt-x')).toBe('gpt-x');
    expect(oProvedor('anthropic')).toBe('a Anthropic (Claude)');
    expect(oProvedor('openai')).toBe('a OpenAI (GPT)');
    expect(oProvedor('google')).toBe('o Google (Gemini)');
    expect(daEmpresa('anthropic')).toBe('da Anthropic');
    expect(daEmpresa('openai')).toBe('da OpenAI');
    expect(daEmpresa('google')).toBe('do Google');
  });

  it('as linhas do painel (v0.15.0): sem chave, antes do pedido e dicas de outro provedor', () => {
    expect(textoSemChaveDicas('google')).toBe(
      'Pra pedir dicas sobre esta rodada com o Google (Gemini), a IA escolhida, salve a chave do Google em',
    );
    expect(textoComChaveDicas('openai')).toContain(`Usa a OpenAI (GPT), modelo ${PROVEDORES_IA.openai.nomeModelo}`);
    expect(textoComChaveDicas('openai')).toContain('cobra na sua conta da OpenAI');
    expect(textoOutroProvedor({}, 'anthropic')).toBeNull();
    expect(textoOutroProvedor({ provedor: 'openai' }, 'openai')).toBeNull();
    expect(textoOutroProvedor({}, 'google')).toBe(
      'Estas dicas vieram da Anthropic. "Pedir de novo" usa o Google (Gemini), a IA escolhida agora nas Configurações.',
    );
  });

  it('rodadaComDicas troca as dicas e mantém o resto (ressalvas inclusive)', () => {
    const r = { ...rodada, ressalvas: ['sem-hwinfo'] };
    const d = { modelo: 'm', data: '2026-12-13', resposta };
    const nova = rodadaComDicas(r, d);
    expect(nova.dicasIa).toBe(d);
    expect(nova.ressalvas).toEqual(['sem-hwinfo']);
    expect(nova.id).toBe(r.id);
    expect(r.dicasIa).toBeUndefined();
  });

  it('nomeDoUpgrade: o candidato, a base, a RAM e o id cru', () => {
    expect(nomeDoUpgrade('x', [{ id: 'x', nome: 'Ryzen 7 5800X3D' }])).toBe('Ryzen 7 5800X3D');
    const cpu = BASE.cpus[0];
    expect(nomeDoUpgrade(cpu.id, [], BASE)).toBe(cpu.nome);
    expect(nomeDoUpgrade('ram-dois-pentes', [])).toBe('Dois pentes de RAM');
    expect(nomeDoUpgrade('nao-existe', [], BASE)).toBe('nao-existe');
  });

  it('respostaVazia', () => {
    expect(respostaVazia(resposta)).toBe(false);
    expect(respostaVazia({ itens: [], gargalo: null, upgrade: null })).toBe(true);
    expect(respostaVazia({ itens: [], gargalo: null, upgrade: { id: 'a', motivo: 'm' } })).toBe(false);
  });
});

describe('mensagemDeErro (v0.14.0)', () => {
  it('tira o prefixo do IPC do Electron', () => {
    const e = new Error("Error invoking remote method 'benchmaxxing:ia:salvar': Error: O Windows não tem como cifrar a chave.");
    expect(mensagemDeErro(e, 'padrão')).toBe('O Windows não tem como cifrar a chave.');
  });

  it('erro sem mensagem ou que não é Error: a frase padrão', () => {
    expect(mensagemDeErro(new Error(''), 'padrão')).toBe('padrão');
    expect(mensagemDeErro('x', 'padrão')).toBe('padrão');
    expect(mensagemDeErro(new Error('Sem internet.'), 'padrão')).toBe('Sem internet.');
  });
});
