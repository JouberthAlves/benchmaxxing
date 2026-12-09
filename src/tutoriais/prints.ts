/**
 * Prints reais dos tutoriais (v0.9.1): HWiNFO, CPU-Z, FurMark 2 e CrystalDiskMark, tirados no PC do
 * usuário em 2026-12-08 (números de exemplo). O Cyberpunk 2077 continua com o desenho
 * (`DesenhoJanela.tsx`). O número de cada alvo vem do `alvos` de `passos.ts` (o número do passo); a
 * posição dele no print fica aqui, em % da imagem (`left`, `top`: o centro do número).
 */
import cdmMenu from '../assets/tutoriais/cdm-menu.webp';
import cdmResultado from '../assets/tutoriais/cdm-resultado.webp';
import cpuzBench from '../assets/tutoriais/cpuz-bench.webp';
import furmark from '../assets/tutoriais/furmark.webp';
import hwinfo from '../assets/tutoriais/hwinfo.webp';
import type { DesenhoTutorial } from './passos';

export interface ImagemPrint {
  src: string;
  /** Tamanho real do arquivo, em px (vai no `width`/`height` do `<img>`). */
  largura: number;
  altura: number;
}

/** Alvo numerado por cima do print, em % da imagem. */
export interface AlvoPrint {
  n: number;
  left: number;
  top: number;
}

export interface PrintTutorial {
  chave: ChavePrint;
  imagem: ImagemPrint;
  alt: string;
  alvos: AlvoPrint[];
}

export const IMAGENS = {
  hwinfo: { src: hwinfo, largura: 564, altura: 346 },
  cpuzBench: { src: cpuzBench, largura: 417, altura: 425 },
  furmark: { src: furmark, largura: 543, altura: 760 },
  cdmResultado: { src: cdmResultado, largura: 486, altura: 345 },
  cdmMenu: { src: cdmMenu, largura: 486, altura: 345 },
} as const satisfies Record<string, ImagemPrint>;

export type ChavePrint = keyof typeof IMAGENS;

/** Onde fica cada alvo em cada print (`[left%, top%]`), conferido nos prints de 2026-12-08. */
export const POSICOES = {
  hwinfo: { log: [79, 94] },
  cpuzBench: { aba: [67, 14], bench: [17, 63], numeros: [60, 40], stress: [42, 63], versao: [72, 89] },
  furmark: { api: [35, 10], preset: [77, 17] },
  cdmResultado: { campos: [54, 19], all: [10, 23] },
  cdmMenu: { salvar: [14, 24] },
} as const satisfies Record<ChavePrint, Record<string, readonly [number, number]>>;

/** Os programas que ganharam print (o resto, o Cyberpunk 2077, fica com o desenho). */
export type DesenhoComPrint = Exclude<DesenhoTutorial, { programa: 'cyberpunk' }>;

export function temPrint(desenho: DesenhoTutorial): desenho is DesenhoComPrint {
  return desenho.programa !== 'cyberpunk';
}

/** " (número 2)" no texto alternativo; sem número, nada. */
export function numeroDe(n: number | undefined): string {
  return n === undefined ? '' : ` (número ${n})`;
}

/** Os alvos marcados de um print: só os que têm número no tutorial, na posição da tabela. */
function alvosDe<C extends ChavePrint>(
  chave: C,
  numeros: Partial<Record<keyof (typeof POSICOES)[C], number | undefined>>,
): AlvoPrint[] {
  const posicoes = POSICOES[chave] as Record<string, readonly [number, number]>;
  const saida: AlvoPrint[] = [];
  for (const [alvo, n] of Object.entries(numeros) as [string, number | undefined][]) {
    const pos = posicoes[alvo];
    if (n === undefined || !pos) continue;
    saida.push({ n, left: pos[0], top: pos[1] });
  }
  return saida;
}

