// Gera src/data/fps/fps.json (v0.11.0, FPS estimado por jogo) a partir da pesquisa em
// docs/pesquisa-fps/verificado/. Rodar com `npm run fps` (ou
// `node scripts/gerar-fps.mjs [pasta da pesquisa] [arquivo de saída]`).
// Node puro, sem dependência. Lê a pesquisa, o src/data/base/base.json (nome da placa → id) e a lista
// de domínios de src/domain/fontesFps.ts; o fps.json gerado vai pro git (o CI não roda isto).
//
// O método (aprovado em 2026-12-09): FPS = peso do jogo (âncora, por bancada) × força da placa
// (índice relativo), com faixa de ±22% (÷ 1,22 a × 1,22). O número publicado vence a estimativa.
// - Publicado: por jogo × placa × resolução, a mediana de fontes[].fps, com a lista das fontes.
// - Bancada: o artigo (URL normalizada). Vale por jogo × resolução com 3 ou mais placas com índice;
//   a comunidade da ComputerBase fica de fora. Peso = exp(mediana(ln fps − ln índice)).
// - Índice: o da Tom's; para as outras placas, o interno (ajuste de dois fatores por resolução, posto
//   na escala da Tom's). Placa da Tom's a mais de 35% do interno usa o interno (marcada); em 4K, a que
//   tem o interno mais de 15% acima dela também.
// - Teto do processador: CS2 e PUBG em 1080p e 1440p, o maior FPS publicado.
// - Validação: cada número publicado é estimado sem ele; guarda o erro por resolução.
//
// Saída ordenada e determinística: rodar duas vezes dá o mesmo arquivo.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSAO_FPS = '2026-12-09';
/** A faixa da estimativa: fps ÷ 1,22 a fps × 1,22 (igual ao `FAIXA_FPS` do src/domain/fps.ts). */
export const FAIXA = 1.22;
/**
 * Placa da Tom's que fica mais longe que isto do índice interno (para cima ou para baixo) usa o interno.
 * Em 4K, o lado de baixo usa o `LIMITE_TOMS_ABAIXO_4K`.
 */
export const LIMITE_TOMS = 1.35;
/**
 * Em 4K o lado de baixo é mais apertado (v0.11.0): placa da Tom's com o interno mais de 15% acima dela
 * (interno ÷ Tom's > 1,15) usa o interno; para cima continua o `LIMITE_TOMS`. A lista de jogos de 4K da
 * Tom's estoura os 8 GB de VRAM; com 35% dos dois lados, parte das placas de 8 GB ficava com o valor da
 * Tom's e parte com o interno (mais alto), e a placa mais rápida saía com o índice menor que a irmã
 * mais lenta (RTX 5060 Ti 8 GB abaixo da RTX 5060). Com 1,2 ainda sobrava a RX 6650 XT (1,16) abaixo da
 * RX 6600 XT; com 1,15 as duas ficam empatadas (escolha do usuário, 2026-12-10).
 */
export const LIMITE_TOMS_ABAIXO_4K = 1.15;
/** Uma bancada só vale com pelo menos isto de placas com índice. */
export const MIN_PLACAS_BANCADA = 3;
/** A placa de referência do painel ("força da placa"). */
export const REFERENCIA = 'geforce-rtx-3060-12gb';

/**
 * Arquivo da pesquisa → jogo do app, na ordem dos `JOGOS_CONHECIDOS` (src/domain/jogos.ts). O id é o
 * `idDoJogo` do nome; o preset é o da tabela do app. O Minecraft entra só como jogo, sem dado.
 */
