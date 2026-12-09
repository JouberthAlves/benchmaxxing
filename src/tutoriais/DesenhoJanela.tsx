import type { ReactNode } from 'react';
import type { DesenhoTutorial } from './passos';
import { PrintJanela } from './PrintJanela';
import { numeroDe, printsDoTutorial, temPrint } from './prints';
import './tutoriais.css';

/*
 * Desenhos dos tutoriais (v0.8.0): a janela do programa em desenho simples, nas cores do app (só
 * tokens). O alvo numerado (anel --brand com o número) aponta o que clicar; o número é o do passo na
 * lista ao lado. O desenho inteiro é uma imagem pro leitor de tela (role=img com a descrição); os
 * passos em texto dizem o mesmo.
 * v0.9.1: HWiNFO, CPU-Z, FurMark 2 e CrystalDiskMark viraram print real (`PrintJanela`, `prints.ts`);
 * o desenho ficou só pro Cyberpunk 2077 (opcional).
 */

interface PropsJanela {
  titulo: string;
  /** Descrição pro leitor de tela (o que o desenho mostra e o que está marcado). */
  descricao: string;
  children: ReactNode;
}

/** A janela: barra de título com as três bolinhas e o corpo. */
export function DesenhoJanela({ titulo, descricao, children }: PropsJanela) {
  return (
    <div className="desenho" role="img" aria-label={descricao}>
      <div className="desenho-titulo">
        <span className="desenho-bolinhas">
          <span />
          <span />
          <span />
        </span>
        <span className="desenho-nome">{titulo}</span>
      </div>
      <div className="desenho-corpo">{children}</div>
    </div>
  );
}

/** O que clicar: anel da marca e o número do passo no canto. */
function Alvo({ n, children }: { n: number; children: ReactNode }) {
  return (
    <span className="desenho-item alvo" data-n={n}>
      {children}
    </span>
  );
}

/** Botão desenhado (não é botão de verdade). */
function BotaoDesenho({ children }: { children: ReactNode }) {
  return <span className="desenho-botao">{children}</span>;
}

/** Fio cinza no lugar de texto e números (a forma, não o conteúdo). */
function Fio({ largura = '100%' }: { largura?: string }) {
  return <span className="desenho-fio" style={{ width: largura }} />;
}

function DesenhoCyberpunk({ alvos }: { alvos: { benchmark: number } }) {
  return (
    <DesenhoJanela
      titulo="Cyberpunk 2077 · Configurações"
      descricao={`Desenho das configurações do Cyberpunk 2077 na aba Gráficos, com o botão Executar benchmark marcado${numeroDe(alvos.benchmark)}.`}
    >
      <span className="desenho-menu">
        <span>Jogabilidade</span>
        <span>Som</span>
        <span className="desenho-aba-atual">Gráficos</span>
        <span>Controles</span>
      </span>
      <span className="desenho-linha">
        <span className="desenho-rotulo">Predefinição rápida</span>
        <Fio largura="28%" />
      </span>
      <span className="desenho-linha">
        <span className="desenho-rotulo">Resolução</span>
        <Fio largura="22%" />
      </span>
      <span className="desenho-botoes">
        <Alvo n={alvos.benchmark}>
          <BotaoDesenho>Executar benchmark</BotaoDesenho>
        </Alvo>
      </span>
    </DesenhoJanela>
  );
}

/**
 * O que ilustra um tutorial: o print real (HWiNFO, CPU-Z, FurMark 2 e CrystalDiskMark, com os alvos
 * numerados) ou o desenho (Cyberpunk 2077). Dois prints (CrystalDiskMark com o passo de salvar): a
 * legenda fica só no último.
 */
export function Desenho({ desenho }: { desenho: DesenhoTutorial }) {
  if (!temPrint(desenho)) return <DesenhoCyberpunk alvos={desenho.alvos} />;
  const prints = printsDoTutorial(desenho);
  return (
    <div className="prints">
      {prints.map((p, i) => (
        <PrintJanela key={p.chave} imagem={p.imagem} alt={p.alt} alvos={p.alvos} legenda={i === prints.length - 1} />
      ))}
    </div>
  );
}
