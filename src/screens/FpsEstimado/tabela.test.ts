import { describe, expect, it } from 'vitest';
import { entradaFps } from '../../data/derivados';
import { perfilExemplo, rodadasExemplo, specsExemplo } from '../../data/exemplo';
import { igpuPorId } from '../../domain/base';
import { DADOS_FPS } from '../../domain/fpsDados';
import { idDoJogo, JOGOS_CONHECIDOS, sugerirJogo } from '../../domain/jogos';
import type { MedicaoJogo, Rodada, SpecsPerfil } from '../../domain/tipos';
import {
  acharSelecao,
  celulaInicial,
  conferenciaDaCelula,
  explicarSem,
  fmtFps,
  fmtMesAno,
  fmtPeso,
  linhasDaTabela,
  medidoParaMostrar,
  notaDoCyberpunk,
  resolucaoEmDestaque,
  resumoPublicado,
  rotuloDaCelula,
  textoDaCelula,
  type LinhaFps,
} from './tabela';

const ENTRADA_EXEMPLO = entradaFps(rodadasExemplo, specsExemplo);
const LINHAS_EXEMPLO = linhasDaTabela(perfilExemplo.jogos, rodadasExemplo, ENTRADA_EXEMPLO);

function linha(linhas: readonly LinhaFps[], jogoId: string): LinhaFps {
  const l = linhas.find((x) => x.jogoId === jogoId);
  if (!l) throw new Error(`sem a linha ${jogoId}`);
  return l;
}

function medicao(extra: Partial<MedicaoJogo> = {}): MedicaoJogo {
  return {
    jogoId: 'cyberpunk-2077',
    nome: 'Cyberpunk 2077',
    origem: 'importado',
    resolucao: '1080p',
    preset: 'Alto',
    fpsMedio: 110,
    low1: 85,
    low01: 68,
    minimo: 61,
    ...extra,
  };
}

function rodada(id: string, data: string, jogos: MedicaoJogo[], pecas: SpecsPerfil = specsExemplo): Rodada {
  return {
    id,
    data,
    nome: `Rodada ${id}`,
    condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
    resultados: [],
    completa: false,
    pecas,
    jogos,
  };
}

describe('números do FPS estimado', () => {
  it('abaixo de 20 com uma casa; o resto inteiro (a faixa em múltiplos de 5 a partir de 100)', () => {
    expect(fmtFps(12.34)).toBe('12,3');
    expect(fmtFps(44.32)).toBe('44');
    expect(fmtFps(118.4)).toBe('118');
    expect(fmtFps(118.4, 'faixa')).toBe('120');
    expect(fmtPeso(1.9417)).toBe('1,94');
    expect(fmtMesAno('2025-06-04')).toBe('06/2025');
    expect(fmtMesAno('2022-03')).toBe('03/2022');
  });

  it('o resumo do publicado: uma fonte só, ou a mediana com os sites quando eles se repetem', () => {
    expect(resumoPublicado({ fontes: 1, sites: 1 })).toBe('Uma fonte só');
    expect(resumoPublicado({ fontes: 3, sites: 3 })).toBe('Mediana de 3 fontes');
    expect(resumoPublicado({ fontes: 3, sites: 1 })).toBe('Mediana de 3 fontes, de 1 site');
    expect(resumoPublicado({ fontes: 5, sites: 2 })).toBe('Mediana de 5 fontes, de 2 sites');
  });
});