export const JOGOS = [
  {
    arquivo: 'fortnite',
    id: 'fortnite',
    nome: 'Fortnite',
    preset: 'Épico',
    ressalva: 'Quase tudo testado no Alto, mais leve que o Épico.',
  },
  {
    arquivo: 'cyberpunk-2077',
    id: 'cyberpunk-2077',
    nome: 'Cyberpunk 2077',
    preset: 'Alto',
    ressalva: 'Mistura o patch 1.x com o 2.x.',
  },
  { arquivo: 'pubg', id: 'pubg-battlegrounds', nome: 'PUBG: Battlegrounds', preset: 'Ultra' },
  {
    arquivo: 'warzone',
    id: 'call-of-duty-warzone',
    nome: 'Call of Duty: Warzone',
    preset: 'Alto',
    ressalva: 'Testes do Warzone 2.0 (2022–2023).',
  },
  {
    arquivo: 'cs2',
    id: 'counter-strike-2',
    nome: 'Counter-Strike 2',
    preset: 'Muito alto',
    ressalva: 'Mistura duas cenas de teste: a da TechPowerUp dá de 30% a 60% mais FPS que a da ComputerBase.',
  },
  { arquivo: 'minecraft', id: 'minecraft', nome: 'Minecraft', preset: 'Java, 16 chunks, sem shaders', semDados: true },
  { arquivo: 'death-stranding', id: 'death-stranding', nome: 'Death Stranding', preset: 'Muito alto' },
];

/** Os jogos com teto do processador (só em 1080p e 1440p). */
export const JOGOS_COM_TETO = ['counter-strike-2', 'pubg-battlegrounds'];
export const RESOLUCOES_COM_TETO = ['1080p', '1440p'];

/** Chave da resolução na pesquisa → no app. */
const RESOLUCOES = [
  ['1080p', '1080p'],
  ['1440p', '1440p'],
  ['4k', '4K'],
];

/** Limite do ajuste de dois fatores: para quando nada muda mais que isto (em ln), ou nas iterações. */
const TOLERANCIA_AJUSTE = 1e-12;
const MAX_ITERACOES = 20000;

/* ------------------------------------------------------------------ */
/* Contas                                                              */
/* ------------------------------------------------------------------ */

function arredondar(v, casas) {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}

/** Mediana (com número par de valores, a média dos dois do meio). */
export function mediana(valores) {
  if (valores.length === 0) throw new Error('Mediana de uma lista vazia.');
  const ord = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ord.length / 2);
  return ord.length % 2 === 1 ? ord[meio] : (ord[meio - 1] + ord[meio]) / 2;
}

/**
 * Mediana ponderada de `{ valor, peso }`: o valor em que o peso acumulado (do menor pro maior) passa da
 * metade; caindo exatamente na metade, a média com o próximo. Com pesos iguais, é a mediana comum.
 */
export function medianaPonderada(itens) {
  if (itens.length === 0) throw new Error('Mediana ponderada de uma lista vazia.');
  const ord = [...itens].sort((a, b) => a.valor - b.valor);
  const total = ord.reduce((s, x) => s + x.peso, 0);
  let acumulado = 0;
  for (let i = 0; i < ord.length; i++) {
    acumulado += ord[i].peso;
    if (acumulado * 2 > total) return ord[i].valor;
    if (acumulado * 2 === total && i + 1 < ord.length) return (ord[i].valor + ord[i + 1].valor) / 2;
  }
  return ord[ord.length - 1].valor;
}

/**
 * A bancada de uma fonte: o artigo, pela URL normalizada (sem esquema, `www.`, `#`, `?`, e sem o final
 * `/seite-N`, `/pageN.html`, `/N` ou `/N.html`). Páginas diferentes do mesmo artigo dão a mesma chave.
 */
export function chaveDaBancada(url) {
  const u = new URL(url);
  const caminho = u.pathname
    .replace(/\/+$/, '')
    .replace(/\/(seite-\d+|page\d+\.html|\d+|\d+\.html)$/i, '')
    .replace(/\/+$/, '');
  return `${u.hostname.toLowerCase().replace(/^www\./, '')}${caminho}`;
}

/** Fonte da comunidade da ComputerBase: não é a bancada editorial (e repete placas). */
export function ehComunidade(url) {
  return /community/i.test(url);
}

