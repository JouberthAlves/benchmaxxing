import { describe, expect, it } from 'vitest';
import { rodadasExemplo } from '../data/exemplo';
import {
  campoQueFalta,
  DICA_SEM_RESPOSTA,
  ehMudancas,
  limparMudancas,
  MAX_DETALHES_MUDANCA,
  MAX_MUDANCAS,
  mudancasDaTela,
  mudancasDoRascunho,
  normalizarMudancas,
  ondeFalta,
  passo1PodeSeguir,
  respostaDasMudancas,
  textoMudancas,
  type MudancaRascunho,
  type MudancasRascunho,
} from './mudancas';

function item(mudar: Partial<MudancaRascunho> = {}): MudancaRascunho {
  return { chave: 'a', tipo: 'pastaTermica', pecas: ['gpu'], detalhes: '', ...mudar };
}

function rascunho(itens: MudancaRascunho[], nadaMudou = false): MudancasRascunho {
  return { nadaMudou, itens };
}

const branco = item({ chave: 'b', tipo: '', pecas: [], detalhes: '' });

describe('ehMudancas', () => {
  it('aceita linha de base, nada e uma lista válida', () => {
    expect(ehMudancas({ tipo: 'linhaDeBase' })).toBe(true);
    expect(ehMudancas({ tipo: 'nada' })).toBe(true);
    expect(ehMudancas({ tipo: 'lista', itens: [{ tipo: 'pastaTermica', pecas: ['gpu'] }] })).toBe(true);
    expect(
      ehMudancas({ tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['fonte', 'fans'], detalhes: 'cabo novo' }] }),
    ).toBe(true);
  });

  it('recusa tipo, peça e forma desconhecidos', () => {
    const ruins: unknown[] = [
      null,
      'nada',
      { tipo: 'tudo' },
      { tipo: 'lista' },
      { tipo: 'lista', itens: [] },
      { tipo: 'lista', itens: 'pasta' },
      { tipo: 'lista', itens: [{ tipo: 'bios', pecas: ['cpu'] }] },
      { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: [] }] },
      { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: ['teclado'] }] },
      { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: ['cpu', 'cpu'] }] },
      { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: 'cpu' }] },
      { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: ['cpu'], detalhes: 3 }] },
    ];
    for (const ruim of ruins) expect(ehMudancas(ruim), JSON.stringify(ruim)).toBe(false);
  });

  it('recusa array com buraco (o structured clone do IPC mantém; o JSON gravaria null)', () => {
    const pecasComBuraco = structuredClone({ tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: new Array(1) }] });
    expect(ehMudancas(pecasComBuraco)).toBe(false);
    expect(ehMudancas(structuredClone({ tipo: 'lista', itens: new Array(1) }))).toBe(false);
    // Com buraco no meio de peças válidas também.
    const pecas = ['cpu'];
    pecas[2] = 'gpu';
    expect(ehMudancas({ tipo: 'lista', itens: [{ tipo: 'limpeza', pecas }] })).toBe(false);
  });

  it('o que passa na conferência volta igual depois de gravar e ler (JSON)', () => {
    const m = { tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['fonte', 'fans'], detalhes: 'cabo novo' }] };
    if (!ehMudancas(m)) throw new Error('válida esperada');
    const relido: unknown = JSON.parse(JSON.stringify(limparMudancas(m)));
    expect(ehMudancas(relido)).toBe(true);
    expect(relido).toEqual(m);
  });

  it('limites: até 10 mudanças e 300 caracteres de detalhes', () => {
    const um = { tipo: 'limpeza', pecas: ['fans'] };
    expect(ehMudancas({ tipo: 'lista', itens: Array.from({ length: MAX_MUDANCAS }, () => um) })).toBe(true);
    expect(ehMudancas({ tipo: 'lista', itens: Array.from({ length: MAX_MUDANCAS + 1 }, () => um) })).toBe(false);
    const comTexto = (n: number) => ({ tipo: 'lista', itens: [{ ...um, detalhes: 'x'.repeat(n) }] });
    expect(ehMudancas(comTexto(MAX_DETALHES_MUDANCA))).toBe(true);
    expect(ehMudancas(comTexto(MAX_DETALHES_MUDANCA + 1))).toBe(false);
  });

  it('"Outro" exige detalhes (só espaço não conta)', () => {
    expect(ehMudancas({ tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['cpu'] }] })).toBe(false);
    expect(ehMudancas({ tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['cpu'], detalhes: '   ' }] })).toBe(false);
    expect(ehMudancas({ tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['cpu'], detalhes: 'undervolt' }] })).toBe(true);
  });
});

