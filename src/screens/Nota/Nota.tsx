import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { IconeChevronBaixo } from '@/components/ui/icones';
import { useEstadoGuardado } from '../../estadoGuardado';
import { Aviso } from '../../components/Aviso';
import { PainelAvisos } from '../../components/avisos/PainelAvisos';
import { CampoSelect } from '../../components/Campo';
import { estiloCorPeca } from '../../components/corPeca';
import { NotaSemRodada } from '../../components/EstadoVazio';
import { Odometro } from '../../components/Odometro';
import { Painel } from '../../components/Painel';
import { SeloBateria } from '../../components/SeloBateria';
import { SelosNota } from '../../components/SeloNota';
import { AltitudeTema, CarimboTema } from '../../components/tema/DetalhesTema';
import { useNotasDaTela } from '../../dados';
import { emOrdemDeData, modeloDaNota, rodadaPorId, selosDaNota, titulosDosSelos } from '../../data/derivados';
import { CERTIFICACOES } from '../../data/exemplo';
import { BASE_BLENDER } from '../../domain/blender/baseBlenderDados';
import { textoFonteBlender } from '../../domain/blender/baseBlender';
import { VERSAO_BLENDER } from '../../domain/blender/tipos';
import { fmt } from '../../domain/formato';
import {
  chipsetsDaMarca,
  fator80Plus,
  fatorCanais,
  fatorCapacidade,
  fatorVelocidade,
  NOTA_MAXIMA,
  ORDEM_NOTA,
  PESOS,
  raiz,
  ROTULO_NOTA,
  textoNotaGeral,
  TITULO_ENTRE_IGUAIS,
  type MarcaChipset,
  type NotaDaRodada,
} from '../../domain/nota';
import { diferencaHotspot, LIMIARES, temRessalva } from '../../domain/avisos';
import { BASE } from '../../domain/base';
import { bateriaDe } from '../../domain/perfil';
import { dataLocalIso, montarRelatorio, nomeDoArquivo, relatorioEmMarkdown } from '../../domain/relatorio';
import type { NotaPeca, Rodada, SpecsPerfil, TipoBateria } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { usePlataforma } from '../../platform/plataforma';
import { useTema } from '../../tema';
import './Nota.css';

interface Props {
  rodadaInicial?: string;
}

const fmtFator = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtAte2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
/** v1.1.0: a tabela de chipsets da aba Nota, agrupada por marca (AMD, depois Intel). */
const MARCAS_CHIPSET: readonly MarcaChipset[] = ['AMD', 'Intel'];

/** A frase termina em ponto (a do "Poucos resultados…" já vem com ele). */
function comPonto(texto: string): string {
  return texto.endsWith('.') ? texto : `${texto}.`;
}

/** "Rodada 4 · driver novo (Blender, incompleta)": v0.12.0, a rodada Blender ganha a marca no seletor. */
function rotuloDaRodada(r: Rodada): string {
  const marcas = [bateriaDe(r) === 'blender' ? 'Blender' : null, r.completa ? null : 'incompleta'].filter(
    (m): m is string => m !== null,
  );
  return marcas.length > 0 ? `${r.nome} (${marcas.join(', ')})` : r.nome;
}

/**
 * Nota do seu PC (v0.9.0): a mesma tela nos dois modos. A rodada escolhida (padrão: a última), a
 * geral no odômetro e a nota de cada peça, calculada das medições da rodada e da base de peças.
 * v0.12.0: a nota sai pela bateria da rodada; a da bateria Blender ganha o selo "bateria Blender".
 * v0.14.0: o painel "Avisos desta rodada" acima de "Nota por peça" e a marca "rodada com ressalva".
 */