/**
 * Ajuste de dois fatores `ln fps = a[grupo] + b[placa]` por mínimos quadrados alternados (o `fit()` do
 * valida.py, até parar de mudar), com `b` centrado na média. `grupos` = lista de Map placa → ln fps
 * (um grupo = um jogo numa bancada). Grupos com menos de 2 placas não dizem nada da placa e ficam de
 * fora. Só entram as placas do componente ligado com mais placas de `preferidas` (as da Tom's): fora
 * dele não dá pra pôr na mesma escala. `inicio` (Map placa → b) só acelera; o resultado é o mesmo.
 */
export function ajustarDoisFatores(grupos, preferidas = new Set(), inicio = new Map()) {
  const validos = grupos.filter((g) => g.size >= 2);
  // Componentes ligados (união-busca; a raiz é sempre o menor id do componente).
  const pai = new Map();
  const raiz = (x) => {
    let r = x;
    while (pai.get(r) !== r) r = pai.get(r);
    while (pai.get(x) !== r) {
      const proximo = pai.get(x);
      pai.set(x, r);
      x = proximo;
    }
    return r;
  };
  for (const g of validos) {
    const ids = [...g.keys()];
    for (const id of ids) if (!pai.has(id)) pai.set(id, id);
    for (let i = 1; i < ids.length; i++) {
      const a = raiz(ids[0]);
      const b = raiz(ids[i]);
      if (a !== b) {
        if (a < b) pai.set(b, a);
        else pai.set(a, b);
      }
    }
  }
  const componentes = new Map();
  for (const id of [...pai.keys()].sort()) {
    const r = raiz(id);
    const c = componentes.get(r) ?? { raiz: r, placas: [], preferidas: 0 };
    c.placas.push(id);
    if (preferidas.has(id)) c.preferidas++;
    componentes.set(r, c);
  }
  let melhor = null;
  for (const c of componentes.values()) {
    if (
      !melhor ||
      c.preferidas > melhor.preferidas ||
      (c.preferidas === melhor.preferidas && c.placas.length > melhor.placas.length)
    ) {
      melhor = c;
    }
  }
  if (!melhor || (preferidas.size > 0 && melhor.preferidas === 0)) return new Map();

  const placas = melhor.placas;
  const posicao = new Map(placas.map((id, i) => [id, i]));
  const usados = validos.filter((g) => raiz(g.keys().next().value) === melhor.raiz);
  const gi = [];
  const xi = [];
  const y = [];
  usados.forEach((g, i) => {
    for (const id of [...g.keys()].sort()) {
      gi.push(i);
      xi.push(posicao.get(id));
      y.push(g.get(id));
    }
  });
  const nG = new Float64Array(usados.length);
  const nX = new Float64Array(placas.length);
  for (let p = 0; p < y.length; p++) {
    nG[gi[p]]++;
    nX[xi[p]]++;
  }
  let b = Float64Array.from(placas, (id) => inicio.get(id) ?? 0);
  const a = new Float64Array(usados.length);
  for (let it = 0; it < MAX_ITERACOES; it++) {
    a.fill(0);
    for (let p = 0; p < y.length; p++) a[gi[p]] += y[p] - b[xi[p]];
    for (let g = 0; g < a.length; g++) a[g] /= nG[g];
    const novo = new Float64Array(placas.length);
    for (let p = 0; p < y.length; p++) novo[xi[p]] += y[p] - a[gi[p]];
    let media = 0;
    for (let x = 0; x < novo.length; x++) {
      novo[x] /= nX[x];
      media += novo[x];
    }
    media /= novo.length;
    let mudanca = 0;
    for (let x = 0; x < novo.length; x++) {
      novo[x] -= media;
      mudanca = Math.max(mudanca, Math.abs(novo[x] - b[x]));
    }
    b = novo;
    if (mudanca < TOLERANCIA_AJUSTE) break;
  }
  return new Map(placas.map((id, i) => [id, b[i]]));
}

