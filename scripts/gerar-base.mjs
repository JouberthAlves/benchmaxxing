// Gera src/data/base/base.json (v0.9.0) a partir da pesquisa em docs/pesquisa-base/ (v1.0.0: e da
// pesquisa Intel em docs/pesquisa-base/intel/, com os arquivos dos verificadores; v1.1.0: e da pesquisa
// de docs/pesquisa-base/v1.1/, com os AM5, as fontes novas dos LGA1851, as iGPUs AM5 e os SSDs PCIe 5.0).
// Rodar com `npm run base` (ou `node scripts/gerar-base.mjs [pasta da pesquisa] [arquivo de saída]`).
// Node puro, sem dependência. Só lê a pesquisa; o base.json gerado vai pro git (o CI não roda isto).
//
// Saída ordenada e determinística: rodar duas vezes dá o mesmo arquivo. Nada de fontes[], observação,
// extras crus nem caminhos de snapshot: só o que o app usa.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSAO_BASE = '2026-12-18';

const ARQUIVOS = ['cpus', 'threadripper', 'gpus-nvidia', 'gpus-amd', 'igpus', 'discos-nvme', 'discos-sata'];

/** v0.9.1 ("entre iguais"): as pontuações dos envios do FurMark 2 por GPU (scripts/envios-furmark.mjs). */
const ARQUIVO_ENVIOS = 'furmark-envios.json';
/** Placa com menos envios que isto não ganha quantis (a tela diz "Poucos resultados…"). */
export const MIN_ENVIOS_QUANTIS = 30;

/** Métrica da pesquisa → métrica do app, por tipo de peça. */
const METRICAS_CPU = { cpuz_st: 'cpuzSingle', cpuz_mt: 'cpuzMulti' };
const METRICAS_GPU = { furmark2_gl_1080p: 'furmark' };
const METRICAS_DISCO = {
  cdm_seq_q8t1_r: 'leituraSeq',
  cdm_seq_q8t1_w: 'escritaSeq',
  cdm_rnd4k_q1t1_r: 'leitura4k',
  cdm_rnd4k_q1t1_w: 'escrita4k',
};

function ler(pasta, nome) {
  return JSON.parse(fs.readFileSync(path.join(pasta, `${nome}.json`), 'utf8'));
}

function numeroOuNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Métrica da pesquisa → `MetricaBase`, ou null quando não há valor nem mediana provisória.
 * selo: estimativa (marcada ou vinda da mediana provisória); fonte única (`fonteUnica` ou 1 fonte);
 * firme (3 ou mais fontes); com 2 fontes, estimativa (decisão do usuário: menos de 3 fontes = estimativa).
 */
export function metricaDaPesquisa(m) {
  const valor = numeroOuNull(m.valor);
  const provisoria = numeroOuNull(m.medianaProvisoria);
  if (valor === null && provisoria === null) return null;
  const fontes = numeroOuNull(m.nFontesIndependentes) ?? 0;
  let selo;
  if (m.estimativa === true || valor === null) selo = 'estimativa';
  else if ((m.fonteUnica !== undefined && m.fonteUnica !== null && m.fonteUnica !== false) || fontes === 1) selo = 'fonte-unica';
  else if (fontes >= 3) selo = 'firme';
  else selo = 'estimativa';
  const saida = { valor: valor ?? provisoria, selo, fontes };
  const n = numeroOuNull(m.n);
  if (n !== null && n > 0) saida.amostra = n;
  return saida;
}

function metricasDe(item, mapa, pular = () => false) {
  const saida = {};
  for (const m of item.metricas ?? []) {
    const id = mapa[m.id];
    if (!id || pular(m)) continue;
    const metrica = metricaDaPesquisa(m);
    if (metrica) saida[id] = metrica;
  }
  // Chaves em ordem fixa (a do mapa).
  return Object.fromEntries(Object.values(mapa).filter((k) => k in saida).map((k) => [k, saida[k]]));
}

/** "AMD Ryzen 7 5700X Processor" → "Ryzen 7 5700X"; "1TB" → "1 TB"; "6GB" → "6 GB". */
export function nomeLimpo(modelo) {
  return modelo
    .replace(/\bAMD\s+/g, '')
    .replace(/\bNVIDIA\s+/g, '')
    .replace(/\s*\bProcessor\b/g, '')
    .replace(/(\d)\s*(GB|TB)\b/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "10DE-2504" → "10DE:2504". */
export function idDeHardware(texto) {
  const m = /^([0-9a-f]{4})[-:]([0-9a-f]{4})$/i.exec(String(texto).trim());
  return m ? `${m[1].toUpperCase()}:${m[2].toUpperCase()}` : null;
}

function unicos(lista) {
  const vistos = new Set();
  const saida = [];
  for (const t of lista) {
    const limpo = typeof t === 'string' ? t.replace(/\s+/g, ' ').trim() : '';
    if (!limpo || vistos.has(limpo.toLowerCase())) continue;
    vistos.add(limpo.toLowerCase());
    saida.push(limpo);
  }
  return saida;
}

/** "8 GB" → 8; "4 GB ou 8 GB (…)" → undefined (não dá pra saber qual). */
function vramDe(texto) {
  if (typeof texto !== 'string') return undefined;
  const todos = [...texto.matchAll(/(\d+)\s*GB/gi)];
  return todos.length === 1 ? Number(todos[0][1]) : undefined;
}

/** Capacidade do nome do disco, em GB ("1 TB" → 1000, "480 GB" → 480). */
function gbDoNome(nome) {
  const m = /(\d+(?:[.,]\d+)?)\s*(TB|GB)\b/i.exec(nome);
  if (!m) return undefined;
  const n = Number(m[1].replace(',', '.'));
  return m[2].toUpperCase() === 'TB' ? Math.round(n * 1000) : Math.round(n);
}

function porId(a, b) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function semVazios(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null));
}

function temMetrica(p) {
  return Object.keys(p.metricas).length > 0;
}

/* ------------------------------------------------------------------ */

