import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  deveAnimarTransicao,
  ehCliqueRepetido,
  origemDaTransicao,
  raioDaTransicao,
  trocarComTransicao,
  VARIAVEIS_TRANSICAO,
  type AlvoClique,
  type AmbienteTroca,
  type CliqueJanela,
  type DocumentoTransicao,
} from './transicaoTema';

/*
 * Transição entre temas (v0.11.0): as contas (origem e raio do círculo), a decisão de animar, a ordem
 * da troca e o clique no meio da transição, com um documento e uma janela de mentira (sem DOM). O
 * desenho está em styles/transicao.css.
 */

interface Adiada {
  promessa: Promise<void>;
  resolver: () => void;
  rejeitar: (motivo: unknown) => void;
}

function adiada(): Adiada {
  let resolver: () => void = () => undefined;
  let rejeitar: (motivo: unknown) => void = () => undefined;
  const promessa = new Promise<void>((ok, erro) => {
    resolver = ok;
    rejeitar = erro;
  });
  return { promessa, resolver, rejeitar };
}

/** Uma chamada de `startViewTransition`: o que `<html>` tinha na hora e as promessas, na mão do teste. */
interface Foto {
  atualizar: () => void;
  tipo: string | undefined;
  variaveis: Record<string, string>;
  ready: Adiada;
  finished: Adiada;
  /** Quantas vezes o `skipTransition` foi chamado. */
  pulos: number;
}

/**
 * O documento de mentira. `ponto.embaixo` é o que o `elementFromPoint` devolve (o teste escolhe) e
 * `ordem` anota, na sequência, cada `skipTransition` e cada `elementFromPoint`. O `skipTransition`
 * faz o que o navegador faz: o `ready` rejeita e o `finished` resolve.
 */
function documentoDeMentira({ comApi = true } = {}) {
  const variaveis = new Map<string, string>();
  const fotos: Foto[] = [];
  const ordem: string[] = [];
  const ponto: { embaixo: AlvoClique | null } = { embaixo: null };
  const raiz = {
    dataset: {} as Record<string, string | undefined>,
    style: {
      setProperty: (nome: string, valor: string) => void variaveis.set(nome, valor),
      removeProperty: (nome: string) => variaveis.delete(nome),
    },
    parentElement: null,
    click: () => void ordem.push('click no <html>'),
  };
  const documento: DocumentoTransicao = {
    documentElement: raiz,
    elementFromPoint: (x, y) => {
      ordem.push(`elementFromPoint(${x}, ${y})`);
      return ponto.embaixo;
    },
  };
  if (comApi) {
    documento.startViewTransition = (atualizar) => {
      const foto: Foto = {
        atualizar,
        tipo: raiz.dataset.transicao,
        variaveis: Object.fromEntries(variaveis),
        ready: adiada(),
        finished: adiada(),
        pulos: 0,
      };
      fotos.push(foto);
      return {
        ready: foto.ready.promessa,
        finished: foto.finished.promessa,
        skipTransition: () => {
          foto.pulos++;
          ordem.push('skipTransition');
          pular(foto);
        },
      };
    };
  }
  return { documento, variaveis, fotos, raiz, ordem, ponto };
}

/** A janela de mentira: guarda quem ouve o `click` e entrega um clique a todos, como o navegador. */
function janelaDeMentira() {
  const ouvintes = new Set<(clique: CliqueJanela) => void>();
  const contagem = { registros: 0 };
  const ouvirClique: AmbienteTroca['ouvirClique'] = (fn) => {
    contagem.registros++;
    ouvintes.add(fn);
    return () => void ouvintes.delete(fn);
  };
  const clicar = (clique: CliqueJanela) => {
    for (const fn of [...ouvintes]) fn(clique);
  };
  return { ouvintes, contagem, ouvirClique, clicar };
}

function ambiente(documento: DocumentoTransicao, mais: Partial<AmbienteTroca> = {}): AmbienteTroca {
  return {
    documento,
    largura: 1000,
    altura: 600,
    movimentoReduzido: false,
    sincrono: (fn) => fn(),
    ouvirClique: () => () => undefined,
    ...mais,
  };
}

/** Deixa as promessas resolvidas assentarem (e o Node avisar de rejeição sem dono, se houver). */
function assentar(): Promise<void> {
  return new Promise((ok) => setTimeout(ok, 0));
}