/** Valor do índice com 1 casa (2 abaixo de 10), como o da Tom's. */
function valorDoIndice(v) {
  return arredondar(v, v < 10 ? 2 : 1);
}

/**
 * O índice de uma resolução: o da Tom's e, para as outras placas, o interno (o ajuste posto na escala
 * da Tom's pela mediana da diferença nas placas que têm os dois). Placa da Tom's a mais de 35% do
 * interno usa o interno e guarda o valor da Tom's em `toms`. `abaixo` é o limite do lado de baixo (a
 * Tom's menor que o interno): o mesmo `LIMITE_TOMS` se ninguém passar; em 4K, quem chama passa o
 * `LIMITE_TOMS_ABAIXO_4K` (ver `limiteAbaixo`). Devolve também o ajuste (`b`).
 */
export function indiceDaResolucao(grupos, toms, inicio, abaixo = LIMITE_TOMS) {
  const b = ajustarDoisFatores(grupos, new Set(Object.keys(toms)), inicio);
  const comuns = [...b.keys()].filter((id) => toms[id] !== undefined);
  const escala = comuns.length > 0 ? mediana(comuns.map((id) => Math.log(toms[id]) - b.get(id))) : null;
  const indice = {};
  for (const id of [...new Set([...Object.keys(toms), ...b.keys()])].sort()) {
    const interno = escala !== null && b.has(id) ? Math.exp(b.get(id) + escala) : null;
    const t = toms[id];
    if (t !== undefined) {
      const lr = interno !== null ? Math.log(t / interno) : 0;
      const longe = interno !== null && (lr > Math.log(LIMITE_TOMS) || lr < -Math.log(abaixo));
      indice[id] = longe ? { valor: valorDoIndice(interno), origem: 'interno', toms: t } : { valor: t, origem: 'toms' };
    } else if (interno !== null) {
      indice[id] = { valor: valorDoIndice(interno), origem: 'interno' };
    }
  }
  return { indice, b };
}

/** O limite do lado de baixo da troca da Tom's pelo interno numa resolução do app: mais apertado em 4K. */
function limiteAbaixo(r) {
  return r === '4K' ? LIMITE_TOMS_ABAIXO_4K : LIMITE_TOMS;
}

/**
 * ln do peso de uma bancada (mediana de ln fps − ln índice nas placas dela com índice, menos `sem`) e
 * quantas placas entraram; null com menos de 3 placas com índice.
 */
function pesoDaBancada(bancada, indice, sem) {
  const difs = [];
  for (const [id, fps] of bancada.pontos) {
    if (id === sem || !indice[id]) continue;
    difs.push(Math.log(fps) - Math.log(indice[id].valor));
  }
  return difs.length >= MIN_PLACAS_BANCADA ? { log: mediana(difs), placas: difs.length } : null;
}

/** O mais frequente (empate: o menor). */
function maisFrequente(valores) {
  const contagem = new Map();
  for (const v of valores) contagem.set(v, (contagem.get(v) ?? 0) + 1);
  return [...contagem.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))[0][0];
}

function porTexto(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/* ------------------------------------------------------------------ */
/* Leitura da pesquisa                                                 */
/* ------------------------------------------------------------------ */

/** Os domínios do `DOMINIOS_FPS` no texto do src/domain/fontesFps.ts. */
export function lerDominios(texto) {
  const m = /DOMINIOS_FPS[^=]*=\s*\[([^\]]*)\]/.exec(texto);
  if (!m) throw new Error('DOMINIOS_FPS não encontrado em src/domain/fontesFps.ts.');
  const dominios = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  if (dominios.length === 0) throw new Error('DOMINIOS_FPS vazio em src/domain/fontesFps.ts.');
  return dominios;
}

function lerJson(caminho) {
  return JSON.parse(fs.readFileSync(caminho, 'utf8'));
}