export function Nota({ rodadaInicial }: Props) {
  const { rodadas, exemplo, notas } = useNotasDaTela();
  // v0.10.0: o carimbo da Cerejeira e a altitude da Natureza ao lado e embaixo da nota geral.
  const tema = useTema();
  const ordenadas = emOrdemDeData(rodadas);
  const ultima = ordenadas[ordenadas.length - 1];
  const [guardado, setRodadaId] = useEstadoGuardado<string>(
    exemplo ? 'nota.rodada' : 'nota.rodada.real',
    ultima?.id ?? '',
    rodadaPorId(rodadas, rodadaInicial) ? rodadaInicial : undefined,
  );
  // Rodada guardada que foi excluída (ou de antes da primeira leitura): volta à última.
  const rodada = rodadaPorId(rodadas, guardado) ?? ultima;
  const nota = rodada ? notas.get(rodada.id) : undefined;

  if (!rodada || !nota) {
    return (
      <div className="tela">
        <div className="tela-cab">
          <div>
            <h1 className="tela-titulo">Nota do seu PC</h1>
            <p className="tela-sub">De 0 a 10.000, por peça e geral.</p>
          </div>
        </div>
        <Painel titulo="Nota por peça">
          <NotaSemRodada />
        </Painel>
        <ComoECalculada />
      </div>
    );
  }

  const textoGeral = textoNotaGeral(nota.geral);
  const bateria = bateriaDe(rodada);

  return (
    <div className="tela">
      <Painel exemplo={exemplo} rotulo="Nota do seu PC" className="nota-cab">
        <div className="nota-cab-grade">
          <div className="nota-cab-valor">
            <div className="nota-cab-titulo-linha">
              <h1 className="nota-cab-titulo">Nota do seu PC</h1>
              {bateria === 'blender' ? <SeloBateria bateria={bateria} /> : null}
              {/* v0.14.0: um aviso da classe A aceito com "Usar mesmo assim". */}
              {temRessalva(rodada) ? <span className="etiqueta etiqueta--aviso">rodada com ressalva</span> : null}
            </div>
            <p className="nota-cab-numero">
              <Odometro
                key={rodada.id}
                texto={textoGeral}
                rotulo={nota.acimaDoTopo ? `${textoGeral}, acima da escala` : `${textoGeral} de 10.000`}
                className="nota-cab-odometro"
              />
              {nota.acimaDoTopo ? null : (
                <span className="nota-cab-de" aria-hidden="true">
                  de 10.000
                </span>
              )}
              <CarimboTema tema={tema} />
            </p>
            <AltitudeTema tema={tema} nota={nota.geral} />
          </div>
          <div className="nota-cab-acoes">
            <CampoSelect
              className="nota-cab-seletor"
              rotulo="Rodada"
              valor={rodada.id}
              aoMudar={setRodadaId}
              opcoes={ordenadas.map((r) => ({
                valor: r.id,
                rotulo: rotuloDaRodada(r),
              }))}
            />
            <Exportar rodada={rodada} nota={nota} rodadas={rodadas} notas={notas} exemplo={exemplo} />
          </div>
        </div>
      </Painel>

      <AvisosDaNota nota={nota} />

      {/* v0.14.0: os avisos da rodada (e as dicas com IA), acima de "Nota por peça". */}
      <PainelAvisos key={rodada.id} rodada={rodada} />

      <div className="grade-2">
        <Painel titulo="Nota por peça" exemplo={exemplo}>
          <ul className="nota-lista">
            {nota.pecas.map((n) => (
              <ItemNota
                key={n.tipo}
                n={n}
                specs={nota.specs}
                difHotspot={n.tipo === 'gpu' ? diferencaHotspot(rodada) : null}
              />
            ))}
          </ul>
        </Painel>

        <ComoECalculada bateria={bateria} />
      </div>
    </div>
  );
}

type AvisoExportar = { tipo: 'ok' | 'erro'; texto: string } | null;

/**
 * v0.10.0: "Exportar" a rodada escolhida (com a lista de todas as rodadas como histórico): o
 * relatório em PDF (pra pessoa) ou o .md (pra mandar a um agente de IA). Com "Dados de exemplo"
 * ligado, exporta o exemplo com a marca EXEMPLO.
 */