/** Como o navegador pula uma transição: o `ready` rejeita com AbortError e o `finished` resolve. */
function pular(foto: Foto): void {
  foto.ready.rejeitar(new DOMException('Transition was skipped', 'AbortError'));
  foto.finished.resolver();
}

describe('origem do círculo', () => {
  const cartao = { left: 100, top: 200, width: 150, height: 120 };

  it('com ponteiro no cartão escolhido: onde clicou (a borda conta)', () => {
    expect(origemDaTransicao({ x: 130, y: 250 }, cartao, 1000, 600)).toEqual({ x: 130, y: 250 });
    expect(origemDaTransicao({ x: 100, y: 200 }, cartao, 1000, 600)).toEqual({ x: 100, y: 200 });
    expect(origemDaTransicao({ x: 250, y: 320 }, cartao, 1000, 600)).toEqual({ x: 250, y: 320 });
  });

  it('sem ponteiro (teclado): o centro do cartão escolhido', () => {
    expect(origemDaTransicao(null, cartao, 1000, 600)).toEqual({ x: 175, y: 260 });
  });

  it('ponteiro fora do cartão escolhido (sobra de outro clique): o centro do cartão', () => {
    expect(origemDaTransicao({ x: 600, y: 250 }, cartao, 1000, 600)).toEqual({ x: 175, y: 260 });
    expect(origemDaTransicao({ x: 130, y: 321 }, cartao, 1000, 600)).toEqual({ x: 175, y: 260 });
  });

  it('sem cartão: o ponteiro; sem os dois, o centro da janela', () => {
    expect(origemDaTransicao({ x: 30, y: 40 }, null, 1000, 600)).toEqual({ x: 30, y: 40 });
    expect(origemDaTransicao(null, null, 1000, 600)).toEqual({ x: 500, y: 300 });
  });
});

describe('raio do círculo', () => {
  it('num canto: a diagonal da janela', () => {
    expect(raioDaTransicao({ x: 0, y: 0 }, 300, 400)).toBe(500);
    expect(raioDaTransicao({ x: 300, y: 400 }, 300, 400)).toBe(500);
  });

  it('no centro: meia diagonal', () => {
    expect(raioDaTransicao({ x: 300, y: 400 }, 600, 800)).toBe(500);
  });

  it('alcança o canto mais distante, de qualquer origem (inclusive de fora da janela)', () => {
    const largura = 1280;
    const altura = 720;
    const cantos = [
      [0, 0],
      [largura, 0],
      [0, altura],
      [largura, altura],
    ] as const;
    for (const origem of [
      { x: 0, y: 0 },
      { x: 175.5, y: 260.25 },
      { x: 1279, y: 1 },
      { x: 640, y: 719 },
      { x: 300, y: -80 },
      { x: 1400, y: 900 },
    ]) {
      const raio = raioDaTransicao(origem, largura, altura);
      const maisLonge = Math.max(...cantos.map(([cx, cy]) => Math.hypot(cx - origem.x, cy - origem.y)));
      expect(raio, JSON.stringify(origem)).toBeGreaterThanOrEqual(maisLonge);
      expect(raio - maisLonge, JSON.stringify(origem)).toBeLessThan(1);
    }
  });
});

describe('animar ou trocar na hora', () => {
  const base = { temApi: true, movimentoReduzido: false, atual: 'padrao', novo: 'manga' } as const;

  it('com a API, sem movimento reduzido e mudando de tema: anima', () => {
    expect(deveAnimarTransicao(base)).toBe(true);
  });

  it('sem a API (navegador antigo): na hora', () => {
    expect(deveAnimarTransicao({ ...base, temApi: false })).toBe(false);
  });

  it('com prefers-reduced-motion: na hora', () => {
    expect(deveAnimarTransicao({ ...base, movimentoReduzido: true })).toBe(false);
  });

  it('o mesmo tema: na hora', () => {
    expect(deveAnimarTransicao({ ...base, novo: 'padrao' })).toBe(false);
  });
});

