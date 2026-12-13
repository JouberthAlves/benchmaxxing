import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { IDS_TEMAS, TEMAS } from '../domain/temas';

/*
 * Os tokens dos temas (v0.10.0): cada tema tem o seu bloco [data-tema='x'] em tokens.css, com todos os
 * tokens (um bloco dentro de outro, como a miniatura do Meu PC, não herda nada do de fora), e o
 * contraste passa (WCAG 2.1): texto ≥ 4,5:1 sobre --bg e --panel; borda de controle ≥ 3:1.
 */

const CSS = readFileSync(path.resolve(import.meta.dirname, 'tokens.css'), 'utf8');

/** Os tokens que todo bloco de tema traz. */
const OBRIGATORIOS = [
  'color-scheme',
  '--bg',
  '--panel',
  '--chrome',
  '--sel',
  '--line',
  '--line-controle',
  '--fg',
  '--muted',
  '--brand',
  '--brand-fg',
  '--brand-hi',
  '--eu-bg',
  '--prop',
  '--peca-cpu',
  '--peca-gpu',
  '--peca-ssd',
  '--peca-ram',
  '--peca-temp',
  '--peca-outra',
  '--peca-cpu-tinta',
  '--peca-gpu-tinta',
  '--peca-ssd-tinta',
  '--peca-outra-tinta',
  '--ok',
  '--aviso',
  '--erro',
  '--sombra-lista',
  '--veu',
  '--fonte-titulo',
  '--textura',
] as const;