describe('a trava do passo 1', () => {
  it('sem resposta trava, com a dica', () => {
    expect(respostaDasMudancas(rascunho([branco]))).toEqual({ pode: false, dica: DICA_SEM_RESPOSTA });
    expect(respostaDasMudancas(rascunho([]))).toEqual({ pode: false, dica: DICA_SEM_RESPOSTA });
  });

  it('"Nada mudou" marcado conta como resposta (a lista escondida não importa)', () => {
    expect(respostaDasMudancas(rascunho([item({ pecas: [] })], true))).toEqual({ pode: true });
  });

  it('uma mudança com tipo e ao menos uma peça libera; mudança em branco ao lado não trava', () => {
    expect(respostaDasMudancas(rascunho([item()]))).toEqual({ pode: true });
    expect(respostaDasMudancas(rascunho([item(), branco]))).toEqual({ pode: true });
  });

  it('mudança começada e incompleta trava, dizendo o que falta', () => {
    expect(respostaDasMudancas(rascunho([item({ pecas: [] })]))).toEqual({
      pode: false,
      dica: 'Falta marcar ao menos uma peça afetada.',
    });
    expect(respostaDasMudancas(rascunho([item(), item({ chave: 'c', tipo: '', pecas: ['cpu'] })]))).toEqual({
      pode: false,
      dica: 'Falta escolher o tipo na mudança 2.',
    });
    expect(respostaDasMudancas(rascunho([item({ tipo: 'outro' })]))).toEqual({
      pode: false,
      dica: 'No tipo "Outro", escreva os detalhes.',
    });
    expect(respostaDasMudancas(rascunho([item({ tipo: 'outro', detalhes: 'undervolt' })]))).toEqual({ pode: true });
  });

  it('mudança só com os detalhes digitados conta como começada e trava (sozinha ou ao lado de uma completa)', () => {
    const soTexto = item({ chave: 'e', tipo: '', pecas: [], detalhes: 'pasta' });
    expect(respostaDasMudancas(rascunho([soTexto]))).toEqual({ pode: false, dica: 'Falta escolher o tipo.' });
    expect(respostaDasMudancas(rascunho([item(), soTexto]))).toEqual({
      pode: false,
      dica: 'Falta escolher o tipo na mudança 2.',
    });
    // Só espaço não começa nada.
    expect(respostaDasMudancas(rascunho([item(), item({ chave: 'f', tipo: '', pecas: [], detalhes: '   ' })]))).toEqual({
      pode: true,
    });
  });

  it('campoQueFalta e ondeFalta: o campo que a tela marca e onde põe o foco', () => {
    expect(campoQueFalta(branco)).toBeNull();
    expect(campoQueFalta(item())).toBeNull();
    expect(campoQueFalta(item({ tipo: '' }))).toBe('tipo');
    expect(campoQueFalta(item({ pecas: [] }))).toBe('pecas');
    expect(campoQueFalta(item({ tipo: 'outro', detalhes: ' ' }))).toBe('detalhes');
    expect(ondeFalta(rascunho([branco]))).toBeNull();
    expect(ondeFalta(rascunho([item(), branco, item({ chave: 'g', pecas: [] })]))).toEqual({ chave: 'g', campo: 'pecas' });
    expect(ondeFalta(rascunho([item({ pecas: [] })], true))).toBeNull();
  });

  it('primeira rodada e dados de exemplo não travam', () => {
    const vazio = rascunho([branco]);
    expect(passo1PodeSeguir(vazio, { primeira: true, exemplo: false })).toEqual({ pode: true });
    expect(passo1PodeSeguir(vazio, { primeira: false, exemplo: true })).toEqual({ pode: true });
    expect(passo1PodeSeguir(vazio, { primeira: false, exemplo: false }).pode).toBe(false);
  });
});