describe('a troca com transição', () => {
  it('põe o tipo e o círculo em <html> antes de começar; aplica dentro da foto, pelo flushSync', () => {
    const { documento, fotos } = documentoDeMentira();
    const ordem: string[] = [];
    const sincrono = (fn: () => void) => {
      ordem.push('flushSync: entra');
      fn();
      ordem.push('flushSync: sai');
    };
    trocarComTransicao(
      { atual: 'padrao', novo: 'claro', origem: { x: 0, y: 0 }, aplicar: () => ordem.push('aplicar') },
      ambiente(documento, { largura: 300, altura: 400, sincrono }),
    );

    expect(fotos).toHaveLength(1);
    expect(fotos[0]?.tipo).toBe('circulo');
    expect(fotos[0]?.variaveis).toEqual({
      '--transicao-x': '0px',
      '--transicao-y': '0px',
      '--transicao-raio': '500px',
    });
    // O navegador chama o `atualizar` depois (com a foto do tema antigo tirada): até lá, nada trocou.
    expect(ordem).toEqual([]);
    fotos[0]?.atualizar();
    expect(ordem).toEqual(['flushSync: entra', 'aplicar', 'flushSync: sai']);
  });

  it('o tipo é o do tema de destino, não o do tema de onde sai', () => {
    for (const [atual, novo, tipo] of [
      ['manga', 'cerejeira', 'petalas'],
      ['cerejeira', 'manga', 'reticula'],
      ['padrao', 'garagem', 'faixa'],
      ['garagem', 'natureza', 'broto'],
      ['natureza', 'occt', 'circulo'],
    ] as const) {
      const { documento, raiz } = documentoDeMentira();
      trocarComTransicao({ atual, novo, origem: { x: 10, y: 10 }, aplicar: () => undefined }, ambiente(documento));
      expect(raiz.dataset.transicao, `${atual} -> ${novo}`).toBe(tipo);
    }
  });

  it('o data-transicao e as variáveis saem quando a transição acaba (finished)', async () => {
    const { documento, variaveis, fotos, raiz } = documentoDeMentira();
    trocarComTransicao(
      { atual: 'padrao', novo: 'natureza', origem: { x: 200, y: 100 }, aplicar: () => undefined },
      ambiente(documento),
    );
    expect(raiz.dataset.transicao).toBe('broto');
    expect([...variaveis.keys()].sort()).toEqual([...VARIAVEIS_TRANSICAO].sort());

    fotos[0]?.ready.resolver();
    await assentar();
    expect(raiz.dataset.transicao).toBe('broto');

    fotos[0]?.finished.resolver();
    await assentar();
    expect('transicao' in raiz.dataset).toBe(false);
    expect(variaveis.size).toBe(0);
  });

  it('transição pulada (ready rejeitado com AbortError): limpa e não deixa rejeição sem dono', async () => {
    const semDono: unknown[] = [];
    const ouvir = (motivo: unknown) => void semDono.push(motivo);
    process.on('unhandledRejection', ouvir);
    try {
      const { documento, variaveis, fotos, raiz } = documentoDeMentira();
      let aplicacoes = 0;
      trocarComTransicao(
        { atual: 'padrao', novo: 'garagem', origem: { x: 1, y: 1 }, aplicar: () => void aplicacoes++ },
        ambiente(documento),
      );
      fotos[0]?.atualizar();
      if (fotos[0]) pular(fotos[0]);
      await assentar();
      expect(aplicacoes).toBe(1);
      expect('transicao' in raiz.dataset).toBe(false);
      expect(variaveis.size).toBe(0);
      expect(semDono).toEqual([]);
    } finally {
      process.off('unhandledRejection', ouvir);
    }
  });

  it('finished rejeitado também limpa, sem rejeição sem dono', async () => {
    const semDono: unknown[] = [];
    const ouvir = (motivo: unknown) => void semDono.push(motivo);
    process.on('unhandledRejection', ouvir);
    try {
      const { documento, variaveis, fotos, raiz } = documentoDeMentira();
      trocarComTransicao(
        { atual: 'padrao', novo: 'manga', origem: { x: 1, y: 1 }, aplicar: () => undefined },
        ambiente(documento),
      );
      fotos[0]?.ready.rejeitar(new Error('falhou'));
      fotos[0]?.finished.rejeitar(new Error('falhou'));
      await assentar();
      expect('transicao' in raiz.dataset).toBe(false);
      expect(variaveis.size).toBe(0);
      expect(semDono).toEqual([]);
    } finally {
      process.off('unhandledRejection', ouvir);
    }
  });

  it('troca no meio de outra: a velha, ao acabar, não tira o tipo nem o círculo da nova', async () => {
    const { documento, variaveis, fotos, raiz } = documentoDeMentira();
    const aplicados: string[] = [];
    trocarComTransicao(
      { atual: 'padrao', novo: 'cerejeira', origem: { x: 50, y: 60 }, aplicar: () => aplicados.push('cerejeira') },
      ambiente(documento),
    );
    fotos[0]?.atualizar();
    expect(raiz.dataset.transicao).toBe('petalas');

    // A segunda troca começa com a primeira ainda em curso: o navegador pula a primeira.
    trocarComTransicao(
      { atual: 'cerejeira', novo: 'manga', origem: { x: 700, y: 80 }, aplicar: () => aplicados.push('manga') },
      ambiente(documento),
    );
    expect(raiz.dataset.transicao).toBe('reticula');
    if (fotos[0]) pular(fotos[0]);
    await assentar();

    expect(raiz.dataset.transicao).toBe('reticula');
    expect(variaveis.get('--transicao-x')).toBe('700px');
    expect(variaveis.get('--transicao-y')).toBe('80px');
    expect(variaveis.size).toBe(3);

    fotos[1]?.atualizar();
    fotos[1]?.ready.resolver();
    fotos[1]?.finished.resolver();
    await assentar();
    expect(aplicados).toEqual(['cerejeira', 'manga']);
    expect('transicao' in raiz.dataset).toBe(false);
    expect(variaveis.size).toBe(0);
  });

  it('a nova acaba antes de a velha avisar: a velha, atrasada, não mexe em nada', async () => {
    const { documento, fotos, raiz } = documentoDeMentira();
    const pedido = { origem: { x: 5, y: 5 }, aplicar: () => undefined };
    trocarComTransicao({ ...pedido, atual: 'padrao', novo: 'garagem' }, ambiente(documento));
    trocarComTransicao({ ...pedido, atual: 'garagem', novo: 'natureza' }, ambiente(documento));
    fotos[1]?.finished.resolver();
    await assentar();
    expect('transicao' in raiz.dataset).toBe(false);

    // Uma terceira troca começa; só então o finished da primeira chega.
    trocarComTransicao({ ...pedido, atual: 'natureza', novo: 'claro' }, ambiente(documento));
    fotos[0]?.finished.resolver();
    await assentar();
    expect(raiz.dataset.transicao).toBe('circulo');
  });

  it('sem a API, com movimento reduzido ou no mesmo tema: aplica na hora e não deixa nada em <html>', () => {
    const casos = [
      { nome: 'sem API', doc: documentoDeMentira({ comApi: false }), mais: {}, novo: 'manga' },
      { nome: 'movimento reduzido', doc: documentoDeMentira(), mais: { movimentoReduzido: true }, novo: 'manga' },
      { nome: 'mesmo tema', doc: documentoDeMentira(), mais: {}, novo: 'padrao' },
    ] as const;
    for (const { nome, doc, mais, novo } of casos) {
      const ordem: string[] = [];
      trocarComTransicao(
        { atual: 'padrao', novo, origem: { x: 10, y: 20 }, aplicar: () => ordem.push('aplicar') },
        ambiente(doc.documento, { ...mais, sincrono: () => ordem.push('flushSync') }),
      );
      expect(ordem, nome).toEqual(['aplicar']);
      expect(doc.fotos, nome).toHaveLength(0);
      expect(doc.raiz.dataset, nome).toEqual({});
      expect(doc.variaveis.size, nome).toBe(0);
    }
  });

  it('startViewTransition que lança: troca na hora, uma vez só, e não deixa nada em <html>', () => {
    const { documento, variaveis, raiz } = documentoDeMentira();
    documento.startViewTransition = () => {
      throw new DOMException('Document is not active', 'InvalidStateError');
    };
    let aplicacoes = 0;
    expect(() =>
      trocarComTransicao(
        { atual: 'padrao', novo: 'manga', origem: { x: 1, y: 1 }, aplicar: () => void aplicacoes++ },
        ambiente(documento),
      ),
    ).not.toThrow();
    expect(aplicacoes).toBe(1);
    expect('transicao' in raiz.dataset).toBe(false);
    expect(variaveis.size).toBe(0);
  });
});

