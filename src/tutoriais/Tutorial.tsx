import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { IconeChevronBaixo } from '@/components/ui/icones';
import { SITES_OFICIAIS } from '../domain/sitesOficiais';
import type { IdBateria } from '../domain/tipos';
import { usePlataforma } from '../platform/plataforma';
import { Desenho } from './DesenhoJanela';
import { COMO_PEGAR, comPastaLog, pedacosDoTexto, type PassoTutorial } from './passos';
import './tutoriais.css';

/** Texto com `**negrito**` e `` `código` `` (ver passos.ts). */
export function TextoMarcado({ texto }: { texto: string }) {
  return (
    <>
      {pedacosDoTexto(texto).map((p, i) =>
        p.tipo === 'negrito' ? (
          <strong key={i}>{p.texto}</strong>
        ) : p.tipo === 'codigo' ? (
          <code key={i} className="tut-codigo">
            {p.texto}
          </code>
        ) : (
          <span key={i}>{p.texto}</span>
        ),
      )}
    </>
  );
}

/** Caminho em fonte mono, que quebra dentro da caixa (sem rolagem lateral). */
export function Caminho({ children }: { children: string }) {
  return <span className="tut-caminho">{children}</span>;
}

/**
 * Passos numerados de um tutorial. `extra(passo)` põe algo embaixo do texto do passo (o botão de
 * escolher a pasta, a versão do CPU-Z).
 */
export function ListaPassos({
  passos,
  pastaLog,
  extra,
}: {
  passos: readonly PassoTutorial[];
  pastaLog?: string;
  extra?: (passo: PassoTutorial) => ReactNode;
}) {
  return (
    <ol className="tut-passos">
      {passos.map((p) => (
        <li key={p.texto}>
          <TextoMarcado texto={comPastaLog(p.texto, pastaLog)} />
          {p.caminho ? <Caminho>{comPastaLog(p.caminho, pastaLog)}</Caminho> : null}
          {extra?.(p)}
        </li>
      ))}
    </ol>
  );
}

/**
 * "Abrir o site oficial": no desktop, pela ponte (o processo principal só abre a lista fixa); no
 * navegador, um link normal que abre em outra aba.
 */
export function BotaoSiteOficial({ programa, nome }: { programa: IdBateria; nome: string }) {
  const plataforma = usePlataforma();
  const [erro, setErro] = useState('');
  const url = SITES_OFICIAIS[programa];
  const abrir = plataforma.abrirSiteOficial;
  if (!abrir) {
    return (
      <Button asChild variant="outline" size="sm" className="hover:bg-accent">
        <a href={url} target="_blank" rel="noopener noreferrer">
          Abrir o site oficial<span className="sr-only"> do {nome} (abre em outra aba)</span>
        </a>
      </Button>
    );
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setErro('');
          abrir(url).catch(() => setErro('Não deu pra abrir o navegador.'));
        }}
      >
        Abrir o site oficial<span className="sr-only"> do {nome} (abre no navegador)</span>
      </Button>
      {erro ? (
        <span className="campo-erro" role="alert">
          {erro}
        </span>
      ) : null}
    </>
  );
}

/**
 * O miolo do "Como pegar o arquivo": os passos, o print (ou o desenho) e o pé com "Abrir a pasta" (só
 * no desktop) e a nota. v0.9.1: separado do recolhível, pro item da bateria abrir o mesmo bloco pelo
 * gatilho dele ("Ver como ›").
 */
export function ComoPegarCorpo({ programa, pastaLog }: { programa: IdBateria | 'cyberpunk'; pastaLog?: string }) {
  const plataforma = usePlataforma();
  const tutorial = COMO_PEGAR[programa];
  const [erroPasta, setErroPasta] = useState('');
  const abrirPasta = plataforma.abrirPastaDoPrograma;
  const pasta = tutorial.pasta;

  return (
    <>
      <div className={tutorial.desenho ? 'como-corpo' : 'como-corpo como-corpo--so-texto'}>
        <ListaPassos passos={tutorial.passos} pastaLog={pastaLog} />
        {tutorial.desenho ? <Desenho desenho={tutorial.desenho} /> : null}
      </div>
      {(abrirPasta && pasta) || tutorial.nota ? (
        <div className="como-pe">
          {abrirPasta && pasta ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="como-abrir"
              onClick={() => {
                setErroPasta('');
                abrirPasta(pasta, pastaLog).catch(() =>
                  setErroPasta('Não deu pra abrir a pasta: ela ainda não existe neste PC ou foi movida.'),
                );
              }}
            >
              {comPastaLog(tutorial.rotuloPasta ?? 'Abrir a pasta', pastaLog)}
            </Button>
          ) : null}
          {tutorial.nota ? (
            <p className="mudo como-nota">
              <TextoMarcado texto={tutorial.nota} />
            </p>
          ) : null}
          {erroPasta ? (
            <p className="campo-erro como-erro" role="alert">
              {erroPasta}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * B · "Como pegar o arquivo": bloco recolhível, fechado por padrão. `abertoSozinho` (o jogo ficou
 * pendente depois da procura do app) abre de saída. v0.9.1: a bateria usa o `ComoPegarCorpo` com o
 * recolhível dela (abre só o teste da vez); aqui fica o do Cyberpunk 2077, no passo dos jogos.
 */
export function ComoPegarArquivo({
  programa,
  pastaLog,
  abertoSozinho = false,
}: {
  programa: IdBateria | 'cyberpunk';
  pastaLog?: string;
  abertoSozinho?: boolean;
}) {
  const tutorial = COMO_PEGAR[programa];
  const [aberto, setAberto] = useState(abertoSozinho);
  // Quando passa a "abrir sozinho" (a procura terminou e o item continuou pendente), abre; fechar à
  // mão depois disso vale.
  const [abertoSozinhoAntes, setAbertoSozinhoAntes] = useState(abertoSozinho);
  if (abertoSozinho !== abertoSozinhoAntes) {
    setAbertoSozinhoAntes(abertoSozinho);
    if (abertoSozinho) setAberto(true);
  }

  return (
    <Collapsible open={aberto} onOpenChange={setAberto} className="como">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="como-gatilho">
          <IconeChevronBaixo className="como-chevron" />
          {tutorial.titulo}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="como-conteudo">
        <ComoPegarCorpo programa={programa} pastaLog={pastaLog} />
      </CollapsibleContent>
    </Collapsible>
  );
}