function Exportar({
  rodada,
  nota,
  rodadas,
  notas,
  exemplo,
}: {
  rodada: Rodada;
  nota: NotaDaRodada;
  rodadas: readonly Rodada[];
  notas: ReadonlyMap<string, NotaDaRodada>;
  exemplo: boolean;
}) {
  const plataforma = usePlataforma();
  const { perfil } = usePerfil();
  const [ocupado, setOcupado] = useState<'pdf' | 'md' | null>(null);
  const [aviso, setAviso] = useState<AvisoExportar>(null);
  const desktop = plataforma.tipo === 'desktop';

  function exportarPdf() {
    setAviso(null);
    setOcupado('pdf');
    // No navegador a janela do relatório abre aqui mesmo, ainda dentro do clique.
    void plataforma
      .exportarPdf({ rodadaId: rodada.id, exemplo })
      .then((fim) => {
        if (fim.ok) {
          setAviso({
            tipo: 'ok',
            texto: desktop
              ? 'Relatório em PDF salvo.'
              : 'O relatório abriu numa janela nova: escolha "Salvar como PDF" na impressão.',
          });
        } else if (!fim.cancelado) setAviso({ tipo: 'erro', texto: fim.erro ?? 'Não deu pra exportar. Tente de novo.' });
      })
      .finally(() => setOcupado(null));
  }

  function exportarMd() {
    setAviso(null);
    setOcupado('md');
    const rel = montarRelatorio(rodada, nota, rodadas, notas, nota.specs, BASE, {
      hoje: dataLocalIso(new Date()),
      versaoApp: __VERSAO__,
      exemplo,
      iniciais: perfil.iniciais,
    });
    void plataforma
      .exportarMarkdown(relatorioEmMarkdown(rel), nomeDoArquivo(rel, 'md'))
      .then((fim) => {
        if (fim.ok) setAviso({ tipo: 'ok', texto: desktop ? 'Arquivo .md salvo.' : 'Arquivo .md baixado.' });
        else if (!fim.cancelado) setAviso({ tipo: 'erro', texto: fim.erro ?? 'Não deu pra exportar. Tente de novo.' });
      })
      .finally(() => setOcupado(null));
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" aria-busy={ocupado !== null || undefined}>
            {ocupado === 'pdf' && desktop ? 'Gerando o PDF…' : 'Exportar'}
            <IconeChevronBaixo data-slot="menu-icone" className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem disabled={ocupado !== null} onSelect={exportarPdf}>
            Relatório em PDF
          </DropdownMenuItem>
          <DropdownMenuItem disabled={ocupado !== null} onSelect={exportarMd}>
            Arquivo .md para IA
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <p className={aviso?.tipo === 'erro' ? 'nota-exportar-aviso cor-erro' : 'nota-exportar-aviso'} role="status">
        {aviso?.texto ?? ''}
      </p>
    </>
  );
}

/** "Nota incompleta: faltou …" e, numa rodada de antes da 0.9.0, de onde vieram as peças. */
function AvisosDaNota({ nota }: { nota: NotaDaRodada }) {
  const [cabeca, ...resto] = (nota.aviso ?? '').split(': ');
  return (
    <>
      {nota.aviso ? (
        <Aviso>
          <strong className="cor-aviso">{cabeca}:</strong> {resto.join(': ')}.
        </Aviso>
      ) : null}
      {nota.avisoPecas ? <Aviso tipo="info">{nota.avisoPecas}.</Aviso> : null}
    </>
  );
}

/** Uma peça: rótulo, modelo, barra, número, peso, selos, explicação, os números usados e a média. */
/** v0.14.0: a diferença hotspot − GPU no detalhe da placa de vídeo (uma casa, sem o ",0" de inteiro). */
const fmtAte1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/**
 * Uma peça em "Nota por peça". v0.14.0: `difHotspot` (só na placa de vídeo) é a diferença hotspot − GPU da
 * rodada, mostrada no detalhe sempre que tem (até 15 °C é o normal; de 16 a 20, só aqui; acima, também
 * nos avisos). Fica na tela, pra `nota.ts` não importar os avisos.
 */