describe('linhasDaTabela (PC de exemplo: RX 9060 XT 16 GB, Ryzen 7 5700X)', () => {
  it('os 7 jogos da pesquisa na ordem dos JOGOS_CONHECIDOS, cada um com 1080p, 1440p e 4K', () => {
    expect(LINHAS_EXEMPLO.map((l) => l.jogoId)).toEqual(JOGOS_CONHECIDOS.map((j) => idDoJogo(j.nome)));
    expect(LINHAS_EXEMPLO.map((l) => l.preset)).toEqual(JOGOS_CONHECIDOS.map((j) => j.preset));
    for (const l of LINHAS_EXEMPLO) {
      expect(l.daPesquisa).toBe(true);
      expect(l.celulas.map((c) => c.resolucao)).toEqual(['1080p', '1440p', '4K']);
    }
  });

  it('publicado vence: Cyberpunk 2077 e Counter-Strike 2 em 1080p têm o número dos reviews', () => {
    const cyberpunk = linha(LINHAS_EXEMPLO, 'cyberpunk-2077').celulas[0];
    expect(cyberpunk?.resultado.tipo).toBe('publicado');
    expect(cyberpunk?.texto).toBe('118');
    expect(cyberpunk?.rotulo).toBe('Cyberpunk 2077, 1080p, 118 FPS publicado por review');
    expect(linha(LINHAS_EXEMPLO, 'counter-strike-2').celulas[0]?.texto).toBe('210');
  });

  it('estimativa: a faixa "min–max" e o rótulo pro leitor de tela', () => {
    const c = linha(LINHAS_EXEMPLO, 'death-stranding').celulas[0];
    expect(c?.resultado.tipo).toBe('estimativa');
    expect(c?.texto).toMatch(/^\d+–\d+$/);
    const [min, max] = (c?.texto ?? '').split('–');
    expect(c?.rotulo).toBe(`Death Stranding, 1080p, estimativa de ${min} a ${max} FPS`);
    // O Cyberpunk do exemplo (High sem ray tracing, 1080p, a mesma placa) entra como segunda estimativa.
    expect(c?.resultado.tipo === 'estimativa' && c.resultado.segunda).toBeTruthy();
  });

  it('Minecraft: "—" nas três resoluções, sem estimativa', () => {
    const l = linha(LINHAS_EXEMPLO, 'minecraft');
    for (const c of l.celulas) {
      expect(c.texto).toBe('—');
      expect(c.resultado).toMatchObject({ tipo: 'sem', motivo: 'minecraft' });
    }
    expect(l.celulas[1]?.rotulo).toBe('Minecraft, 1440p, sem estimativa');
  });

  it('"Você mediu": a medição mais recente de cada jogo (Cyberpunk perto de 110, CS2 perto de 220)', () => {
    expect(linha(LINHAS_EXEMPLO, 'cyberpunk-2077').medido?.medicao.fpsMedio).toBe(110);
    expect(linha(LINHAS_EXEMPLO, 'counter-strike-2').medido?.medicao.fpsMedio).toBe(221);
    expect(linha(LINHAS_EXEMPLO, 'fortnite').medido).toBeNull();
  });

  it('o medido do exemplo fica dentro do esperado (perto do publicado da placa)', () => {
    for (const id of ['cyberpunk-2077', 'counter-strike-2']) {
      const l = linha(LINHAS_EXEMPLO, id);
      const c = l.celulas[0];
      if (!c) throw new Error('sem célula');
      expect(conferenciaDaCelula(l, c)).toMatchObject({ tipo: 'conferido', conferencia: { situacao: 'dentro' } });
      // Noutra resolução não há o que conferir.
      const c4k = l.celulas[2];
      if (!c4k) throw new Error('sem célula');
      expect(conferenciaDaCelula(l, c4k)).toBeNull();
    }
  });

  it('jogo adicionado pelo usuário: depois dos 7, com "—" e o motivo "jogo-sem-pesquisa"', () => {
    const valorant = sugerirJogo('Valorant');
    const linhas = linhasDaTabela([...perfilExemplo.jogos, valorant], rodadasExemplo, ENTRADA_EXEMPLO);
    expect(linhas).toHaveLength(8);
    const ultima = linhas[7];
    expect(ultima).toMatchObject({ jogoId: 'valorant', nome: 'Valorant', daPesquisa: false, medido: null });
    for (const c of ultima?.celulas ?? []) {
      expect(c.texto).toBe('—');
      expect(c.resultado).toMatchObject({ tipo: 'sem', motivo: 'jogo-sem-pesquisa' });
    }
  });

  it('vídeo integrado: nenhum número, em nenhum jogo', () => {
    const linhas = linhasDaTabela([], [], { gpu: igpuPorId('radeon-vega-7-ryzen-5-5600g'), semPlacaDeVideo: true });
    const motivos = new Set(linhas.flatMap((l) => l.celulas.map((c) => (c.resultado.tipo === 'sem' ? c.resultado.motivo : c.resultado.tipo))));
    expect([...motivos].sort()).toEqual(['minecraft', 'video-integrado']);
    // Sem estimativa nem publicado, abre a primeira célula da coluna em destaque (o motivo e o que fazer).
    expect(celulaInicial(linhas, '1080p')).toEqual({ jogoId: 'fortnite', resolucao: '1080p' });
  });
});