/** Uma fonte da pesquisa → a do app; falha com fonte fora da lista de domínios ou sem os campos. */
function fonteDe(s, dominios, onde) {
  let u;
  try {
    u = new URL(s.url);
  } catch {
    throw new Error(`${onde}: URL inválida (${String(s.url)}).`);
  }
  if (u.protocol !== 'https:' || !dominios.includes(u.hostname.toLowerCase())) {
    throw new Error(`${onde}: fonte fora da lista de domínios de src/domain/fontesFps.ts (${s.url}).`);
  }
  if (typeof s.fps !== 'number' || !Number.isFinite(s.fps) || s.fps <= 0) throw new Error(`${onde}: fps inválido (${s.url}).`);
  if (typeof s.fonte !== 'string' || !s.fonte.trim()) throw new Error(`${onde}: fonte sem nome (${s.url}).`);
  if (typeof s.data !== 'string' || !/^\d{4}-\d{2}(-\d{2})?$/.test(s.data)) throw new Error(`${onde}: data inválida (${s.url}).`);
  return {
    site: s.fonte.replace(/\s+/g, ' ').trim(),
    url: s.url,
    data: s.data,
    fps: s.fps,
    preset: typeof s.presetDaFonte === 'string' ? s.presetDaFonte.replace(/\s+/g, ' ').trim() : '',
    presetDiferente: s.presetDiferente === true,
  };
}

/**
 * As fontes de um jogo por resolução e placa (id da base): Map res → Map placa → fonte[]. As placas
 * integradas (Vega) ficam de fora; outro nome que não casa com a base é erro.
 */
function celulasDoJogo(pesquisa, base, dominios) {
  const idDoNome = new Map(base.gpus.map((g) => [g.nome, g.id]));
  const integradas = new Set(base.igpus.map((g) => g.nome));
  const celulas = new Map(RESOLUCOES.map(([, r]) => [r, new Map()]));
  for (const p of pesquisa.placas) {
    const id = idDoNome.get(p.placa);
    const integrada = !id && (integradas.has(p.placa) || /\bvega\b/i.test(p.placa));
    if (!id && !integrada) throw new Error(`${pesquisa.jogo}: placa "${p.placa}" não está na base (src/data/base/base.json).`);
    for (const [chave, r] of RESOLUCOES) {
      const c = p.resolucoes?.[chave];
      if (!c) continue;
      if (!Array.isArray(c.fontes) || c.fontes.length === 0) throw new Error(`${pesquisa.jogo}, ${p.placa}, ${chave}: sem fontes.`);
      const fontes = c.fontes.map((s) => fonteDe(s, dominios, `${pesquisa.jogo}, ${p.placa}, ${chave}`));
      if (id) celulas.get(r).set(id, fontes);
    }
  }
  return celulas;
}

/** A fonte sem o fps (uma linha da tabela `fontes` do json), como texto pra achar a repetida. */
function chaveDaFonte(f) {
  return JSON.stringify([f.site, f.url, f.data, f.preset, f.presetDiferente]);
}

/** Ordem da tabela `fontes`: a mais nova primeiro; depois site, URL e preset. */
function porFonte(a, b) {
  return (
    porTexto(b.data, a.data) ||
    porTexto(a.site, b.site) ||
    porTexto(a.url, b.url) ||
    porTexto(a.preset, b.preset) ||
    Number(a.presetDiferente) - Number(b.presetDiferente)
  );
}

/**
 * O número publicado de uma célula: mediana das fontes, quantas, sites (hosts) distintos e a lista
 * (cada item aponta pra linha da tabela `fontes`, que tem site, URL, data e preset; o fps fica no item).
 */
function publicadoDe(fontes, posicaoDaFonte) {
  const lista = fontes
    .map((f) => ({ fonte: posicaoDaFonte.get(chaveDaFonte(f)), fps: f.fps }))
    .sort((a, b) => a.fonte - b.fonte || a.fps - b.fps);
  return {
    fps: arredondar(mediana(fontes.map((f) => f.fps)), 2),
    fontes: fontes.length,
    sites: new Set(fontes.map((f) => new URL(f.url).hostname.toLowerCase().replace(/^www\./, ''))).size,
    presetDiferente: fontes.some((f) => f.presetDiferente),
    lista,
  };
}