/** Parser simples: sem comentários, cada bloco `seletores { decl; decl }` sem chaves aninhadas. */
function blocosDosTemas(css: string): Map<string, Map<string, string>> {
  const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const temas = new Map<string, Map<string, string>>();
  for (const [, seletores = '', corpo = ''] of semComentarios.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declaracoes = new Map<string, string>();
    for (const decl of corpo.split(';')) {
      const i = decl.indexOf(':');
      if (i > 0) declaracoes.set(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
    }
    for (const seletor of seletores.split(',')) {
      const id = /^\[data-tema='([a-z]+)'\]$/.exec(seletor.trim())?.[1];
      if (id) temas.set(id, declaracoes);
    }
  }
  return temas;
}

function luminancia(hex: string): number {
  const seis = /^#([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!seis) throw new Error(`cor que não é #rrggbb: ${hex}`);
  const canais = [0, 2, 4].map((i) => parseInt(seis.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (escuro + 0.05);
}

const TEMAS_CSS = blocosDosTemas(CSS);

function token(tema: string, nome: string): string {
  const valor = TEMAS_CSS.get(tema)?.get(nome);
  if (valor === undefined) throw new Error(`${tema} sem ${nome}`);
  return valor;
}

describe('contraste (WCAG)', () => {
  it('confere com valores conhecidos', () => {
    expect(contraste('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contraste('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contraste('#ffffff', '#ffffff')).toBe(1);
  });
});

describe('tokens dos temas (v0.10.0)', () => {
  it('cada tema tem o seu bloco, e só os temas conhecidos', () => {
    expect([...TEMAS_CSS.keys()].sort()).toEqual([...IDS_TEMAS].sort());
  });

  it.each(TEMAS)('$id: o fundo da janela do Electron (temas.ts) é o --bg do tema', ({ id, fundo }) => {
    expect(fundo).toBe(token(id, '--bg'));
  });

  it.each(IDS_TEMAS)('%s traz todos os tokens obrigatórios', (tema) => {
    const faltando = OBRIGATORIOS.filter((nome) => !TEMAS_CSS.get(tema)?.has(nome));
    expect(faltando).toEqual([]);
  });

  it.each(TEMAS)('$id: color-scheme $claro', ({ id, claro }) => {
    expect(token(id, 'color-scheme')).toBe(claro ? 'light' : 'dark');
  });

  it.each(IDS_TEMAS)('%s: texto ≥ 4,5:1 sobre --bg e --panel', (tema) => {
    for (const texto of ['--fg', '--muted', '--ok', '--aviso', '--erro']) {
      for (const fundo of ['--bg', '--panel']) {
        const c = contraste(token(tema, texto), token(tema, fundo));
        expect(c, `${texto} sobre ${fundo}: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(IDS_TEMAS)('%s: --fg ≥ 4,5:1 sobre --sel (aba ativa, item escolhido)', (tema) => {
    expect(contraste(token(tema, '--fg'), token(tema, '--sel'))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(IDS_TEMAS)('%s: borda de controle ≥ 3:1 sobre --panel e --bg', (tema) => {
    for (const fundo of ['--bg', '--panel']) {
      const c = contraste(token(tema, '--line-controle'), token(tema, fundo));
      expect(c, `--line-controle sobre ${fundo}: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(3);
    }
  });

  /*
   * v0.13.0: os pares que o app usa de verdade e que o teste não via (auditoria da 0.13: o trilho da chave
   * no Padrão, a etiqueta "completa" no Claro, os nomes da linha do tempo do log, o vermelho do Mangá).
   */
  it.each(IDS_TEMAS)('%s: a chave "Dados de exemplo" na coluna das abas: trilho ≥ 3:1 sobre --chrome e o polegar ≥ 3:1 sobre o trilho (v0.13.0)', (tema) => {
    // No Mangá a coluna troca os tokens (temas.css): trilho --manga-coluna-controle, polegar --manga-coluna-fg.
    const trilho = tema === 'manga' ? token(tema, '--manga-coluna-controle') : token(tema, '--line-controle');
    const polegar = tema === 'manga' ? token(tema, '--manga-coluna-fg') : token(tema, '--fg');
    const c = contraste(trilho, token(tema, '--chrome'));
    expect(c, `trilho sobre --chrome: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(3);
    expect(contraste(polegar, trilho), 'polegar sobre o trilho').toBeGreaterThanOrEqual(3);
  });

  it.each(IDS_TEMAS)('%s: texto da coluna das abas ≥ 4,5:1 sobre --chrome e sobre a aba ativa (v0.13.0)', (tema) => {
    if (tema === 'manga') {
      // Nanquim com texto claro (temas.css); a aba ativa é papel (--panel) com texto --chrome.
      for (const texto of ['--manga-coluna-fg', '--manga-coluna-mudo']) {
        expect(contraste(token(tema, texto), token(tema, '--chrome')), texto).toBeGreaterThanOrEqual(4.5);
      }
      expect(contraste(token(tema, '--manga-coluna-fg'), token(tema, '--manga-coluna-sel'))).toBeGreaterThanOrEqual(4.5);
      expect(contraste(token(tema, '--chrome'), token(tema, '--panel'))).toBeGreaterThanOrEqual(4.5);
      return;
    }
    for (const texto of ['--fg', '--muted']) {
      const c = contraste(token(tema, texto), token(tema, '--chrome'));
      expect(c, `${texto} sobre --chrome: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(IDS_TEMAS)('%s: etiquetas (--ok, --aviso, --muted) ≥ 4,5:1 sobre --eu-bg (rodada recém-salva, v0.13.0)', (tema) => {
    for (const texto of ['--ok', '--aviso', '--muted', '--fg']) {
      const c = contraste(token(tema, texto), token(tema, '--eu-bg'));
      expect(c, `${texto} sobre --eu-bg: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(IDS_TEMAS)('%s: texto sobre a faixa proporcional do placar (--prop) e sobre --sel ≥ 4,5:1 (v0.13.0)', (tema) => {
    for (const fundo of ['--prop', '--sel']) {
      for (const texto of ['--fg', '--muted']) {
        const c = contraste(token(tema, texto), token(tema, fundo));
        expect(c, `${texto} sobre ${fundo}: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(IDS_TEMAS)('%s: o texto de destaque (--brand-hi; no Mangá o vermelho escuro) ≥ 4,5:1 sobre --panel, --prop e --eu-bg (v0.13.0)', (tema) => {
    // A build aberta no placar (--prop), o selo "bateria Blender" (card), a etiqueta da bateria (rodada recém-salva).
    const destaque = tema === 'manga' ? token(tema, '--manga-vermelho-texto') : token(tema, '--brand-hi');
    for (const fundo of ['--panel', '--prop', '--eu-bg', '--bg']) {
      const c = contraste(destaque, token(tema, fundo));
      expect(c, `destaque sobre ${fundo}: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(IDS_TEMAS)('%s: o nome do trecho na linha do tempo do log ≥ 4,5:1 sobre a faixa na cor da peça (v0.13.0)', (tema) => {
    for (const peca of ['cpu', 'gpu', 'ssd', 'outra']) {
      const c = contraste(token(tema, `--peca-${peca}-tinta`), token(tema, `--peca-${peca}`));
      expect(c, `--peca-${peca}-tinta sobre --peca-${peca}: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('a linha do tempo do log pinta o nome de cada faixa com a tinta da peça dela (NovaRodada.css, trechos.ts)', () => {
    const css = readFileSync(path.resolve(import.meta.dirname, '../screens/NovaRodada/NovaRodada.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const trechos = readFileSync(path.resolve(import.meta.dirname, '../screens/NovaRodada/trechos.ts'), 'utf8');
    const pecas = new Set([...trechos.matchAll(/cor: 'var\(--peca-([a-z]+)\)'/g)].map((m) => m[1]));
    expect(pecas.size).toBeGreaterThanOrEqual(3);
    // A faixa sem regra própria (Parado) fica na tinta do "outra"; o nome e as alças herdam a cor da faixa.
    expect(css).toMatch(/\.linha-tempo-faixa \{[^}]*color: var\(--peca-outra-tinta\)/);
    expect(css).toMatch(/\.linha-tempo-nome \{[^}]*color: inherit/);
    for (const peca of pecas) {
      if (peca === 'outra') continue;
      expect(css, peca).toMatch(new RegExp(`\\.linha-tempo-faixa\\[style\\*='--peca-${peca}'\\] \\{\\s*color: var\\(--peca-${peca}-tinta\\)`));
    }
  });

  it('Mangá: os textos em --brand-hi fora do branco puro trocam pelo vermelho escuro (temas.css, v0.13.0)', () => {
    const css = readFileSync(path.resolve(import.meta.dirname, 'temas.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const regra = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => /color:\s*var\(--manga-vermelho-texto\)/.test(m[2] ?? ''));
    const seletores = (regra?.[1] ?? '').split(',').map((x) => x.trim().replace(/\s+/g, ' '));
    for (const texto of ['.placar-botao[aria-expanded=\'true\']', '.selo-bateria', '.etiqueta--bateria', '.rodada-nova']) {
      expect(seletores, texto).toContain(`[data-tema='manga'] ${texto}`);
    }
  });

  it.each(IDS_TEMAS)('%s: a marca (foco, botão) ≥ 3:1 sobre o painel e a seleção; o texto do botão ≥ 4,5:1', (tema) => {
    expect(contraste(token(tema, '--brand'), token(tema, '--panel'))).toBeGreaterThanOrEqual(3);
    // O anel de foco dentro do segmento marcado fica sobre --sel.
    expect(contraste(token(tema, '--brand'), token(tema, '--sel'))).toBeGreaterThanOrEqual(3);
    // O texto do botão primário (15 px semibold: não é texto grande).
    expect(contraste(token(tema, '--brand-fg'), token(tema, '--brand'))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(IDS_TEMAS)('%s: o texto de destaque da sua linha ≥ 4,5:1 sobre --eu-bg', (tema) => {
    // No Mangá a sua linha usa o vermelho mais escuro (temas.css); nos outros, o --brand-hi.
    const destaque = tema === 'manga' ? token(tema, '--manga-vermelho-texto') : token(tema, '--brand-hi');
    expect(contraste(destaque, token(tema, '--eu-bg'))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(IDS_TEMAS)('%s: o texto de destaque da tela cheia do Blender (v0.12.0) ≥ 4,5:1 sobre --bg', (tema) => {
    // No Mangá a tela cheia usa o vermelho mais escuro (Blender.css): o --brand-hi fica em 4,17:1 no papel.
    const destaque = tema === 'manga' ? token(tema, '--manga-vermelho-texto') : token(tema, '--brand-hi');
    expect(contraste(destaque, token(tema, '--bg'))).toBeGreaterThanOrEqual(4.5);
  });

  it('Mangá: os textos em --brand-hi da tela cheia do Blender trocam pelo vermelho mais escuro (Blender.css)', () => {
    const css = readFileSync(path.resolve(import.meta.dirname, '../screens/NovaRodada/Blender.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const cores = new Map<string, string>();
    for (const [, seletores = '', corpo = ''] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const cor = /(?:^|;)\s*color:\s*([^;]+)/.exec(corpo)?.[1]?.trim();
      if (cor) for (const s of seletores.split(',')) cores.set(s.trim().replace(/\s+/g, ' '), cor);
    }
    for (const texto of ['.blender-tela-maxx', '.blender-cena--rodando .blender-cena-nome', '.blender-centro-dispositivo']) {
      expect(cores.get(texto), texto).toBe('var(--brand-hi)');
      expect(cores.get(`[data-tema='manga'] ${texto}`), texto).toBe('var(--manga-vermelho-texto)');
    }
  });

  it('as cores das peças: as do Padrão nos temas escuros (CPU amarela no OCCT e na Garagem); as do papel nos claros', () => {
    const PAPEL: Record<string, string> = {
      '--peca-cpu': '#c25510',
      '--peca-gpu': '#c8243c',
      '--peca-ssd': '#9a7400',
      '--peca-ram': '#6a3fd4',
      '--peca-temp': '#1a72c0',
      '--peca-outra': '#6b7178',
    };
    for (const { id, claro } of TEMAS) {
      if (claro) {
        for (const [peca, cor] of Object.entries(PAPEL)) expect(token(id, peca), `${id} ${peca}`).toBe(cor);
        continue;
      }
      const esperado = id === 'occt' || id === 'garagem' ? '#f2c14e' : '#f07a2a';
      expect(token(id, '--peca-cpu'), id).toBe(esperado);
      for (const peca of ['--peca-gpu', '--peca-ssd', '--peca-ram', '--peca-temp', '--peca-outra']) {
        expect(token(id, peca), `${id} ${peca}`).toBe(token('padrao', peca));
      }
    }
  });

  it.each(IDS_TEMAS)('%s: as cores das peças ≥ 3:1 sobre o painel (barras e linhas dos gráficos)', (tema) => {
    for (const peca of ['--peca-cpu', '--peca-gpu', '--peca-ssd', '--peca-ram', '--peca-temp', '--peca-outra']) {
      const c = contraste(token(tema, peca), token(tema, '--panel'));
      expect(c, `${peca} sobre --panel: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('os valores da tabela do spec (fundo, painel, coluna, seleção, linha, texto, apagado, marca)', () => {
    const TABELA: Record<string, string[]> = {
      // A marca do Claro é #0b7f74, não o #0e8c80 da tabela: branco sobre #0e8c80 dá 4,13:1 (< 4,5).
      claro: ['#eceef0', '#ffffff', '#e2e5e8', '#d6dade', '#c9ced3', '#16181a', '#50565d', '#0b7f74', '#ffffff', '#0b7369', '#d4efec'],
      occt: ['#1c1c1e', '#252528', '#2e2e31', '#3a3a3e', '#3a3a3e', '#f2f2f2', '#a3a3a8', '#ff6a1f', '#1f0b00', '#ff8a4c', '#3a2212'],
      cerejeira: ['#0e0b0d', '#17131a', '#120e11', '#2a2026', '#2e242a', '#f6eef2', '#b3a3ac', '#f29bb8', '#2a0a16', '#ffc2d4', '#3a1a27'],
      manga: ['#efebe2', '#ffffff', '#111111', '#e6e1d6', '#111111', '#111111', '#4d4a44', '#111111', '#ffffff', '#d7263d', '#f4d6db'],
      garagem: ['#0f1012', '#17191c', '#121316', '#26292e', '#2b2f35', '#f2f2f2', '#a7abb1', '#ff5a1f', '#1f0900', '#ff8a55', '#3a1a0e'],
      natureza: ['#0e1210', '#151b17', '#111613', '#223028', '#26322b', '#eef3ec', '#a7b3a5', '#9cc58a', '#0f1d0a', '#bfe0b0', '#22331f'],
    };
    const nomes = ['--bg', '--panel', '--chrome', '--sel', '--line', '--fg', '--muted', '--brand', '--brand-fg', '--brand-hi', '--eu-bg'];
    for (const [tema, valores] of Object.entries(TABELA)) {
      expect(nomes.map((n) => token(tema, n)), tema).toEqual(valores);
    }
  });
});

describe('v0.13.0: a faixa de abas das telas estreitas (≤ 760 px)', () => {
  const bloco = CSS.split('@media (max-width: 760px) {')[1] ?? '';
  const abas = /\n {2}\.abas \{([^}]*)\}/.exec(bloco)?.[1] ?? '';

  it('fica na ordem do HTML (o Tab anda como a tela mostra: logo, abas, chave)', () => {
    expect(abas).toContain('flex: 1 0 100%');
    expect(abas).not.toMatch(/\border:/);
  });

  it('o anel de foco das abas (2 px + 2 px de afastamento) cabe em cima e embaixo da faixa que rola', () => {
    const [cima, , baixo] = (/padding: (\d+)px (\d+)px (\d+)px;/.exec(abas) ?? []).slice(1).map(Number);
    expect(cima).toBeGreaterThanOrEqual(4);
    expect(baixo).toBeGreaterThanOrEqual(4);
  });

  it('Garagem: o fio de 4 px da aba ativa vira sublinhado (não um ponto 4×3)', () => {
    const temas = readFileSync(path.resolve(import.meta.dirname, 'temas.css'), 'utf8');
    const estreito = temas.split('@media (max-width: 760px) {').slice(1).join('');
    expect(estreito).toMatch(/\[data-tema='garagem'\] \.aba\[aria-selected='true'\]::before \{\s*width: auto;/);
  });
});