describe('resolução em destaque e célula de início', () => {
  it('a mais usada nos jogos acompanhados; empate: a menor; sem jogo: 1080p', () => {
    expect(resolucaoEmDestaque([])).toBe('1080p');
    expect(resolucaoEmDestaque([{ resolucao: '1440p' }, { resolucao: '1440p' }, { resolucao: '1080p' }])).toBe('1440p');
    expect(resolucaoEmDestaque([{ resolucao: '4K' }, { resolucao: '1440p' }])).toBe('1440p');
    expect(resolucaoEmDestaque([{ resolucao: '4K' }])).toBe('4K');
  });

  it('começa na primeira estimativa da resolução em destaque; sem estimativa, no primeiro publicado', () => {
    // 1080p no exemplo: Fortnite e Cyberpunk publicados, PUBG estimado.
    expect(celulaInicial(LINHAS_EXEMPLO, '1080p')).toEqual({ jogoId: 'pubg-battlegrounds', resolucao: '1080p' });
    const soPublicado = LINHAS_EXEMPLO.map((l) => ({
      ...l,
      celulas: l.celulas.map((c) => (c.resultado.tipo === 'estimativa' ? { ...c, resultado: { tipo: 'sem' as const, jogoId: l.jogoId, resolucao: c.resolucao, motivo: 'sem-bancada' as const } } : c)),
    }));
    expect(celulaInicial(soPublicado, '1080p')).toEqual({ jogoId: 'fortnite', resolucao: '1080p' });
    expect(celulaInicial([], '1080p')).toBeNull();
  });

  it('acharSelecao: a linha e a célula; null quando a escolhida não existe mais', () => {
    expect(acharSelecao(LINHAS_EXEMPLO, { jogoId: 'death-stranding', resolucao: '4K' })?.celula.resolucao).toBe('4K');
    expect(acharSelecao(LINHAS_EXEMPLO, { jogoId: 'valorant', resolucao: '1080p' })).toBeNull();
    expect(acharSelecao(LINHAS_EXEMPLO, null)).toBeNull();
  });
});

