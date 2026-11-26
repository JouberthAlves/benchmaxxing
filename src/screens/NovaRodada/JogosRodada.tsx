import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Aviso } from '../../components/Aviso';
import { CampoSelect } from '../../components/Campo';
import { AcompanharJogoDialogo, PararDeAcompanharDialogo } from '../../components/jogos/DialogosJogos';
import { TabelaJogo, type ValoresJogo } from '../../components/jogos/TabelaJogo';
import { nomeCurto, ultimaMedicao } from '../../data/derivados';
import { fmtData, lerNumero } from '../../domain/formato';
import {
  condicaoJogo,
  conferirMetricas,
  descricaoJogo,
  ehResolucao,
  mesmasCondicoes,
  METRICAS,
  presetsPara,
  RESOLUCOES_JOGO,
} from '../../domain/jogos';
import { medicaoCompleta } from '../../domain/rodada';
import type { JogoAcompanhado, Rodada } from '../../domain/tipos';
import { rotuloEstado, type CampoBench } from './bateria';
import { estadoDoJogo, ID_CYBERPUNK, type EstadoJogo } from './estadoJogo';
import { correcoes, valoresParaEditar } from './numerosLidos';
import { FormularioBench, MensagensLeitura, ZonaSoltar } from './ItemBateria';
import { ComoPegarArquivo } from '../../tutoriais/Tutorial';

const CAMPOS_JOGO: readonly CampoBench[] = METRICAS.map((m) => ({
  chave: m.chave,
  rotulo: m.rotulo,
  unidade: 'FPS',
  dica: m.dica,
}));

/** Os números desta rodada: digitados, ou lidos do arquivo com as correções por cima. */
function valoresDaRodada(e: EstadoJogo): ValoresJogo | null {
  if (e.estado === 'pendente') return null;
  if (e.estado === 'digitado' && !e.valores) return null;
  const v: ValoresJogo = {};
  for (const m of METRICAS) {
    const corrigido = e.valores?.[m.chave];
    v[m.chave] =
      corrigido !== undefined ? lerNumero(corrigido) : e.estado === 'importado' ? (e.importados?.[m.chave] ?? null) : null;
  }
  return v;
}

interface Props {
  jogos: readonly JogoAcompanhado[];
  /** As rodadas anteriores (de exemplo ou as salvas): a base da comparação de cada jogo. */
  rodadas: readonly Rodada[];
  /** Navegador: os números são lidos, mas o original não fica guardado. */
  arquivoDeExemplo: boolean;
  estados: Record<string, EstadoJogo>;
  /** Id do jogo com arquivo sendo lido agora. */
  lendo: string | null;
  aoMudar: (jogoId: string, estado: EstadoJogo) => void;
  aoArquivos: (jogo: JogoAcompanhado, arquivos: File[]) => void;
  /** v0.8.0: a procura do app terminou (o "Como pegar o arquivo" do jogo pendente abre sozinho). */
  depoisDaProcura?: boolean;
}