describe('mudancasDoRascunho', () => {
  it('primeira rodada é sempre a linha de base', () => {
    expect(mudancasDoRascunho(rascunho([branco]), true)).toEqual({ tipo: 'linhaDeBase' });
  });

  it('"Nada mudou" vira { tipo: "nada" }; sem resposta, null', () => {
    expect(mudancasDoRascunho(rascunho([item()], true), false)).toEqual({ tipo: 'nada' });
    expect(mudancasDoRascunho(rascunho([branco]), false)).toBeNull();
  });

  it('lista: sem as em branco, peças na ordem da tela, detalhes sem espaço nas pontas', () => {
    const r = mudancasDoRascunho(
      rascunho([item({ pecas: ['gpu', 'cpu'], detalhes: '  MX-6  ' }), branco, item({ chave: 'd', tipo: 'driverWindows', pecas: ['gpu'] })]),
      false,
    );
    expect(r).toEqual({
      tipo: 'lista',
      itens: [
        { tipo: 'pastaTermica', pecas: ['cpu', 'gpu'], detalhes: 'MX-6' },
        { tipo: 'driverWindows', pecas: ['gpu'] },
      ],
    });
    expect(ehMudancas(r)).toBe(true);
  });

  it('tetos: no máximo 10 mudanças e 300 caracteres de detalhes', () => {
    const muitas = Array.from({ length: MAX_MUDANCAS + 2 }, (_, i) =>
      item({ chave: `k${i}`, tipo: 'limpeza', pecas: ['fans'], detalhes: 'x'.repeat(MAX_DETALHES_MUDANCA + 50) }),
    );
    const r = mudancasDoRascunho(rascunho(muitas), false);
    if (r?.tipo !== 'lista') throw new Error('lista esperada');
    expect(r.itens).toHaveLength(MAX_MUDANCAS);
    expect(r.itens[0]?.detalhes).toHaveLength(MAX_DETALHES_MUDANCA);
    expect(ehMudancas(r)).toBe(true);
  });
});

describe('mudancasDaTela (a decisão da Nova rodada num lugar só)', () => {
  const completa = rascunho([item()]);
  const incompleta = rascunho([item({ pecas: [] })]);
  const vazia = rascunho([branco]);

  it('nenhuma rodada salva: primeira, sem bloco, não trava e salva a linha de base', () => {
    for (const r of [vazia, incompleta, completa]) {
      expect(mudancasDaTela({ salvas: 0, exemplo: false, cenarioExemplo: 'seguinte', rascunho: r })).toEqual({
        primeira: true,
        mostrarBloco: false,
        trava: { pode: true },
        paraSalvar: { tipo: 'linhaDeBase' },
      });
    }
  });

  it('com rodadas salvas: o bloco aparece e trava até ter resposta; salva o que a pessoa respondeu', () => {
    const base = { salvas: 2, exemplo: false, cenarioExemplo: 'primeira' as const };
    expect(mudancasDaTela({ ...base, rascunho: vazia })).toEqual({
      primeira: false,
      mostrarBloco: true,
      trava: { pode: false, dica: DICA_SEM_RESPOSTA },
      paraSalvar: null,
    });
    expect(mudancasDaTela({ ...base, rascunho: incompleta })).toMatchObject({
      mostrarBloco: true,
      trava: { pode: false, dica: 'Falta marcar ao menos uma peça afetada.' },
      paraSalvar: null,
    });
    expect(mudancasDaTela({ ...base, rascunho: completa })).toMatchObject({
      trava: { pode: true },
      paraSalvar: { tipo: 'lista', itens: [{ tipo: 'pastaTermica', pecas: ['gpu'] }] },
    });
    expect(mudancasDaTela({ ...base, rascunho: rascunho([branco], true) }).paraSalvar).toEqual({ tipo: 'nada' });
  });

  it('dados de exemplo: o seletor decide a primeira, o bloco é demonstração (não trava) e nada é salvo', () => {
    const primeira = mudancasDaTela({ salvas: 3, exemplo: true, cenarioExemplo: 'primeira', rascunho: vazia });
    expect(primeira).toEqual({ primeira: true, mostrarBloco: false, trava: { pode: true }, paraSalvar: null });
    // O exemplo não olha as salvas: com nenhuma, o "rodada seguinte" mostra o bloco.
    const seguinte = mudancasDaTela({ salvas: 0, exemplo: true, cenarioExemplo: 'seguinte', rascunho: vazia });
    expect(seguinte).toEqual({ primeira: false, mostrarBloco: true, trava: { pode: true }, paraSalvar: null });
  });

  it('nunca salva com a trava fechada; com a trava aberta e dados reais, sempre salva algo válido', () => {
    const rascunhos = [vazia, incompleta, completa, rascunho([]), rascunho([branco], true), rascunho([item(), branco])];
    for (const salvas of [0, 1, 5])
      for (const exemplo of [false, true])
        for (const cenarioExemplo of ['primeira', 'seguinte'] as const)
          for (const r of rascunhos) {
            const t = mudancasDaTela({ salvas, exemplo, cenarioExemplo, rascunho: r });
            if (!t.trava.pode) expect(t.paraSalvar).toBeNull();
            if (t.trava.pode && !exemplo) expect(ehMudancas(t.paraSalvar)).toBe(true);
            // O bloco aparece sempre que pode travar.
            if (!t.trava.pode) expect(t.mostrarBloco).toBe(true);
            expect(t.mostrarBloco).toBe(!t.primeira);
          }
  });
});

