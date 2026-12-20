// v1.4.0: monta a extensão do Claude Desktop (out-mcp/benchmaxxing.mcpb) a partir do servidor MCP já
// gerado pelo `vite build --config vite.mcp.config.mts` (out-mcp/server/index.cjs). Copia o
// mcp/manifest.json (com a versão do package.json), o ícone do app e o servidor pra out-mcp/pacote/ e
// roda o `mcpb pack` (do @anthropic-ai/mcpb, que valida o manifest antes). `npm run mcp` faz os dois
// passos; o Forge roda o `npm run mcp` antes de empacotar o app.
// Também gera o THIRD_PARTY_NOTICES.txt ao lado do index.cjs (em out-mcp/server/, que vai pro resources/
// do app, e dentro do .mcpb): o nome, a versão e o texto da licença de cada biblioteca que o Vite pôs no
// arquivo (as bibliotecas não trazem comentário /*! @license */, então o aviso vai num arquivo à parte).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const saida = path.join(raiz, 'out-mcp');
const servidor = path.join(saida, 'server', 'index.cjs');
const pacote = path.join(saida, 'pacote');
const extensao = path.join(saida, 'benchmaxxing.mcpb');
const cli = path.join(raiz, 'node_modules', '@anthropic-ai', 'mcpb', 'dist', 'cli', 'cli.js');

function falhar(mensagem) {
  console.error(`empacotar-mcpb: ${mensagem}`);
  process.exit(1);
}

if (!fs.existsSync(servidor)) falhar('falta out-mcp/server/index.cjs (rode antes: vite build --config vite.mcp.config.mts)');
if (!fs.existsSync(cli)) falhar('falta o @anthropic-ai/mcpb (rode npm install)');

/**
 * As pastas das bibliotecas que foram pro index.cjs, pelas marcas `// node_modules/…` que o Vite deixa
 * antes de cada módulo (a mais funda: `ajv-formats/node_modules/ajv` é outra cópia do ajv).
 */
function bibliotecasDoServidor(codigo) {
  const pastas = new Set();
  for (const [, caminho] of codigo.matchAll(/^\/\/ (node_modules\/\S+)$/gm)) {
    const raizDoPacote = /^((?:node_modules\/(?:@[^/]+\/)?[^/]+\/)+)/.exec(caminho);
    if (raizDoPacote) pastas.add(raizDoPacote[1].slice(0, -1));
  }
  return [...pastas].sort();
}

/** O THIRD_PARTY_NOTICES.txt: cada biblioteca com o texto da licença dela. Falta o LICENSE: para. */
function avisosDeTerceiros(codigo) {
  const pastas = bibliotecasDoServidor(codigo);
  if (pastas.length === 0) falhar('nenhuma biblioteca marcada no index.cjs (o Vite mudou as marcas // node_modules/…?)');
  const partes = pastas.map((rel) => {
    const pasta = path.join(raiz, rel);
    const pkg = JSON.parse(fs.readFileSync(path.join(pasta, 'package.json'), 'utf8'));
    const arquivo = fs.readdirSync(pasta).find((n) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(n));
    if (!arquivo) falhar(`falta o arquivo de licença de ${pkg.name} (${rel})`);
    const texto = fs.readFileSync(path.join(pasta, arquivo), 'utf8').replace(/\r\n/g, '\n').trim();
    return `${pkg.name} ${pkg.version} (${pkg.license ?? 'licença no texto abaixo'})\n${rel}\n\n${texto}\n`;
  });
  const cabecalho =
    'Benchmaxxing: servidor MCP (server/index.cjs)\n\n' +
    'Este arquivo leva dentro as bibliotecas abaixo. Cada uma vem com o aviso de copyright e o texto da\n' +
    'licença dela, como as licenças pedem nas cópias e na distribuição em forma binária.\n';
  return [cabecalho, ...partes].join(`\n${'='.repeat(78)}\n\n`);
}

const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(raiz, 'mcp', 'manifest.json'), 'utf8'));
manifest.version = version;

fs.rmSync(pacote, { recursive: true, force: true });
fs.mkdirSync(path.join(pacote, 'server'), { recursive: true });
fs.writeFileSync(path.join(pacote, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
// O mcpb só aceita ícone PNG e recomenda 512 px: o ícone do app com a água parada, sem fundo.
fs.copyFileSync(path.join(raiz, 'docs', 'logo', 'benchmaxxing-icon-agua-512.png'), path.join(pacote, 'icon.png'));
fs.copyFileSync(servidor, path.join(pacote, 'server', 'index.cjs'));
const avisos = avisosDeTerceiros(fs.readFileSync(servidor, 'utf8'));
fs.writeFileSync(path.join(saida, 'server', 'THIRD_PARTY_NOTICES.txt'), avisos);
fs.writeFileSync(path.join(pacote, 'server', 'THIRD_PARTY_NOTICES.txt'), avisos);
fs.rmSync(extensao, { force: true });

const r = spawnSync(process.execPath, [cli, 'pack', pacote, extensao], { cwd: raiz, stdio: 'inherit' });
if (r.status !== 0) falhar(`o mcpb pack terminou com o código ${r.status ?? 'nenhum'}`);
if (!fs.existsSync(extensao)) falhar('o mcpb pack não gerou o .mcpb');
console.log(`empacotar-mcpb: out-mcp/benchmaxxing.mcpb (${version}) pronto`);
