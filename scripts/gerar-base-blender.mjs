// Gera src/data/base/blender.json (v0.12.0, bateria Blender) a partir do snapshot CC0 do Open Data da
// Blender, que você baixa à mão (docs/pesquisa-blender/LEIAME.md).
// Uso: node scripts/gerar-base-blender.mjs <snapshot.jsonl> [--zip <opendata-latest.zip>] [--data AAAA-MM-DD]
//      [--saida src/data/base/blender.json] [--pesquisa docs/pesquisa-blender]
// Node puro, sem dependência. Lê o .jsonl em fluxo (é grande); o blender.json gerado vai pro git.
//
// Saída determinística: rodar duas vezes no mesmo snapshot dá os mesmos arquivos (chaves em ordem,
// nada de data/hora da geração). Os relatórios de cobertura ficam na pasta da pesquisa.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

/** A versão do Blender da bateria (igual ao VERSAO_BLENDER de src/domain/blender/tipos.ts). */
export const VERSAO_BLENDER = '4.5.0';

/** As 3 cenas do Blender Benchmark (igual ao CENAS_BLENDER de tipos.ts). */
export const CENAS = ['monster', 'junkshop', 'classroom'];

/** Os tipos de dispositivo que entram na base (CUDA e METAL ficam de fora). */
export const TIPOS_USADOS = ['CPU', 'OPTIX', 'HIP', 'ONEAPI'];

/** Os motivos de um registro do snapshot não virar execução, na ordem em que são conferidos. */
export const MOTIVOS_PULO = ['json', 'schema', 'versao', 'cenas', 'tipo', 'multiplos', 'amostras', 'sistema', 'duplicado'];

/** Execuções na mediana a partir das quais o selo é fonte única (1 a 4 = estimativa). */
export const MIN_FONTE_UNICA = 5;

/** A placa âncora da GPU (a mesma regra da 0.9.0). */
export const ID_ANCORA_GPU = 'geforce-rtx-5090';

/** As frases de "sem suporte" repetidas de tipos.ts (o script não importa TS; o teste confere que são iguais). */
export const TEXTO_IGPU_SEM_SUPORTE = 'Vídeo integrado Radeon Vega: o Blender 4.5 não renderiza nesse vídeo.';
export const TEXTO_POLARIS_SEM_SUPORTE = 'Radeon RX 500: o Blender 4.5 só renderiza em placas AMD a partir da RX 5000.';

/** As Radeon RX 500 (Polaris) da base: sem suporte no Blender 4.5. */
export const IDS_POLARIS = ['amd-radeon-rx-570', 'amd-radeon-rx-580', 'amd-radeon-rx-580-2048sp', 'amd-radeon-rx-590'];

/** Quantos nomes não casados entram no relatório de cobertura, por tipo. */
const TOPO_NAO_CASADOS = 30;

/** A marca de ordem de bytes (BOM) que às vezes vem no começo de um arquivo de texto. */
const BOM = String.fromCharCode(0xfeff);

/* ------------------------------------------------------------------ */
/* Nomes e chaves                                                      */
/* ------------------------------------------------------------------ */

