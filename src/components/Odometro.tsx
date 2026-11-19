import { useState, type AnimationEvent } from 'react';
import { usePrefereMenosMovimento } from './movimento';
import './Odometro.css';

/** Duas voltas de 0 a 9: cada dígito rola pelo menos uma volta inteira antes de assentar. */
const FITA = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const PASSO_PCT = 100 / FITA.length;
const DURACAO_MIN_MS = 520;
const DURACAO_MAX_MS = 900;

interface Props {
  /** Texto já formatado, ex.: "07.482" ou "7.482". */
  texto: string;
  /** O que o leitor de tela diz (o visual é escondido dele). */
  rotulo: string;
  className?: string;
}

interface Celula {
  chave: number;
  caractere: string;
  digito: number | null;
  duracaoMs: number;
  ultimo: boolean;
}

function montarCelulas(texto: string): Celula[] {
  const chars = texto.split('');
  const totalDigitos = chars.filter((c) => /\d/.test(c)).length;
  const celulas: Celula[] = [];
  let ordem = 0;
  chars.forEach((c, i) => {
    if (!/\d/.test(c)) {
      celulas.push({ chave: i, caractere: c, digito: null, duracaoMs: 0, ultimo: false });
      return;
    }
    const fracao = totalDigitos > 1 ? ordem / (totalDigitos - 1) : 1;
    celulas.push({
      chave: i,
      caractere: c,
      digito: Number(c),
      // Da esquerda para a direita: os dígitos da direita param por último.
      duracaoMs: Math.round(DURACAO_MIN_MS + fracao * (DURACAO_MAX_MS - DURACAO_MIN_MS)),
      ultimo: ordem === totalDigitos - 1,
    });
    ordem += 1;
  });
  return celulas;
}

/**
 * Pontuação de placar: cada dígito é uma fita 0–9 que desliza (translateY) até o valor.
 * O estado final é o estilo normal do elemento; a animação só cobre o caminho até ele
 * (keyframe só com `from`). Toca uma vez por montagem; com reduced motion, nasce parado.
 */
export function Odometro({ texto, rotulo, className }: Props) {
  const reduzido = usePrefereMenosMovimento();
  const [tocou, setTocou] = useState(false);
  const parado = reduzido || tocou;
  const celulas = montarCelulas(texto);

  function aoTerminar(e: AnimationEvent<HTMLSpanElement>) {
    if (e.target === e.currentTarget) setTocou(true);
  }

  return (
    <span className={['odometro', parado ? 'odometro--parado' : '', className ?? ''].filter(Boolean).join(' ')}>
      <span className="sr-only">{rotulo}</span>
      <span className="odometro-visual" aria-hidden="true">
        {celulas.map((c) =>
          c.digito === null ? (
            <span key={c.chave} className="odometro-sep">
              {c.caractere}
            </span>
          ) : (
            <span key={c.chave} className="odometro-col">
              <span
                className="odometro-fita"
                style={{
                  transform: `translateY(${-(10 + c.digito) * PASSO_PCT}%)`,
                  animationDuration: `${c.duracaoMs}ms`,
                }}
                onAnimationEnd={c.ultimo ? aoTerminar : undefined}
              >
                {FITA.map((d, j) => (
                  <span key={j} className="odometro-dig">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          ),
        )}
      </span>
    </span>
  );
}