function cpusDe(pesquisa, complementos) {
  const extrasCpu = complementos.cpus ?? {};
  const lista = [];
  const todos = [
    ...pesquisa.cpus.map((x) => ({ x, threadripper: false })),
    ...pesquisa.threadripper.map((x) => ({ x, threadripper: true })),
  ];
  for (const { x, threadripper } of todos) {
    const e = x.extras ?? {};
    const comp = extrasCpu[x.id] ?? {};
    // Threadripper 9960X: o "single" da pesquisa tem unidade de multi (48T). Unidade de multi no
    // single não entra (o valor certo está no multi).
    const metricas = metricasDe(x, METRICAS_CPU, (m) => m.id === 'cpuz_st' && /multi/i.test(String(m.unidade ?? '')));
    const nomeAmd = typeof e.nomeAmd === 'string' ? e.nomeAmd.replace(/\s*\bProcessor\b/g, '').replace(/\s*\(OEM Only\)/i, '') : null;
    lista.push(
      semVazios({
        id: x.id,
        nome: nomeLimpo(x.modelo),
        apelidos: unicos(nomeAmd ? [nomeAmd] : []),
        soquete: typeof e.soquete === 'string' ? e.soquete : '',
        nucleos: numeroOuNull(e.nucleos) ?? 0,
        threads: numeroOuNull(e.threads) ?? 0,
        tjmaxC: numeroOuNull(e.tjmax_c) ?? numeroOuNull(comp.tjmaxC) ?? undefined,
        tdpW: numeroOuNull(e.tdp_w) ?? numeroOuNull(comp.tdpW) ?? undefined,
        igpuId: undefined,
        threadripper: threadripper ? true : undefined,
        metricas,
      }),
    );
  }
  return lista;
}

function fabricanteDe(x) {
  if (typeof x.extras?.fabricante === 'string') return x.extras.fabricante;
  if (/^intel\b/i.test(x.modelo)) return 'Intel';
  if (/^amd\b|radeon/i.test(x.modelo)) return 'AMD';
  return 'NVIDIA';
}

/**
 * Percentil com interpolação linear entre os pontos ordenados (o mesmo da pesquisa: tipo 7, como o
 * PERCENTIL.INC do Excel), com 2 casas.
 */
export function percentil(ordenados, p) {
  const n = ordenados.length;
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  const v = ordenados[lo] + (h - lo) * (ordenados[hi] - ordenados[lo]);
  return Math.round(v * 100) / 100;
}

/**
 * Os 21 quantis (0%, 5%, …, 100%) das pontuações, ou null com menos de `MIN_ENVIOS_QUANTIS` envios
 * (ou com algo que não é pontuação na lista).
 */
export function quantisDe(pontos) {
  if (!Array.isArray(pontos) || pontos.length < MIN_ENVIOS_QUANTIS) return null;
  if (!pontos.every((p) => typeof p === 'number' && Number.isFinite(p) && p > 0)) return null;
  const ordenados = [...pontos].sort((a, b) => a - b);
  return Array.from({ length: 21 }, (_, i) => percentil(ordenados, i / 20));
}

function gpusDe(pesquisa, complementos, envios) {
  const extrasGpu = complementos.gpus ?? {};
  return [...pesquisa['gpus-nvidia'], ...pesquisa['gpus-amd']].map((x) => {
    const e = x.extras ?? {};
    const ids = [...(Array.isArray(e.deviceIds) ? e.deviceIds : []), ...(Array.isArray(e.pciDevice) ? e.pciDevice : [])];
    const quantis = quantisDe(envios[x.id]);
    return semVazios({
      id: x.id,
      nome: nomeLimpo(x.modelo),
      apelidos: unicos(ids.map(idDeHardware)),
      fabricante: fabricanteDe(x),
      vram: vramDe(e.vram),
      tbpW: numeroOuNull(extrasGpu[x.id]?.tbpW) ?? undefined,
      quantis: quantis ?? undefined,
      amostra: quantis ? envios[x.id].length : undefined,
      metricas: metricasDe(x, METRICAS_GPU),
    });
  });
}

/** As pontuações dos envios por GPU (`furmark-envios.json`), ou {} quando o arquivo não existe. */
function lerEnvios(pasta) {
  const caminho = path.join(pasta, ARQUIVO_ENVIOS);
  if (!fs.existsSync(caminho)) return {};
  const dado = JSON.parse(fs.readFileSync(caminho, 'utf8'));
  return dado && typeof dado === 'object' && !Array.isArray(dado) ? dado : {};
}

/** "AMD Radeon(TM) Graphics (2 envios aparecem como …)" / "A / B" → ["AMD Radeon(TM) Graphics", …] */
function nomesNoWindows(texto) {
  if (typeof texto !== 'string') return [];
  return texto
    .split(' / ')
    .map((t) => t.replace(/\s+\([^()]*\)\s*$/, '').trim())
    .filter(Boolean);
}

/** Nome do CPU da iGPU, sem o "with Radeon … Graphics": "AMD Ryzen 5 5600G with Radeon Graphics" → "AMD Ryzen 5 5600G". */
function cpuDaIgpu(texto) {
  return String(texto ?? '')
    .replace(/\s+(with|w\/)\s+Radeon.*$/i, '')
    .trim();
}

function igpusDe(pesquisa) {
  return pesquisa.igpus.map((x) => {
    const e = x.extras ?? {};
    const m = (x.metricas ?? []).find((y) => y.id === 'furmark2_gl_1080p');
    const umPente = numeroOuNull(m?.grupos?.umPente?.mediana);
    return semVazios({
      id: x.id,
      nome: nomeLimpo(x.modelo),
      apelidos: unicos([...nomesNoWindows(e.nomeNoWindows), typeof e.cpu === 'string' ? e.cpu : '']),
      cpu: nomeLimpo(cpuDaIgpu(e.cpu)),
      umPente: umPente ?? undefined,
      metricas: metricasDe(x, METRICAS_GPU),
    });
  });
}

/* ------------------------------------------------------------------ */
/* v1.0.0: processadores Intel                                         */
/* ------------------------------------------------------------------ */

/** A pesquisa Intel: `intel/intel-completo.json` (Codex), `intel/verificado/*.json` e `intel/ajustes.json`. */
const PASTA_INTEL = 'intel';

