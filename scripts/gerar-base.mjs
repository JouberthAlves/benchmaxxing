// Gera src/data/base/base.json (v0.9.0) a partir da pesquisa em docs/pesquisa-base/.
// Rodar com `npm run base` (ou `node scripts/gerar-base.mjs [pasta da pesquisa] [arquivo de saída]`).
// Node puro, sem dependência. Só lê a pesquisa; o base.json gerado vai pro git (o CI não roda isto).
//
// Saída ordenada e determinística: rodar duas vezes dá o mesmo arquivo. Nada de fontes[], observação,
// extras crus nem caminhos de snapshot: só o que o app usa.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSAO_BASE = '2026-12-08';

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

function discosDe(pesquisa, complementos) {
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
  for (const x of [...pesquisa['discos-nvme'], ...sata]) {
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

  const cpus = cpusDe(pesquisa, complementos);
  const gpus = gpusDe(pesquisa, complementos, lerEnvios(pasta));
  const igpus = igpusDe(pesquisa);
  const discos = discosDe(pesquisa, complementos);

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

  return {
    versao: VERSAO_BASE,
    ancoras,
    cpus: cpusComMetrica.sort(porId),
    gpus: gpus.filter(temMetrica).sort(porId),
    igpus: igpusComMetrica,
    discos: discos.filter((d) => d.classeMedia || temMetrica(d)).sort(porId),
  };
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
