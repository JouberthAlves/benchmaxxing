import type { CSSProperties } from 'react';
import { textoNotaGeral } from '../../domain/nota';
import type { IdTema } from '../../domain/tipos';
import { ARTES, type ImagemTema } from './artes';
import { anguloDaFracao, arco, fracaoDaNota, GIRO, marcas } from './contaGiros';

/*
 * Os detalhes de cada tema com arte (v0.10.0), sem mudar o layout. Tudo aqui é enfeite: aria-hidden,
 * pointer-events: none (styles/temas.css) e nunca na frente de texto. O conta-giros da Garagem é a
 * exceção: ele mostra a nota, então tem role="img" e o rótulo da nota.
 */

function Arte({ imagem, className }: { imagem: ImagemTema; className: string }) {
  return (
    <img
      className={className}
      src={imagem.src}
      width={imagem.largura}
      height={imagem.altura}
      alt=""
      draggable={false}
      decoding="async"
    />
  );
}

/**
 * O fundo da área da tela: atrás dos painéis (z-index abaixo do conteúdo). Cerejeira: o galho no canto
 * de cima (forte no Ranking e na Nota, apagado nas outras abas, pelo CSS). Mangá: a retícula (o
 * `--textura` do tema). Garagem: o blueprint e o friso no canto de baixo. Natureza: as curvas de nível
 * no fundo todo e a samambaia no canto de baixo.
 */
export function FundoTema({ tema }: { tema: IdTema }) {
  let artes = null;
  switch (tema) {
    case 'cerejeira':
      artes = <Arte imagem={ARTES.galho} className="tema-arte tema-galho" />;
      break;
    case 'garagem':
      artes = (
        <>
          <Arte imagem={ARTES.blueprint} className="tema-arte tema-blueprint" />
          <span className="tema-friso" />
        </>
      );
      break;
    case 'natureza':
      artes = (
        <>
          <Arte imagem={ARTES.curvas} className="tema-curvas" />
          <Arte imagem={ARTES.samambaia} className="tema-arte tema-samambaia" />
        </>
      );
      break;
    case 'manga':
      break;
    default:
      return null;
  }
  return (
    <div className="tema-fundo" aria-hidden="true">
      {artes}
    </div>
  );
}

/** Cerejeira: o carimbo 桜 ao lado da nota geral (Ranking e Nota). */
export function CarimboTema({ tema }: { tema: IdTema }) {
  if (tema !== 'cerejeira') return null;
  return (
    <span className="tema-carimbo" aria-hidden="true">
      桜
    </span>
  );
}

/** Natureza: "alt. 7.161 m" em mono, sob a nota (Ranking e Nota). */
export function AltitudeTema({ tema, nota }: { tema: IdTema; nota: number }) {
  if (tema !== 'natureza') return null;
  return (
    <p className="tema-altitude" aria-hidden="true">
      alt. {textoNotaGeral(nota)} m
    </p>
  );
}

/**
 * Mangá, no card da pontuação do Ranking: as linhas de velocidade, o mascote espiando por cima da
 * borda, o balão "6º lugar!" e a onomatopeia ドン atrás do número. O card fica girado −1° (CSS).
 */
export function MangaPontuacao({ tema, posicao }: { tema: IdTema; posicao: number }) {
  if (tema !== 'manga') return null;
  return (
    <span className="manga-pontuacao" aria-hidden="true">
      <span className="manga-velocidade-caixa">
        <span className="manga-velocidade" />
      </span>
      <Arte imagem={ARTES.mascoteManga} className="manga-mascote" />
      <span className="manga-balao">{posicao}º lugar!</span>
      <span className="manga-sfx">ドン</span>
    </span>
  );
}

/**
 * Garagem, no Ranking: a nota geral num conta-giros (arco de 240°, marcas de 0 a 10, faixa vermelha
 * nos últimos 20%, ponteiro amarelo e o valor em Share Tech Mono). O ponteiro sobe do zero uma vez
 * (CSS; com movimento reduzido, já parado no valor).
 */
export function ContaGiros({ nota, rotulo }: { nota: number; rotulo: string }) {
  const fracao = fracaoDaNota(nota);
  const angulo = anguloDaFracao(fracao);
  const preenchido = Math.min(fracao, 1);
  const ponta = GIRO.raio - 10;
  // O ponteiro é desenhado no ângulo final e gira a partir do zero: o CSS usa --giro-de.
  const estilo = { '--giro-de': `${GIRO.inicio - angulo}deg` } as CSSProperties;
  return (
    <svg
      className="conta-giros"
      viewBox={`0 0 ${GIRO.largura} ${GIRO.altura}`}
      role="img"
      aria-label={rotulo}
    >
      <path className="giro-trilho" d={arco(GIRO.inicio, GIRO.fim)} />
      <path className="giro-faixa" d={arco(anguloDaFracao(GIRO.faixa), GIRO.fim)} />
      {preenchido > 0 ? <path className="giro-valor" d={arco(GIRO.inicio, anguloDaFracao(preenchido))} /> : null}
      {marcas().map((m) => (
        <g key={m.valor} className={m.vermelha ? 'giro-marca giro-marca--vermelha' : 'giro-marca'}>
          <line x1={m.de.x} y1={m.de.y} x2={m.ate.x} y2={m.ate.y} strokeWidth={m.grande ? 2 : 1} />
          {m.texto ? (
            <text x={m.texto.x} y={m.texto.y + 3} textAnchor="middle">
              {m.valor}
            </text>
          ) : null}
        </g>
      ))}
      <g className="giro-ponteiro" style={estilo}>
        <line
          x1={GIRO.cx}
          y1={GIRO.cy}
          x2={GIRO.cx + ponta * Math.cos((angulo * Math.PI) / 180)}
          y2={GIRO.cy + ponta * Math.sin((angulo * Math.PI) / 180)}
        />
        <circle cx={GIRO.cx} cy={GIRO.cy} r={5} />
      </g>
      <text className="giro-numero" x={GIRO.cx} y={GIRO.cy + 32} textAnchor="middle">
        {textoNotaGeral(nota)}
      </text>
    </svg>
  );
}
