// Conferência do launcher do Blender Benchmark de verdade (v0.12.0, seção 13 do _spec/v0.12.0-blender.md).
// Quem roda é a pessoa, no próprio PC: os sites da Blender bloqueiam agentes de IA, e todo comando do
// launcher fala com o servidor deles. Node puro, sem dependência, sem shell.
//
// Uso: node scripts/conferir-launcher-blender.mjs <pasta do benchmark-launcher-cli.exe> [--sem-download]
//
// Grava tudo em out/conferencia-blender/<data_hora>/ (fora do git): o stdout e o stderr de cada comando e o
// resumo.json com código de saída e tempo de cada passo. Os argumentos são os mesmos do app (electron/blender.ts).
// Nunca usa --submit nem authenticate: nada é enviado ao Open Data.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSAO_BLENDER = '4.5.0';
const CENAS = ['monster', 'junkshop', 'classroom'];
const NOME_EXE = 'benchmark-launcher-cli.exe';
const MIN = 60_000;
const TIPOS_GPU = ['OPTIX', 'HIP', 'ONEAPI'];

const args = process.argv.slice(2);
const semDownload = args.includes('--sem-download');
// Só pra testar este script sem o launcher: --exe-falso <script .mjs> roda `node <script> <args>`.
const iFalso = args.indexOf('--exe-falso');
const exeFalso = iFalso >= 0 ? args[iFalso + 1] : null;
const pasta = args.find((a, i) => !a.startsWith('--') && (iFalso < 0 || i !== iFalso + 1));