/** Nome do Open Data normalizado: sem (R), (TM), ®, ™ e " (Display)", espaços juntados e aparados. */
export function normalizarNome(nome) {
  return String(nome)
    .replace(/\((?:r|tm)\)/gi, '')
    .replace(/[®™]/g, '')
    .replace(/\s*\(display\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const NUMEROS_POR_EXTENSO =
  'single|dual|triple|quad|four|six|eight|ten|twelve|fourteen|sixteen|eighteen|twenty|twenty-four|twenty-eight|thirty-two|forty-eight|sixty-four|ninety-six';

/**
 * Chave de comparação do nome de um processador: minúsculas, sem "amd " no começo e sem o fim que o
 * Windows/Linux acrescenta ("with Radeon Graphics", "8-Core Processor", "Six-Core Processor", "64-Cores",
 * "Processor"). "AMD Ryzen 7 5700X 8-Core Processor" → "ryzen 7 5700x".
 */
export function chaveCpu(nome) {
  return normalizarNome(nome)
    .toLowerCase()
    .replace(/^amd\s+/, '')
    // v1.0.0, Intel: "12th Gen Intel Core i5-12400F", "Intel Core i7-8700K CPU @ 3.70GHz",
    // "Intel Pentium CPU G4560 @ 3.50GHz" → "core i5-12400f", "core i7-8700k", "pentium g4560".
    .replace(/^\d+th gen\s+/, '')
    .replace(/^intel\s+/, '')
    .replace(/\s*@\s*[\d.]+\s*ghz$/, '')
    .replace(/\s+cpu\b/g, '')
    .replace(/\s+(?:with|w\/)\s+radeon.*$/, '')
    .replace(/\s+\d+-core processor$/, '')
    .replace(new RegExp(`\\s+(?:${NUMEROS_POR_EXTENSO})-core processor$`), '')
    .replace(/\s+\d+-cores?$/, '')
    .replace(/\s+processor$/, '')
    .trim();
}

/** Chave do nome de um processador da base: minúsculas, sem " (AF)" (o Open Data não separa o 1600 do 1600 AF). */
export function chaveCpuDaBase(nome) {
  return normalizarNome(nome)
    .toLowerCase()
    .replace(/\s*\(af\)/g, '')
    .replace(/^intel\s+/, '')
    .trim();
}

/**
 * Chave de comparação do nome de uma placa de vídeo: minúsculas, sem "nvidia ", "amd ", "intel " no
 * começo, sem " graphics" no fim e "N GB" virando "Ngb". "Intel(R) Arc(TM) A770 Graphics" → "arc a770";
 * "GeForce RTX 3060 12 GB" → "geforce rtx 3060 12gb".
 */
export function chaveGpu(nome) {
  return normalizarNome(nome)
    .toLowerCase()
    .replace(/^(?:nvidia|amd|intel)\s+/, '')
    .replace(/\s+graphics$/, '')
    .replace(/(\d+)\s*gb\b/g, '$1gb')
    .trim();
}

/** A chave da placa sem o sufixo de memória: "geforce rtx 3060 12gb" → "geforce rtx 3060" (null sem sufixo). */
export function chaveGpuSemMemoria(chave) {
  const sem = chave.replace(/\s+\d+gb$/, '');
  return sem === chave ? null : sem;
}

/** O backend do Blender pro fabricante da placa: NVIDIA → OPTIX, AMD → HIP, Intel → ONEAPI; resto null. */
export function backendDoFabricante(fabricante) {
  const f = String(fabricante ?? '').trim().toLowerCase();
  if (f === 'nvidia') return 'OPTIX';
  if (f === 'amd') return 'HIP';
  if (f === 'intel') return 'ONEAPI';
  return null;
}

/* ------------------------------------------------------------------ */
/* Contas                                                              */
/* ------------------------------------------------------------------ */

function duasCasas(v) {
  return Math.round(v * 100) / 100;
}

/** Mediana com 2 casas (lista ordenada; ímpar = o do meio; par = média dos dois do meio); lista vazia → null. */
export function mediana(lista) {
  if (lista.length === 0) return null;
  const ordenada = [...lista].sort((a, b) => a - b);
  const meio = Math.floor(ordenada.length / 2);
  const v = ordenada.length % 2 === 1 ? ordenada[meio] : (ordenada[meio - 1] + ordenada[meio]) / 2;
  return duasCasas(v);
}

function ehObjeto(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function textoDe(v) {
  return typeof v === 'string' ? v : null;
}

/* ------------------------------------------------------------------ */
/* Registro → execução                                                 */
/* ------------------------------------------------------------------ */

/**
 * O sistema de uma execução pelo `system_info.system`: Windows ou Linux. Mac (Darwin), outro sistema ou
 * sem o campo → null (a execução não entra; decisão do usuário de 2026-12-10).
 */
export function sistemaDe(texto) {
  if (typeof texto !== 'string') return null;
  if (/windows/i.test(texto)) return 'windows';
  if (/linux/i.test(texto)) return 'linux';
  return null;
}

/**
 * Um registro do snapshot (uma linha do .jsonl, como texto, ou já lida) vira uma execução completa do
 * Blender 4.5.0 (`{ id, tipo, nome, sistema, total }`) ou `{ pulado: motivo }`. `vistos` guarda os ids
 * das execuções aceitas (o id repetido é pulado como `duplicado`); só é alterado quando a execução vale.
 */
export function execucaoDoRegistro(registro, vistos = new Set()) {
  let r = registro;
  if (typeof registro === 'string') {
    try {
      r = JSON.parse(registro);
    } catch {
      return { pulado: 'json' };
    }
  }
  if (!ehObjeto(r) || r.schema_version !== 'v4' || !Array.isArray(r.data)) return { pulado: 'schema' };

  const itens = r.data.filter((x) => ehObjeto(x) && ehObjeto(x.blender_version) && x.blender_version.label === VERSAO_BLENDER);
  if (itens.length === 0) return { pulado: 'versao' };

  // Exatamente as 3 cenas, cada uma uma vez (na ordem de CENAS).
  const porCena = new Map();
  for (const x of itens) {
    const cena = ehObjeto(x.scene) ? x.scene.label : undefined;
    if (!CENAS.includes(cena) || porCena.has(cena)) return { pulado: 'cenas' };
    porCena.set(cena, x);
  }
  if (porCena.size !== CENAS.length) return { pulado: 'cenas' };
  const cenas = CENAS.map((c) => porCena.get(c));

  const tipos = new Set(cenas.map((x) => (ehObjeto(x.device_info) ? x.device_info.device_type : undefined)));
  const [tipo] = [...tipos];
  if (tipos.size !== 1 || !TIPOS_USADOS.includes(tipo)) return { pulado: 'tipo' };

  const nomes = new Set();
  for (const x of cenas) {
    const lista = x.device_info.compute_devices;
    if (!Array.isArray(lista) || lista.length !== 1 || !ehObjeto(lista[0])) return { pulado: 'multiplos' };
    const nome = textoDe(lista[0].name);
    if (nome === null || normalizarNome(nome) === '') return { pulado: 'multiplos' };
    nomes.add(normalizarNome(nome));
  }
  if (nomes.size !== 1) return { pulado: 'multiplos' };

  let soma = 0;
  for (const x of cenas) {
    const spm = ehObjeto(x.stats) ? x.stats.samples_per_minute : undefined;
    if (typeof spm !== 'number' || !Number.isFinite(spm) || spm <= 0) return { pulado: 'amostras' };
    soma += spm;
  }

  // O sistema sai do 1º item do registro (na ordem de `data`, entre os do 4.5.0), não da cena monster.
  const sistema = sistemaDe(ehObjeto(itens[0].system_info) ? itens[0].system_info.system : undefined);
  if (sistema === null) return { pulado: 'sistema' };

  const id = typeof r.id === 'string' || typeof r.id === 'number' ? String(r.id) : null;
  if (id !== null && vistos.has(id)) return { pulado: 'duplicado' };
  if (id !== null) vistos.add(id);

  return { id, tipo, nome: [...nomes][0], sistema, total: duasCasas(soma) };
}

/**
 * Junta as execuções por `tipo|nome`: a lista de totais do Windows e a do Linux. Saída em ordem de chave
 * (tipo, depois nome).
 */
export function agregar(execucoes) {
  const mapa = new Map();
  for (const e of execucoes) {
    // Só Windows e Linux (o execucaoDoRegistro já pula o resto; aqui é proteção pra quem chama direto).
    if (e.sistema !== 'windows' && e.sistema !== 'linux') continue;
    const chave = `${e.tipo}|${e.nome}`;
    let a = mapa.get(chave);
    if (!a) {
      a = { chave, tipo: e.tipo, nome: e.nome, windows: [], linux: [] };
      mapa.set(chave, a);
    }
    a[e.sistema].push(e.total);
  }
  return [...mapa.values()].sort((a, b) => comparar(a.chave, b.chave));
}

function comparar(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/* ------------------------------------------------------------------ */
/* Casamento com a base de peças                                       */
/* ------------------------------------------------------------------ */

/** Os agregados com nome igual a algum apelido (normalizado, sem diferença de maiúsculas) e do tipo pedido. */
function porApelidos(agregados, nomes, tipo) {
  const alvo = new Set(nomes.map((n) => normalizarNome(n).toLowerCase()));
  return agregados.filter((a) => a.tipo === tipo && alvo.has(a.nome.toLowerCase()));
}

function casarCpu(cpu, agregados, apelidos) {
  if (Array.isArray(apelidos[cpu.id])) return porApelidos(agregados, apelidos[cpu.id], 'CPU');
  const chave = chaveCpuDaBase(cpu.nome);
  return agregados.filter((a) => a.tipo === 'CPU' && chaveCpu(a.nome) === chave);
}

function casarGpu(gpu, agregados, apelidos) {
  const tipo = backendDoFabricante(gpu.fabricante);
  if (tipo === null) return [];
  if (Array.isArray(apelidos[gpu.id])) return porApelidos(agregados, apelidos[gpu.id], tipo);
  const doTipo = agregados.filter((a) => a.tipo === tipo);
  const chave = chaveGpu(gpu.nome);
  const iguais = doTipo.filter((a) => chaveGpu(a.nome) === chave);
  if (iguais.length > 0) return iguais;
  const semMemoria = chaveGpuSemMemoria(chave);
  return semMemoria === null ? [] : doTipo.filter((a) => chaveGpu(a.nome) === semMemoria);
}

/** Execuções de um agregado nos dois sistemas que entram (Windows + Linux). */
function totalDe(a) {
  return a.windows.length + a.linux.length;
}

/**
 * A referência de uma peça a partir dos agregados que casaram (as listas juntas antes da mediana, nunca
 * média de medianas): pelo menos 1 no Windows → mediana do Windows; senão, pelo menos 1 no Linux →
 * mediana do Linux; nada → null. Mac nunca entra (nem chega aos agregados).
 */
function referenciaDe(casados) {
  const windows = casados.flatMap((a) => a.windows);
  const linux = casados.flatMap((a) => a.linux);
  const sistema = windows.length > 0 ? 'windows' : linux.length > 0 ? 'linux' : null;
  if (sistema === null) return null;
  const usar = { lista: sistema === 'windows' ? windows : linux, sistema };
  // O nome usado: o de mais execuções no sistema usado (empate: mais execuções no total; depois o
  // primeiro em ordem alfabética).
  const principal = [...casados].sort(
    (a, b) => b[sistema].length - a[sistema].length || totalDe(b) - totalDe(a) || comparar(a.nome, b.nome),
  )[0];
  return {
    valor: mediana(usar.lista),
    amostra: usar.lista.length,
    selo: usar.lista.length >= MIN_FONTE_UNICA ? 'fonte-unica' : 'estimativa',
    sistema: usar.sistema,
    nomeOpenData: principal.nome,
  };
}

function linhaDe(peca, tipoPeca, casados, tipoDispositivo) {
  return {
    id: peca.id,
    nome: peca.nome,
    tipo: tipoPeca,
    tipoDispositivo,
    nomesOpenData: casados.map((a) => a.nome).sort(comparar),
    chaves: casados.map((a) => a.chave).sort(comparar),
    nWindows: casados.reduce((s, a) => s + a.windows.length, 0),
    nLinux: casados.reduce((s, a) => s + a.linux.length, 0),
    referencia: referenciaDe(casados),
    compartilhadaCom: [],
  };
}

/** Preenche `compartilhadaCom` das linhas que resolveram para o mesmo conjunto de nomes do Open Data. */
function marcarCompartilhadas(linhas) {
  const porConjunto = new Map();
  for (const l of linhas) {
    if (!l.referencia) continue;
    const conjunto = l.chaves.join('\n');
    porConjunto.set(conjunto, [...(porConjunto.get(conjunto) ?? []), l]);
  }
  for (const grupo of porConjunto.values()) {
    if (grupo.length < 2) continue;
    for (const l of grupo) {
      l.compartilhadaCom = grupo.filter((o) => o !== l).map((o) => o.id).sort(comparar);
      l.referencia.compartilhadaCom = l.compartilhadaCom;
    }
  }
}

function maiorFonteUnica(linhas, pular = () => false) {
  let melhor = null;
  for (const l of linhas) {
    const ref = l.referencia;
    if (!ref || ref.selo !== 'fonte-unica' || pular(l)) continue;
    if (!melhor || ref.valor > melhor.valor) melhor = { id: l.id, valor: ref.valor };
  }
  return melhor;
}

/**
 * Monta a base Blender (formato `BaseBlender` de src/domain/blender/tipos.ts) e a cobertura (pros
 * relatórios) a partir dos agregados e da base de peças. Lança erro quando falta uma âncora.
 */
export function montarBaseBlender(agregados, opcoes) {
  const { base, versao, snapshot } = opcoes;
  const apelidos = ehObjeto(opcoes.apelidos) ? opcoes.apelidos : {};
  const porId = (a, b) => comparar(a.id, b.id);
  const cpus = [...base.cpus].sort(porId);
  const gpus = [...base.gpus].sort(porId);
  const igpus = [...(base.igpus ?? [])].sort(porId);

  const semSuporteGpu = {};
  // Os vídeos integrados AMD (Vega) da base. v1.0.0: os da Intel (id "intel-…") ficam fora do mapa (a
  // nota diz "só placa dedicada", sem afirmar que o Blender não roda neles).
  // v1.1.0: os AMD RDNA (AM5, `rdna`) também ficam fora (não são Vega).
  for (const i of igpus) if (!i.id.startsWith('intel-') && i.rdna !== true) semSuporteGpu[i.id] = TEXTO_IGPU_SEM_SUPORTE;
  for (const id of IDS_POLARIS) semSuporteGpu[id] = TEXTO_POLARIS_SEM_SUPORTE;

  const linhasCpu = cpus.map((c) => ({ ...linhaDe(c, 'cpu', casarCpu(c, agregados, apelidos), 'CPU'), threadripper: c.threadripper === true }));
  // Placa sem suporte no Blender 4.5 não ganha referência (a nota usa o motivo de semSuporteGpu).
  const linhasGpu = gpus.map((g) => {
    const tipo = backendDoFabricante(g.fabricante);
    const casados = g.id in semSuporteGpu ? [] : casarGpu(g, agregados, apelidos);
    return linhaDe(g, 'gpu', casados, tipo);
  });
  marcarCompartilhadas(linhasCpu);
  marcarCompartilhadas(linhasGpu);

  // v1.0.0 (agente): a âncora continua entre os Ryzen, como a do CPU-Z na base de peças (a nota de quem
  // já mediu não muda com a entrada da Intel).
  const ancoraCpu = maiorFonteUnica(linhasCpu, (l) => l.threadripper || l.id.startsWith('intel-'));
  if (!ancoraCpu) {
    throw new Error(`Âncora CPU não existe: nenhum processador fora do Threadripper com selo fonte única (${MIN_FONTE_UNICA} execuções ou mais no sistema usado).`);
  }
  const gpuMarcada = linhasGpu.find((l) => l.id === ID_ANCORA_GPU && l.referencia?.selo === 'fonte-unica');
  const ancoraGpu = gpuMarcada ? { id: gpuMarcada.id, valor: gpuMarcada.referencia.valor } : maiorFonteUnica(linhasGpu);
  if (!ancoraGpu) {
    throw new Error(`Âncora GPU não existe: nenhuma placa de vídeo com selo fonte única (${MIN_FONTE_UNICA} execuções ou mais no sistema usado).`);
  }

  const refsCpu = {};
  for (const l of linhasCpu) if (l.referencia) refsCpu[l.id] = l.referencia;
  const refsGpu = {};
  for (const l of linhasGpu) if (l.referencia) refsGpu[l.id] = { ...l.referencia, tipoDispositivo: l.tipoDispositivo };

  const baseBlender = {
    versao,
    versaoBlender: VERSAO_BLENDER,
    snapshot: { arquivo: snapshot.arquivo, sha256: snapshot.sha256 },
    ancoras: { cpu: ancoraCpu, gpu: ancoraGpu },
    cpus: refsCpu,
    gpus: refsGpu,
    semSuporteGpu,
  };

  // Cobertura: os nomes do Open Data que nenhuma peça usou, por tipo (os mais frequentes primeiro;
  // `n` = Windows + Linux).
  const usados = new Set([...linhasCpu, ...linhasGpu].flatMap((l) => l.chaves));
  const naoCasados = {};
  for (const tipo of TIPOS_USADOS) {
    naoCasados[tipo] = agregados
      .filter((a) => a.tipo === tipo && !usados.has(a.chave))
      .map((a) => ({ nome: a.nome, n: totalDe(a), nWindows: a.windows.length, nLinux: a.linux.length }))
      .sort((a, b) => b.n - a.n || comparar(a.nome, b.nome))
      .slice(0, TOPO_NAO_CASADOS);
  }
  const idsDaBase = new Set([...cpus, ...gpus].map((p) => p.id));
  const apelidosSemPeca = Object.keys(apelidos).filter((id) => !idsDaBase.has(id)).sort(comparar);

  // A linha da cobertura, sem os campos de trabalho (chaves e threadripper).
  const limpar = (l) => ({
    id: l.id,
    nome: l.nome,
    tipo: l.tipo,
    tipoDispositivo: l.tipoDispositivo,
    nomesOpenData: l.nomesOpenData,
    nWindows: l.nWindows,
    nLinux: l.nLinux,
    referencia: l.referencia,
    compartilhadaCom: l.compartilhadaCom,
  });
  return {
    baseBlender,
    cobertura: {
      cpus: linhasCpu.map(limpar),
      gpus: linhasGpu.map(limpar),
      semSuporte: Object.keys(semSuporteGpu)
        .sort(comparar)
        .map((id) => ({ id, motivo: semSuporteGpu[id] })),
      naoCasados,
      apelidosSemPeca,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Texto dos arquivos                                                  */
/* ------------------------------------------------------------------ */

function ordenarChaves(v) {
  if (Array.isArray(v)) return v.map(ordenarChaves);
  if (!ehObjeto(v)) return v;
  return Object.fromEntries(
    Object.keys(v)
      .sort(comparar)
      .map((k) => [k, ordenarChaves(v[k])]),
  );
}

/** O texto de um JSON gerado: chaves em ordem (em todos os níveis), 2 espaços de recuo e `\n` no fim. */
export function textoDaBaseBlender(base) {
  return `${JSON.stringify(ordenarChaves(base), null, 2)}\n`;
}

function celula(v) {
  return String(v ?? '').replace(/\|/g, '\\|');
}

const NOME_SELO = { 'fonte-unica': 'fonte única', estimativa: 'estimativa' };

function tabelaDePecas(linhas) {
  const saida = [
    '| id | nome | nome no Open Data | n Windows | n Linux | valor | selo | compartilhada com |',
    '|---|---|---|---:|---:|---:|---|---|',
  ];
  for (const l of linhas) {
    const ref = l.referencia;
    const selo = ref ? `${NOME_SELO[ref.selo]}${ref.sistema === 'linux' ? ' (Linux)' : ''}` : '';
    saida.push(
      `| ${celula(l.id)} | ${celula(l.nome)} | ${celula(l.nomesOpenData.join('; '))} | ${l.nWindows} | ${l.nLinux} | ${ref ? ref.valor : ''} | ${selo} | ${celula(l.compartilhadaCom.join(', '))} |`,
    );
  }
  return saida;
}

/** O relatório de cobertura em Markdown (`cobertura-4.5.0.md`). */
export function textoDaCobertura(cobertura, baseBlender, contagens) {
  const semRef = [...cobertura.cpus, ...cobertura.gpus].filter((l) => !l.referencia && !(l.id in baseBlender.semSuporteGpu));
  const comRef = (lista) => lista.filter((l) => l.referencia).length;
  const linhas = [
    `# Cobertura da base Blender ${VERSAO_BLENDER}`,
    '',
    `Gerado por \`scripts/gerar-base-blender.mjs\` do snapshot \`${baseBlender.snapshot.arquivo}\` (Open Data de ${baseBlender.versao}, CC0).`,
    `SHA-256: \`${baseBlender.snapshot.sha256}\`.`,
    '',
    `- Registros lidos: ${contagens.registros}; execuções completas do Blender ${VERSAO_BLENDER}: ${contagens.execucoes}.`,
    `- Pulados: ${MOTIVOS_PULO.map((m) => `${m} ${contagens.pulados[m]}`).join(', ')}.`,
    `- Processadores com referência: ${comRef(cobertura.cpus)} de ${cobertura.cpus.length}; placas de vídeo: ${comRef(cobertura.gpus)} de ${cobertura.gpus.length}.`,
    `- Âncoras: CPU \`${baseBlender.ancoras.cpu.id}\` (${baseBlender.ancoras.cpu.valor}); GPU \`${baseBlender.ancoras.gpu.id}\` (${baseBlender.ancoras.gpu.valor}).`,
    '- Referência: mediana do Windows quando o modelo tem pelo menos 1 execução no Windows; senão, mediana do Linux (selo marcado "(Linux)"). Mac fica de fora.',
    '',
    '## Processadores',
    '',
    ...tabelaDePecas(cobertura.cpus),
    '',
    '## Placas de vídeo',
    '',
    ...tabelaDePecas(cobertura.gpus),
    '',
    '## Sem referência',
    '',
    ...(semRef.length > 0 ? semRef.map((l) => `- \`${l.id}\` (${celula(l.nome)})`) : ['Nenhuma peça.']),
    '',
    '## Sem suporte no Blender 4.5',
    '',
    ...cobertura.semSuporte.map((s) => `- \`${s.id}\`: ${s.motivo}`),
    '',
    '## Nomes do Open Data que não casaram (os 30 mais frequentes de cada tipo)',
    '',
  ];
  for (const tipo of TIPOS_USADOS) {
    const lista = cobertura.naoCasados[tipo];
    linhas.push(`### ${tipo}`, '');
    if (lista.length === 0) linhas.push('Nenhum.');
    else {
      linhas.push('| nome no Open Data | n Windows | n Linux |', '|---|---:|---:|');
      for (const x of lista) linhas.push(`| ${celula(x.nome)} | ${x.nWindows} | ${x.nLinux} |`);
    }
    linhas.push('');
  }
  if (cobertura.apelidosSemPeca.length > 0) {
    linhas.push(
      '## Apelidos de peças que não estão na base',
      '',
      ...cobertura.apelidosSemPeca.map((id) => `- \`${id}\``),
      '',
    );
  }
  return `${linhas.join('\n').trimEnd()}\n`;
}

/* ------------------------------------------------------------------ */
/* Arquivos                                                            */
/* ------------------------------------------------------------------ */

async function sha256DoArquivo(caminho) {
  const hash = crypto.createHash('sha256');
  for await (const pedaco of fs.createReadStream(caminho)) hash.update(pedaco);
  return hash.digest('hex');
}

/** "AAAA-MM-DD" válido (mês 01–12, dia 01–31)? */
function ehData(texto) {
  return typeof texto === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(texto);
}

/** A data do snapshot: `--data`, senão a AAAA-MM-DD do nome do .jsonl; sem as duas, erro. */
export function dataDoSnapshot(caminhoJsonl, data) {
  if (data !== undefined) {
    if (!ehData(data)) throw new Error(`A data ${data} não está no formato AAAA-MM-DD.`);
    return data;
  }
  const achada = /(\d{4}-\d{2}-\d{2})/.exec(path.basename(caminhoJsonl))?.[1];
  if (achada && ehData(achada)) return achada;
  throw new Error('Sem a data do snapshot: passe --data AAAA-MM-DD (o nome do .jsonl não tem a data).');
}

function raizDoProjeto() {
  return path.resolve(import.meta.dirname, '..');
}

/** Lê um JSON do disco, sem o BOM do começo (o Bloco de Notas e o PowerShell 5.1 às vezes gravam com BOM). */
function lerJson(caminho) {
  const texto = fs.readFileSync(caminho, 'utf8');
  return JSON.parse(texto.startsWith(BOM) ? texto.slice(1) : texto);
}

/** Lê o `apelidos.json` (`{ "apelidos": { "<id>": ["<nome no Open Data>", …] } }`); sem o arquivo, {}. */
export function lerApelidos(caminho) {
  if (!fs.existsSync(caminho)) return {};
  const dado = lerJson(caminho);
  const mapa = ehObjeto(dado) && ehObjeto(dado.apelidos) ? dado.apelidos : null;
  if (!mapa) throw new Error(`${caminho}: o formato é { "apelidos": { "<id>": ["<nome no Open Data>"] } }.`);
  for (const [id, nomes] of Object.entries(mapa)) {
    if (!Array.isArray(nomes) || !nomes.every((n) => typeof n === 'string' && n.trim() !== '')) {
      throw new Error(`${caminho}: os apelidos de ${id} têm de ser uma lista de nomes.`);
    }
  }
  return mapa;
}

/**
 * Gera a base Blender a partir do .jsonl do snapshot. Opções: `zip` (o SHA-256 sai dele), `data`,
 * `base` (base de peças; padrão src/data/base/base.json), `apelidos` (padrão o
 * docs/pesquisa-blender/apelidos.json), `saida`, `pesquisa` e `escrever` (padrão true; false nos testes).
 */
export async function gerarBaseBlender(caminhoJsonl, opcoes = {}) {
  const raiz = raizDoProjeto();
  const versao = dataDoSnapshot(caminhoJsonl, opcoes.data);
  if (!fs.existsSync(caminhoJsonl)) throw new Error(`Não achei o arquivo ${caminhoJsonl}.`);
  if (opcoes.zip !== undefined && !fs.existsSync(opcoes.zip)) throw new Error(`Não achei o arquivo ${opcoes.zip}.`);
  const base = opcoes.base ?? lerJson(path.join(raiz, 'src', 'data', 'base', 'base.json'));
  const apelidos = opcoes.apelidos ?? lerApelidos(path.join(raiz, 'docs', 'pesquisa-blender', 'apelidos.json'));

  const origem = opcoes.zip ?? caminhoJsonl;
  const snapshot = { arquivo: path.basename(origem), sha256: await sha256DoArquivo(origem) };

  const pulados = Object.fromEntries(MOTIVOS_PULO.map((m) => [m, 0]));
  const execucoes = [];
  const vistos = new Set();
  let registros = 0;
  const linhas = readline.createInterface({ input: fs.createReadStream(caminhoJsonl, 'utf8'), crlfDelay: Infinity });
  for await (const bruta of linhas) {
    const linha = bruta.startsWith(BOM) ? bruta.slice(1) : bruta;
    if (linha.trim() === '') continue;
    registros++;
    const e = execucaoDoRegistro(linha, vistos);
    if ('pulado' in e) pulados[e.pulado]++;
    else execucoes.push(e);
  }

  const agregados = agregar(execucoes);
  const { baseBlender, cobertura } = montarBaseBlender(agregados, { base, apelidos, versao, snapshot });
  const contagens = { registros, execucoes: execucoes.length, pulados };

  const relatorio = {
    proveniencia: {
      fonte: 'Blender Open Data (opendata.blender.org), snapshot CC0 baixado à mão',
      arquivo: snapshot.arquivo,
      sha256: snapshot.sha256,
      jsonl: path.basename(caminhoJsonl),
      data: versao,
      versaoBlender: VERSAO_BLENDER,
    },
    filtros: [
      "schema_version === 'v4' e data é uma lista",
      `só os itens com blender_version.label === '${VERSAO_BLENDER}'`,
      `exatamente as 3 cenas (${CENAS.join(', ')}), cada uma uma vez`,
      `o mesmo device_type nas 3, um de ${TIPOS_USADOS.join(', ')} (CUDA e METAL ficam de fora)`,
      'exatamente 1 compute_device por cena, com o mesmo nome nas 3',
      'samples_per_minute finito e maior que 0 nas 3',
      'system_info.system do 1º item do 4.5.0 é Windows ou Linux (Mac/Darwin e outros ficam de fora)',
      'id não repetido',
      'total = soma das 3 cenas (2 casas); referência = mediana do Windows quando o modelo tem pelo menos 1 execução no Windows, senão mediana do Linux',
    ],
    contagens,
    dispositivos: agregados.map((a) => ({
      tipo: a.tipo,
      nome: a.nome,
      windows: { n: a.windows.length, mediana: mediana(a.windows) },
      linux: { n: a.linux.length, mediana: mediana(a.linux) },
    })),
  };

  const texto = textoDaBaseBlender(baseBlender);
  const textoRelatorio = textoDaBaseBlender(relatorio);
  const textoCobertura = textoDaCobertura(cobertura, baseBlender, contagens);

  if (opcoes.escrever !== false) {
    const saida = path.resolve(opcoes.saida ?? path.join(raiz, 'src', 'data', 'base', 'blender.json'));
    const pesquisa = path.resolve(opcoes.pesquisa ?? path.join(raiz, 'docs', 'pesquisa-blender'));
    fs.mkdirSync(path.dirname(saida), { recursive: true });
    fs.mkdirSync(pesquisa, { recursive: true });
    fs.writeFileSync(saida, texto, 'utf8');
    fs.writeFileSync(path.join(pesquisa, `opendata-${VERSAO_BLENDER}.json`), textoRelatorio, 'utf8');
    fs.writeFileSync(path.join(pesquisa, `cobertura-${VERSAO_BLENDER}.md`), textoCobertura, 'utf8');
  }

  return { base: baseBlender, texto, relatorio, textoRelatorio, cobertura, textoCobertura, contagens };
}

/* ------------------------------------------------------------------ */
/* Linha de comando                                                    */
/* ------------------------------------------------------------------ */

const OPCOES_CLI = { '--zip': 'zip', '--data': 'data', '--saida': 'saida', '--pesquisa': 'pesquisa' };

/** Lê os argumentos da linha de comando (sem `node` e o script). Erro em opção desconhecida ou sem valor. */
export function lerArgumentos(args) {
  const saida = { jsonl: undefined };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a in OPCOES_CLI) {
      const valor = args[i + 1];
      if (valor === undefined || valor.startsWith('--')) throw new Error(`Falta o valor de ${a}.`);
      saida[OPCOES_CLI[a]] = valor;
      i++;
    } else if (a.startsWith('--')) {
      throw new Error(`Opção desconhecida: ${a}.`);
    } else if (saida.jsonl === undefined) {
      saida.jsonl = a;
    } else {
      throw new Error(`Argumento a mais: ${a}.`);
    }
  }
  if (saida.jsonl === undefined) {
    throw new Error(
      'Uso: node scripts/gerar-base-blender.mjs <snapshot.jsonl> [--zip <opendata-latest.zip>] [--data AAAA-MM-DD] [--saida src/data/base/blender.json] [--pesquisa docs/pesquisa-blender]',
    );
  }
  return saida;
}

async function principal() {
  try {
    const args = lerArgumentos(process.argv.slice(2));
    const { base, contagens } = await gerarBaseBlender(path.resolve(args.jsonl), {
      zip: args.zip === undefined ? undefined : path.resolve(args.zip),
      data: args.data,
      saida: args.saida,
      pesquisa: args.pesquisa,
    });
    const pulados = MOTIVOS_PULO.filter((m) => contagens.pulados[m] > 0).map((m) => `${m} ${contagens.pulados[m]}`);
    console.log(`Registros: ${contagens.registros}; execuções do Blender ${VERSAO_BLENDER}: ${contagens.execucoes}.`);
    console.log(`Pulados: ${pulados.length > 0 ? pulados.join(', ') : 'nenhum'}.`);
    console.log(
      `blender.json: ${Object.keys(base.cpus).length} CPUs e ${Object.keys(base.gpus).length} GPUs com referência; âncoras ${base.ancoras.cpu.id} (${base.ancoras.cpu.valor}) e ${base.ancoras.gpu.id} (${base.ancoras.gpu.valor}).`,
    );
    console.log(`Confira o relatório: docs/pesquisa-blender/cobertura-${VERSAO_BLENDER}.md (ou a pasta de --pesquisa).`);
  } catch (erro) {
    console.error(`Erro ao gerar a base Blender: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
