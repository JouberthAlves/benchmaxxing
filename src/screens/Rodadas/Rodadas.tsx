import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { seloDaRodada, type SeloAvisos as SeloAvisosDaRodada } from '../../components/avisos/logicaAvisos';
import { useAvisosDaTela } from '../../components/avisos/useAvisosDaTela';
import { BotaoVerExemplo, EstadoVazio } from '../../components/EstadoVazio';
import { Painel } from '../../components/Painel';
import { useDados, useNotasDaTela } from '../../dados';
import { emOrdemDeData, nomeCurto, resultadosDaBateria, testesFaltandoNaBateria } from '../../data/derivados';
import { fmt, fmtData, fmtDataHora } from '../../domain/formato';
import { textoNotaGeral, type NotaDaRodada } from '../../domain/nota';
import { textoMudancas } from '../../domain/mudancas';
import { bateriaDe, NOME_BATERIA } from '../../domain/perfil';
import { idsDaBateria, testeFeito } from '../../domain/rodada';
import type { Condicoes, IdBench, IdBenchBlender, Rodada } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePlataforma } from '../../platform/plataforma';
import { BATERIA } from '../NovaRodada/bateria';
import { rotuloAbrirPasta, rotuloVerNota, textoExcluirRodada } from './textos';
import './Rodadas.css';