/** v1.0.0: vereditos dos verificadores que deixam a fonte do Codex contar (bloqueado e derrubado não contam). */
export const VEREDITOS_QUE_CONTAM = ['confirmado', 'corrigido', 'nao-aberto'];

/**
 * v1.0.0: nota de uma fonte nova que o verificador marcou para não contar: "não contar", fraca, stock não
 * confirmado, "só conta se a regra aceitar" ou memória acima da especificação.
 */
const NAO_CONTA = /n[ãa]o\s+contar|\bfraca\b|stock\s+n[ãa]o\s+confirmado|s[óo]\s+conta(r)?\s+se|acima\s+d[aeo]s?\b[^.]*especifica/iu;

/** v1.0.0: a versão do bench confirmada (17.01.64, a do app); "não informada", "não confirmada"… não contam. */
export function versaoConfirmada(texto) {
  return /^17\.01\.64\b/.test(String(texto ?? '').trim());
}

/**
 * v1.0.0: uma fonte nova dos verificadores conta? Versão 17.01.64 confirmada e sem marca de "não contar".
 * `notaDoPar`: a nota das outras entradas da mesma captura (mesmo CPU e URL), porque o verificador escreve a
 * ressalva no single e põe "Mesma captura" no multi.
 */
export function novaFonteConta(n, notaDoPar = '') {
  return (
    numeroOuNull(n?.valor) !== null &&
    n.valor > 0 &&
    versaoConfirmada(n.versaoBench) &&
    !NAO_CONTA.test(`${String(n.nota ?? '')} ${notaDoPar}`)
  );
}

/**
 * v1.0.0: o veículo de uma fonte, para contar fontes independentes. O mesmo veículo conta uma vez (o
 * Comptoir de 2022 e o de 2023, o KOCPC escrito de dois jeitos, a referência da CPUID mostrada por vários
 * sites). O CPU-Z Validator e o GPU Magick são uma fonte cada, como na base AMD (vários envios = amostra).
 * Post de fórum: cada post é de uma pessoa diferente, então é a URL.
 */