/** As bancadas de um jogo numa resolução (sem a comunidade da ComputerBase), por chave. */
function bancadasDe(celulas) {
  const porChave = new Map();
  for (const [id, fontes] of celulas) {
    for (const f of fontes) {
      if (ehComunidade(f.url)) continue;
      const chave = chaveDaBancada(f.url);
      const b = porChave.get(chave) ?? { chave, fontes: [], valores: new Map() };
      b.fontes.push(f);
      b.valores.set(id, [...(b.valores.get(id) ?? []), f.fps]);
      porChave.set(chave, b);
    }
  }
  return [...porChave.values()]
    .sort((a, b) => porTexto(a.chave, b.chave))
    .map((b) => ({
      chave: b.chave,
      url: maisFrequente(b.fontes.map((f) => f.url)),
      site: maisFrequente(b.fontes.map((f) => f.site)),
      data: maisFrequente(b.fontes.map((f) => f.data)),
      // Placa repetida no mesmo artigo: a mediana dos valores dela.
      pontos: new Map([...b.valores.keys()].sort().map((id) => [id, mediana(b.valores.get(id))])),
    }));
}

/** Os grupos do ajuste de uma resolução (um por jogo × bancada), com o jogo para a validação tirar a placa. */
function gruposDoAjuste(jogos, r) {
  const grupos = [];
  for (const j of jogos) {
    for (const b of j.bancadas.get(r)) {
      grupos.push({ jogo: j.id, pontos: new Map([...b.pontos].map(([id, fps]) => [id, Math.log(fps)])) });
    }
  }
  return grupos;
}

/**
 * A estimativa (sem a segunda, do Cyberpunk do usuário) de uma placa num jogo e resolução, como o app
 * faz: mediana ponderada dos pesos das bancadas × índice, cortada no teto. null sem índice ou bancada.
 */
function estimar(bancadas, indice, id, teto) {
  if (!indice[id]) return null;
  const pesos = bancadas.map((b) => pesoDaBancada(b, indice, id)).filter(Boolean);
  if (pesos.length === 0) return null;
  const log = medianaPonderada(pesos.map((p) => ({ valor: p.log, peso: p.placas })));
  const fps = Math.exp(log + Math.log(indice[id].valor));
  return teto !== undefined ? Math.min(fps, teto) : fps;
}

/** Erro mediano, p80 (dos erros absolutos) e a fração dentro da faixa de ±22% (÷ 1,22 a × 1,22). */
export function resumoDaValidacao(erros) {
  if (erros.length === 0) return { casos: 0, erroMediano: 0, p80: 0, dentro: 0 };
  const absolutos = erros.map((e) => Math.abs(e)).sort((a, b) => a - b);
  const dentro = erros.filter((e) => Math.abs(Math.log(1 + e)) <= Math.log(FAIXA) + 1e-12).length;
  return {
    casos: erros.length,
    erroMediano: arredondar(mediana(absolutos), 3),
    p80: arredondar(absolutos[Math.ceil(0.8 * absolutos.length) - 1], 3),
    dentro: arredondar(dentro / erros.length, 3),
  };
}

/* ------------------------------------------------------------------ */
/* Geração                                                             */
/* ------------------------------------------------------------------ */

/**
 * Monta os dados do FPS a partir da pasta da pesquisa, da base de peças (`{ gpus, igpus }` com id e
 * nome) e da lista de domínios aceitos. Lança erro com placa fora da base ou fonte fora da lista.
 */
