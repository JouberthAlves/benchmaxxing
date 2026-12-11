import { useId, useRef, useState, type CSSProperties, type PointerEvent as EventoPonteiro } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PontoSerie, TesteTrecho, TipoBateria, TrechoBateria } from '../../domain/tipos';
import {
  CARGA_DA_BATERIA,
  corDoTrecho,
  emOrdemDosTestes,
  horaNoLog,
  moverBorda,
  nomeDoTrecho,
  tDaHora,
  trechoAMao,
  trechosDaBateria,
} from './trechos';

interface Props {
  /** v0.12.0: a bateria do log (na Blender, o render na CPU e na GPU no lugar do CPU-Z e do FurMark 2). */
  bateria?: TipoBateria;
  serie: readonly PontoSerie[];
  trechos: readonly TrechoBateria[];
  inicioLog: string | undefined;
  /** Os números lidos do log (pras etiquetas: pico da CPU, da GPU e o estrangulamento). */
  importados: Record<string, number> | undefined;
  /** A pessoa já confirmou os trechos (o "confira" some). */
  confirmados: boolean;
  /** Lendo o log de novo com os trechos ajustados. */
  lendo: boolean;
  erro?: string;
  aoConfirmar: (trechos: TrechoBateria[]) => void;
}

const ERRO_FORA_DO_LOG = 'Esse horário fica fora do log.';

/**
 * Campo de horário de uma ponta do trecho, com rascunho de texto próprio: enquanto a pessoa digita,
 * o campo mostra o que ela digitou (não volta pro valor antigo a cada tecla). Horário completo e
 * dentro do log já move a faixa; fora do log, o erro só aparece ao sair do campo (ou no Enter).
 */
function CampoHora({
  id,
  valor,
  invalido,
  aplicar,
  avisar,
}: {
  id: string;
  /** O horário da ponta no rascunho dos trechos. */
  valor: string;
  invalido: boolean;
  /** Aplica o horário; false = fora do log (não mudou nada). */
  aplicar: (hora: string) => boolean;
  avisar: (erro: string | undefined) => void;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const [focado, setFocado] = useState(false);
  // A ponta mudou por fora (arrastando a borda): fora do campo, ele volta a mostrar o valor.
  const [valorAntes, setValorAntes] = useState(valor);
  if (valor !== valorAntes) {
    setValorAntes(valor);
    if (!focado) setTexto(null);
  }

  function conferir() {
    if (texto === null) return;
    if (aplicar(texto)) {
      setTexto(null);
      avisar(undefined);
    } else {
      avisar(ERRO_FORA_DO_LOG);
    }
  }

  return (
    <Input
      id={id}
      type="time"
      step={1}
      className="campo-input trecho-input"
      value={texto ?? valor}
      aria-invalid={invalido || undefined}
      onFocus={() => setFocado(true)}
      onChange={(e) => {
        const hora = e.target.value;
        setTexto(hora);
        if (aplicar(hora)) avisar(undefined);
      }}
      onBlur={() => {
        setFocado(false);
        conferir();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          conferir();
        }
      }}
    />
  );
}

function grau(v: number | undefined): string {
  return v === undefined ? '—' : `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v)} °C`;
}

/**
 * Conferência dos trechos do log do HWiNFO (v0.8.0): a linha do tempo com uma faixa por teste (cor da
 * peça), o horário nas pontas e as etiquetas dos valores. Ajuste arrastando as bordas de uma faixa
 * ou, pelo teclado, nos campos de horário de cada trecho; "Confirmar trechos" lê o log de novo com
 * eles. Trecho de confiança baixa vem marcado "confira".
 * v0.12.0: os trechos seguem a bateria (na Blender, o render do Blender na CPU e na GPU).
 */
