/**
 * Preparo da bateria Blender (v0.12.0, decisão 2 da seção 13b da spec `_spec/v0.12.0-blender.md`): o app
 * só baixa o launcher, o Blender 4.5.0 e as cenas depois do "sim" da pessoa, e antes mostra o tamanho e o
 * tempo estimado. Tudo aqui é conta pura: quem confere o que falta e o disco do sistema é quem chama.
 */
import { CENAS_BLENDER, VERSAO_BLENDER } from './tipos';

/**
 * Tamanhos aproximados de cada download, em bytes: o zip do launcher 3.3.0, o Blender 4.5.0 e as 3 cenas
 * juntas. v0.12.1: o do Blender bate com a barra do `blender download` na conferência do launcher
 * (2026-12-12); o das cenas segue aproximado.
 */
export const TAMANHOS_APROX = { launcher: 7_755_878, blender: 399_946_398, cenas: 497_385_000 } as const;

/** Espaço livre pedido antes de baixar: os zips e o que sai deles (estimativa). */
export const ESPACO_LIVRE_BYTES = 3 * 1024 ** 3;

/**
 * v0.12.1: o que o Blender 4.5.0 e as 3 cenas ocupam no disco depois de baixados (o cache do launcher
 * medido na conferência de 2026-12-12: 1,54 GB).
 */
export const OCUPA_DEPOIS_BYTES = 1_544_114_363;

/** As velocidades de internet da estimativa, em Mbps. */
export const FAIXAS_MBPS = [10, 50, 200] as const;

/** O disco do sistema (onde o launcher guarda o Blender e as cenas), como no Meu PC; null = não se sabe. */
export type TipoDiscoPreparo = 'NVMe' | 'SATA SSD' | 'HD' | null;

export interface FaltaPreparo {
  faltaLauncher: boolean;
  faltaBlender: boolean;
  faltaCenas: boolean;
  tipoDisco: TipoDiscoPreparo;
}

export interface DownloadEstimado {
  mbps: number;
  /** "13 min" ou "menos de 1 min". */
  texto: string;
}

export interface EstimativaPreparo {
  /** Soma dos downloads que faltam. */
  bytes: number;
  /** "0,9 GB" (GB de 10⁹ bytes, 1 casa); abaixo de 0,1 GB, em MB ("8 MB"). */
  tamanhoTexto: string;
  /** Uma estimativa por faixa de `FAIXAS_MBPS`, na ordem. */
  downloads: DownloadEstimado[];
  /** Tempo de extrair e conferir ("1 a 2 min"); null quando só falta o launcher. */
  preparoTexto: string | null;
  /** A frase inteira pra mostrar antes do "sim". */
  texto: string;
}

const fmtInteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const fmtAte1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Bytes em texto: GB com 1 casa (10⁹ bytes, como nas velocidades em Mbps); abaixo de 0,1 GB, MB inteiros. */
function textoTamanho(bytes: number): string {
  if (bytes < 0.1e9) return `${fmtInteiro.format(Math.max(1, Math.round(bytes / 1e6)))} MB`;
  return `${fmtAte1.format(bytes / 1e9)} GB`;
}

/** Tempo de download: `bytes × 8 ÷ (mbps × 1.000.000)` segundos, pra cima em minutos; menos de 1 min à parte. */
function textoDownload(bytes: number, mbps: number): string {
  const segundos = (bytes * 8) / (mbps * 1_000_000);
  if (segundos < 60) return 'menos de 1 min';
  return `${fmtInteiro.format(Math.ceil(segundos / 60))} min`;
}

/** Extrair e conferir o Blender e as cenas, pelo disco do sistema. */
const PREPARO_POR_DISCO: Readonly<Record<'NVMe' | 'SATA SSD' | 'HD', { onde: string; tempo: string }>> = {
  NVMe: { onde: 'no seu SSD NVMe', tempo: 'menos de 1 min' },
  'SATA SSD': { onde: 'no seu SSD SATA', tempo: '1 a 2 min' },
  HD: { onde: 'no seu HD', tempo: '3 a 6 min' },
};
const PREPARO_DESCONHECIDO = { onde: 'no seu disco', tempo: '1 a 6 min' };

/** "a", "a e b", "a, b e c". */
function juntar(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/**
 * O tamanho e o tempo estimado do que falta baixar, pra mostrar antes de pedir o "sim". Nada faltando →
 * null. Ex. (tudo faltando, SSD NVMe): `Vamos baixar cerca de 0,9 GB (launcher, Blender 4.5.0 e as 3
 * cenas) e precisamos de 3 GB livres. Depois de baixar, o Blender e as cenas ocupam cerca de 1,5 GB.
 * Download: uns 13 min a 10 Mbps, 3 min a 50 Mbps, menos de 1 min a 200 Mbps. Preparo no seu SSD NVMe:
 * menos de 1 min.` (v0.12.1: o que fica no disco, só quando falta o Blender ou as cenas.)
 */
export function estimativaPreparo(f: FaltaPreparo): EstimativaPreparo | null {
  const partes: { bytes: number; nome: string }[] = [];
  if (f.faltaLauncher) partes.push({ bytes: TAMANHOS_APROX.launcher, nome: 'launcher' });
  if (f.faltaBlender) partes.push({ bytes: TAMANHOS_APROX.blender, nome: `Blender ${VERSAO_BLENDER}` });
  if (f.faltaCenas) partes.push({ bytes: TAMANHOS_APROX.cenas, nome: `as ${CENAS_BLENDER.length} cenas` });
  if (partes.length === 0) return null;

  const bytes = partes.reduce((soma, p) => soma + p.bytes, 0);
  const tamanhoTexto = textoTamanho(bytes);
  const downloads = FAIXAS_MBPS.map((mbps) => ({ mbps, texto: textoDownload(bytes, mbps) }));
  const disco = f.tipoDisco ? PREPARO_POR_DISCO[f.tipoDisco] : PREPARO_DESCONHECIDO;
  const temPreparo = f.faltaBlender || f.faltaCenas;

  // O espaço livre vai em GB de 1024³ bytes, como o Explorador do Windows mostra o disco ("3 GB").
  const espaco = `${fmtAte1.format(ESPACO_LIVRE_BYTES / 1024 ** 3)} GB`;
  const tempos = downloads.map((d, i) => {
    const comUns = i === 0 && d.texto !== 'menos de 1 min' ? `uns ${d.texto}` : d.texto;
    return `${comUns} a ${fmtInteiro.format(d.mbps)} Mbps`;
  });
  const frases = [
    `Vamos baixar cerca de ${tamanhoTexto} (${juntar(partes.map((p) => p.nome))}) e precisamos de ${espaco} livres.`,
  ];
  // v0.12.1: o que fica no disco depois de baixar e extrair (faltando só o launcher, que é pequeno, não entra).
  if (temPreparo) frases.push(`Depois de baixar, o Blender e as cenas ocupam cerca de ${textoTamanho(OCUPA_DEPOIS_BYTES)}.`);
  frases.push(`Download: ${tempos.join(', ')}.`);
  if (temPreparo) frases.push(`Preparo ${disco.onde}: ${disco.tempo}.`);
  return { bytes, tamanhoTexto, downloads, preparoTexto: temPreparo ? disco.tempo : null, texto: frases.join(' ') };
}
