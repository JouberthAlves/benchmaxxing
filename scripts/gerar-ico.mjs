// Gera build/icon.ico (v0.6.0) a partir de docs/logo/benchmaxxing-icon-agua-1024.png.
// Rodar à mão (`node scripts/gerar-ico.mjs`); precisa do ffmpeg no PATH. O .ico vai pro git.
//
// Cada tamanho é redimensionado pelo ffmpeg (lanczos, com o alfa) e entra no .ico como PNG:
// ICONDIR (6 bytes) + uma ICONDIRENTRY (16 bytes) por tamanho + os PNGs, formato aceito desde o Vista.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const ORIGEM = path.join(RAIZ, 'docs', 'logo', 'benchmaxxing-icon-agua-1024.png');
const DESTINO = path.join(RAIZ, 'build', 'icon.ico');
const TAMANHOS = [16, 24, 32, 48, 64, 128, 256];

function redimensionar(lado, saida) {
  execFileSync(
    'ffmpeg',
    [
      '-v', 'error',
      '-y',
      '-i', ORIGEM,
      '-vf', `scale=${lado}:${lado}:flags=lanczos+accurate_rnd+full_chroma_int,format=rgba`,
      '-frames:v', '1',
      '-pix_fmt', 'rgba',
      saida,
    ],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  );
  const png = fs.readFileSync(saida);
  // Confere a assinatura e o tamanho no cabeçalho IHDR, pra não montar um .ico com lixo.
  const assinatura = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!png.subarray(0, 8).equals(assinatura)) throw new Error(`${saida} não é PNG`);
  const largura = png.readUInt32BE(16);
  const altura = png.readUInt32BE(20);
  if (largura !== lado || altura !== lado) throw new Error(`${saida} saiu ${largura}×${altura}, esperado ${lado}×${lado}`);
  return png;
}

function montarIco(imagens) {
  const cabecalho = Buffer.alloc(6);
  cabecalho.writeUInt16LE(0, 0); // reservado
  cabecalho.writeUInt16LE(1, 2); // 1 = ícone
  cabecalho.writeUInt16LE(imagens.length, 4);

  const entradas = [];
  let deslocamento = 6 + 16 * imagens.length;
  for (const { lado, png } of imagens) {
    const entrada = Buffer.alloc(16);
    entrada.writeUInt8(lado >= 256 ? 0 : lado, 0); // largura (0 = 256)
    entrada.writeUInt8(lado >= 256 ? 0 : lado, 1); // altura (0 = 256)
    entrada.writeUInt8(0, 2); // cores da paleta (0 = sem paleta)
    entrada.writeUInt8(0, 3); // reservado
    entrada.writeUInt16LE(1, 4); // planos
    entrada.writeUInt16LE(32, 6); // bits por pixel
    entrada.writeUInt32LE(png.length, 8); // tamanho da imagem
    entrada.writeUInt32LE(deslocamento, 12); // onde a imagem começa
    entradas.push(entrada);
    deslocamento += png.length;
  }
  return Buffer.concat([cabecalho, ...entradas, ...imagens.map((i) => i.png)]);
}

const temporaria = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing-ico-'));
try {
  const imagens = TAMANHOS.map((lado) => ({ lado, png: redimensionar(lado, path.join(temporaria, `${lado}.png`)) }));
  fs.mkdirSync(path.dirname(DESTINO), { recursive: true });
  const ico = montarIco(imagens);
  fs.writeFileSync(DESTINO, ico);
  console.log(`${path.relative(RAIZ, DESTINO)}: ${TAMANHOS.join(', ')} px, ${ico.length} bytes`);
} finally {
  fs.rmSync(temporaria, { recursive: true, force: true });
}
