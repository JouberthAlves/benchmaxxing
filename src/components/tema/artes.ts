/**
 * As artes dos temas (v0.10.0), geradas com o ChatGPT para o Benchmaxxing e guardadas em
 * `src/assets/temas/`. O mascote do Mangá tem uma pose por aba: a do Ranking está aqui; as outras
 * entram pelo CSS (`mascote-manga-<aba>.webp`). Os tamanhos são os dos arquivos (vão no `width`/`height`
 * do `<img>`).
 */
import blueprint from '../../assets/temas/blueprint.webp';
import curvas from '../../assets/temas/curvas.webp';
import galho from '../../assets/temas/galho.webp';
import logoGaragem from '../../assets/temas/logo-garagem.webp';
import logoManga from '../../assets/temas/logo-manga.webp';
import logoNatureza from '../../assets/temas/logo-natureza.webp';
import logoSakura from '../../assets/temas/logo-sakura.webp';
import mascoteManga from '../../assets/temas/mascote-manga.webp';
import samambaia from '../../assets/temas/samambaia.webp';
import { ehTemaComArte, type TemaComArte } from '../../domain/temas';
import type { IdTema } from '../../domain/tipos';

export interface ImagemTema {
  src: string;
  largura: number;
  altura: number;
}

/** A logo de cada tema com arte: `logo-<tema>.webp` (a da Cerejeira se chama `logo-sakura.webp`). */
export const LOGOS_TEMA: Readonly<Record<TemaComArte, ImagemTema>> = {
  cerejeira: { src: logoSakura, largura: 256, altura: 250 },
  manga: { src: logoManga, largura: 256, altura: 246 },
  garagem: { src: logoGaragem, largura: 256, altura: 238 },
  natureza: { src: logoNatureza, largura: 256, altura: 238 },
};

/** As artes de fundo e de canto. */
export const ARTES = {
  galho: { src: galho, largura: 700, altura: 532 },
  blueprint: { src: blueprint, largura: 900, altura: 424 },
  curvas: { src: curvas, largura: 1200, altura: 675 },
  samambaia: { src: samambaia, largura: 274, altura: 600 },
  mascoteManga: { src: mascoteManga, largura: 420, altura: 416 },
} satisfies Record<string, ImagemTema>;

/**
 * A logo do tema: a imagem dele nos temas com arte; null em Padrão, Claro e OCCT, que continuam com
 * o `LogoAgua` (a água na cor da marca do tema).
 */
export function logoDoTema(tema: IdTema): ImagemTema | null {
  return ehTemaComArte(tema) ? LOGOS_TEMA[tema] : null;
}
