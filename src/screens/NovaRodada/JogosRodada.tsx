import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Aviso } from '../../components/Aviso';
import { CampoSelect } from '../../components/Campo';
import { AcompanharJogoDialogo, PararDeAcompanharDialogo } from '../../components/jogos/DialogosJogos';
import { TabelaJogo, type ValoresJogo } from '../../components/jogos/TabelaJogo';
import { nomeCurto } from '../../data/derivados';
import { rodadasExemplo } from '../../data/exemplo';
import { fmtData, lerNumero } from '../../domain/formato';
import {
  condicaoJogo,
  conferirMetricas,
  descricaoJogo,
  ehResolucao,
  medicaoDe,
  mesmasCondicoes,
  METRICAS,
  presetsPara,
  RESOLUCOES_JOGO,
} from '../../domain/jogos';
import type { JogoAcompanhado, MedicaoJogo, Rodada } from '../../domain/tipos';
import { ROTULO_ESTADO, type CampoBench } from './bateria';
import { estadoDoJogo, type EstadoJogo } from './estadoJogo';
import { FormularioBench, ZonaSoltar } from './ItemBateria';

const CAMPOS_JOGO: readonly CampoBench[] = METRICAS.map((m) => ({
  chave: m.chave,
  rotulo: m.rotulo,
  unidade: 'FPS',
  dica: m.dica,
}));

/**
 * A medição mais recente (por data) desse jogo, em qualquer rodada: a base da comparação de cada
 * jogo. Pode não ser a rodada base da bateria (ver rodadaBase): o bloco diz qual rodada é.
 */
function anteriorCom(jogoId: string): { rodada: Rodada; medicao: MedicaoJogo } | null {
  const ordenadas = [...rodadasExemplo].sort((a, b) => b.data.localeCompare(a.data));
  for (const r of ordenadas) {
    const m = medicaoDe(r, jogoId);
    if (m) return { rodada: r, medicao: m };
  }
  return null;
}

function valoresDigitados(e: EstadoJogo): ValoresJogo | null {
  if (e.estado !== 'digitado' || !e.valores) return null;
  const v: ValoresJogo = {};
  for (const m of METRICAS) v[m.chave] = lerNumero(e.valores[m.chave] ?? '');
  return v;
}

interface Props {
  jogos: readonly JogoAcompanhado[];
  estados: Record<string, EstadoJogo>;
  aoMudar: (jogoId: string, estado: EstadoJogo) => void;
  aoArquivo: (jogo: JogoAcompanhado, arquivo: File) => void;
}