export function gerarFps(pasta, base, dominios) {
  const dominiosMinusculos = dominios.map((d) => d.toLowerCase());
  const idsDaBase = new Set(base.gpus.map((g) => g.id));
  if (!idsDaBase.has(REFERENCIA)) throw new Error(`A placa de referência (${REFERENCIA}) não está na base.`);

  // Índice da Tom's: nome da base → id, e '4k' → '4K'.
  const tomsCru = lerJson(path.join(pasta, 'indice_toms.json'));
  const idDoNome = new Map(base.gpus.map((g) => [g.nome, g.id]));
  const toms = {};
  for (const [chave, r] of RESOLUCOES) {
    toms[r] = {};
    for (const [nome, valor] of Object.entries(tomsCru[chave] ?? {}).sort((a, b) => porTexto(a[0], b[0]))) {
      const id = idDoNome.get(nome);
      if (!id) throw new Error(`indice_toms.json: placa "${nome}" não está na base.`);
      if (typeof valor !== 'number' || !(valor > 0)) throw new Error(`indice_toms.json: valor inválido para "${nome}".`);
      toms[r][id] = valor;
    }
  }

  // Todos os arquivos são lidos (a lista de domínios vale pra tudo, Minecraft e integradas também).
  const jogos = JOGOS.map((j) => {
    const pesquisa = lerJson(path.join(pasta, `${j.arquivo}.verificado.json`));
    const celulas = celulasDoJogo(pesquisa, base, dominiosMinusculos);
    return {
      ...j,
      celulas,
      bancadas: new Map(RESOLUCOES.map(([, r]) => [r, bancadasDe(celulas.get(r))])),
    };
  });
  const comDados = jogos.filter((j) => !j.semDados);

  const indice = {};
  const ajuste = {};
  for (const [, r] of RESOLUCOES) {
    const { indice: i, b } = indiceDaResolucao(
      gruposDoAjuste(comDados, r).map((g) => g.pontos),
      toms[r],
      undefined,
      limiteAbaixo(r),
    );
    indice[r] = i;
    ajuste[r] = b;
  }

  // A tabela das fontes (site, URL, data e preset, sem repetir), na ordem de `porFonte`.
  const unicas = new Map();
  for (const j of comDados) {
    for (const celulas of j.celulas.values()) {
      for (const fontes of celulas.values()) {
        for (const f of fontes) {
          unicas.set(chaveDaFonte(f), { site: f.site, url: f.url, data: f.data, preset: f.preset, presetDiferente: f.presetDiferente });
        }
      }
    }
  }
  const fontes = [...unicas.values()].sort(porFonte);
  const posicaoDaFonte = new Map(fontes.map((f, i) => [chaveDaFonte(f), i]));

  const publicado = {};
  const bancadas = {};
  const teto = {};
  for (const j of comDados) {
    publicado[j.id] = {};
    bancadas[j.id] = {};
    for (const [, r] of RESOLUCOES) {
      const celulas = j.celulas.get(r);
      if (celulas.size > 0) {
        publicado[j.id][r] = Object.fromEntries(
          [...celulas.keys()].sort().map((id) => [id, publicadoDe(celulas.get(id), posicaoDaFonte)]),
        );
      }
      const validas = [];
      for (const b of j.bancadas.get(r)) {
        const p = pesoDaBancada(b, indice[r], null);
        if (p) validas.push({ url: b.url, site: b.site, data: b.data, placas: p.placas, peso: arredondar(Math.exp(p.log), 4) });
      }
      if (validas.length > 0) bancadas[j.id][r] = validas.sort((a, b) => b.placas - a.placas || porTexto(a.url, b.url));
      if (JOGOS_COM_TETO.includes(j.id) && RESOLUCOES_COM_TETO.includes(r) && publicado[j.id][r]) {
        teto[j.id] = { ...teto[j.id], [r]: Math.max(...Object.values(publicado[j.id][r]).map((p) => p.fps)) };
      }
    }
  }

  const validacao = {};
  for (const [, r] of RESOLUCOES) validacao[r] = resumoDaValidacao(errosDaValidacao(comDados, r, toms[r], ajuste[r], publicado));

  return {
    versao: VERSAO_FPS,
    referencia: REFERENCIA,
    jogos: JOGOS.map((j) => (j.ressalva ? { id: j.id, nome: j.nome, preset: j.preset, ressalva: j.ressalva } : { id: j.id, nome: j.nome, preset: j.preset })),
    indice,
    teto,
    validacao,
    bancadas,
    fontes,
    publicado,
  };
}

