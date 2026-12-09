// Pontuações dos envios públicos do FurMark 2 por placa de vídeo (v0.9.1, "entre iguais").
// Rodar com `node scripts/envios-furmark.mjs <pasta dos envios> [pasta da pesquisa] [arquivo de saída]`.
// Node puro, sem dependência. Só lê: as páginas salvas da gpumagick (uma por envio, `<id>.html`) e os
// `gpus-nvidia.json`/`gpus-amd.json` da pesquisa, que dizem quais envios entraram na mediana de cada
// placa (`extras.idsEnvios` ou `extras.idsEnviosUsados`).
//
// Grava `docs/pesquisa-base/furmark-envios.json` = { "<id da GPU>": number[] } (só as pontuações, em
// ordem crescente), ordenado por id e determinístico. Antes de gravar, confere cada placa: todos os
// envios listados com página e pontuação, a quantidade igual ao `n` da pesquisa (quando ela traz) e a
// mediana igual ao valor da pesquisa (±0,5). Se algo não bater, avisa e aquela placa não entra.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Diferença aceita entre a mediana dos envios e o valor da pesquisa. */
export const TOLERANCIA_MEDIANA = 0.5;

const ARQUIVOS_GPU = ['gpus-nvidia', 'gpus-amd'];

function ler(pasta, nome) {
  return JSON.parse(fs.readFileSync(path.join(pasta, `${nome}.json`), 'utf8'));
}

function numeroOuNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** O texto da página sem as tags, com os espaços juntados. */
function textoDaPagina(html) {
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * A pontuação de uma página de envio da gpumagick (`/scores/<id>`), ou null quando a página não é a do
 * envio esperado ou não tem pontuação. Mesmo jeito de ler do parser da pesquisa (`SCORE <n>`).
 */
export function pontuacaoDoEnvio(html, idEsperado) {
  const texto = textoDaPagina(html);
  const id = /score ID: (\d+)/.exec(texto)?.[1];
  if (id === undefined || (idEsperado !== undefined && Number(id) !== Number(idEsperado))) return null;
  const pontos = Number(/SCORE (\d+)/.exec(texto)?.[1] ?? NaN);
  return Number.isFinite(pontos) && pontos > 0 ? pontos : null;
}

export function mediana(lista) {
  const s = [...lista].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return null;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** Os registros de GPU da pesquisa (o arquivo pode ser uma lista ou `{ registros: [...] }`). */
function registros(dado) {
  if (Array.isArray(dado)) return dado;
  if (dado && Array.isArray(dado.registros)) return dado.registros;
  return [];
}

/**
 * Para cada GPU da pesquisa com a lista de envios, as pontuações lidas das páginas salvas. Devolve as
 * listas que passaram na conferência (todas as páginas, a quantidade e a mediana) e os avisos de cada
 * placa que ficou de fora. Lista parcial não entra: a amostra e os quantis deixariam de ser os da
 * pesquisa, e a tela diria "(N resultados)" errado.
 */
export function enviosFurmark(pastaEnvios, pastaPesquisa) {
  const dados = {};
  const avisos = [];
  const gpus = ARQUIVOS_GPU.flatMap((nome) => registros(ler(pastaPesquisa, nome)));
  for (const g of [...gpus].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const e = g.extras ?? {};
    const ids = Array.isArray(e.idsEnvios) ? e.idsEnvios : Array.isArray(e.idsEnviosUsados) ? e.idsEnviosUsados : null;
    if (!ids || ids.length === 0) continue;
    const m = (g.metricas ?? []).find((x) => x.id === 'furmark2_gl_1080p');
    const valor = numeroOuNull(m?.valor) ?? numeroOuNull(m?.medianaProvisoria);
    if (valor === null) {
      avisos.push(`${g.id}: a pesquisa não tem o valor do FurMark 2; a placa fica de fora.`);
      continue;
    }
    const pontos = [];
    const faltando = [];
    for (const id of ids) {
      let html;
      try {
        html = fs.readFileSync(path.join(pastaEnvios, `${id}.html`), 'utf8');
      } catch {
        faltando.push(id);
        continue;
      }
      const p = pontuacaoDoEnvio(html, id);
      if (p === null) faltando.push(id);
      else pontos.push(p);
    }
    if (faltando.length > 0) {
      avisos.push(`${g.id}: ${faltando.length} de ${ids.length} envios sem página ou sem pontuação (${faltando.slice(0, 5).join(', ')}${faltando.length > 5 ? ', …' : ''}); a placa não entra.`);
      continue;
    }
    const n = numeroOuNull(m?.n);
    if (n !== null && pontos.length !== n) {
      avisos.push(`${g.id}: ${pontos.length} pontuações contra n=${n} da pesquisa; a placa não entra.`);
      continue;
    }
    const med = mediana(pontos);
    if (med === null || Math.abs(med - valor) > TOLERANCIA_MEDIANA) {
      avisos.push(`${g.id}: a mediana dos envios (${med ?? 'nenhum'}) não bate com o valor da pesquisa (${valor}); a placa não entra.`);
      continue;
    }
    dados[g.id] = pontos.sort((a, b) => a - b);
  }
  return { dados, avisos };
}

/** O texto do arquivo: uma placa por linha, ordenado por id, com quebra de linha no fim. */
export function textoDosEnvios(dados) {
  const linhas = Object.keys(dados)
    .sort()
    .map((id) => ` ${JSON.stringify(id)}: ${JSON.stringify(dados[id])}`);
  return linhas.length === 0 ? '{}\n' : `{\n${linhas.join(',\n')}\n}\n`;
}

function principal() {
  const raiz = path.resolve(import.meta.dirname, '..');
  const pastaEnvios = process.argv[2];
  if (!pastaEnvios) {
    console.error('Uso: node scripts/envios-furmark.mjs <pasta dos envios> [pasta da pesquisa] [arquivo de saída]');
    process.exit(1);
  }
  const pastaPesquisa = path.resolve(process.argv[3] ?? path.join(raiz, 'docs', 'pesquisa-base'));
  const saida = path.resolve(process.argv[4] ?? path.join(pastaPesquisa, 'furmark-envios.json'));
  try {
    const { dados, avisos } = enviosFurmark(path.resolve(pastaEnvios), pastaPesquisa);
    for (const a of avisos) console.warn(`Aviso: ${a}`);
    fs.writeFileSync(saida, textoDosEnvios(dados), 'utf8');
    const total = Object.values(dados).reduce((n, l) => n + l.length, 0);
    console.log(`furmark-envios.json: ${Object.keys(dados).length} placas, ${total} envios.`);
  } catch (erro) {
    console.error(`Erro ao ler os envios: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