/** Passo 3 da Nova rodada: um bloco por jogo acompanhado (fora da nota). Vai dentro do .passo-corpo do passo. */
export function JogosRodada({ jogos, estados, aoMudar, aoArquivo }: Props) {
  const acompanharRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <div className="jogos-topo">
        <p className="mudo">
          Meça cada jogo no mesmo trecho, resolução e preset da rodada anterior. Jogo sem medição não bloqueia nada.
        </p>
        <AcompanharJogoDialogo botaoRef={acompanharRef} />
      </div>
      {jogos.length === 0 ? (
        <p className="mudo">Você ainda não acompanha nenhum jogo.</p>
      ) : (
        <ul className="jogos-lista">
          {jogos.map((j, i) => (
            <BlocoJogo
              key={j.id}
              indice={i}
              jogo={j}
              estado={estadoDoJogo(j, estados)}
              aoMudar={(e) => aoMudar(j.id, e)}
              aoArquivo={(arquivo) => aoArquivo(j, arquivo)}
              focarDepoisDeParar={() => acompanharRef.current?.focus()}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function BlocoJogo({
  indice,
  jogo,
  estado,
  aoMudar,
  aoArquivo,
  focarDepoisDeParar,
}: {
  indice: number;
  jogo: JogoAcompanhado;
  estado: EstadoJogo;
  aoMudar: (e: EstadoJogo) => void;
  aoArquivo: (arquivo: File) => void;
  focarDepoisDeParar: () => void;
}) {
  const idForm = useId();
  const [aberto, setAberto] = useState(false);
  const anterior = anteriorCom(jogo.id);
  const ehCyberpunk = jogo.id === 'cyberpunk-2077';
  const condicaoMudou = anterior ? !mesmasCondicoes(anterior.medicao, estado) : false;

  return (
    <li className="jogo-bloco" style={{ animationDelay: `${indice * 40}ms` }}>
      <div className="bench-cab">
        <div className="bench-texto">
          <h3 className="jogo-titulo">
            {jogo.nome}
            {/* A condição desta rodada (o Select abaixo), não a guardada no perfil. */}
            <span className="jogo-condicao">{descricaoJogo(estado, jogo.trecho)}</span>
          </h3>
          {anterior ? (
            <p className="bench-mede">
              Rodada anterior: {nomeCurto(anterior.rodada)} ({fmtData(anterior.rodada.data)}),{' '}
              {condicaoJogo(anterior.medicao)}.
            </p>
          ) : (
            <p className="bench-mede">Sem medição em rodada anterior: esta vira a base da comparação.</p>
          )}
        </div>
        <p className="bench-estado">
          <span className="sr-only">Estado: </span>
          <span
            key={estado.estado}
            className={`etiqueta etiqueta-entrar ${estado.estado === 'pendente' ? 'etiqueta--mudo' : 'etiqueta--ok'}`}
          >
            {ROTULO_ESTADO[estado.estado]}
          </span>
          {estado.estado === 'importado' && estado.arquivo ? (
            <span className="bench-arquivo etiqueta-entrar">{estado.arquivo}</span>
          ) : null}
        </p>
      </div>

      <TabelaJogo
        legenda={`${jogo.nome}: ${anterior ? nomeCurto(anterior.rodada) : 'rodada anterior'} e esta rodada`}
        colunas={[
          { rotulo: anterior ? nomeCurto(anterior.rodada) : 'Rodada anterior', valores: anterior ? anterior.medicao : null },
          { rotulo: 'Esta rodada', valores: valoresDigitados(estado) },
        ]}
        diferenca
        diferencaNeutra={condicaoMudou}
      />
      {estado.estado === 'importado' ? (
        <p className="mudo jogo-nota">
          No navegador o arquivo não é lido de verdade: os valores aparecem no app de desktop.
        </p>
      ) : null}

      <div className="jogo-condicoes">
        <CampoSelect
          rotulo="Resolução"
          valor={estado.resolucao}
          aoMudar={(v) => {
            if (ehResolucao(v)) aoMudar({ ...estado, resolucao: v });
          }}
          opcoes={RESOLUCOES_JOGO.map((r) => ({ valor: r, rotulo: r }))}
        />
        <CampoSelect
          rotulo="Preset"
          valor={estado.preset}
          aoMudar={(v) => aoMudar({ ...estado, preset: v })}
          opcoes={presetsPara(jogo.nome, estado.preset).map((p) => ({ valor: p, rotulo: p }))}
        />
      </div>
      {anterior && condicaoMudou ? (
        <Aviso>
          <strong className="cor-aviso">A comparação não vale:</strong> na rodada anterior foi{' '}
          {condicaoJogo(anterior.medicao)}.
        </Aviso>
      ) : null}

      <div className="bench-acoes">
        <ZonaSoltar
          rotulo={ehCyberpunk ? 'JSON, CSV ou summary.json' : 'JSON ou CSV'}
          aceita=".json,.csv"
          texto={
            ehCyberpunk
              ? 'Solte o arquivo do CapFrameX (JSON ou CSV), do PresentMon (CSV) ou o summary.json do benchmark aqui, ou clique pra escolher'
              : 'Solte o arquivo do CapFrameX (JSON ou CSV) ou do PresentMon (CSV) aqui, ou clique pra escolher'
          }
          aoArquivo={aoArquivo}
        />
        <Button
          type="button"
          variant="outline"
          aria-expanded={aberto}
          aria-controls={aberto ? idForm : undefined}
          onClick={() => setAberto((a) => !a)}
        >
          Digitar resultado
        </Button>
        <PararDeAcompanharDialogo jogo={jogo} focarDepois={focarDepoisDeParar} />
      </div>

      {aberto ? (
        <FormularioBench
          id={idForm}
          nome={jogo.nome}
          campos={CAMPOS_JOGO}
          iniciais={estado.valores}
          conferir={conferirMetricas}
          aoSalvar={(valores) => {
            aoMudar({ ...estado, estado: 'digitado', valores, arquivo: undefined });
            setAberto(false);
          }}
          aoCancelar={() => setAberto(false)}
        />
      ) : null}
    </li>
  );
}