describe('o clique no meio da transição', () => {
  const pedido = { origem: { x: 50, y: 60 }, aplicar: () => undefined };

  it('clique que cai em <html>: pula a transição e vai pra quem está embaixo do ponteiro', async () => {
    const { documento, fotos, raiz, ordem, ponto } = documentoDeMentira();
    const janela = janelaDeMentira();
    ponto.embaixo = { parentElement: null, click: () => void ordem.push('click no cartão') };
    trocarComTransicao(
      { ...pedido, atual: 'padrao', novo: 'cerejeira' },
      ambiente(documento, { ouvirClique: janela.ouvirClique }),
    );
    fotos[0]?.atualizar();
    expect(janela.ouvintes.size).toBe(1);

    janela.clicar({ target: raiz, clientX: 120, clientY: 180 });
    // Pula primeiro: com a foto na tela, o elementFromPoint devolveria o próprio <html>.
    expect(ordem).toEqual(['skipTransition', 'elementFromPoint(120, 180)', 'click no cartão']);

    // A transição pulada acaba (finished): para de ouvir e limpa o <html>.
    await assentar();
    expect(janela.ouvintes.size).toBe(0);
    expect('transicao' in raiz.dataset).toBe(false);
  });

  it('vale também logo depois do startViewTransition, antes de a foto ser tirada', () => {
    const { documento, fotos, raiz, ordem, ponto } = documentoDeMentira();
    const janela = janelaDeMentira();
    ponto.embaixo = { parentElement: null, click: () => void ordem.push('click na aba') };
    trocarComTransicao(
      { ...pedido, atual: 'padrao', novo: 'garagem' },
      ambiente(documento, { ouvirClique: janela.ouvirClique }),
    );
    janela.clicar({ target: raiz, clientX: 30, clientY: 300 });
    expect(fotos[0]?.pulos).toBe(1);
    expect(ordem).toEqual(['skipTransition', 'elementFromPoint(30, 300)', 'click na aba']);
  });

  it('clique que não caiu em <html> (o reentregue, o do teclado): não pula nem clica de novo', () => {
    const { documento, fotos, ordem, ponto } = documentoDeMentira();
    const janela = janelaDeMentira();
    const cartao: AlvoClique = { parentElement: null, click: () => void ordem.push('click no cartão') };
    ponto.embaixo = cartao;
    trocarComTransicao(
      { ...pedido, atual: 'padrao', novo: 'manga' },
      ambiente(documento, { ouvirClique: janela.ouvirClique }),
    );
    janela.clicar({ target: cartao, clientX: 120, clientY: 180 });
    expect(fotos[0]?.pulos).toBe(0);
    expect(ordem).toEqual([]);
  });

  it('clique no vazio (embaixo só o <html>) ou sem ninguém no ponto: pula e não clica em ninguém', () => {
    for (const vazio of ['<html>', 'ninguém'] as const) {
      const { documento, fotos, raiz, ordem, ponto } = documentoDeMentira();
      const janela = janelaDeMentira();
      // Clicar no próprio <html> chamaria o ouvinte de novo, sem fim.
      ponto.embaixo = vazio === '<html>' ? raiz : null;
      trocarComTransicao(
        { ...pedido, atual: 'padrao', novo: 'natureza' },
        ambiente(documento, { ouvirClique: janela.ouvirClique }),
      );
      janela.clicar({ target: raiz, clientX: 700, clientY: 500 });
      expect(fotos[0]?.pulos, vazio).toBe(1);
      expect(ordem, vazio).toEqual(['skipTransition', 'elementFromPoint(700, 500)']);
    }
  });

  it('segundo clique de um clique duplo (detail 2 ou mais): não pula, não procura quem está embaixo e não clica', async () => {
    for (const detail of [2, 3]) {
      const { documento, fotos, raiz, ordem, ponto } = documentoDeMentira();
      const janela = janelaDeMentira();
      // O tema novo mudou o lugar dos cartões: embaixo do ponteiro agora está o cartão da linha vizinha.
      ponto.embaixo = { parentElement: null, click: () => void ordem.push('click no cartão vizinho') };
      trocarComTransicao(
        { ...pedido, atual: 'manga', novo: 'padrao' },
        ambiente(documento, { ouvirClique: janela.ouvirClique }),
      );
      fotos[0]?.atualizar();
      janela.clicar({ target: raiz, clientX: 120, clientY: 180, detail });
      expect(fotos[0]?.pulos, `detail ${detail}`).toBe(0);
      expect(ordem, `detail ${detail}`).toEqual([]);

      // A transição segue viva (ouvindo, com o tipo em <html>) e acaba sozinha, no tema escolhido.
      expect(janela.ouvintes.size, `detail ${detail}`).toBe(1);
      expect(raiz.dataset.transicao, `detail ${detail}`).toBe('circulo');
      fotos[0]?.finished.resolver();
      await assentar();
      expect(janela.ouvintes.size, `detail ${detail}`).toBe(0);
      expect('transicao' in raiz.dataset, `detail ${detail}`).toBe(false);
    }
  });

  it('clique simples do ponteiro (detail 1) e clique do teclado ou do click() (detail 0): pulam e vão pra quem está embaixo', () => {
    for (const detail of [1, 0]) {
      const { documento, fotos, raiz, ordem, ponto } = documentoDeMentira();
      const janela = janelaDeMentira();
      ponto.embaixo = { parentElement: null, click: () => void ordem.push('click no outro cartão') };
      trocarComTransicao(
        { ...pedido, atual: 'manga', novo: 'padrao' },
        ambiente(documento, { ouvirClique: janela.ouvirClique }),
      );
      fotos[0]?.atualizar();
      janela.clicar({ target: raiz, clientX: 400, clientY: 180, detail });
      expect(fotos[0]?.pulos, `detail ${detail}`).toBe(1);
      expect(ordem, `detail ${detail}`).toEqual(['skipTransition', 'elementFromPoint(400, 180)', 'click no outro cartão']);
    }
  });

  it('depois do segundo clique ignorado, um clique simples noutro cartão ainda pula e é reentregue', () => {
    const { documento, fotos, raiz, ordem, ponto } = documentoDeMentira();
    const janela = janelaDeMentira();
    ponto.embaixo = { parentElement: null, click: () => void ordem.push('click no cartão') };
    trocarComTransicao(
      { ...pedido, atual: 'manga', novo: 'padrao' },
      ambiente(documento, { ouvirClique: janela.ouvirClique }),
    );
    fotos[0]?.atualizar();
    janela.clicar({ target: raiz, clientX: 120, clientY: 180, detail: 2 });
    expect(ordem).toEqual([]);
    janela.clicar({ target: raiz, clientX: 600, clientY: 180, detail: 1 });
    expect(fotos[0]?.pulos).toBe(1);
    expect(ordem).toEqual(['skipTransition', 'elementFromPoint(600, 180)', 'click no cartão']);
  });

  it('embaixo um ícone em SVG (sem click()): o clique sobe até o botão em volta', () => {
    const { documento, raiz, ordem, ponto } = documentoDeMentira();
    const janela = janelaDeMentira();
    const botao: AlvoClique = { parentElement: null, click: () => void ordem.push('click no botão') };
    ponto.embaixo = { parentElement: { parentElement: botao } };
    trocarComTransicao(
      { ...pedido, atual: 'padrao', novo: 'claro' },
      ambiente(documento, { ouvirClique: janela.ouvirClique }),
    );
    janela.clicar({ target: raiz, clientX: 10, clientY: 20 });
    expect(ordem).toEqual(['skipTransition', 'elementFromPoint(10, 20)', 'click no botão']);
  });

  it('cada transição para de ouvir o próprio clique no finished, mesmo com outra mais nova em curso', async () => {
    const { documento, fotos, raiz, ponto } = documentoDeMentira();
    const janela = janelaDeMentira();
    const amb = ambiente(documento, { ouvirClique: janela.ouvirClique });
    trocarComTransicao({ ...pedido, atual: 'padrao', novo: 'cerejeira' }, amb);
    trocarComTransicao({ ...pedido, atual: 'cerejeira', novo: 'manga' }, amb);
    expect(janela.ouvintes.size).toBe(2);

    // A velha acaba (o navegador a pulou): ela não tira o tipo da nova, mas para de ouvir.
    if (fotos[0]) pular(fotos[0]);
    await assentar();
    expect(janela.ouvintes.size).toBe(1);
    expect(raiz.dataset.transicao).toBe('reticula');

    // Quem ficou ouvindo é a nova: o clique pula só ela.
    let cliques = 0;
    ponto.embaixo = { parentElement: null, click: () => void cliques++ };
    janela.clicar({ target: raiz, clientX: 1, clientY: 1 });
    expect(fotos.map((f) => f.pulos)).toEqual([0, 1]);
    expect(cliques).toBe(1);

    await assentar();
    expect(janela.ouvintes.size).toBe(0);
    expect('transicao' in raiz.dataset).toBe(false);
  });

  it('finished rejeitado também para de ouvir', async () => {
    const { documento, fotos } = documentoDeMentira();
    const janela = janelaDeMentira();
    trocarComTransicao(
      { ...pedido, atual: 'padrao', novo: 'manga' },
      ambiente(documento, { ouvirClique: janela.ouvirClique }),
    );
    expect(janela.ouvintes.size).toBe(1);
    fotos[0]?.ready.rejeitar(new Error('falhou'));
    fotos[0]?.finished.rejeitar(new Error('falhou'));
    await assentar();
    expect(janela.ouvintes.size).toBe(0);
  });

  it('troca na hora (sem a API, movimento reduzido, mesmo tema, startViewTransition que lança): ninguém ouve', () => {
    const lanca = documentoDeMentira();
    lanca.documento.startViewTransition = () => {
      throw new DOMException('Document is not active', 'InvalidStateError');
    };
    const casos = [
      { nome: 'sem API', doc: documentoDeMentira({ comApi: false }), mais: {}, novo: 'manga' },
      { nome: 'movimento reduzido', doc: documentoDeMentira(), mais: { movimentoReduzido: true }, novo: 'manga' },
      { nome: 'mesmo tema', doc: documentoDeMentira(), mais: {}, novo: 'padrao' },
      { nome: 'lança', doc: lanca, mais: {}, novo: 'manga' },
    ] as const;
    for (const { nome, doc, mais, novo } of casos) {
      const janela = janelaDeMentira();
      trocarComTransicao(
        { ...pedido, atual: 'padrao', novo },
        ambiente(doc.documento, { ...mais, ouvirClique: janela.ouvirClique }),
      );
      expect(janela.contagem.registros, nome).toBe(0);
    }
  });
});