export function veiculoDaFonte(fonte, url = '') {
  const f = String(fonte ?? '').toLowerCase();
  if (/validator/.test(f)) return 'cpu-z-validator';
  if (/cpuid/.test(f)) return 'cpuid-referencia';
  if (/gpu\s*magick|gpumagick/.test(f)) return 'gpumagick';
  if (/lanoc/.test(f)) return 'lanoc';
  if (/xfastest/.test(f)) return 'xfastest';
  if (/kocpc|電腦王阿達/.test(f)) return 'kocpc';
  if (/kuaikeji|mydrivers|快科技/.test(f)) return 'mydrivers';
  if (/it之家|ithome/.test(f)) return 'ithome';
  if (/pchome/.test(f)) return 'pchome';
  if (/comptoir/.test(f)) return 'comptoir';
  if (/autobuy/.test(f)) return 'autobuy';
  if (/smartpc사랑|ilovepc/.test(f)) return 'ilovepc';
  if (/wolflsi/.test(f)) return 'wolflsi';
  if (/编程随想/.test(f)) return 'bianchengsuixiang';
  if (/zol\s+f[óo]rum/.test(f)) return `zol-forum ${url}`;
  return f.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Mediana com 2 casas (par = média dos dois do meio). */
export function medianaDe(valores) {
  const v = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(v.length / 2);
  const m = v.length % 2 === 1 ? v[meio] : (v[meio - 1] + v[meio]) / 2;
  return Math.round(m * 100) / 100;
}

/**
 * v1.0.0: os pontos que valem → `MetricaBase`. valor = mediana de todos os pontos; fontes = veículos
 * diferentes; selo pela regra da base (3+ fontes firme, 1 fonte única, 2 estimativa); amostra quando um
 * veículo deu mais de um ponto. iGPU: como as da AMD (GPU Magick), sempre estimativa e com a amostra.
 */
export function metricaIntel(pontos, igpu = false) {
  if (pontos.length === 0) return null;
  const fontes = new Set(pontos.map((p) => p.veiculo)).size;
  let selo;
  if (igpu) selo = 'estimativa';
  else if (fontes >= 3) selo = 'firme';
  else if (fontes === 1) selo = 'fonte-unica';
  else selo = 'estimativa';
  const saida = { valor: medianaDe(pontos.map((p) => p.valor)), selo, fontes };
  if (igpu || pontos.length > fontes) saida.amostra = pontos.length;
  return saida;
}

/** "Core i5-12400F" → "core-i5-12400f". */
function slug(texto) {
  return String(texto)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** "Core i5-12400F" → "intel-core-i5-12400f"; "Intel Processor 300" → "intel-processor-300". */
export function idIntel(nome) {
  const s = slug(nome);
  return s.startsWith('intel-') ? s : `intel-${s}`;
}

/**
 * O nome que o Windows dá à iGPU: "Intel UHD Graphics 770" → "Intel(R) UHD Graphics 770"; "Intel Iris Pro
 * Graphics 580" → "Intel(R) Iris(R) Pro Graphics 580"; "Intel UHD Graphics for 11th Gen Intel Processors"
 * → "Intel(R) UHD Graphics"; "Intel Graphics" (Core Ultra 200S) → "Intel(R) Graphics".
 */
export function igpuIntelNoWindows(igpu) {
  return igpuIntelCurto(igpu)
    .replace(/^Intel\s+/i, 'Intel(R) ')
    .replace(/\bIris\s+/, 'Iris(R) ');
}

/** "Intel UHD Graphics for 11th Gen Intel Processors" → "Intel UHD Graphics" (o resto fica igual). */
function igpuIntelCurto(igpu) {
  return String(igpu)
    .replace(/\s+for\s+11th\s+Gen\s+Intel\s+Processors$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lê a pesquisa Intel da pasta, ou null quando ela não existe (a mini pesquisa antiga, o CI). */
export function lerPesquisaIntel(pasta) {
  const dir = path.join(pasta, PASTA_INTEL);
  const arquivo = path.join(dir, 'intel-completo.json');
  if (!fs.existsSync(arquivo)) return null;
  const completo = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const verificados = {};
  const dirVerificado = path.join(dir, 'verificado');
  if (fs.existsSync(dirVerificado)) {
    for (const nome of fs.readdirSync(dirVerificado).filter((n) => n.endsWith('.json')).sort()) {
      const v = JSON.parse(fs.readFileSync(path.join(dirVerificado, nome), 'utf8'));
      verificados[typeof v.geracao === 'string' ? v.geracao : nome.replace(/\.json$/, '')] = v;
    }
  }
  // v1.1.0: as fontes novas de docs/pesquisa-base/v1.1/ (intel-ultra-novas.json) entram junto com as do
  // verificado do mesmo lote, sem sobrescrever o arquivo verificado (as listas se somam).
  const arquivoNovas = path.join(pasta, PASTA_V11, 'intel-ultra-novas.json');
  if (fs.existsSync(arquivoNovas)) {
    const extra = JSON.parse(fs.readFileSync(arquivoNovas, 'utf8'));
    const geracao = typeof extra.geracao === 'string' ? extra.geracao : 'intel-ultra';
    const atual = verificados[geracao] ?? {};
    verificados[geracao] = {
      ...atual,
      novasFontes: [
        ...(atual.novasFontes ?? []),
        ...(Array.isArray(extra.novasFontes) ? extra.novasFontes : []).map((n) => ({ ...n, v11: true })),
      ],
    };
  }
  const arquivoAjustes = path.join(dir, 'ajustes.json');
  const ajustes = fs.existsSync(arquivoAjustes) ? JSON.parse(fs.readFileSync(arquivoAjustes, 'utf8')) : {};
  return { lotes: Array.isArray(completo.lotes) ? completo.lotes : [], verificados, ajustes };
}

/**
 * Os pontos de uma métrica de um CPU (`cpuzSingle`, `cpuzMulti` ou `furmarkIgpu`): as fontes do Codex com
 * veredito que conta (sem veredito = não verificada, não conta; corrigido = o valor corrigido), menos as
 * excluídas nos ajustes; e as fontes novas dos verificadores que contam.
 */
function pontosIntel(cpu, campo, verificado, excluidas) {
  const vereditos = new Map((verificado.verificacoes ?? []).map((v) => [`${v.nome}|${v.campo}|${v.url}`, v]));
  const pontos = [];
  for (const f of cpu[campo]?.fontes ?? []) {
    if (excluidas.has(`${cpu.nome}|${campo}|${f.url}`)) continue;
    const v = vereditos.get(`${cpu.nome}|${campo}|${f.url}`);
    if (!v || !VEREDITOS_QUE_CONTAM.includes(v.veredito)) continue;
    const valor = v.veredito === 'corrigido' ? (numeroOuNull(v.valorCorrigido) ?? numeroOuNull(v.valor) ?? f.valor) : f.valor;
    if (numeroOuNull(valor) === null || valor <= 0) continue;
    pontos.push({ valor, veiculo: veiculoDaFonte(f.fonte, f.url) });
  }
  const novas = (verificado.novasFontes ?? []).filter((n) => n.nome === cpu.nome);
  for (const n of novas) {
    if (n.campo !== campo) continue;
    const doPar = novas
      .filter((o) => o !== n && o.url === n.url)
      .map((o) => String(o.nota ?? ''))
      .join(' ');
    if (!novaFonteConta(n, doPar)) continue;
    const veiculo = veiculoDaFonte(n.fonte, n.url);
    // v1.1.0: a fonte nova do validador entra uma vez por métrica e só se o CPU ainda não tem ponto do
    // validador (as fontes de antes continuam valendo como estavam).
    if (n.v11 === true && veiculo === 'cpu-z-validator' && pontos.some((p) => p.veiculo === veiculo)) continue;
    pontos.push({ valor: n.valor, veiculo });
  }
  return pontos;
}

/**
 * v1.1.0 (AM5): o CPU-Z Validator (valid.x86.fr e valid.cpuid.com) é um veículo e entra com um ponto só
 * por métrica: o primeiro da lista (o x86.fr, que vem antes). Os outros pontos ficam como estão.
 */
export function umPontoDoValidador(pontos) {
  let visto = false;
  return pontos.filter((p) => {
    if (p.veiculo !== 'cpu-z-validator') return true;
    if (visto) return false;
    visto = true;
    return true;
  });
}

/**
 * v1.0.0: os processadores Intel e as iGPUs deles. Entram todos os CPUs com núcleos e threads na ficha
 * (com ou sem CPU-Z); cada CPU com iGPU ganha uma iGPU da base (como as da AMD, uma por CPU), com o
 * FurMark só quando há envio que conta.
 */
export function intelDe(pesquisa) {
  const ajustes = pesquisa.ajustes ?? {};
  const fichas = ajustes.fichas ?? {};
  const soquetes = ajustes.soquetes ?? {};
  const excluidas = new Set((ajustes.fontesExcluidas ?? []).map((e) => `${e.nome}|${e.campo}|${e.url}`));
  const cpus = [];
  const igpus = [];
  for (const lote of pesquisa.lotes) {
    const verificado = pesquisa.verificados[lote.geracao] ?? {};
    for (const bruto of lote.cpus ?? []) {
      const ajuste = fichas[bruto.nome] ?? {};
      const c = { ...bruto };
      for (const campo of ['soquete', 'tjmaxC', 'tdpBaseW']) if (campo in ajuste) c[campo] = ajuste[campo];
      const nucleos = (numeroOuNull(c.nucleosP) ?? 0) + (numeroOuNull(c.nucleosE) ?? 0);
      const threads = numeroOuNull(c.threads);
      // Sem ficha (núcleos e threads desconhecidos): não entra.
      if (nucleos <= 0 || threads === null || threads <= 0) continue;
      const id = idIntel(c.nome);
      const soqueteLido = typeof c.soquete === 'string' ? c.soquete : '';
      const troca = soquetes[lote.geracao]?.[soqueteLido];
      const soquete = troca && typeof troca.para === 'string' ? troca.para : soqueteLido;
      const metricas = {};
      for (const [campo, chave] of [
        ['cpuzSingle', 'cpuzSingle'],
        ['cpuzMulti', 'cpuzMulti'],
      ]) {
        const m = metricaIntel(pontosIntel(c, campo, verificado, excluidas));
        if (m) metricas[chave] = m;
      }
      let igpuId;
      if (typeof c.igpu === 'string' && c.igpu.trim() !== '') {
        igpuId = `intel-${slug(igpuIntelCurto(c.igpu).replace(/^Intel\s+/i, ''))}-${slug(c.nome)}`;
        const furmark = metricaIntel(pontosIntel(c, 'furmarkIgpu', verificado, excluidas), true);
        igpus.push({
          id: igpuId,
          nome: `${igpuIntelCurto(c.igpu)} (${c.nome})`,
          apelidos: unicos([igpuIntelNoWindows(c.igpu), typeof c.nomeWindows === 'string' ? c.nomeWindows : '']),
          cpu: c.nome,
          metricas: furmark ? { furmark } : {},
        });
      }
      cpus.push(
        semVazios({
          id,
          nome: c.nome,
          apelidos: unicos([
            typeof c.nomeWindows === 'string' ? c.nomeWindows : '',
            /^intel\b/i.test(c.nome) ? '' : `Intel ${c.nome}`,
          ]),
          soquete,
          nucleos,
          threads,
          tjmaxC: numeroOuNull(c.tjmaxC) ?? undefined,
          tdpW: numeroOuNull(c.tdpBaseW) ?? undefined,
          igpuId,
          metricas,
        }),
      );
    }
  }
  return { cpus, igpus };
}

/* ------------------------------------------------------------------ */
/* v1.1.0: AM5, fontes novas dos LGA1851, iGPUs AM5 e SSDs PCIe 5.0    */
/* ------------------------------------------------------------------ */

/** A pesquisa da 1.1.0 (`docs/pesquisa-base/v1.1/`). */
const PASTA_V11 = 'v1.1';

/** v1.1.0: modelo com pelo menos isto de envios no grupo "2 pentes" usa a própria mediana (iGPU de 2 CUs). */
export const MIN_ENVIOS_PROPRIOS_2CU = 5;

/**
 * Lê a pesquisa da 1.1.0, ou null quando a pasta não existe (a mini pesquisa dos testes, o CI). A
 * pesquisa Intel nova (`intel-ultra-novas.json`) entra pelo `lerPesquisaIntel`.
 */
export function lerPesquisaV11(pasta) {
  const dir = path.join(pasta, PASTA_V11);
  if (!fs.existsSync(path.join(dir, 'am5-fichas.json'))) return null;
  const lerSe = (nome, padrao) => {
    const arquivo = path.join(dir, `${nome}.json`);
    return fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8')) : padrao;
  };
  const fichas = lerSe('am5-fichas', {});
  return {
    fichas: Array.isArray(fichas.cpus) ? fichas.cpus : [],
    cpuz: lerSe('am5-cpuz', []),
    igpus: lerSe('igpus-v11', []),
    discos: lerSe('discos-gen5', []),
    ajustes: lerSe('ajustes', {}),
  };
}

/** v1.1.0: o veículo de uma fonte do CPU-Z dos AM5 pela URL (o validador é um só: x86.fr e cpuid.com). */
export function veiculoDaUrl(url) {
  const host = /^https?:\/\/([^/]+)/i.exec(String(url ?? ''))?.[1]?.toLowerCase() ?? '';
  if (/(^|\.)valid\.x86\.fr$|(^|\.)valid\.cpuid\.com$/.test(host)) return 'cpu-z-validator';
  if (/(^|\.)lanoc\.org$/.test(host)) return 'lanoc';
  return host.replace(/^www\./, '');
}

/**
 * v1.1.0: os pontos que contam de uma métrica do CPU-Z de um AM5: só as fontes com papel "principal",
 * versão 17.01.64 confirmada, valor positivo e fora das excluídas nos ajustes; o validador entra uma vez.
 * O "valor" pré-calculado pela pesquisa não é usado.
 */
export function pontosAm5(modeloId, metrica, excluidas, usadas = new Set()) {
  const pontos = [];
  for (const f of metrica.fontes ?? []) {
    if (f.papel !== 'principal') continue;
    const chave = `${modeloId}|${metrica.id}|${f.url}`;
    if (excluidas.has(chave)) {
      usadas.add(chave);
      continue;
    }
    if (numeroOuNull(f.valor) === null || f.valor <= 0) continue;
    if (f.versaoConfirmada !== true) throw new Error(`${modeloId} ${metrica.id}: fonte principal sem a versão confirmada (${f.url}).`);
    pontos.push({ valor: f.valor, veiculo: veiculoDaUrl(f.url), papel: f.papel });
  }
  return umPontoDoValidador(pontos);
}

/** Nome comparável (minúsculas, sem "AMD", "Processor", "(TM)", "16-Core" e espaços duplos). */
function chaveDeNome(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .replace(/\(r\)|\(tm\)|[®™]/g, ' ')
    .replace(/\b(amd|processor)\b/g, ' ')
    .replace(/\b\d+-core\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * v1.1.0: os processadores AM5 (todos os de `am5-fichas.json` que a base ainda não tem: o 9950X3D e o
 * 9950X3D2 são as âncoras e ficam como estão), com o CPU-Z de `am5-cpuz.json` recalculado das fontes.
 */
export function am5De(v11, existentes) {
  const excluidas = new Set(
    (v11.ajustes.fontesExcluidas ?? []).map((e) => `${e.modelo}|${e.metrica}|${e.url}`),
  );
  const usadas = new Set();
  const jaNaBase = new Set();
  for (const c of existentes) for (const n of [c.nome, ...c.apelidos]) jaNaBase.add(chaveDeNome(n));
  const idsExistentes = new Set(existentes.map((c) => c.id));
  const cpuzPorId = new Map(v11.cpuz.map((x) => [x.id, x]));
  const cpus = [];
  const pulados = [];
  for (const f of v11.fichas) {
    const nome = nomeLimpo(f.nome);
    if (jaNaBase.has(chaveDeNome(f.nome)) || jaNaBase.has(chaveDeNome(nome))) {
      pulados.push(nome);
      continue;
    }
    const id = `amd-${slug(nome)}`;
    if (idsExistentes.has(id)) throw new Error(`AM5 ${nome}: o id ${id} já existe na base.`);
    idsExistentes.add(id);
    const metricas = {};
    const pesquisa = cpuzPorId.get(id);
    for (const m of pesquisa?.metricas ?? []) {
      const chave = METRICAS_CPU[m.id];
      if (!chave) continue;
      const metrica = metricaIntel(pontosAm5(id, m, excluidas, usadas));
      if (metrica) metricas[chave] = metrica;
    }
    cpus.push({
      id,
      nome,
      apelidos: unicos([f.nome.replace(/[®™]/g, '')]),
      soquete: typeof f.soquete === 'string' ? f.soquete : 'AM5',
      nucleos: numeroOuNull(f.nucleos) ?? 0,
      threads: numeroOuNull(f.threads) ?? 0,
      tjmaxC: numeroOuNull(f.tjmaxC) ?? undefined,
      tdpW: numeroOuNull(f.tdpW) ?? undefined,
      metricas: Object.fromEntries(Object.values(METRICAS_CPU).filter((k) => k in metricas).map((k) => [k, metricas[k]])),
    });
  }
  // Toda pesquisa de CPU-Z tem a sua ficha, e toda exclusão achou a fonte.
  const idsFichas = new Set(cpus.map((c) => c.id));
  for (const x of v11.cpuz) if (!idsFichas.has(x.id)) throw new Error(`am5-cpuz.json: ${x.id} sem ficha (ou é âncora).`);
  for (const chave of excluidas) if (!usadas.has(chave)) throw new Error(`ajustes.json: a fonte excluída ${chave} não existe.`);
  return { cpus, pulados };
}

/** "123:1308:2026-11-30:…" → Map(envio → pontos). */
function enviosDe(furmark) {
  const mapa = new Map();
  for (const t of Array.isArray(furmark?.envios) ? furmark.envios : []) {
    const [id, pontos] = String(t).split(':');
    const n = Number(pontos);
    if (id && Number.isFinite(n) && n > 0) mapa.set(Number(id), n);
  }
  return mapa;
}

/** As pontuações de um grupo de envios (ids), menos os excluídos; null se algum id não tem pontuação. */
function pontosDoGrupo(ids, envios, excluidos, item, usados) {
  const valores = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    const chave = `${item}|${id}`;
    if (excluidos.has(chave)) {
      usados.add(chave);
      continue;
    }
    const v = envios.get(Number(id));
    if (v === undefined) throw new Error(`igpus-v11.json: ${item}, envio ${id} sem pontuação na lista.`);
    valores.push(v);
  }
  return valores;
}

/**
 * v1.1.0: as iGPUs AM5 de `igpus-v11.json`, como as AMD de hoje (uma por processador, com o grupo
 * "2 pentes"). 2 CUs (Raphael e Granite Ridge): o modelo com 5+ envios usa a própria mediana; os outros,
 * a mediana do device. Phoenix e Phoenix 2: só com envio do próprio modelo. Sem métrica: não entra.
 * `cpus`: os processadores da base (o `cpu` da iGPU é o nome do processador da base).
 */
export function igpusAm5De(v11, cpus) {
  const excluidos = new Set((v11.ajustes.enviosExcluidos ?? []).map((e) => `${e.item}|${e.envio}`));
  const usados = new Set();
  const porNome = new Map();
  for (const c of cpus) for (const n of [c.nome, ...c.apelidos]) porNome.set(chaveDeNome(n), c);
  const lista = [];
  for (const x of v11.igpus) {
    const e = x.extras ?? {};
    if (e.soquete !== 'AM5') continue;
    const cpuLido = cpuDaIgpu(e.cpu);
    const cpu = porNome.get(chaveDeNome(cpuLido));
    if (!cpu) throw new Error(`igpus-v11.json: ${x.id} sem processador na base (${cpuLido}).`);
    const m = (x.metricas ?? []).find((y) => y.id === 'furmark2_gl_1080p') ?? {};
    const envios = enviosDe(e.furmark);
    const doisPentes = pontosDoGrupo(m.grupos?.doisPentes?.ids, envios, excluidos, x.id, usados);
    const umPente = pontosDoGrupo(m.grupos?.umPente?.ids, envios, excluidos, x.id, usados);
    // Sem exclusão, o recalculado tem de bater com o da pesquisa.
    const daPesquisa = numeroOuNull(m.valor) ?? numeroOuNull(m.medianaProvisoria);
    const semExclusao = ![...excluidos].some((k) => k.startsWith(`${x.id}|`));
    if (semExclusao && doisPentes.length > 0 && daPesquisa !== null && medianaDe(doisPentes) !== daPesquisa) {
      throw new Error(`igpus-v11.json: ${x.id}, mediana recalculada ${medianaDe(doisPentes)} ≠ ${daPesquisa}.`);
    }
    let furmark = null;
    if (e.computeUnits === 2 && doisPentes.length < MIN_ENVIOS_PROPRIOS_2CU) {
      const device = numeroOuNull(m.medianaGrupo?.valor);
      const n = numeroOuNull(m.medianaGrupo?.n);
      if (device !== null) furmark = semVazios({ valor: device, selo: 'estimativa', fontes: 1, amostra: n ?? undefined });
    } else if (doisPentes.length > 0) {
      furmark = { valor: medianaDe(doisPentes), selo: 'estimativa', fontes: 1, amostra: doisPentes.length };
    }
    if (!furmark) continue;
    const gpu = String(x.modelo ?? '').replace(/\s*\([^()]*\)\s*$/, '').trim();
    lista.push(
      semVazios({
        id: x.id,
        nome: `${gpu} (${cpu.nome})`,
        apelidos: unicos([...nomesNoWindows(e.nomeNoWindows), typeof e.cpu === 'string' ? e.cpu : '']),
        cpu: cpu.nome,
        umPente: umPente.length > 0 ? medianaDe(umPente) : undefined,
        // Os vídeos integrados AM5 (Raphael, Granite Ridge, Phoenix) são RDNA, não Vega (a bateria Blender
        // diz "só placa dedicada" em vez de "Vega").
        rdna: true,
        metricas: { furmark },
      }),
    );
  }
  for (const chave of excluidos) if (!usados.has(chave)) throw new Error(`ajustes.json: o envio excluído ${chave} não existe.`);
  return lista;
}

/**
 * v1.1.0: FurMark das iGPUs LGA1851 de `igpus-v11.json`, só para a iGPU Intel que ainda não tem a
 * métrica (as que já têm ficam como estão). Mediana dos envios, estimativa, amostra = envios.
 */
export function completarIgpusIntel(v11, igpus) {
  const excluidos = new Set((v11.ajustes.enviosExcluidos ?? []).map((e) => `${e.item}|${e.envio}`));
  const novas = new Map();
  for (const x of v11.igpus) {
    if (x.extras?.soquete !== 'LGA1851') continue;
    const pontos = [...enviosDe(x.extras.furmark)].filter(([id]) => !excluidos.has(`${x.id}|${id}`)).map(([, v]) => v);
    if (pontos.length > 0) novas.set(x.id, { valor: medianaDe(pontos), selo: 'estimativa', fontes: 1, amostra: pontos.length });
  }
  return igpus.map((i) => {
    const nova = novas.get(i.id);
    if (!nova || i.metricas.furmark) return i;
    return { ...i, metricas: { ...i.metricas, furmark: nova } };
  });
}

const CLASSES_SATA = { 'classe-sata-ssd': 'sata', 'classe-hd-7200': 'hd_7200', 'classe-hd-5400': 'hd_5400' };
const NOME_CLASSE = {
  nvme_gen3: 'Classe NVMe Gen3',
  nvme_gen4: 'Classe NVMe Gen4',
  nvme_gen5: 'Classe NVMe Gen5',
  sata: 'Classe SATA SSD',
  hd_7200: 'Classe HD 7200 rpm',
  hd_5400: 'Classe HD 5400 rpm',
};

function tipoDaClasse(classe) {
  if (classe.startsWith('nvme_')) return 'NVMe';
  if (classe === 'sata') return 'SATA SSD';
  return 'HD';
}

/**
 * v1.1.0: os códigos de modelo escritos no texto da pesquisa ("MZ-VAP2T0BW (ssd-tester)",
 * "CT2000P510SSD8 na ficha; … CT2000P510SSD5") → ["MZ-VAP2T0BW"], ["CT2000P510SSD8", "CT2000P510SSD5"].
 */
export function codigosDoDisco(texto) {
  if (typeof texto !== 'string') return [];
  return [...texto.matchAll(/(?<![\w/-])[A-Z0-9][A-Z0-9/-]{5,}(?![\w/-])/g)]
    .map((m) => m[0])
    .filter((t) => /\d/.test(t) && /[A-Z]/.test(t));
}

function discosDe(pesquisa, complementos, nvmeExtra = []) {
  const apelidosDisco = complementos.apelidosDisco ?? {};
  const sata = pesquisa['discos-sata'];
  // Classe de cada disco SATA: pelos membros das linhas "Classe …"; senão pela interface.
  const classeDoMembro = {};
  for (const x of sata) {
    const classe = CLASSES_SATA[x.id];
    if (!classe) continue;
    for (const membro of x.extras?.membros ?? []) classeDoMembro[membro] = classe;
  }
  const lista = [];
  for (const x of [...pesquisa['discos-nvme'], ...nvmeExtra, ...sata]) {
    const e = x.extras ?? {};
    const ehClasse = String(e.tipo ?? '').toLowerCase() === 'classe';
    let classe;
    if (typeof e.classe === 'string') classe = e.classe;
    else if (CLASSES_SATA[x.id]) classe = CLASSES_SATA[x.id];
    else if (classeDoMembro[x.id]) classe = classeDoMembro[x.id];
    else if (/rpm/i.test(String(e.interface ?? '')) || numeroOuNull(e.rpm) !== null) {
      const rpm = numeroOuNull(e.rpm) ?? Number(/(\d{4})\s*rpm/i.exec(String(e.interface))?.[1] ?? 7200);
      classe = rpm >= 7200 ? 'hd_7200' : 'hd_5400';
    } else classe = 'sata';
    const nome = ehClasse ? NOME_CLASSE[classe] : nomeLimpo(x.modelo);
    lista.push(
      semVazios({
        id: x.id,
        nome,
        apelidos: ehClasse
          ? []
          : unicos([
              typeof e.sku === 'string' ? e.sku : '',
              ...(Array.isArray(apelidosDisco[x.id]) ? apelidosDisco[x.id] : []),
              // v1.1.0 (discos-gen5.json): o código do modelo vem no texto, e o nome no Windows quando lido.
              ...codigosDoDisco(e.codigoModelo),
              typeof e.modeloWindows === 'string' ? e.modeloWindows : '',
            ]),
        tipo: tipoDaClasse(classe),
        classe,
        gb: ehClasse ? undefined : gbDoNome(nome),
        classeMedia: ehClasse ? true : undefined,
        metricas: metricasDe(x, METRICAS_DISCO),
      }),
    );
  }
  return lista;
}

/* ------------------------------------------------------------------ */

function maior(cpus, metrica) {
  let melhor = null;
  for (const c of cpus) {
    if (c.threadripper) continue;
    const m = c.metricas[metrica];
    if (m && (!melhor || m.valor > melhor.valor)) melhor = { id: c.id, valor: m.valor };
  }
  if (!melhor) throw new Error(`Âncora ${metrica} não existe (nenhuma CPU fora do Threadripper com ${metrica}).`);
  return melhor;
}

function ancoraMarcada(itens, extra, rotulo) {
  const achado = itens.find((x) => x.extras?.[extra]);
  if (!achado) throw new Error(`Âncora ${rotulo} não existe (nenhuma peça com extras.${extra}).`);
  return achado.id;
}

/**
 * Monta a base a partir da pasta da pesquisa. Lança erro (com a âncora que falta) se alguma âncora não
 * existir na pesquisa.
 */
export function gerarBase(pasta) {
  const pesquisa = Object.fromEntries(ARQUIVOS.map((nome) => [nome, ler(pasta, nome)]));
  const complementos = ler(pasta, 'complementos');

  const v11 = lerPesquisaV11(pasta);
  const cpus = cpusDe(pesquisa, complementos);
  const gpus = gpusDe(pesquisa, complementos, lerEnvios(pasta));
  const igpus = igpusDe(pesquisa);
  const discos = discosDe(pesquisa, complementos, v11 ? v11.discos : []);

  // Conferência pedida pelo spec: nenhum single com unidade de multi entrou.
  for (const x of pesquisa.threadripper) {
    const st = (x.metricas ?? []).find((m) => m.id === 'cpuz_st');
    if (st && /multi/i.test(String(st.unidade ?? ''))) {
      const cpu = cpus.find((c) => c.id === x.id);
      if (cpu?.metricas.cpuzSingle) throw new Error(`${x.id}: single com unidade de multi entrou na base.`);
    }
  }

  // Âncoras (calculadas, nunca digitadas).
  const idGpu = ancoraMarcada(pesquisa['gpus-nvidia'].concat(pesquisa['gpus-amd']), 'ancoraGpu', 'furmark');
  const idDisco = ancoraMarcada(pesquisa['discos-nvme'].concat(pesquisa['discos-sata']), 'ancoraDisco', 'disco');
  const gpuAncora = gpus.find((g) => g.id === idGpu);
  if (!gpuAncora?.metricas.furmark) throw new Error(`Âncora furmark (${idGpu}) sem a métrica furmark.`);
  const discoAncora = discos.find((d) => d.id === idDisco);
  const md = discoAncora?.metricas ?? {};
  if (!md.leituraSeq || !md.escritaSeq || !md.leitura4k || !md.escrita4k) {
    throw new Error(`Âncora disco (${idDisco}) sem as 4 métricas do CrystalDiskMark.`);
  }
  const ancoras = {
    cpuzSingle: maior(cpus, 'cpuzSingle'),
    cpuzMulti: maior(cpus, 'cpuzMulti'),
    furmark: { id: idGpu, valor: gpuAncora.metricas.furmark.valor },
    disco: {
      id: idDisco,
      leituraSeq: md.leituraSeq.valor,
      escritaSeq: md.escritaSeq.valor,
      leitura4k: md.leitura4k.valor,
      escrita4k: md.escrita4k.valor,
    },
  };

  // Só entram peças com ao menos uma métrica (e as linhas "Classe …" dos discos).
  const igpusComMetrica = igpus.filter(temMetrica).sort(porId);
  const cpusComMetrica = cpus.filter(temMetrica).map((c) => {
    // iGPU do CPU: a da base cujo CPU tem o mesmo nome.
    const igpu = igpusComMetrica.find((i) => i.cpu.toLowerCase() === c.nome.toLowerCase());
    if (!igpu) return c;
    const { metricas, ...resto } = c;
    return { ...resto, igpuId: igpu.id, metricas };
  });

  // v1.0.0: os processadores Intel (todos, com ou sem CPU-Z) e as iGPUs deles. As âncoras acima já
  // saíram, só dos Ryzen (decisão do agente: a nota de quem já mediu não muda com a entrada da Intel).
  const intel = lerPesquisaIntel(pasta);
  const daIntel = intel ? intelDe(intel) : { cpus: [], igpus: [] };

  // v1.1.0: os AM5 (todos, com ou sem CPU-Z, menos as âncoras, que ficam como estão) e as iGPUs deles; o
  // FurMark das iGPUs LGA1851 que ainda não tinham. As âncoras acima já saíram (não mudam).
  let am5 = [];
  let igpusAm5 = [];
  let igpusIntel = daIntel.igpus;
  if (v11) {
    am5 = am5De(v11, cpusComMetrica).cpus;
    igpusAm5 = igpusAm5De(v11, [...cpusComMetrica, ...am5]);
    am5 = am5.map((c) => {
      const igpu = igpusAm5.find((i) => i.cpu === c.nome);
      if (!igpu) return semVazios(c);
      const { metricas, ...resto } = c;
      return semVazios({ ...resto, igpuId: igpu.id, metricas });
    });
    igpusIntel = completarIgpusIntel(v11, daIntel.igpus);
  }

  const base = {
    versao: VERSAO_BASE,
    ancoras,
    cpus: [...cpusComMetrica, ...daIntel.cpus, ...am5].sort(porId),
    gpus: gpus.filter(temMetrica).sort(porId),
    igpus: [...igpusComMetrica, ...igpusIntel, ...igpusAm5].sort(porId),
    discos: discos.filter((d) => d.classeMedia || temMetrica(d)).sort(porId),
  };
  // Ids únicos na base inteira (o app procura peça pelo id).
  const ids = [base.cpus, base.gpus, base.igpus, base.discos].flatMap((l) => l.map((p) => p.id));
  const repetido = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repetido) throw new Error(`Id repetido na base: ${repetido}.`);
  return base;
}

/** O texto do arquivo (JSON com 1 espaço de recuo e quebra de linha no fim). */
export function textoDaBase(base) {
  return `${JSON.stringify(base, null, 1)}\n`;
}

function principal() {
  const raiz = path.resolve(import.meta.dirname, '..');
  const pasta = path.resolve(process.argv[2] ?? path.join(raiz, 'docs', 'pesquisa-base'));
  const saida = path.resolve(process.argv[3] ?? path.join(raiz, 'src', 'data', 'base', 'base.json'));
  try {
    const base = gerarBase(pasta);
    fs.mkdirSync(path.dirname(saida), { recursive: true });
    const texto = textoDaBase(base);
    fs.writeFileSync(saida, texto, 'utf8');
    const kb = (Buffer.byteLength(texto) / 1024).toFixed(1);
    console.log(
      `base.json: ${base.cpus.length} CPUs, ${base.gpus.length} GPUs, ${base.igpus.length} iGPUs, ${base.discos.length} discos (${kb} kB).`,
    );
  } catch (erro) {
    console.error(`Erro ao gerar a base: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