describe('coluna "Você mediu" e a conferência', () => {
  it('o FPS médio e a resolução só quando não é a da coluna em destaque', () => {
    expect(medidoParaMostrar(medicao(), '1080p')).toEqual({ fps: '110 FPS', outraResolucao: null });
    expect(medidoParaMostrar(medicao({ resolucao: '1440p', fpsMedio: 79.6 }), '1080p')).toEqual({
      fps: '80 FPS',
      outraResolucao: '1440p',
    });
  });

  it('medido noutro preset: não dá pra comparar; abaixo da faixa: "abaixo do esperado" com a dica', () => {
    const outroPreset = linhasDaTabela([], [rodada('a', '2026-12-01', [medicao({ preset: 'Ultra' })])], ENTRADA_EXEMPLO);
    const l = linha(outroPreset, 'cyberpunk-2077');
    expect(conferenciaDaCelula(l, l.celulas[0] as LinhaFps['celulas'][number])).toMatchObject({ tipo: 'outro-preset' });

    const baixo = linhasDaTabela([], [rodada('a', '2026-12-01', [medicao({ fpsMedio: 44.32 })])], ENTRADA_EXEMPLO);
    const lb = linha(baixo, 'cyberpunk-2077');
    expect(conferenciaDaCelula(lb, lb.celulas[0] as LinhaFps['celulas'][number])).toMatchObject({
      tipo: 'conferido',
      conferencia: { situacao: 'abaixo', dica: expect.stringContaining('ray tracing') },
    });
  });

  it('medido com outra placa: não dá pra comparar (nada de "abaixo do esperado" nem da dica do driver)', () => {
    const gtx1060: SpecsPerfil = {
      ...specsExemplo,
      gpu: { tipo: 'gpu', nome: 'NVIDIA GeForce GTX 1060 6GB', detalhes: { memória: '6 GB' }, baseId: 'geforce-gtx-1060-6gb' },
    };
    const cs2 = medicao({ jogoId: 'counter-strike-2', nome: 'Counter-Strike 2', preset: 'Muito alto', fpsMedio: 95 });
    const linhas = linhasDaTabela([], [rodada('a', '2026-12-01', [cs2], gtx1060)], ENTRADA_EXEMPLO);
    const l = linha(linhas, 'counter-strike-2');
    expect(l.medido?.outraPlaca).toBe(true);
    const c = l.celulas[0] as LinhaFps['celulas'][number];
    expect(c.resultado.tipo).toBe('publicado');
    expect(conferenciaDaCelula(l, c)).toMatchObject({ tipo: 'outra-placa', medicao: { fpsMedio: 95 } });
    // Na mesma placa, o mesmo número confere (e sai abaixo do esperado).
    const mesma = linha(linhasDaTabela([], [rodada('a', '2026-12-01', [cs2])], ENTRADA_EXEMPLO), 'counter-strike-2');
    expect(mesma.medido?.outraPlaca).toBe(false);
    expect(conferenciaDaCelula(mesma, mesma.celulas[0] as LinhaFps['celulas'][number])).toMatchObject({
      tipo: 'conferido',
      conferencia: { situacao: 'abaixo' },
    });
    // Rodada de antes da 0.9.0 (sem peças): conta como o PC de agora.
    const antiga = rodada('a', '2026-12-01', [cs2]);
    delete antiga.pecas;
    expect(linha(linhasDaTabela([], [antiga], ENTRADA_EXEMPLO), 'counter-strike-2').medido?.outraPlaca).toBe(false);
  });

  it('estimativa: o medido dentro da faixa da tela fica dentro do esperado (PUBG em 1080p, "175–265")', () => {
    const pubg = (fpsMedio: number) => {
      const m = medicao({ jogoId: 'pubg-battlegrounds', nome: 'PUBG: Battlegrounds', preset: 'Ultra', fpsMedio });
      const l = linha(linhasDaTabela([], [rodada('a', '2026-12-01', [m])], ENTRADA_EXEMPLO), 'pubg-battlegrounds');
      return { l, c: l.celulas[0] as LinhaFps['celulas'][number] };
    };
    const { c } = pubg(264);
    expect(c.resultado.tipo).toBe('estimativa');
    expect(c.texto).toBe('175–265');
    for (const fps of [264, 176]) {
      const { l, c: celula } = pubg(fps);
      expect(conferenciaDaCelula(l, celula)).toMatchObject({ tipo: 'conferido', conferencia: { situacao: 'dentro' } });
    }
    const acima = pubg(268);
    expect(conferenciaDaCelula(acima.l, acima.c)).toMatchObject({ conferencia: { situacao: 'acima' } });
  });
});