describe('o segundo clique de um clique duplo nos cartões de tema', () => {
  it('clique repetido: detail acima de 1; o simples (1), o do teclado e o do click() (0) e o sem detail não', () => {
    expect(ehCliqueRepetido(2)).toBe(true);
    expect(ehCliqueRepetido(3)).toBe(true);
    expect(ehCliqueRepetido(1)).toBe(false);
    expect(ehCliqueRepetido(0)).toBe(false);
    expect(ehCliqueRepetido(undefined)).toBe(false);
  });

  /*
   * Sem DOM no teste, o grupo de cartões não roda aqui: fica preso pelo código. Na troca na hora (sem
   * a API, com movimento reduzido) e depois de uma transição curta já acabada não há quem ouça o
   * clique da janela: é o próprio grupo que engole o clique repetido, na captura, antes do rótulo e do
   * radio (o `preventDefault` segura o rótulo, que passaria o clique pro radio).
   */
  it('o grupo de cartões (EscolhaTema) engole o clique repetido na captura', () => {
    const fonte = readFileSync(path.join(import.meta.dirname, 'screens', 'MeuPc', 'EscolhaTema.tsx'), 'utf8');
    // Da abertura do grupo até o primeiro cartão: o que vem no meio são as propriedades dele.
    const grupo = /<RadioGroup\b([\s\S]*?)\{TEMAS\.map\(/.exec(fonte)?.[1] ?? '';
    expect(grupo).toMatch(
      /onClickCapture=\{\(e\) => \{\s*if \(ehCliqueRepetido\(e\.detail\)\) \{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*\}\s*\}\}/,
    );
  });
});

describe('o data-tema entra antes de a logo ler os tokens', () => {
  /*
   * Sem DOM no teste, a ordem dos efeitos do React não roda aqui: fica presa pelo código. O
   * `useAplicarTema` (no App) tem de ser insertion effect: como layout effect ele vinha depois do
   * layout effect do `LogoAgua` (filho), que lê `--fg` e `--brand` quando monta, e no app empacotado
   * a logo da barra ficava com as cores do tema velho.
   */
  it('o useAplicarTema é insertion effect, não layout effect', () => {
    const fonte = readFileSync(path.join(import.meta.dirname, 'tema.ts'), 'utf8');
    const efeito = /export function useAplicarTema\([^)]*\): void \{\s*(\w+)\(/.exec(fonte)?.[1];
    expect(efeito).toBe('useInsertionEffect');
    expect(fonte).not.toMatch(/\buseLayoutEffect\s*\(/);
  });
});