export function ConferirTrechos({
  bateria = 'classica',
  serie,
  trechos,
  inicioLog,
  importados,
  confirmados,
  lendo,
  erro,
  aoConfirmar,
}: Props) {
  const id = useId();
  const duracao = Math.max(serie[serie.length - 1]?.t ?? 0, ...trechos.map((t) => t.fim), 1);
  const [rascunho, setRascunho] = useState<TrechoBateria[]>(() => emOrdemDosTestes(trechos));
  const [mexeu, setMexeu] = useState(false);
  const [errosHora, setErrosHora] = useState<Partial<Record<TesteTrecho, string>>>({});
  // Recomeço do rascunho (trechos novos ou "Desfazer ajustes"): os campos de horário largam o que foi digitado.
  const [recomeco, setRecomeco] = useState(0);
  const linha = useRef<HTMLDivElement>(null);
  const arrasto = useRef<{ teste: TesteTrecho; borda: 'inicio' | 'fim' } | null>(null);

  // Trechos novos do log (outro arquivo, ou a leitura depois de confirmar): o rascunho recomeça deles.
  const [trechosAntes, setTrechosAntes] = useState(trechos);
  if (trechos !== trechosAntes) {
    setTrechosAntes(trechos);
    setRascunho(emOrdemDosTestes(trechos));
    setMexeu(false);
    setErrosHora({});
    setRecomeco((n) => n + 1);
  }

  const faltando = trechosDaBateria(bateria).filter((t) => !rascunho.some((r) => r.teste === t.teste));
  const carga = CARGA_DA_BATERIA[bateria];

  function trocar(teste: TesteTrecho, mudar: (t: TrechoBateria) => TrechoBateria) {
    setRascunho((r) => r.map((t) => (t.teste === teste ? mudar(t) : t)));
    setMexeu(true);
  }

  function tNoPonteiro(e: EventoPonteiro<HTMLElement>): number | null {
    const caixa = linha.current?.getBoundingClientRect();
    if (!caixa || caixa.width <= 0) return null;
    return ((e.clientX - caixa.left) / caixa.width) * duracao;
  }

  function aoMover(e: EventoPonteiro<HTMLElement>) {
    const a = arrasto.current;
    if (!a) return;
    const t = tNoPonteiro(e);
    if (t !== null) trocar(a.teste, (x) => moverBorda(x, a.borda, t, duracao));
  }

  /** Horário digitado numa ponta: dentro do log, move a borda; fora, não muda nada (false). */
  function aplicarHora(teste: TesteTrecho, borda: 'inicio' | 'fim', hora: string): boolean {
    const t = tDaHora(inicioLog, hora, duracao);
    if (t === null) return false;
    trocar(teste, (x) => moverBorda(x, borda, t, duracao));
    return true;
  }

  const etiquetas: { texto: string; tipo: 'ok' | 'aviso' }[] = [];
  if (importados?.tempMaxCpu !== undefined) {
    etiquetas.push({ texto: `${nomeDoTrecho(carga.cpu)}: pico da CPU ${grau(importados.tempMaxCpu)}`, tipo: 'ok' });
  }
  if (importados?.tempMaxGpu !== undefined) {
    const hotspot = importados.hotspotMaxGpu !== undefined ? ` · hotspot ${grau(importados.hotspotMaxGpu)}` : '';
    etiquetas.push({ texto: `${nomeDoTrecho(carga.gpu)}: pico da GPU ${grau(importados.tempMaxGpu)}${hotspot}`, tipo: 'ok' });
  }
  if (importados?.estrangulou !== undefined) {
    etiquetas.push(
      importados.estrangulou
        ? { texto: 'houve estrangulamento térmico', tipo: 'aviso' }
        : { texto: 'sem estrangulamento', tipo: 'ok' },
    );
  }

  const pct = (t: number) => `${(Math.max(0, Math.min(t, duracao)) / duracao) * 100}%`;

  return (
    <section className="trechos" aria-labelledby={`${id}-titulo`}>
      <h4 className="trechos-titulo" id={`${id}-titulo`}>
        Conferir os trechos do log
      </h4>
      <p className="mudo trechos-sub">
        O app separou o log pela carga e mostra onde achou cada teste. Se errou, arraste as bordas de uma faixa ou mude
        os horários abaixo.
      </p>

      <div className="trechos-tempo">
        <div
          ref={linha}
          className="linha-tempo"
          aria-hidden="true"
        >
          {rascunho.map((t) => {
            const cor = corDoTrecho(t.teste);
            return (
              <span
                key={t.teste}
                className="linha-tempo-faixa"
                style={{ left: pct(t.inicio), width: `calc(${pct(t.fim)} - ${pct(t.inicio)})`, background: cor }}
              >
                <span className="linha-tempo-nome">{nomeDoTrecho(t.teste)}</span>
                {(['inicio', 'fim'] as const).map((borda) => (
                  <span
                    key={borda}
                    className={`linha-tempo-borda linha-tempo-borda--${borda}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      arrasto.current = { teste: t.teste, borda };
                    }}
                    onPointerMove={aoMover}
                    onPointerUp={(e) => {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                      arrasto.current = null;
                    }}
                    onPointerCancel={() => {
                      arrasto.current = null;
                    }}
                  />
                ))}
              </span>
            );
          })}
        </div>
        <div className="linha-tempo-legenda num">
          <span>{horaNoLog(inicioLog, 0)}</span>
          <span>{horaNoLog(inicioLog, duracao / 2)}</span>
          <span>{horaNoLog(inicioLog, duracao)}</span>
        </div>
      </div>

      {etiquetas.length > 0 ? (
        <ul className="trechos-etiquetas" aria-label="Valores tirados dos trechos">
          {etiquetas.map((e) => (
            <li key={e.texto} className={`etiqueta etiqueta--${e.tipo}`}>
              {e.texto}
            </li>
          ))}
        </ul>
      ) : null}

      <ul className="trechos-lista">
        {rascunho.map((t) => (
          <li key={t.teste} className="trecho">
            <span className="trecho-nome">
              <span
                className="marca-peca"
                aria-hidden="true"
                style={{ '--cor-peca': corDoTrecho(t.teste) } as CSSProperties}
              />
              {nomeDoTrecho(t.teste)}
              {t.confianca === 'baixa' && !confirmados ? <span className="etiqueta etiqueta--aviso">confira</span> : null}
            </span>
            <span className="trecho-horas">
              {(['inicio', 'fim'] as const).map((borda) => (
                <span key={borda} className="trecho-hora">
                  <Label htmlFor={`${id}-${t.teste}-${borda}`} className="campo-rotulo">
                    {borda === 'inicio' ? 'Início' : 'Fim'}
                    <span className="sr-only"> do trecho {nomeDoTrecho(t.teste)}</span>
                  </Label>
                  <CampoHora
                    key={recomeco}
                    id={`${id}-${t.teste}-${borda}`}
                    valor={horaNoLog(inicioLog, t[borda])}
                    invalido={Boolean(errosHora[t.teste])}
                    aplicar={(hora) => aplicarHora(t.teste, borda, hora)}
                    avisar={(erro) => setErrosHora((e) => ({ ...e, [t.teste]: erro }))}
                  />
                </span>
              ))}
            </span>
            {errosHora[t.teste] ? (
              <p className="campo-erro trecho-erro" role="alert">
                {errosHora[t.teste]}
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      {faltando.length > 0 ? (
        <div className="trechos-faltando">
          <p className="mudo">
            Não achei no log: {faltando.map((f) => f.nome).join(', ')}. Se o teste rodou, marque o trecho à mão.
          </p>
          <div className="botoes">
            {faltando.map((f) => (
              <Button
                key={f.teste}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRascunho((r) => emOrdemDosTestes([...r, trechoAMao(f.teste, r, duracao)]));
                  setMexeu(true);
                }}
              >
                Marcar {f.nome} à mão
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {erro ? (
        <p className="campo-erro" role="alert">
          {erro}
        </p>
      ) : null}
      <div className="botoes trechos-fim">
        <Button type="button" onClick={() => aoConfirmar(rascunho)} disabled={lendo} aria-busy={lendo}>
          {lendo ? 'Lendo o log…' : 'Confirmar trechos'}
        </Button>
        {mexeu ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setRascunho(emOrdemDosTestes(trechos));
              setMexeu(false);
              setErrosHora({});
              setRecomeco((n) => n + 1);
            }}
          >
            Desfazer ajustes
          </Button>
        ) : null}
        <p className="mudo trechos-estado" role="status">
          {confirmados && !mexeu ? 'Trechos confirmados: os números acima saíram deles.' : ''}
        </p>
      </div>
    </section>
  );
}
