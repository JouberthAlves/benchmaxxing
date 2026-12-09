import type { AlvoPrint, ImagemPrint } from './prints';
import './tutoriais.css';

/**
 * Print real de um programa (v0.9.1), com os alvos numerados por cima em % da imagem, no estilo do
 * `Alvo` dos desenhos: anel --brand vazado em volta do ponto (o item continua visível) e o número do
 * passo num selo no canto. O `alt` diz o que o print mostra e o que está marcado; os números por cima
 * ficam fora do leitor de tela (o `alt` e os passos já dizem).
 * `legenda = false`: quando vêm dois prints seguidos, a legenda fica só no último.
 */
export function PrintJanela({
  imagem,
  alt,
  alvos,
  legenda = true,
}: {
  imagem: ImagemPrint;
  alt: string;
  alvos: readonly AlvoPrint[];
  legenda?: boolean;
}) {
  return (
    <figure className="print">
      <div className="print-quadro">
        <img
          className="print-imagem"
          src={imagem.src}
          width={imagem.largura}
          height={imagem.altura}
          loading="lazy"
          decoding="async"
          alt={alt}
        />
        {alvos.map((a) => (
          <span
            key={`${a.n}-${a.left}-${a.top}`}
            className="print-alvo"
            data-n={a.n}
            style={{ left: `${a.left}%`, top: `${a.top}%` }}
            aria-hidden="true"
          />
        ))}
      </div>
      {legenda ? <figcaption className="print-legenda">Print real, números de exemplo.</figcaption> : null}
    </figure>
  );
}
