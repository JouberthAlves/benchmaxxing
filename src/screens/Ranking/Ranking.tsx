import { useId, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { BarrasRodadas, type SerieBarras } from '../../components/BarrasRodadas';
import { EstadoVazio, NotaSemRodada } from '../../components/EstadoVazio';
import { Odometro } from '../../components/Odometro';
import { Painel } from '../../components/Painel';
import { Placar } from '../../components/Placar';
import { SeloBateria } from '../../components/SeloBateria';
import { SeloNota } from '../../components/SeloNota';
import { AltitudeTema, CarimboTema, ContaGiros, MangaPontuacao } from '../../components/tema/DetalhesTema';
import { useNotasDaTela } from '../../dados';
import {
  CATEGORIAS_BARRAS,
  ID_SEU_PC,
  nomeCurto,
  rankingDaBateria,
  serieBarras,
  serieDasNotas,
} from '../../data/derivados';
import { BASE_BLENDER } from '../../domain/blender/baseBlenderDados';
import { textoFonteDasBuildsBlender } from '../../domain/blender/buildsBlender';
import { AVISO_BLENDER_GPU } from '../../domain/blender/notaBlender';
import { VERSAO_BLENDER } from '../../domain/blender/tipos';
import { textoFonteDasBuilds } from '../../domain/builds';
import { fmtPct } from '../../domain/formato';
import { textoNotaGeral } from '../../domain/nota';
import { bateriaDe, ehTipoBateria, NOME_BATERIA, TIPOS_BATERIA } from '../../domain/perfil';
import type { TipoBateria } from '../../domain/tipos';
import { useEstadoGuardado } from '../../estadoGuardado';
import { useIrPara } from '../../navegacao';
import { usePerfil } from '../../perfil';
import { useTema } from '../../tema';
import { GraficoRodadas } from './GraficoRodadas';
import { Iniciais } from './Iniciais';
import './Ranking.css';

interface Props {
  iniciais: string;
  aoConfirmarIniciais: (iniciais: string) => void;
}

/** Sem rodada, o seu PC não tem nota: a Pontuação diz como entrar no placar. */
const TEXTO_SEM_RODADA = 'Faça uma rodada para o seu PC entrar no placar.';

/** v0.12.0: o que o placar de cada bateria é (a linha de cima do Ranking, ao lado do seletor). */
const SUBTITULO: Readonly<Record<TipoBateria, string>> = {
  classica: 'Placar Clássica: CPU-Z e FurMark 2, com notas da base de peças.',
  blender: `Placar Blender: as mesmas faixas, com notas da base do Open Data (Blender ${VERSAO_BLENDER}).`,
};

/** v0.12.0: o `title` do selo "pela base" do seu PC no placar Blender sem rodada Blender. */
const TITULO_PELA_BASE =
  'Sem rodada da bateria Blender: a nota sai das médias públicas das peças no Open Data, como a das builds';

/** O rótulo da nota geral pra o leitor de tela (no odômetro e no conta-giros da Garagem). */
function rotuloPontuacao(nota: number): string {
  const texto = textoNotaGeral(nota);
  return nota > 10000 ? `${texto} pontos, acima da escala` : `${texto} pontos de 10.000`;
}

/**
 * "+6,1% acima da primeira rodada" (ou "−x% abaixo"): a última rodada sobre a primeira por data. O
 * nome da rodada é livre e a "Rodada 1" pode ter sido excluída, por isso o texto não cita o nome.
 */
function VariacaoRodada1({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  const arred = Math.round(pct * 10) / 10;
  if (arred === 0) return <p className="pontuacao-variacao">igual à primeira rodada</p>;
  const subiu = arred > 0;
  return (
    <p className="pontuacao-variacao">
      <strong className={subiu ? 'cor-ok' : 'cor-erro'}>{fmtPct(pct)}</strong> {subiu ? 'acima' : 'abaixo'} da primeira rodada
    </p>
  );
}

/** v0.12.0: o seletor Clássica | Blender do placar (artboard "Leitura"). */
function SeletorBateria({ valor, aoMudar }: { valor: TipoBateria; aoMudar: (b: TipoBateria) => void }) {
  const id = useId();
  return (
    <div className="seletor ranking-bateria">
      <span className="seletor-rotulo" id={`${id}-rotulo`}>
        Bateria do placar
      </span>
      <RadioGroup
        className="segmentos"
        orientation="horizontal"
        aria-labelledby={`${id}-rotulo`}
        value={valor}
        onValueChange={(v) => {
          if (ehTipoBateria(v)) aoMudar(v);
        }}
      >
        {TIPOS_BATERIA.map((b) => (
          <Label key={b} className="segmento" htmlFor={`${id}-${b}`}>
            <RadioGroupItem id={`${id}-${b}`} value={b} />
            <span className="segmento-texto" data-texto={NOME_BATERIA[b]}>
              {NOME_BATERIA[b]}
            </span>
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}

/**
 * Ranking (v0.9.0): o placar com as builds da base e o seu PC (nota da última rodada), as barras por
 * peça da primeira × última rodada e o gráfico de linha. As mesmas contas nos dois modos; o exemplo
 * só troca as rodadas (e as peças). v0.12.0: o seletor Clássica | Blender (padrão: a bateria do
 * perfil) troca o placar, e a nota, as barras e o gráfico usam só as rodadas da bateria escolhida. No
 * placar Blender sem rodada Blender (e nos dados de exemplo, que são da Clássica), o seu PC entra pela
 * base, com o selo.
 */
export function Ranking({ iniciais, aoConfirmarIniciais }: Props) {
  const { rodadas, exemplo, carregando, notas, pecas } = useNotasDaTela();
  const { perfil } = usePerfil();
  // v0.10.0: os detalhes do tema no card da pontuação (carimbo, mascote, conta-giros, altitude).
  const tema = useTema();
  const irPara = useIrPara();
  const bateriaDoPerfil = bateriaDe(perfil);
  // A escolha fica guardada (como as outras do app) junto da bateria do perfil: trocar a bateria nas
  // Configurações volta o padrão pra nova.
  const [bateria, setBateria] = useEstadoGuardado<TipoBateria>(`ranking.bateria.${bateriaDoPerfil}`, bateriaDoPerfil);
  // Enquanto as rodadas salvas são lidas, o seu PC não entra pela base (como na Clássica, espera).
  const r = useMemo(
    () => rankingDaBateria(bateria, rodadas, notas, pecas, { pelaBase: !carregando }),
    [bateria, rodadas, notas, pecas, carregando],
  );
  const { seuPc, posicao, primeira, ultima } = r;
  const nota = seuPc?.geral ?? null;
  const pelaBase = seuPc?.pelaBase === true;
  const nome = NOME_BATERIA[bateria];
  // Há rodadas, mas nenhuma desta bateria: os textos dizem qual falta.
  const soDeOutra = rodadas.length > 0 && r.rodadas.length === 0;

  const notaUltima = ultima ? notas.get(ultima.id) : undefined;
  const notaPrimeira = primeira ? notas.get(primeira.id) : undefined;
  const series: SerieBarras[] = [];
  const comparando = Boolean(primeira && ultima && primeira.id !== ultima.id);
  if (primeira && notaPrimeira && comparando) series.push(serieBarras(primeira, notaPrimeira, 'listrada'));
  if (ultima && notaUltima) series.push(serieBarras(ultima, notaUltima, 'cheia'));
  if (series.length === 0 && seuPc && pelaBase) series.push(serieDasNotas('Seu PC pela base', seuPc, 'cheia'));
  const tituloBarras =
    comparando && primeira && ultima ? `${nomeCurto(primeira)} × ${nomeCurto(ultima)}` : 'Nota por peça';
  const descricaoBarras = comparando
    ? 'Nota por peça na primeira e na última rodada, de 0 a 10.000'
    : pelaBase
      ? 'Nota por peça do seu PC pela base Blender, de 0 a 10.000'
      : 'Nota por peça na última rodada, de 0 a 10.000';

  const blender = bateria === 'blender';
  const legenda = `Placar ${nome}: ${r.linhas.length - (seuPc ? 1 : 0)} builds montadas com a base${
    blender ? ' Blender' : ' de peças'
  }${seuPc ? ' e o seu PC' : ''}.`;

  return (
    <div className="tela">
      <h1 className="sr-only">Ranking</h1>
      <div className="ranking-cab">
        <p className="ranking-cab-texto">{SUBTITULO[bateria]}</p>
        <SeletorBateria valor={bateria} aoMudar={setBateria} />
      </div>
      <div className="ranking-grade">
        {nota !== null && posicao !== null ? (
          <Painel exemplo={exemplo} rotulo="Pontuação" className="ranking-pontuacao">
            <MangaPontuacao tema={tema} posicao={posicao} />
            <p className="pontuacao-rotulo rotulo-caps">Pontuação</p>
            {blender ? (
              <p className="pontuacao-selos">
                <SeloBateria bateria="blender" />
                {pelaBase ? <SeloNota tipo="pela-base" titulo={TITULO_PELA_BASE} /> : null}
              </p>
            ) : null}
            {tema === 'garagem' ? (
              <div className="pontuacao-giros">
                <ContaGiros nota={nota} rotulo={rotuloPontuacao(nota)} />
              </div>
            ) : (
              <p className="pontuacao-numero">
                <Odometro key={bateria} texto={textoNotaGeral(nota)} rotulo={rotuloPontuacao(nota)} />
                <span className="unidade" aria-hidden="true">
                  pts
                </span>
                <CarimboTema tema={tema} />
              </p>
            )}
            <AltitudeTema tema={tema} nota={nota} />
            <p className="pontuacao-posicao">
              Posição <span className="pontuacao-posicao-num">{posicao}</span> de {r.linhas.length}
            </p>
            <VariacaoRodada1 pct={r.variacao} />
            {pelaBase ? (
              <p className="pontuacao-variacao">
                {exemplo
                  ? 'O PC de exemplo pela base Blender: as rodadas de exemplo são da Clássica.'
                  : 'Pelas suas peças na base Blender: nenhuma rodada da bateria Blender ainda.'}
              </p>
            ) : null}
          </Painel>
        ) : (
          <Painel titulo="Pontuação" className="ranking-pontuacao">
            {r.foraDoPlacar ? (
              // v0.12.0: pela base sem a nota Blender do processador ou da placa (vídeo integrado, placa sem
              // suporte, peça sem referência), o seu PC fica fora, como as builds: trocar de bateria não ajuda.
              <EstadoVazio>
                <p>Seu PC fica fora do placar Blender, como as builds sem nota no Blender. {r.foraDoPlacar}</p>
              </EstadoVazio>
            ) : soDeOutra ? (
              <EstadoVazio
                acoes={
                  bateriaDoPerfil === bateria ? (
                    <Button type="button" onClick={() => irPara('nova-rodada')}>
                      Nova rodada
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" onClick={() => irPara('configuracoes')}>
                      Trocar a bateria em Configurações
                    </Button>
                  )
                }
              >
                <p>Nenhuma rodada da bateria {nome}: faça uma pra o seu PC entrar neste placar.</p>
              </EstadoVazio>
            ) : (
              <NotaSemRodada texto={TEXTO_SEM_RODADA} />
            )}
          </Painel>
        )}

        <Painel rotulo="Iniciais" className="ranking-iniciais">
          <Iniciais valor={iniciais} aoConfirmar={aoConfirmarIniciais} />
        </Painel>

        <Painel titulo={`Placar ${nome}`} exemplo={exemplo} className="ranking-placar">
          <Placar
            // Trocar de bateria monta o placar de novo: a sua linha entra outra vez e nenhuma build fica aberta.
            key={bateria}
            linhas={r.linhas}
            idSeuPc={ID_SEU_PC}
            iniciais={iniciais}
            fonte={blender ? textoFonteDasBuildsBlender(BASE_BLENDER) : textoFonteDasBuilds()}
            legenda={legenda}
            seloSeuPc={pelaBase ? <SeloNota tipo="pela-base" titulo={TITULO_PELA_BASE} /> : undefined}
          />
          <p className="ranking-dica">Clique numa build para ver as peças e a nota de cada uma.</p>
          {blender ? (
            <p className="ranking-dica">
              {AVISO_BLENDER_GPU} No Blender {VERSAO_BLENDER.replace(/\.0$/, '')} as placas AMD ficam bem atrás das NVIDIA,
              mais que nos jogos.
            </p>
          ) : null}
          {r.fora.length > 0 ? (
            <p className="ranking-dica">
              Fora do placar Blender: {r.fora.map((f) => `${f.nome} (${f.motivo.replace(/\.$/, '')})`).join('; ')}.
            </p>
          ) : null}
        </Painel>

        <div className="ranking-lado">
          <Painel titulo={tituloBarras} exemplo={exemplo} className="ranking-grafico">
            {series.length > 0 ? (
              <BarrasRodadas categorias={CATEGORIAS_BARRAS} series={series} descricao={descricaoBarras} />
            ) : soDeOutra ? (
              <p className="mudo">Nenhuma rodada da bateria {nome}.</p>
            ) : (
              <NotaSemRodada compacto />
            )}
          </Painel>
          <GraficoRodadas
            rodadas={r.rodadas}
            notas={notas}
            exemplo={exemplo}
            vazio={soDeOutra || pelaBase ? `Nenhuma rodada da bateria ${nome} ainda.` : undefined}
          />
        </div>
      </div>
    </div>
  );
}
