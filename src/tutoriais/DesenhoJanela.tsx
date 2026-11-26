import type { ReactNode, SVGProps } from 'react';
import type { DesenhoTutorial } from './passos';
import './tutoriais.css';

/*
 * Desenhos dos tutoriais (v0.8.0): a janela de cada programa em desenho simples, nas cores do app
 * (só tokens), nunca print. O alvo numerado (anel --brand com o número) aponta o que clicar; o
 * número é o do passo na lista ao lado. O desenho inteiro é uma imagem pro leitor de tela (role=img
 * com a descrição); os passos em texto dizem o mesmo.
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

/** O que clicar: anel da marca e o número do passo no canto. Sem número, o alvo não aparece marcado. */
export function Alvo({ n, children, className }: { n: number | undefined; children: ReactNode; className?: string }) {
  if (n === undefined) return <span className={['desenho-item', className].filter(Boolean).join(' ')}>{children}</span>;
  return (
    <span className={['desenho-item', 'alvo', className].filter(Boolean).join(' ')} data-n={n}>
      {children}
    </span>
  );
}

/** Botão desenhado (não é botão de verdade). */
function BotaoDesenho({ children, cor }: { children: ReactNode; cor?: 'ok' | 'laranja' }) {
  return <span className={cor ? `desenho-botao desenho-botao--${cor}` : 'desenho-botao'}>{children}</span>;
}

/** Fio cinza no lugar de texto e números (a forma, não o conteúdo). */
function Fio({ largura = '100%' }: { largura?: string }) {
  return <span className="desenho-fio" style={{ width: largura }} />;
}