function resumoCondicoes(c: Condicoes): string {
  return [
    c.gabineteFechado ? 'gabinete fechado' : 'gabinete aberto',
    c.planoEnergia ? `plano ${c.planoEnergia}` : null,
    // v0.9.1: o driver lido do Windows sem o pacote já vem como "driver 32.0…" (sem repetir a palavra).
    c.versaoDriverGpu
      ? /^driver\s/i.test(c.versaoDriverGpu)
        ? c.versaoDriverGpu
        : `driver ${c.versaoDriverGpu}`
      : null,
    c.perfilBios ? `BIOS ${c.perfilBios}` : null,
    c.ambienteC !== undefined ? `${c.ambienteC} °C no ambiente` : null,
    c.programasFechados ? 'programas fechados' : 'programas abertos',
    c.windows ? c.windows : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** v0.12.0: os testes da bateria Blender (o item Blender da Nova rodada vira dois na rodada). */
const NOME_TESTE_BLENDER: Readonly<Record<IdBenchBlender, string>> = {
  'blender-cpu': 'Blender no processador',
  'blender-gpu': 'Blender na placa de vídeo',
};

function nomeDoTeste(b: IdBench): string {
  if (b === 'blender-cpu' || b === 'blender-gpu') return NOME_TESTE_BLENDER[b];
  return BATERIA.find((item) => item.id === b)?.nome ?? b;
}

/** Nomes dos testes da bateria que faltam na rodada (v0.12.0: a bateria da rodada, a Clássica ou a Blender). */
function testesQueFaltam(r: Rodada): string[] {
  return testesFaltandoNaBateria(r).map(nomeDoTeste);
}

/**
 * "4 de 4 testes (2 digitados, 2 importados)". Conta só os testes da bateria da rodada (o Cinebench de
 * uma rodada antiga fica de fora); importado sem números é de antes da 0.8.0 ("só com o arquivo"). O
 * Blender rodado pelo app conta como importado (os números saem da saída do launcher); sem a pontuação
 * (faltou uma cena), não conta, como no `completa` (`testeFeito`).
 */
function resumoTestes(r: Rodada): string {
  const daBateria = resultadosDaBateria(r).filter(testeFeito);
  const digitados = daBateria.filter((x) => x.origem === 'digitado').length;
  const soArquivo = daBateria.filter((x) => x.origem === 'importado' && Object.keys(x.valores).length === 0).length;
  const importados = daBateria.length - digitados - soArquivo;
  const partes = [
    digitados ? `${digitados} ${digitados === 1 ? 'digitado' : 'digitados'}` : null,
    importados ? `${importados} ${importados === 1 ? 'importado' : 'importados'}` : null,
    soArquivo ? `${soArquivo} só com o arquivo` : null,
  ].filter(Boolean);
  const total = idsDaBateria(bateriaDe(r)).length;
  return `${daBateria.length} de ${total} testes${partes.length ? ` (${partes.join(', ')})` : ''}`;
}

/** v0.12.0: a etiqueta "Blender" na rodada da bateria Blender (a Clássica, a de sempre, fica sem). */
function EtiquetaBateria({ rodada }: { rodada: Rodada }) {
  if (bateriaDe(rodada) !== 'blender') return null;
  return (
    <span className="etiqueta etiqueta--bateria">
      <span className="sr-only">bateria </span>
      {NOME_BATERIA.blender}
    </span>
  );
}

/**
 * v0.14.0: o selo com a contagem dos avisos da rodada (os que aparecem na Nota, sem os dispensados); na
 * cor de erro com algum grave ou de risco ao hardware. Sem aviso, sem selo.
 */
function SeloAvisos({ selo }: { selo: SeloAvisosDaRodada | null }) {
  if (!selo) return null;
  return (
    <span className={`etiqueta ${selo.grave ? 'etiqueta--grave' : 'etiqueta--aviso'}`} title={selo.titulo}>
      <span aria-hidden="true">{selo.texto}</span>
      <span className="sr-only">{selo.titulo}</span>
    </span>
  );
}

/** v0.9.0: a nota geral calculada da rodada, ao lado do nome (nos dois modos). */
function NotaDaLinha({ nota }: { nota: NotaDaRodada | undefined }) {
  return (
    <p className="rodada-nota">
      <span className="rodada-nota-num">{nota ? textoNotaGeral(nota.geral) : '—'}</span>
      <span className="rodada-nota-rotulo">nota</span>
    </p>
  );
}

/** v0.8.0 (Parte 3): "Mudou: pasta térmica (GPU), …" / "Nada mudou" / "Linha de base". Rodada antiga: nada. */
function LinhaMudancas({ rodada }: { rodada: Rodada }) {
  const texto = textoMudancas(rodada.mudancas);
  return texto ? <p className="rodada-mudancas">{texto}</p> : null;
}

interface Props {
  /** Rodada recém-salva: aparece em foco (v0.7.0). */
  rodadaEmFoco?: string;
}

/** Histórico das rodadas: as de exemplo (com `verExemplo`) ou as salvas (v0.7.0). */
export function Rodadas({ rodadaEmFoco }: Props) {
  const { verExemplo } = useDados();
  const irPara = useIrPara();
  const novaRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Rodadas</h1>
          <p className="tela-sub">O histórico de todas as rodadas de benchmark do seu PC.</p>
        </div>
        <Button ref={novaRef} type="button" onClick={() => irPara('nova-rodada')}>
          Nova rodada
        </Button>
      </div>
      {verExemplo ? (
        <RodadasExemplo />
      ) : (
        <RodadasReais rodadaEmFoco={rodadaEmFoco} focarDepoisDeExcluir={() => novaRef.current?.focus()} />
      )}
    </div>
  );
}

function CompararCom({ rodada, outras }: { rodada: Rodada; outras: readonly Rodada[] }) {
  const irPara = useIrPara();
  const [aberto, setAberto] = useState(false);
  const idOpcoes = `comparar-${rodada.id}`;

  function comparar(outra: Rodada) {
    const [antes, depois] = rodada.data <= outra.data ? [rodada, outra] : [outra, rodada];
    irPara('comparar', { compararA: antes.id, compararB: depois.id });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={aberto}
        aria-controls={aberto ? idOpcoes : undefined}
        onClick={() => setAberto((a) => !a)}
        disabled={outras.length === 0}
      >
        Comparar com…
      </Button>
      {aberto ? (
        <div className="rodada-comparar" id={idOpcoes}>
          <p className="mudo">Comparar {nomeCurto(rodada).toLowerCase()} com:</p>
          <div className="botoes">
            {outras.map((o) => (
              <Button key={o.id} type="button" variant="outline" size="sm" onClick={() => comparar(o)}>
                {o.nome}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}

function RodadasExemplo() {
  const irPara = useIrPara();
  const { rodadas: daTela, notas } = useNotasDaTela();
  const { avisos, dispensas } = useAvisosDaTela();
  const rodadas = emOrdemDeData(daTela);

  return (
    <Painel titulo="Histórico" exemplo>
      <ul className="rodadas-lista">
        {rodadas.map((r) => {
          const faltam = testesQueFaltam(r);
          return (
            <li key={r.id} className="rodada">
              <div className="rodada-linha">
                <div className="rodada-texto">
                  <h3 className="rodada-nome">{r.nome}</h3>
                  <p className="rodada-meta">
                    <span>{fmtData(r.data)}</span>
                    <EtiquetaBateria rodada={r} />
                    <span className={`etiqueta ${r.completa ? 'etiqueta--ok' : 'etiqueta--aviso'}`}>
                      {r.completa ? 'completa' : 'incompleta'}
                    </span>
                    <SeloAvisos selo={seloDaRodada(avisos.get(r.id) ?? [], dispensas, r, rodadas)} />
                    {!r.completa && faltam.length ? (
                      <span className="cor-aviso rodada-falta">falta {faltam.join(', ')}</span>
                    ) : null}
                  </p>
                  <LinhaMudancas rodada={r} />
                  <p className="rodada-condicoes">{resumoCondicoes(r.condicoes)}</p>
                </div>
                <NotaDaLinha nota={notas.get(r.id)} />
              </div>
              <div className="botoes">
                <Button type="button" variant="outline" size="sm" onClick={() => irPara('nota', { rodadaId: r.id })}>
                  Ver nota
                </Button>
                <CompararCom rodada={r} outras={rodadas.filter((o) => o.id !== r.id)} />
              </div>
            </li>
          );
        })}
      </ul>
    </Painel>
  );
}

function RodadasReais({ rodadaEmFoco, focarDepoisDeExcluir }: Props & { focarDepoisDeExcluir: () => void }) {
  const { carregando, abrirPastaRodada } = useDados();
  const { rodadas, notas } = useNotasDaTela();
  const { avisos, dispensas } = useAvisosDaTela();
  const irPara = useIrPara();
  const [mensagem, setMensagem] = useState('');
  const focoRef = useRef<HTMLHeadingElement>(null);
  // A mais nova primeiro: a que acabou de ser salva fica no topo.
  const lista = [...rodadas].reverse();

  // Rodada recém-salva: o foco vai pro nome dela (e a tela rola até ela).
  useEffect(() => {
    if (!rodadaEmFoco || carregando) return;
    focoRef.current?.focus({ preventScroll: true });
    focoRef.current?.scrollIntoView({ block: 'nearest' });
  }, [rodadaEmFoco, carregando]);

  // Um só status, sempre o primeiro filho do Painel (o mesmo nó nos três ramos): "X excluída." da
  // última rodada é anunciado mesmo com a lista virando o estado vazio.
  const status = (
    <p className="sr-only" role="status">
      {carregando ? 'Carregando as rodadas…' : mensagem}
    </p>
  );

  if (carregando) {
    return (
      <Painel titulo="Histórico">
        {status}
        <p className="mudo" aria-hidden="true">
          Carregando as rodadas…
        </p>
      </Painel>
    );
  }

  if (lista.length === 0) {
    return (
      <Painel titulo="Histórico">
        {status}
        <EstadoVazio
          titulo="Nenhuma rodada ainda."
          acoes={
            <>
              <Button type="button" onClick={() => irPara('nova-rodada')}>
                Fazer a primeira rodada
              </Button>
              <BotaoVerExemplo />
            </>
          }
        >
          <p className="mudo">Cada rodada salva aparece aqui, com os testes feitos e as condições em que rodou.</p>
        </EstadoVazio>
      </Painel>
    );
  }

  return (
    <Painel titulo="Histórico">
      {status}
      <ul className="rodadas-lista">
        {lista.map((r) => {
          const faltam = testesQueFaltam(r);
          const jogos = r.jogos ?? [];
          const emFoco = r.id === rodadaEmFoco;
          return (
            <li key={r.id} className={emFoco ? 'rodada rodada--foco' : 'rodada'}>
              <div className="rodada-linha">
                <div className="rodada-texto">
                  <h3 className="rodada-nome" ref={emFoco ? focoRef : undefined} tabIndex={emFoco ? -1 : undefined}>
                    {r.nome}
                    {emFoco ? <span className="rodada-nova"> · salva agora</span> : null}
                  </h3>
                  <p className="rodada-meta">
                    <span>{fmtDataHora(r.data)}</span>
                    <EtiquetaBateria rodada={r} />
                    <span className={`etiqueta ${r.completa ? 'etiqueta--ok' : 'etiqueta--aviso'}`}>
                      {r.completa ? 'completa' : 'incompleta'}
                    </span>
                    <SeloAvisos selo={seloDaRodada(avisos.get(r.id) ?? [], dispensas, r, rodadas)} />
                    {!r.completa && faltam.length ? (
                      <span className="cor-aviso rodada-falta">falta {faltam.join(', ')}</span>
                    ) : null}
                  </p>
                  <p className="rodada-testes">{resumoTestes(r)}</p>
                  <p className="rodada-testes">
                    {jogos.length === 0
                      ? 'Nenhum jogo medido.'
                      : `Jogos: ${jogos.map((j) => `${j.nome} (${fmt(j.fpsMedio)} FPS)`).join(', ')}.`}
                  </p>
                  <LinhaMudancas rodada={r} />
                  <p className="rodada-condicoes">{resumoCondicoes(r.condicoes)}</p>
                </div>
                <NotaDaLinha nota={notas.get(r.id)} />
              </div>
              <div className="botoes">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={rotuloVerNota(r.nome)}
                  onClick={() => irPara('nota', { rodadaId: r.id })}
                >
                  Ver nota
                </Button>
                {abrirPastaRodada ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={rotuloAbrirPasta(r.nome)}
                    onClick={() => {
                      setMensagem('');
                      abrirPastaRodada(r.id).catch(() => setMensagem(`Não deu pra abrir a pasta da ${r.nome}.`));
                    }}
                  >
                    Abrir pasta
                  </Button>
                ) : null}
                <CompararCom rodada={r} outras={lista.filter((o) => o.id !== r.id)} />
                <ExcluirRodada
                  rodada={r}
                  aoExcluir={() => setMensagem(`${r.nome} excluída.`)}
                  focarDepois={focarDepoisDeExcluir}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </Painel>
  );
}

/** "Excluir" com confirmação no Dialog: apaga a rodada (e, no desktop, a pasta com os originais). */
function ExcluirRodada({
  rodada,
  aoExcluir,
  focarDepois,
}: {
  rodada: Rodada;
  aoExcluir: () => void;
  /** A rodada some da lista com o botão: o foco vai pro "Nova rodada" do topo, não pro body. */
  focarDepois: () => void;
}) {
  const { excluirRodada } = useDados();
  // v0.13.0: o navegador não guarda os arquivos: o texto da pasta é só do desktop.
  const desktop = usePlataforma().tipo === 'desktop';
  const [aberto, setAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState('');
  const excluida = useRef(false);

  async function confirmar() {
    setExcluindo(true);
    setErro('');
    try {
      await excluirRodada(rodada.id);
      excluida.current = true;
      setAberto(false);
      aoExcluir();
    } catch {
      setErro('Não deu pra excluir a rodada. Tente de novo.');
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(a) => {
        if (!excluindo) setAberto(a);
        if (a) setErro('');
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label={`Excluir ${rodada.nome}`}>
          Excluir
        </Button>
      </DialogTrigger>
      <DialogContent
        onCloseAutoFocus={(e) => {
          if (!excluida.current) return;
          e.preventDefault();
          focarDepois();
        }}
      >
        <DialogHeader>
          <DialogTitle>Excluir a {rodada.nome}?</DialogTitle>
          <DialogDescription>{textoExcluirRodada(desktop)}</DialogDescription>
        </DialogHeader>
        {erro ? (
          <p className="campo-erro" role="alert">
            {erro}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={excluindo}>
              Cancelar
            </Button>
          </DialogClose>
          <Button type="button" onClick={() => void confirmar()} disabled={excluindo}>
            {excluindo ? 'Excluindo…' : 'Excluir rodada'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
