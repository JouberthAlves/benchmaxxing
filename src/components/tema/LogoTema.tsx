import type { TemaComArte } from '../../domain/temas';
import { LOGOS_TEMA } from './artes';

/*
 * Logo dos temas com arte (v0.10.0): a imagem `logo-<tema>.webp` no lugar das lâminas e o nome
 * "Benchmaxxing" em texto, na fonte do título do tema, com o efeito do tema no "maxx" (o CSS fica em
 * styles/temas.css, com os keyframes da página v3 dos temas):
 * - Cerejeira: degradê de pétala e duas pétalas caindo de dentro das letras;
 * - Mangá: retícula com contorno, um tranco de impacto e linhas de velocidade;
 * - Garagem: listras de corrida dentro das letras e um brilho cromado passando;
 * - Natureza: anéis verdes dentro das letras e uma rama que cresce por baixo.
 * O efeito toca uma vez por montagem (animação CSS de uma volta). O estilo parado de cada efeito é o
 * quadro final: com movimento reduzido (ou `animar` false) as animações saem e fica o fim.
 * O wordmark é inline-block com o "maxx" num <span> inline: `background-clip: text` dentro de
 * inline-flex corta letras.
 */

interface Props {
  tema: TemaComArte;
  /** "grande": passo 1 da boas-vindas; "barra": topo da coluna das abas; "mini": cartão do Meu PC. */
  tamanho?: 'grande' | 'barra' | 'mini';
  /** false: já tocou (ex.: voltou ao passo 1 da boas-vindas) ou é só a miniatura; mostra o quadro final. */
  animar?: boolean;
}

export function LogoTema({ tema, tamanho = 'grande', animar = true }: Props) {
  const logo = LOGOS_TEMA[tema];
  const classes = ['logo-tema', `logo-tema--${tamanho}`, animar ? null : 'logo-tema--parado'].filter(Boolean).join(' ');
  return (
    <div className={classes} data-logo={tema} role="img" aria-label="Benchmaxxing">
      <span className="logo-tema-caixa">
        <img
          className="logo-tema-img"
          src={logo.src}
          width={logo.largura}
          height={logo.altura}
          alt=""
          draggable={false}
          decoding="async"
        />
        <span className="logo-tema-nome" aria-hidden="true">
          Bench<span className="logo-tema-maxx">maxx</span>ing
        </span>
      </span>
    </div>
  );
}