describe('textos do painel ao lado', () => {
  const contexto = { jogo: 'Valorant', resolucao: '1080p' as const, placa: 'Intel(R) Arc(TM) Graphics' };

  it('cada motivo tem título e texto; a ação leva pra Nova rodada ou pro Meu PC', () => {
    expect(explicarSem('placa-fora-da-base', contexto)).toMatchObject({
      titulo: 'Escolha a sua placa no Meu PC',
      texto: expect.stringContaining('"Intel(R) Arc(TM) Graphics"'),
      acao: { rotulo: 'Abrir o Meu PC', aba: 'meu-pc' },
    });
    expect(explicarSem('jogo-sem-pesquisa', contexto)).toMatchObject({
      titulo: 'Valorant não está na pesquisa',
      texto: expect.stringContaining(`A pesquisa cobre ${DADOS_FPS.jogos.length} jogos`),
      acao: { aba: 'nova-rodada' },
    });
    expect(explicarSem('video-integrado', { ...contexto, placa: 'Radeon Vega 7 (Ryzen 5 5600G)' })).toMatchObject({
      titulo: 'Sem estimativa no vídeo integrado',
      texto: expect.stringContaining('Radeon Vega 7 (Ryzen 5 5600G)'),
      acao: { rotulo: 'Medir um jogo na Nova rodada' },
    });
    expect(explicarSem('minecraft', contexto).titulo).toBe('Sem estimativa no Minecraft');
    expect(explicarSem('placa-sem-indice', contexto).texto).toContain('1080p');
    expect(explicarSem('sem-bancada', contexto).acao).toBeUndefined();
  });

  it('o Cyberpunk que não entra na conta: o que o arquivo disse e o que fazer', () => {
    const rt = notaDoCyberpunk('nao-elegivel', medicao({ presetDoArquivo: 'Custom', rayTracing: true }), '1080p');
    expect(rt).toMatchObject({ titulo: 'Seu Cyberpunk não entra na conta', dica: expect.stringContaining('preset Alto, sem ray tracing') });
    expect(rt?.texto).toContain('O arquivo do teste diz preset Custom com ray tracing.');
    expect(notaDoCyberpunk('nao-elegivel', medicao({ presetDoArquivo: 'High', rayTracing: true }), '1080p')?.texto).toContain(
      'ray tracing ligado',
    );
    expect(notaDoCyberpunk('nao-elegivel', medicao({ presetDoArquivo: 'Ultra', rayTracing: false }), '1080p')?.texto).toContain(
      'preset Ultra.',
    );
    expect(notaDoCyberpunk('nao-elegivel', medicao({ origem: 'digitado' }), '1080p')?.texto).toContain('digitado');
    // O arquivo disse o preset (Alto) mas não o ray tracing: é isso que o painel diz.
    const semRt = notaDoCyberpunk('nao-elegivel', medicao({ presetDoArquivo: 'High', rayTracing: undefined }), '1080p')?.texto;
    expect(semRt).toContain('ray tracing estava ligado');
    expect(semRt).not.toContain('não diz o preset');
    expect(notaDoCyberpunk('nao-elegivel', medicao({ rayTracing: false }), '1080p')?.texto).toContain('não diz o preset.');
    // Sem nada do arquivo (só o frames.csv, ou medição de antes da 0.11.0).
    expect(notaDoCyberpunk('nao-elegivel', medicao(), '1080p')?.texto).toContain('não sabe o preset nem o ray tracing');
    expect(notaDoCyberpunk('outra-resolucao', medicao({ resolucao: '1440p' }), '1080p')?.texto).toContain('1440p');
    expect(notaDoCyberpunk('outra-placa', medicao(), '1080p')?.texto).toContain('outra placa');
    expect(notaDoCyberpunk('sem-medicao', null, '4K')?.texto).toContain('em 4K');
    expect(notaDoCyberpunk('mesmo-jogo', medicao(), '1080p')).toBeNull();
    expect(notaDoCyberpunk('poucas-placas', medicao(), '1080p')).toBeNull();
    expect(notaDoCyberpunk(null, medicao(), '1080p')).toBeNull();
  });

  it('texto e rótulo de um número publicado abaixo de 20 FPS levam a casa decimal', () => {
    const r = { tipo: 'publicado' as const, jogoId: 'x', resolucao: '4K' as const, avisoProcessador: false, fps: 12.34, fontes: 1, sites: 1, presetDiferente: false, lista: [] };
    expect(textoDaCelula(r)).toBe('12,3');
    expect(rotuloDaCelula('X', r)).toBe('X, 4K, 12,3 FPS publicado por review');
  });
});