/** O exe na pasta ou numa subpasta (o zip extraído às vezes cria mais um nível). */
function acharExe(p, nivel) {
  const direto = path.join(p, NOME_EXE);
  if (fs.existsSync(direto)) return direto;
  if (nivel <= 0) return null;
  let entradas;
  try {
    entradas = fs.readdirSync(p, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entradas) {
    if (!e.isDirectory()) continue;
    const achou = acharExe(path.join(p, e.name), nivel - 1);
    if (achou) return achou;
  }
  return null;
}

function sair(texto) {
  console.error(`\n${texto}\n`);
  process.exit(1);
}

let exe = null;
if (exeFalso) {
  if (!fs.existsSync(exeFalso)) sair(`Não achei o launcher falso: ${exeFalso}`);
} else {
  if (!pasta) sair(`Diga a pasta onde está o ${NOME_EXE}. Ex.: node scripts/conferir-launcher-blender.mjs "C:\\Users\\voce\\Downloads\\benchmark-launcher-cli-3.3.0-windows"`);
  exe = fs.statSync(pasta, { throwIfNoEntry: false })?.isFile() ? pasta : acharExe(pasta, 2);
  if (!exe || !fs.existsSync(exe)) sair(`Não achei o ${NOME_EXE} em: ${pasta} (nem nas subpastas)`);
}

const agora = new Date();
const dois = (n) => String(n).padStart(2, '0');
const carimbo = `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}_${dois(agora.getHours())}${dois(agora.getMinutes())}${dois(agora.getSeconds())}`;
// Na pasta out/ do projeto (fora do git), de onde quer que o comando seja rodado.
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const saida = path.join(raiz, 'out', 'conferencia-blender', carimbo);
fs.mkdirSync(saida, { recursive: true });

const passos = [];
let filho = null;
let interrompido = false;

function gravarResumo() {
  const resumo = { versaoBlender: VERSAO_BLENDER, inicio: agora.toISOString(), fim: new Date().toISOString(), interrompido, passos };
  fs.writeFileSync(path.join(saida, 'resumo.json'), JSON.stringify(resumo, null, 2) + '\n');
}

function matarArvore(pid) {
  return new Promise((ok) => {
    const t = spawn('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    t.on('error', () => ok(false));
    t.on('close', (c) => ok(c === 0));
  });
}

process.on('SIGINT', async () => {
  interrompido = true;
  console.log('\nInterrompido: fechando o que estava rodando…');
  if (filho?.pid) await matarArvore(filho.pid);
  gravarResumo();
  console.log(`Saídas até aqui em: ${saida}`);
  process.exit(130);
});

/** Roda um comando do launcher, grava stdout e stderr, devolve o passo. */
function rodar(id, argumentos, { timeoutMs, cancelarAposMs } = {}) {
  return new Promise((ok) => {
    const inicio = Date.now();
    const comando = exeFalso ? process.execPath : exe;
    const lista = exeFalso ? [exeFalso, ...argumentos] : argumentos;
    console.log(`\n▶ ${id}: ${NOME_EXE} ${argumentos.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`);
    const p = spawn(comando, lista, { cwd: path.dirname(exeFalso ?? exe), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    filho = p;
    const out = [];
    const err = [];
    let motivo = 'ok';
    let ultimoAviso = 0;
    p.stdout.on('data', (b) => out.push(b));
    p.stderr.on('data', (b) => {
      err.push(b);
      if (Date.now() - ultimoAviso > 15_000) {
        ultimoAviso = Date.now();
        process.stdout.write(`  … rodando há ${Math.round((Date.now() - inicio) / 1000)} s\n`);
      }
    });
    const limite = timeoutMs
      ? setTimeout(async () => {
          motivo = 'tempo';
          await matarArvore(p.pid);
        }, timeoutMs)
      : null;
    const cancelar = cancelarAposMs
      ? setTimeout(async () => {
          motivo = 'cancelado';
          const rodandoAntes = await contarBlender();
          passosExtras.blenderAntesDeCancelar = rodandoAntes;
          await matarArvore(p.pid);
        }, cancelarAposMs)
      : null;
    p.on('error', (e) => {
      motivo = 'falhou';
      err.push(Buffer.from(`\n[conferência] erro ao abrir: ${e.message}\n`));
    });
    p.on('close', (codigo) => {
      if (limite) clearTimeout(limite);
      if (cancelar) clearTimeout(cancelar);
      filho = null;
      const stdout = Buffer.concat(out);
      const stderr = Buffer.concat(err);
      fs.writeFileSync(path.join(saida, `${id}.stdout.txt`), stdout);
      fs.writeFileSync(path.join(saida, `${id}.stderr.txt`), stderr);
      const segundos = Math.round((Date.now() - inicio) / 100) / 10;
      const passo = { id, args: argumentos, codigo, motivo: motivo === 'ok' && codigo !== 0 ? 'falhou' : motivo, segundos, bytesStdout: stdout.length, bytesStderr: stderr.length };
      passos.push(passo);
      gravarResumo();
      console.log(`  ${marca(passo)} código ${codigo}, ${segundos} s${passo.motivo === 'ok' ? '' : ` (${passo.motivo})`}`);
      ok({ ...passo, stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8') });
    });
  });
}

const passosExtras = {};

/** Os passos 3x (mensagens de erro) e 4x (cancelar) falham de propósito. */
const esperaFalha = (id) => /^(3|4)\d-/.test(id);
const marca = (p) => (p.motivo === 'ok' ? '✔' : esperaFalha(p.id) ? '•' : '✖');

/** Quantos blender.exe estão rodando agora (pelo tasklist do Windows). */
function contarBlender() {
  return new Promise((ok) => {
    const t = spawn('tasklist.exe', ['/FI', 'IMAGENAME eq blender.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const b = [];
    t.stdout.on('data', (x) => b.push(x));
    t.on('error', () => ok(-1));
    t.on('close', () => ok(Buffer.concat(b).toString('utf8').split(/\r?\n/).filter((l) => /blender\.exe/i.test(l)).length));
  });
}

/** Tamanho de uma pasta, somando os arquivos (pra conferir os tamanhos aproximados do app). */
function tamanhoPasta(p) {
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const c = path.join(p, e.name);
    if (e.isDirectory()) total += tamanhoPasta(c);
    else if (e.isFile()) total += fs.statSync(c).size;
  }
  return total;
}

const cena = (nome, tipo, nomeDispositivo) => {
  const a = ['benchmark', nome, '--blender-version', VERSAO_BLENDER, '--device-type', tipo];
  if (nomeDispositivo !== undefined) a.push('--device-name', nomeDispositivo);
  a.push('--json', '--verbosity', '1');
  return a;
};

console.log(`Conferência do launcher do Blender ${VERSAO_BLENDER}. Saídas em: ${saida}`);
console.log('Vai baixar o Blender e as cenas (~0,9 GB) se ainda não estiverem no cache, e deixar o PC em 100% durante as cenas.');

await rodar('01-versao', ['--version'], { timeoutMs: 2 * MIN });
await rodar('02-blender-list', ['blender', 'list'], { timeoutMs: 2 * MIN });
await rodar('03-scenes-list', ['scenes', '--blender-version', VERSAO_BLENDER, 'list'], { timeoutMs: 2 * MIN });
if (!semDownload) {
  await rodar('04-baixar-blender', ['blender', 'download', VERSAO_BLENDER], { timeoutMs: 120 * MIN });
  await rodar('05-baixar-cenas', ['scenes', '--blender-version', VERSAO_BLENDER, 'download', ...CENAS], { timeoutMs: 120 * MIN });
}
const disp = await rodar('06-devices', ['devices', '--blender-version', VERSAO_BLENDER], { timeoutMs: 2 * MIN });

// Uma linha por dispositivo: nome<TAB>tipo. A primeira placa (OptiX, HIP ou oneAPI) é a do teste de GPU.
const dispositivos = disp.stdout
  .split(/\r?\n/)
  .map((l) => l.split('\t'))
  .filter((c) => c.length >= 2 && c[0].trim() !== '')
  .map(([nome, tipo]) => ({ nome: nome.trim(), tipo: (tipo ?? '').trim() }));
const gpu = dispositivos.find((d) => TIPOS_GPU.includes(d.tipo));

for (const c of CENAS) await rodar(`10-cpu-${c}`, cena(c, 'CPU'), { timeoutMs: 15 * MIN });

if (gpu) {
  for (const c of CENAS) await rodar(`20-gpu-${c}`, cena(c, gpu.tipo, gpu.nome), { timeoutMs: 15 * MIN });
  const semDisplay = gpu.nome.replace(/\s*\(Display\)\s*$/i, '');
  if (semDisplay !== gpu.nome) await rodar('21-gpu-monster-sem-display', cena('monster', gpu.tipo, semDisplay), { timeoutMs: 15 * MIN });
} else {
  console.log('\n(Nenhuma placa OptiX, HIP ou oneAPI na lista de dispositivos: pulei o teste de GPU.)');
}

// Mensagens de erro conhecidas (seção 2 do spec).
await rodar('30-erro-versao-inexistente', ['benchmark', 'monster', '--blender-version', '9.9.9', '--device-type', 'CPU', '--json', '--verbosity', '1'], { timeoutMs: 5 * MIN });
if (gpu) await rodar('31-erro-placa-inexistente', cena('monster', gpu.tipo, 'Placa Que Nao Existe 123'), { timeoutMs: 10 * MIN });
await rodar('32-erro-argumento-desconhecido', ['benchmark', 'monster', '--blender-version', VERSAO_BLENDER, '--device-type', 'CPU', '--argumento-que-nao-existe'], { timeoutMs: 5 * MIN });

// Cancelar no meio: mata a árvore depois de 25 s e confere se sobrou algum blender.exe.
await rodar('40-cancelar-cpu-classroom', cena('classroom', 'CPU'), { timeoutMs: 15 * MIN, cancelarAposMs: 25_000 });
await new Promise((r) => setTimeout(r, 4000));
const sobrou = await contarBlender();

const cache = path.join(process.env.LOCALAPPDATA ?? '', 'blender-benchmark-launcher');
/** Tamanho da pasta, ou null se não der pra ler. */
function tamanhoOuNull(p) {
  try {
    return tamanhoPasta(p);
  } catch {
    return null;
  }
}
const bytesCache = tamanhoOuNull(cache);
const bytesLauncher = exeFalso ? null : tamanhoOuNull(path.dirname(exe));

passos.push({ id: 'extras', dispositivos, gpuTestada: gpu ?? null, blenderRodandoAntesDeCancelar: passosExtras.blenderAntesDeCancelar ?? null, blenderDepoisDeCancelar: sobrou, bytesCache, bytesPastaLauncher: bytesLauncher });
gravarResumo();

console.log('\n——— Resumo ———');
for (const p of passos.filter((x) => x.args)) {
  const nota = p.motivo === 'ok' ? '' : esperaFalha(p.id) ? ` (${p.motivo}, esperado)` : ` (${p.motivo})`;
  console.log(`${marca(p)} ${p.id}: código ${p.codigo}, ${p.segundos} s${nota}`);
}
console.log(`Dispositivos: ${dispositivos.map((d) => `${d.nome} (${d.tipo})`).join('; ') || 'nenhum'}`);
console.log(`blender.exe rodando antes de cancelar: ${passosExtras.blenderAntesDeCancelar ?? '?'}; depois: ${sobrou}`);
console.log(`Cache do launcher: ${bytesCache === null ? '?' : (bytesCache / 1e9).toFixed(2) + ' GB'}`);
console.log(`\nPronto. Tudo em: ${saida}\nAvise no chat que terminou.`);
