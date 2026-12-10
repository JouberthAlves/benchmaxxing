import { ehTemaComArte } from '../../domain/temas';
import type { IdTema } from '../../domain/tipos';
import { LogoAgua } from '../LogoAgua';
import { LogoTema } from './LogoTema';

interface Props {
  tema: IdTema;
  tamanho?: 'grande' | 'barra';
  animar?: boolean;
}

/**
 * A logo do app no tema (v0.10.0): Padrão, Claro e OCCT continuam com o `LogoAgua` (a água na cor
 * `--brand` do tema); Cerejeira, Mangá, Garagem e Natureza usam o `LogoTema`. A `key` com o tema
 * remonta a logo na troca: o `LogoAgua` lê as cores dos tokens quando monta, e o efeito do tema
 * novo toca uma vez.
 */
export function Logo({ tema, tamanho = 'grande', animar = true }: Props) {
  return ehTemaComArte(tema) ? (
    <LogoTema key={tema} tema={tema} tamanho={tamanho} animar={animar} />
  ) : (
    <LogoAgua key={tema} tamanho={tamanho} animar={animar} />
  );
}