function Icone({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

function numeroDe(n: number | undefined): string {
  return n === undefined ? '' : ` (número ${n})`;
}

function DesenhoHwinfo({ alvos }: { alvos: { log: number } }) {
  return (
    <DesenhoJanela
      titulo="HWiNFO64 · Estado dos sensores"
      descricao={`Desenho da janela Estado dos sensores do HWiNFO, com a barra de baixo: setas, rede, o relógio do tempo decorrido e, à direita dele, o botão da folha com o + verde, marcado${numeroDe(alvos.log)}; depois o relógio de zerar, a engrenagem e o X.`}
    >
      <span className="desenho-linha">
        <span className="desenho-rotulo">Uso total da CPU</span>
        <Fio largura="30%" />
      </span>
      <span className="desenho-linha">
        <span className="desenho-rotulo">CPU (Tctl/Tdie)</span>
        <Fio largura="24%" />
      </span>
      <span className="desenho-linha">
        <span className="desenho-rotulo">Temperatura GPU</span>
        <Fio largura="20%" />
      </span>
      <span className="desenho-barra">
        <Icone>
          <path d="M6 4L2 8l4 4M10 4l4 4-4 4" />
        </Icone>
        <Icone>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M2.5 8h11M8 2.5c2 2 2 9 0 11M8 2.5c-2 2-2 9 0 11" />
        </Icone>
        <span className="desenho-relogio">0:12:34</span>
        <Alvo n={alvos.log}>
          <Icone>
            <path d="M3.5 1.5h6l3 3v10h-9z" />
            <path d="M9.5 1.5v3h3" />
            <path d="M8 7.5v5M5.5 10h5" className="desenho-mais" strokeWidth={2} />
          </Icone>
        </Alvo>
        <Icone>
          <circle cx="8" cy="9" r="5" />
          <path d="M8 6.5V9l1.5 1.5M6.5 2h3" />
        </Icone>
        <Icone>
          <circle cx="8" cy="8" r="2" />
          <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" />
        </Icone>
        <Icone>
          <path d="M4 4l8 8M12 4l-8 8" />
        </Icone>
      </span>
    </DesenhoJanela>
  );
}

function DesenhoCpuz({ alvos }: { alvos: { aba?: number; bench?: number; numeros?: number; stress?: number; versao?: number } }) {
  const marcados = [
    alvos.aba !== undefined ? `a aba Bench${numeroDe(alvos.aba)}` : '',
    alvos.bench !== undefined ? `o botão Bench CPU${numeroDe(alvos.bench)}` : '',
    alvos.numeros !== undefined ? `os números de This Processor${numeroDe(alvos.numeros)}` : '',
    alvos.stress !== undefined ? `o botão Stress CPU${numeroDe(alvos.stress)}` : '',
    alvos.versao !== undefined ? `a CPUID Benchmark Version${numeroDe(alvos.versao)}` : '',
  ].filter(Boolean);
  return (
    <DesenhoJanela
      titulo="CPU-Z · Bench"
      descricao={`Desenho da aba Bench do CPU-Z, com This Processor (CPU Single Thread e CPU Multi Thread), os botões Bench CPU e Stress CPU e a versão do benchmark embaixo. Marcados: ${marcados.join(', ')}.`}
    >
      <span className="desenho-menu">
        <span>CPU</span>
        <span>Mainboard</span>
        <span>Memory</span>
        <Alvo n={alvos.aba} className="desenho-aba">
          Bench
        </Alvo>
      </span>
      <Alvo n={alvos.numeros} className="desenho-grupo">
        <span className="desenho-grupo-nome">This Processor</span>
        <span className="desenho-linha">
          <span className="desenho-rotulo">CPU Single Thread</span>
          <Fio largura="34%" />
        </span>
        <span className="desenho-linha">
          <span className="desenho-rotulo">CPU Multi Thread</span>
          <Fio largura="56%" />
        </span>
      </Alvo>
      <span className="desenho-botoes">
        <Alvo n={alvos.bench}>
          <BotaoDesenho>Bench CPU</BotaoDesenho>
        </Alvo>
        <Alvo n={alvos.stress}>
          <BotaoDesenho>Stress CPU</BotaoDesenho>
        </Alvo>
      </span>
      <Alvo n={alvos.versao} className="desenho-pe">
        CPUID Benchmark Version 17.01.64
      </Alvo>
    </DesenhoJanela>
  );
}

function DesenhoFurmark({ alvos }: { alvos: { api?: number; preset?: number } }) {
  return (
    <DesenhoJanela
      titulo="FurMark 2"
      descricao={`Desenho do FurMark 2: à esquerda, Graphics Test: FurMark, 3D API: OpenGL${alvos.api !== undefined ? ` (marcado${numeroDe(alvos.api)})` : ''} e Resolution: 1920x1080 (FHD); à direita, o botão RUN TEST, que é só stress, e o botão laranja BENCHMARK Preset 1920x1080${alvos.preset !== undefined ? ` (marcado${numeroDe(alvos.preset)})` : ''}.`}
    >
      <span className="desenho-colunas">
        <span className="desenho-coluna">
          <span className="desenho-campo">Graphics Test: FurMark</span>
          <Alvo n={alvos.api}>
            <span className="desenho-campo">3D API: OpenGL</span>
          </Alvo>
          <span className="desenho-campo">Resolution: 1920x1080 (FHD)</span>
        </span>
        <span className="desenho-coluna">
          <BotaoDesenho>RUN TEST</BotaoDesenho>
          <Alvo n={alvos.preset}>
            <BotaoDesenho cor="laranja">BENCHMARK Preset 1920x1080</BotaoDesenho>
          </Alvo>
        </span>
      </span>
    </DesenhoJanela>
  );
}

function DesenhoCrystalDiskMark({ alvos }: { alvos: { campos?: number; all?: number; salvar?: number } }) {
  return (
    <DesenhoJanela
      titulo="CrystalDiskMark 9.0.3"
      descricao={`Desenho do CrystalDiskMark: no topo, os campos 3, 1GiB, C: e MB/s${numeroDe(alvos.campos)} e o botão verde All à esquerda${numeroDe(alvos.all)}; o menu Arquivo aberto em Save (text), Ctrl+T${numeroDe(alvos.salvar)}.`}
    >
      <span className="desenho-menu">
        <Alvo n={alvos.salvar}>Arquivo</Alvo>
        <span>Configurações</span>
        <span>Tema</span>
        <span>Ajuda</span>
      </span>
      <span className="desenho-submenu">
        <Alvo n={alvos.salvar}>
          <span className="desenho-submenu-item">
            Save (text) <span className="desenho-atalho">Ctrl+T</span>
          </span>
        </Alvo>
      </span>
      <span className="desenho-linha desenho-linha--topo">
        <Alvo n={alvos.all}>
          <BotaoDesenho cor="ok">All</BotaoDesenho>
        </Alvo>
        <Alvo n={alvos.campos} className="desenho-campos">
          <span className="desenho-campo">3</span>
          <span className="desenho-campo">1GiB</span>
          <span className="desenho-campo">C:</span>
          <span className="desenho-campo">MB/s</span>
        </Alvo>
      </span>
      <span className="desenho-linha">
        <span className="desenho-rotulo">SEQ1M Q8T1</span>
        <Fio largura="30%" />
        <Fio largura="26%" />
      </span>
      <span className="desenho-linha">
        <span className="desenho-rotulo">RND4K Q1T1</span>
        <Fio largura="14%" />
        <Fio largura="18%" />
      </span>
    </DesenhoJanela>
  );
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

/** O desenho de um programa, com os alvos numerados do tutorial. */
export function Desenho({ desenho }: { desenho: DesenhoTutorial }) {
  switch (desenho.programa) {
    case 'hwinfo':
      return <DesenhoHwinfo alvos={desenho.alvos} />;
    case 'cpuz':
      return <DesenhoCpuz alvos={desenho.alvos} />;
    case 'furmark':
      return <DesenhoFurmark alvos={desenho.alvos} />;
    case 'crystaldiskmark':
      return <DesenhoCrystalDiskMark alvos={desenho.alvos} />;
    case 'cyberpunk':
      return <DesenhoCyberpunk alvos={desenho.alvos} />;
  }
}