describe('normalizarMudancas', () => {
  it('corta no teto, tira repetição e detalhe vazio', () => {
    const r = normalizarMudancas({
      tipo: 'lista',
      itens: Array.from({ length: 12 }, () => ({
        tipo: 'limpeza' as const,
        pecas: ['fans' as const, 'fans' as const],
        detalhes: ` ${'x'.repeat(400)} `,
      })),
    });
    if (r.tipo !== 'lista') throw new Error('lista esperada');
    expect(r.itens).toHaveLength(MAX_MUDANCAS);
    expect(r.itens[0]?.pecas).toEqual(['fans']);
    expect(r.itens[0]?.detalhes).toHaveLength(MAX_DETALHES_MUDANCA);
    expect(normalizarMudancas({ tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: ['cpu'], detalhes: '  ' }] })).toEqual({
      tipo: 'lista',
      itens: [{ tipo: 'limpeza', pecas: ['cpu'] }],
    });
  });
});

describe('textoMudancas', () => {
  const lista = {
    tipo: 'lista' as const,
    itens: [
      { tipo: 'pastaTermica' as const, pecas: ['gpu' as const], detalhes: 'Arctic MX-6' },
      { tipo: 'driverWindows' as const, pecas: ['gpu' as const, 'cpu' as const] },
    ],
  };

  it('a linha da aba Rodadas', () => {
    expect(textoMudancas(lista)).toBe('Mudou: pasta térmica (GPU), driver ou Windows (GPU, CPU)');
    expect(textoMudancas({ tipo: 'nada' })).toBe('Nada mudou');
    expect(textoMudancas({ tipo: 'linhaDeBase' })).toBe('Linha de base');
    expect(textoMudancas(undefined)).toBeNull();
  });

  it('com os detalhes (Comparar)', () => {
    expect(textoMudancas(lista, true)).toBe('Mudou: pasta térmica (GPU): Arctic MX-6; driver ou Windows (GPU, CPU)');
    expect(textoMudancas({ tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: ['fans'] }] }, true)).toBe(
      'Mudou: limpeza (fans/gabinete)',
    );
  });
});

describe('rodadas de exemplo', () => {
  it('têm o "O que você mudou?" válido, pra demonstração aparecer nas Rodadas e no Comparar', () => {
    for (const r of rodadasExemplo) {
      expect(ehMudancas(r.mudancas), r.id).toBe(true);
      expect(textoMudancas(r.mudancas), r.id).not.toBeNull();
    }
    expect(textoMudancas(rodadasExemplo[0]?.mudancas)).toBe('Linha de base');
  });
});