/** Passo 3 da Nova rodada: um bloco por jogo acompanhado (fora da nota). Vai dentro do .passo-corpo do passo. */
export function JogosRodada({
  jogos,
  rodadas,
  arquivoDeExemplo,
  estados,
  lendo,
  aoMudar,
  aoArquivos,
  depoisDaProcura = false,
}: Props) {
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
              anterior={ultimaMedicao(rodadas, j.id)}
              arquivoDeExemplo={arquivoDeExemplo}
              estado={estadoDoJogo(j, estados)}
              lendo={lendo === j.id}
              aoMudar={(e) => aoMudar(j.id, e)}
              aoArquivos={(arquivos) => aoArquivos(j, arquivos)}
              focarDepoisDeParar={() => acompanharRef.current?.focus()}
              depoisDaProcura={depoisDaProcura}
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
  anterior,
  arquivoDeExemplo,
  estado,
  lendo,
  aoMudar,
  aoArquivos,
  focarDepoisDeParar,
  depoisDaProcura,
}: {
  indice: number;
  jogo: JogoAcompanhado;
  /** A medição mais recente desse jogo (pode não ser a rodada base da bateria: o bloco diz qual é). */
  anterior: ReturnType<typeof ultimaMedicao>;
  arquivoDeExemplo: boolean;
  estado: EstadoJogo;
  lendo: boolean;
  aoMudar: (e: EstadoJogo) => void;
  aoArquivos: (arquivos: File[]) => void;
  focarDepoisDeParar: () => void;
  depoisDaProcura: boolean;
}) {
  const idForm = useId();
  const [aberto, setAberto] = useState(false);
  const ehCyberpunk = jogo.id === ID_CYBERPUNK;
  const importado = estado.estado === 'importado';
  const editado = importado && Object.keys(estado.valores ?? {}).length > 0;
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
            {lendo ? 'lendo…' : rotuloEstado(estado.estado, editado)}
          </span>
          {estado.arquivo ? <span className="bench-arquivo etiqueta-entrar">{estado.arquivo}</span> : null}
        </p>
      </div>

      <TabelaJogo
        legenda={`${jogo.nome}: ${anterior ? nomeCurto(anterior.rodada) : 'rodada anterior'} e esta rodada`}
        colunas={[
          { rotulo: anterior ? nomeCurto(anterior.rodada) : 'Rodada anterior', valores: anterior ? anterior.medicao : null },
          { rotulo: 'Esta rodada', valores: valoresDaRodada(estado) },
        ]}
        diferenca
        diferencaNeutra={condicaoMudou}
      />
      <MensagensLeitura avisos={importado ? estado.avisos : undefined} erro={estado.erro} />
      {estado.arquivo && !ehCyberpunk ? (
        <p className="mudo jogo-nota">
          {arquivoDeExemplo
            ? 'No navegador o arquivo não fica guardado, e o app ainda não lê o CapFrameX nem o PresentMon: digite o resultado.'
            : 'O arquivo fica guardado na pasta da rodada, mas o app ainda não lê o CapFrameX nem o PresentMon: digite o resultado.'}
        </p>
      ) : null}
      {importado && !medicaoCompleta(estado) ? (
        <p className="mudo jogo-nota">
          A medição só entra na rodada com as 4 métricas: solte também o frames.csv ou complete os números em
          &quot;Editar números&quot;.
        </p>
      ) : null}
      {importado && ehCyberpunk && arquivoDeExemplo ? (
        <p className="mudo jogo-nota">No navegador os números são lidos, mas os arquivos originais não ficam guardados.</p>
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
          rotulo={ehCyberpunk ? 'summary.json e frames.csv' : 'JSON ou CSV'}
          aceita=".json,.csv"
          multiplos={ehCyberpunk}
          texto={
            ehCyberpunk
              ? 'Solte o summary.json e o frames.csv da pasta do benchmark (os dois juntos ou um de cada vez), ou clique pra escolher'
              : 'Solte o arquivo do CapFrameX (JSON ou CSV) ou do PresentMon (CSV) aqui pra guardar com a rodada, ou clique pra escolher'
          }
          aoArquivos={aoArquivos}
        />
        <Button
          type="button"
          variant="outline"
          aria-expanded={aberto}
          aria-controls={aberto ? idForm : undefined}
          onClick={() => setAberto((a) => !a)}
        >
          {importado ? 'Editar números' : 'Digitar resultado'}
        </Button>
        <PararDeAcompanharDialogo jogo={jogo} focarDepois={focarDepoisDeParar} />
      </div>

      {aberto ? (
        <FormularioBench
          id={idForm}
          nome={jogo.nome}
          campos={CAMPOS_JOGO}
          iniciais={
            importado ? valoresParaEditar(CAMPOS_JOGO.map((c) => c.chave), estado.importados, estado.valores) : estado.valores
          }
          conferir={conferirMetricas}
          aoSalvar={(valores) => {
            // Importado: guarda só a correção (o resto continua vindo do arquivo). Senão, os digitados.
            if (importado) aoMudar({ ...estado, valores: correcoes(valores, estado.importados) });
            else aoMudar({ ...estado, estado: 'digitado', valores, erro: undefined });
            setAberto(false);
          }}
          aoCancelar={() => setAberto(false)}
        />
      ) : null}

      {ehCyberpunk ? (
        <ComoPegarArquivo programa="cyberpunk" abertoSozinho={depoisDaProcura && estado.estado === 'pendente'} />
      ) : null}
    </li>
  );
}