/** "Marcados: a, b e c." (ou "Marcado: a.") pro texto alternativo. */
function marcados(itens: readonly string[]): string {
  const lista = itens.filter(Boolean);
  if (lista.length === 0) return '';
  const texto = lista.length === 1 ? lista[0] : `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}`;
  return ` ${lista.length === 1 ? 'Marcado' : 'Marcados'}: ${texto}.`;
}

/**
 * Os prints de um tutorial, na ordem dos passos. O CrystalDiskMark mostra o menu Arquivo só quando
 * o passo cita salvar (`alvos.salvar`); senão, só o resultado.
 */
export function printsDoTutorial(desenho: DesenhoComPrint): PrintTutorial[] {
  switch (desenho.programa) {
    case 'hwinfo': {
      const { log } = desenho.alvos;
      return [
        {
          chave: 'hwinfo',
          imagem: IMAGENS.hwinfo,
          alt: `HWiNFO na janela Estado dos sensores, com a barra de botões embaixo.${marcados([
            `o botão da folha com o "+" verde, à direita do relógio do tempo decorrido${numeroDe(log)}`,
          ])}`,
          alvos: alvosDe('hwinfo', { log }),
        },
      ];
    }
    case 'cpuz': {
      const a = desenho.alvos;
      return [
        {
          chave: 'cpuzBench',
          imagem: IMAGENS.cpuzBench,
          alt: `CPU-Z na aba Bench, com Bench CPU, Stress CPU e os números de This Processor (CPU Single Thread e CPU Multi Thread).${marcados(
            [
              a.aba !== undefined ? `a aba Bench${numeroDe(a.aba)}` : '',
              a.bench !== undefined ? `o botão Bench CPU${numeroDe(a.bench)}` : '',
              a.numeros !== undefined ? `os números de This Processor${numeroDe(a.numeros)}` : '',
              a.stress !== undefined ? `o botão Stress CPU${numeroDe(a.stress)}` : '',
              a.versao !== undefined ? `a CPUID Benchmark Version, embaixo${numeroDe(a.versao)}` : '',
            ],
          )}`,
          alvos: alvosDe('cpuzBench', a),
        },
      ];
    }
    case 'furmark': {
      const a = desenho.alvos;
      return [
        {
          chave: 'furmark',
          imagem: IMAGENS.furmark,
          alt: `FurMark 2 com Graphics Test: FurMark, 3D API: OpenGL e Resolution: 1920x1080 (FHD) à esquerda e, à direita, o botão RUN TEST e o botão laranja BENCHMARK Preset 1920x1080.${marcados(
            [
              a.api !== undefined ? `3D API: OpenGL${numeroDe(a.api)}` : '',
              a.preset !== undefined ? `o botão BENCHMARK Preset 1920x1080${numeroDe(a.preset)}` : '',
            ],
          )}`,
          alvos: alvosDe('furmark', a),
        },
      ];
    }
    case 'crystaldiskmark': {
      const { salvar, ...resto } = desenho.alvos;
      const lista: PrintTutorial[] = [
        {
          chave: 'cdmResultado',
          imagem: IMAGENS.cdmResultado,
          alt: `CrystalDiskMark com 3 passadas, 1GiB, o disco C: e MB/s no topo, o botão verde All à esquerda e o resultado de leitura e escrita.${marcados(
            [
              resto.campos !== undefined ? `os campos do topo${numeroDe(resto.campos)}` : '',
              resto.all !== undefined ? `o botão All${numeroDe(resto.all)}` : '',
            ],
          )}`,
          alvos: alvosDe('cdmResultado', resto),
        },
      ];
      if (salvar !== undefined) {
        lista.push({
          chave: 'cdmMenu',
          imagem: IMAGENS.cdmMenu,
          alt: `CrystalDiskMark com o menu Arquivo aberto: Copiar, Save (text), Save (image) e Sair.${marcados([
            `Save (text), atalho Ctrl+T${numeroDe(salvar)}`,
          ])}`,
          alvos: alvosDe('cdmMenu', { salvar }),
        });
      }
      return lista;
    }
  }
}