function ItemNota({ n, specs, difHotspot }: { n: NotaPeca; specs: SpecsPerfil; difHotspot: number | null }) {
  const semDado = n.selo === 'sem-dado';
  const largura = semDado ? 0 : Math.min(1, Math.max(0, n.nota / NOTA_MAXIMA)) * 100;
  return (
    <li className="nota-item" style={estiloCorPeca(n.tipo)}>
      <div className="nota-item-nome">
        <span className="nota-item-cab">
          <span className="marca-peca" aria-hidden="true" />
          <span className="nota-item-tipo">{ROTULO_NOTA[n.tipo]}</span>
        </span>
        <span className="nota-item-modelo">{modeloDaNota(n, specs)}</span>
      </div>
      <div className="barra-h" aria-hidden="true">
        <div className="barra-h-cheia" style={{ width: `${largura}%` }} />
      </div>
      <span className="nota-item-num">
        {semDado ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">sem dado</span>
          </>
        ) : (
          fmt(n.nota)
        )}
      </span>
      <span className="nota-item-peso">peso {n.peso}%</span>
      <div className="nota-item-corpo">
        <SelosNota tipos={selosDaNota(n)} titulos={titulosDosSelos(n)} />
        <p className="nota-item-expl">{n.explicacao}</p>
        {n.detalhes.length > 0 || difHotspot !== null ? (
          <dl className="nota-item-detalhes">
            {n.detalhes.map((d) => (
              <div key={d.rotulo}>
                <dt>{d.rotulo}</dt>
                <dd>{d.valor}</dd>
              </div>
            ))}
            {difHotspot !== null ? (
              <div>
                <dt>Hotspot − GPU</dt>
                <dd>
                  {fmtAte1.format(difHotspot)} °C (normal até {LIMIARES.hotspot.normalAte})
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        {n.medias?.map((m) => (
          <p key={m.rotulo} className={m.faixa === 'muito-abaixo' ? 'nota-item-media cor-aviso' : 'nota-item-media'}>
            {n.medias && n.medias.length > 1 ? `${m.rotulo}: ` : ''}
            {m.texto}.
          </p>
        ))}
        {/* O aviso de "bem abaixo" sai uma vez só, mesmo com single e multi os dois muito abaixo. */}
        {n.medias?.find((m) => m.aviso) ? (
          <p className="nota-item-media cor-aviso">
            <strong className="nota-item-media-aviso">{n.medias.find((m) => m.aviso)?.aviso}</strong>
          </p>
        ) : null}
        {/* v0.9.1: "entre iguais" (GPU dedicada medida), depois da linha da média. */}
        {n.entreIguais ? (
          <p className="nota-item-media" title={TITULO_ENTRE_IGUAIS}>
            {comPonto(n.entreIguais)}
          </p>
        ) : null}
        {n.avisos?.map((a) => (
          <p key={a} className="nota-item-aviso cor-aviso">
            {a}.
          </p>
        ))}
      </div>
    </li>
  );
}

/**
 * Pesos, a escala pela raiz e as tabelas das peças sem bench (RAM, placa-mãe e fonte). v0.12.0: numa
 * rodada da bateria Blender, de onde saem as notas do processador e da placa de vídeo.
 */
function ComoECalculada({ bateria = 'classica' }: { bateria?: TipoBateria }) {
  const degrausRam = [4, 8, 16, 32, 64];
  const velocidades = [2666, 3200, 3600, 4800, 6000];
  const { cpu, gpu } = BASE_BLENDER.ancoras;
  return (
    <Painel titulo="Como a nota é calculada">
      <p className="nota-formula">
        Nota geral = soma de (peso × nota de cada item) ÷ soma dos pesos. Item sem dado fica de fora e os pesos dos outros
        são reescalados.
      </p>
      {bateria === 'blender' ? (
        <p className="nota-formula">
          Bateria Blender: processador e placa de vídeo pelas amostras por minuto do Blender {VERSAO_BLENDER} (a soma de
          monster, junkshop e classroom), contra o topo da base Blender: {fmtAte2.format(cpu.valor)} no processador e{' '}
          {fmtAte2.format(gpu.valor)} na placa de vídeo ({textoFonteBlender(BASE_BLENDER)}). Disco, RAM, fonte e placa-mãe
          seguem as regras da Clássica; a temperatura é o pico do render do Blender no processador.
        </p>
      ) : null}
      <table className="tabela nota-pesos">
        <caption className="sr-only">Pesos de cada item na nota geral</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" className="direita">
              Peso
            </th>
          </tr>
        </thead>
        <tbody>
          {ORDEM_NOTA.map((tipo) => (
            <tr key={tipo}>
              <th scope="row">{ROTULO_NOTA[tipo]}</th>
              <td className="direita">{PESOS[tipo]}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota-formula">
        A escala é comprimida pela raiz quadrada: metade do desempenho do topo dá{' '}
        {fmt(Math.round(NOTA_MAXIMA * raiz(1, 2)))}, não {fmt(NOTA_MAXIMA / 2)}, e um PC fraco que funciona nunca chega
        perto de 0.
      </p>

      <h3 className="nota-subtitulo">RAM</h3>
      <p className="nota-formula">Nota = 10.000 × capacidade × velocidade × canais.</p>
      <div className="nota-tabelas">
        <table className="tabela nota-tabela">
          <caption className="nota-tabela-titulo">Capacidade (total)</caption>
          <thead>
            <tr>
              <th scope="col">Total</th>
              <th scope="col" className="direita">
                Fator
              </th>
            </tr>
          </thead>
          <tbody>
            {degrausRam.map((gb, i) => (
              <tr key={gb}>
                <th scope="row">
                  {i === 0 ? `até ${gb} GB` : i === degrausRam.length - 1 ? `${gb} GB ou mais` : `${gb} GB`}
                </th>
                <td className="direita">{fmtFator.format(fatorCapacidade(gb))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="tabela nota-tabela">
          <caption className="nota-tabela-titulo">Velocidade (DDR5-6000 = 1,00)</caption>
          <thead>
            <tr>
              <th scope="col">MT/s</th>
              <th scope="col" className="direita">
                Fator
              </th>
            </tr>
          </thead>
          <tbody>
            {velocidades.map((mts) => (
              <tr key={mts}>
                <th scope="row">{fmt(mts)}</th>
                <td className="direita">{fmtFator.format(fatorVelocidade(mts))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="tabela nota-tabela">
          <caption className="nota-tabela-titulo">Canais</caption>
          <thead>
            <tr>
              <th scope="col">Pentes</th>
              <th scope="col" className="direita">
                Fator
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">1 pente</th>
              <td className="direita">{fmtFator.format(fatorCanais(1))}</td>
            </tr>
            <tr>
              <th scope="row">2 ou mais</th>
              <td className="direita">{fmtFator.format(fatorCanais(2))}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3 className="nota-subtitulo">Placa-mãe</h3>
      <p className="nota-formula">
        Nota = 10.000 × o fator do chipset (PCIe e M.2 de cada um). O chipset tem de ser da marca do processador; os de
        estação de trabalho e corporativos da Intel (W e Q) ficam sem nota.
      </p>
      <div className="tabela-caixa">
        <table className="tabela nota-tabela nota-chipsets">
          <caption className="sr-only">Fator de cada chipset, AMD e Intel</caption>
          <thead>
            <tr>
              <th scope="col">Chipset</th>
              <th scope="col" className="direita">
                Fator
              </th>
            </tr>
          </thead>
          {MARCAS_CHIPSET.map((marca) => (
            <tbody key={marca}>
              <tr>
                <th scope="rowgroup" colSpan={2}>
                  {marca}
                </th>
              </tr>
              {chipsetsDaMarca(marca).map((c) => (
                <tr key={c.chipset}>
                  <th scope="row">{c.chipset}</th>
                  <td className="direita">{fmtFator.format(c.fator)}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      <h3 className="nota-subtitulo">Fonte</h3>
      <p className="nota-formula">
        Nota = 10.000 × folga × selo 80 Plus. O consumo é o do processador mais o da placa de vídeo (HWiNFO da rodada, ou o
        TDP das peças na base) mais 75 W do resto. Até 60% de uso da fonte, folga 1,00; depois ela cai até 0,20 acima de
        100%.
      </p>
      <table className="tabela nota-tabela">
        <caption className="sr-only">Fator de cada selo 80 Plus</caption>
        <thead>
          <tr>
            <th scope="col">Selo</th>
            <th scope="col" className="direita">
              Fator
            </th>
          </tr>
        </thead>
        <tbody>
          {CERTIFICACOES.map((c) => (
            <tr key={c}>
              <th scope="row">{c}</th>
              <td className="direita">{fmtFator.format(fator80Plus(c))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Painel>
  );
}