/**
 * Validação: tira cada número publicado (a placa sai do ajuste do índice e das bancadas daquele jogo e
 * resolução), estima como o app e devolve os erros (estimado ÷ publicado − 1). Placa que fica sem
 * índice ou sem bancada não conta. O índice refeito usa a mesma regra de troca do `gerarFps` (em 4K,
 * o `LIMITE_TOMS_ABAIXO_4K`).
 */
function errosDaValidacao(jogos, r, toms, inicio, publicado) {
  const grupos = gruposDoAjuste(jogos, r);
  const erros = [];
  for (const j of jogos) {
    const celulas = publicado[j.id][r] ?? {};
    const comTeto = JOGOS_COM_TETO.includes(j.id) && RESOLUCOES_COM_TETO.includes(r);
    for (const [id, pub] of Object.entries(celulas)) {
      const semEla = grupos.map((g) => {
        if (g.jogo !== j.id || !g.pontos.has(id)) return g.pontos;
        const pontos = new Map(g.pontos);
        pontos.delete(id);
        return pontos;
      });
      const { indice } = indiceDaResolucao(semEla, toms, inicio, limiteAbaixo(r));
      const outros = Object.entries(celulas).filter(([x]) => x !== id);
      const teto = comTeto && outros.length > 0 ? Math.max(...outros.map(([, p]) => p.fps)) : undefined;
      const fps = estimar(j.bancadas.get(r), indice, id, teto);
      if (fps !== null) erros.push(fps / pub.fps - 1);
    }
  }
  return erros;
}

/** O texto do arquivo (JSON com 1 espaço de recuo e quebra de linha no fim). */
export function textoDoFps(dados) {
  return `${JSON.stringify(dados, null, 1)}\n`;
}

function principal() {
  const raiz = path.resolve(import.meta.dirname, '..');
  const pasta = path.resolve(process.argv[2] ?? path.join(raiz, 'docs', 'pesquisa-fps', 'verificado'));
  const saida = path.resolve(process.argv[3] ?? path.join(raiz, 'src', 'data', 'fps', 'fps.json'));
  try {
    const base = lerJson(path.join(raiz, 'src', 'data', 'base', 'base.json'));
    const dominios = lerDominios(fs.readFileSync(path.join(raiz, 'src', 'domain', 'fontesFps.ts'), 'utf8'));
    const dados = gerarFps(pasta, base, dominios);
    fs.mkdirSync(path.dirname(saida), { recursive: true });
    const texto = textoDoFps(dados);
    fs.writeFileSync(saida, texto, 'utf8');
    const kb = (Buffer.byteLength(texto) / 1024).toFixed(1);
    console.log(`fps.json: ${kb} kB, versão ${dados.versao}.`);
    for (const [r, i] of Object.entries(dados.indice)) {
      const valores = Object.values(i);
      const toms = valores.filter((v) => v.origem === 'toms').length;
      const trocadas = valores.filter((v) => v.toms !== undefined).length;
      const v = dados.validacao[r];
      console.log(
        `${r}: índice em ${valores.length} de ${base.gpus.length} placas (Tom's ${toms}, interno ${valores.length - toms}, ` +
          `${trocadas} delas no lugar da Tom's); validação: ${v.casos} casos, erro mediano ` +
          `${(v.erroMediano * 100).toFixed(1)}%, p80 ${(v.p80 * 100).toFixed(1)}%, ${(v.dentro * 100).toFixed(0)}% dentro da faixa.`,
      );
    }
  } catch (erro) {
    console.error(`Erro ao gerar o FPS: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
