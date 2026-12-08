// Gera src/data/referencias/blender-opendata.json (v0.9.0) a partir de um snapshot do Blender Open Data.
// Rodar à mão: baixar https://opendata.blender.org/snapshots/opendata-latest.zip (CC0), extrair e
//   node scripts/agregar-opendata.mjs <caminho do .jsonl>
// O JSON vai pro git: o app compara com esse retrato fixo, nunca consulta a rede.
//
// Uma "pontuação Blender" = soma das amostras por minuto das 3 cenas (monster, junkshop, classroom)
// numa mesma rodada, numa mesma versão do Blender. Agrupa por backend (CPU, OPTIX, HIP, ONEAPI) e
// modelo, e guarda 21 quantis (0%, 5%, …, 100%) e o tamanho da amostra de cada modelo.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const VERSAO_BLENDER = '4.5.0';
const CENAS = ['monster', 'junkshop', 'classroom'];
/** Um backend de GPU por fabricante (NVIDIA, AMD, Intel), mais a CPU. */
const BACKENDS = ['CPU', 'OPTIX', 'HIP', 'ONEAPI'];
const RAIZ = path.resolve(import.meta.dirname, '..');
const DESTINO = path.join(RAIZ, 'src', 'data', 'referencias', 'blender-opendata.json');

const origem = process.argv[2];
if (!origem || !fs.existsSync(origem)) {
  console.error('Uso: node scripts/agregar-opendata.mjs <opendata-AAAA-MM-DD-....jsonl>');
  process.exit(1);
}
const snapshot = /opendata-(\d{4}-\d{2}-\d{2})/.exec(path.basename(origem))?.[1];
if (!snapshot) {
  console.error('Nome do arquivo sem a data do snapshot (opendata-AAAA-MM-DD-...).');
  process.exit(1);
}

/** Mesmo nome do Windows: sem espaços sobrando (o WMI devolve "AMD Ryzen 7 5700X 8-Core Processor      "). */
const limparNome = (s) => String(s).replace(/\s+/g, ' ').trim();

function quantis(valores) {
  const v = [...valores].sort((a, b) => a - b);
  return Array.from({ length: 21 }, (_, i) => {
    const pos = (i / 20) * (v.length - 1);
    const baixo = Math.floor(pos);
    const fracao = pos - baixo;
    const q = v[baixo] + (v[Math.min(baixo + 1, v.length - 1)] - v[baixo]) * fracao;
    return Math.round(q * 100) / 100;
  });
}

/** backend → modelo → pontuações */
const grupos = new Map(BACKENDS.map((b) => [b, new Map()]));
let lidas = 0;
let aceitas = 0;

const rl = readline.createInterface({ input: fs.createReadStream(origem) });
for await (const linha of rl) {
  lidas++;
  const doc = JSON.parse(linha);
  const dados = Array.isArray(doc.data) ? doc.data : [doc.data];
  // Uma rodada = as 3 cenas da mesma submissão, no mesmo dispositivo.
  const porCena = new Map();
  let chave = null;
  let invalida = false;
  for (const d of dados) {
    if (!d || d.blender_version?.version !== VERSAO_BLENDER || !CENAS.includes(d.scene?.label)) continue;
    const backend = d.device_info?.device_type;
    const nomes = [...new Set((d.device_info?.compute_devices ?? []).map((c) => limparNome(c.name)))];
    const spm = d.stats?.samples_per_minute;
    // Mais de um dispositivo (duas GPUs, CPU+GPU) não é a nota de um modelo só.
    if (!BACKENDS.includes(backend) || nomes.length !== 1 || !(typeof spm === 'number' && spm > 0)) {
      invalida = true;
      continue;
    }
    const k = `${backend}|${nomes[0]}`;
    if (chave && chave !== k) invalida = true;
    chave = k;
    porCena.set(d.scene.label, spm);
  }
  if (invalida || !chave || porCena.size !== CENAS.length) continue;
  const [backend, modelo] = chave.split('|');
  const soma = CENAS.reduce((t, c) => t + porCena.get(c), 0);
  const lista = grupos.get(backend).get(modelo) ?? [];
  lista.push(soma);
  grupos.get(backend).set(modelo, lista);
  aceitas++;
}

const modelos = [];
for (const [backend, porModelo] of grupos) {
  for (const [modelo, valores] of porModelo) {
    modelos.push({ backend, modelo, n: valores.length, quantis: quantis(valores) });
  }
}
modelos.sort((a, b) => a.backend.localeCompare(b.backend) || b.quantis[10] - a.quantis[10] || a.modelo.localeCompare(b.modelo));

const saida = {
  versao: 1,
  fonte: {
    nome: 'Blender Open Data',
    url: 'https://opendata.blender.org/',
    licenca: 'CC0-1.0',
    snapshot,
  },
  versaoBlender: VERSAO_BLENDER,
  cenas: CENAS,
  metrica: 'amostras por minuto (soma das 3 cenas)',
  modelos,
};
fs.mkdirSync(path.dirname(DESTINO), { recursive: true });
fs.writeFileSync(DESTINO, `${JSON.stringify(saida)}\n`);
console.log(`${lidas} linhas, ${aceitas} rodadas aceitas, ${modelos.length} modelos → ${path.relative(RAIZ, DESTINO)} (${fs.statSync(DESTINO).size} bytes)`);
