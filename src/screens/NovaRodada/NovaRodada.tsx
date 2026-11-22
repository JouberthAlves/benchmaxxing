import { useEffect, useId, useState, type ReactNode } from 'react';
import { limparGuardados, useEstadoGuardado } from '../../estadoGuardado';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Aviso } from '../../components/Aviso';
import { CampoNumero, CampoTexto } from '../../components/Campo';
import { Painel } from '../../components/Painel';
import { useDados, useRodadasDaTela } from '../../dados';
import { nomeCurto, rodadaBase } from '../../data/derivados';
import { lerNumero } from '../../domain/formato';
import { montarRodada } from '../../domain/rodada';
import type { Condicoes, IdBench, Rodada } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePerfil } from '../../perfil';
import { usePlataforma, type ArquivoDaRodada } from '../../platform/plataforma';
import { BATERIA, rotuloEstado } from './bateria';
import { estadoDoJogo, type EstadoJogo } from './estadoJogo';
import { ItemBateriaView, type EstadoItem } from './ItemBateria';
import { JogosRodada } from './JogosRodada';
import '../../components/jogos/jogos.css';
import './NovaRodada.css';

type Cenario = 'primeira' | 'seguinte';
type Passo = 1 | 2 | 3 | 4;

const TITULOS: Record<Passo, string> = {
  1: 'Antes de rodar',
  2: 'Bateria',
  3: 'Jogos (fora da nota)',
  4: 'Concluir',
};

/** Id de jogo que pode virar chave de arquivo (`jogo:<id>`); o processo principal confere o mesmo formato. */
const ID_JOGO_ARQUIVO = /^[a-z0-9-]{1,80}$/;

function estadosIniciais(): Record<IdBench, EstadoItem> {
  return {
    hwinfo: { estado: 'pendente' },
    cinebench2024: { estado: 'pendente' },
    cpuz: { estado: 'pendente' },
    furmark2: { estado: 'pendente' },
    crystaldiskmark: { estado: 'pendente' },
  };
}

/** Condições desta rodada enquanto a pessoa preenche (a temperatura ambiente como texto do campo). */
interface CondicoesRascunho {
  gabineteFechado: boolean;
  planoEnergia: string;
  versaoDriverGpu: string;
  perfilBios: string;
  ambiente: string;
  programasFechados: boolean;
}

/** Pré-preenchidas com as da rodada anterior (ou em branco, na primeira). */
function condicoesDe(r: Rodada | undefined): CondicoesRascunho {
  const c = r?.condicoes;
  return {
    gabineteFechado: c?.gabineteFechado ?? true,
    planoEnergia: c?.planoEnergia ?? '',
    versaoDriverGpu: c?.versaoDriverGpu ?? '',
    perfilBios: c?.perfilBios ?? '',
    ambiente: c?.ambienteC !== undefined ? String(c.ambienteC).replace('.', ',') : '',
    programasFechados: c?.programasFechados ?? true,
  };
}

function condicoesFinais(c: CondicoesRascunho, windows: string | null): Condicoes {
  const ambiente = lerNumero(c.ambiente);
  return {
    gabineteFechado: c.gabineteFechado,
    planoEnergia: c.planoEnergia.trim(),
    versaoDriverGpu: c.versaoDriverGpu.trim(),
    perfilBios: c.perfilBios.trim(),
    programasFechados: c.programasFechados,
    ...(ambiente === null ? {} : { ambienteC: ambiente }),
    ...(windows ? { windows } : {}),
  };
}

export function NovaRodada() {
  const plataforma = usePlataforma();
  const irPara = useIrPara();
  const idCenario = useId();
  const { rodadas, exemplo } = useRodadasDaTela();
  const { salvarRodada } = useDados();
  const [cenarioExemplo, setCenario] = useEstadoGuardado<Cenario>('nova.cenario', 'seguinte');
  const [passo, setPasso] = useEstadoGuardado<Passo>('nova.passo', 1);
  const [conferidos, setConferidos] = useEstadoGuardado<Record<string, boolean>>('nova.conferidos', {});
  const [estados, setEstados] = useEstadoGuardado<Record<IdBench, EstadoItem>>('nova.estados', estadosIniciais);
  const [versoes, setVersoes] = useEstadoGuardado<Partial<Record<IdBench, string>>>('nova.versoes', {});
  const [nome, setNome] = useEstadoGuardado('nova.nome', '');
  const [estadosJogos, setEstadosJogos] = useEstadoGuardado<Record<string, EstadoJogo>>('nova.jogos', {});
  // Os arquivos soltos ficam em memória (por chave: id do bench ou jogo:<id>) até salvar a rodada.
  const [arquivos, setArquivos] = useEstadoGuardado<Record<string, File>>('nova.arquivos', {});
  // Condições desta rodada: null = ainda não mexeu (vale o pré-preenchido da rodada anterior).
  const [condEditadas, setCondEditadas] = useEstadoGuardado<CondicoesRascunho | null>('nova.condicoes', null);
  const [windows, setWindows] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState('');
  const { perfil } = usePerfil();
  const jogos = perfil.jogos;
  const arquivoDeExemplo = plataforma.tipo === 'navegador';

  // Com dados reais, "primeira rodada" = nenhuma rodada salva (sem o seletor de exemplo).
  const cenario: Cenario = exemplo ? cenarioExemplo : rodadas.length === 0 ? 'primeira' : 'seguinte';

  // Arquivo solto fora da área de soltar: o navegador abriria o arquivo e sairia do app.
  useEffect(() => {
    const segurar = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', segurar);
    window.addEventListener('drop', segurar);
    return () => {
      window.removeEventListener('dragover', segurar);
      window.removeEventListener('drop', segurar);
    };
  }, []);

  // A versão do Windows entra sozinha nas condições (só no desktop).
  useEffect(() => {
    let vivo = true;
    void plataforma.versaoDoWindows().then((v) => {
      if (vivo) setWindows(v);
    });
    return () => {
      vivo = false;
    };
  }, [plataforma]);

  // A base da comparação: a rodada completa mais recente (a mesma da Conferência do FPS estimado).
  const base = rodadaBase(rodadas);
  const anterior = base ?? rodadas[rodadas.length - 1];
  const condicoes = condEditadas ?? condicoesDe(anterior);
  const cond = base?.condicoes;
  const nomeBase = base ? nomeCurto(base).toLowerCase() : 'rodada anterior';
  const checklist = cond
    ? [
        {
          id: 'gabinete',
          texto: `${cond.gabineteFechado ? 'Gabinete fechado' : 'Gabinete aberto'} (como na ${nomeBase})`,
        },
        { id: 'energia', texto: `Mesmo plano de energia${cond.planoEnergia ? ` (${cond.planoEnergia})` : ''}` },
        { id: 'driver', texto: `Mesma versão do driver da GPU${cond.versaoDriverGpu ? ` (${cond.versaoDriverGpu})` : ''}` },
        { id: 'bios', texto: `Mesmo perfil da BIOS${cond.perfilBios ? ` (${cond.perfilBios})` : ''}` },
        {
          id: 'ambiente',
          texto: `Temperatura ambiente parecida${cond.ambienteC !== undefined ? ` (${cond.ambienteC} °C na ${nomeBase})` : ''}`,
        },
        { id: 'programas', texto: 'Programas em segundo plano fechados' },
      ]
    : [];
  const totalConferidos = checklist.filter((c) => conferidos[c.id]).length;

  // A bateria inteira conta para a nota (os jogos ficam fora, no passo 3).
  const daNota = BATERIA;
  const feitosDaNota = daNota.filter((b) => estados[b.id].estado !== 'pendente');
  const faltandoDaNota = daNota.filter((b) => estados[b.id].estado === 'pendente');
  const jogosMedidos = jogos.filter((j) => estadoDoJogo(j, estadosJogos).estado !== 'pendente');

  const notaSemImportar = plataforma.podeRodarPrograma()
    ? 'O app roda este teste sozinho.'
    : plataforma.tipo === 'desktop'
      ? 'O app vai rodar este teste sozinho numa próxima versão. Por enquanto: digite o resultado.'
      : 'O app roda sozinho na versão de desktop. No navegador: digite o resultado.';

  function mudarCondicoes(mudar: Partial<CondicoesRascunho>) {
    setCondEditadas({ ...condicoes, ...mudar });
  }

  function resumo(p: Passo): string {
    if (p === 1) {
      if (cenario === 'primeira') return 'Primeira rodada: comece com as configurações de fábrica.';
      return `${totalConferidos} de ${checklist.length} itens conferidos.`;
    }
    if (p === 2) {
      return `${feitosDaNota.length} de ${daNota.length} testes da nota feitos.`;
    }
    if (p === 3) {
      return jogos.length === 0
        ? 'Nenhum jogo acompanhado.'
        : `${jogosMedidos.length} de ${jogos.length} ${jogos.length === 1 ? 'jogo medido' : 'jogos medidos'} (fora da nota).`;
    }
    return exemplo ? 'Resumo, nome da rodada e cálculo da nota.' : 'Resumo, nome da rodada e salvar.';
  }

  /** Monta a rodada com o que foi feito, salva (com os originais) e vai pras Rodadas com ela em foco. */
  async function salvar() {
    setSalvando(true);
    setErroSalvar('');
    // Clicou antes de a leitura do Windows voltar: espera ela (a versão entra nas condições).
    const versaoWindows = windows ?? (await plataforma.versaoDoWindows().catch(() => null));
    const rodada = montarRodada({
      id: crypto.randomUUID(),
      agora: new Date(),
      nome,
      quantasSalvas: rodadas.length,
      bateria: estados,
      versoes,
      jogos: jogos.map((jogo) => ({ jogo, estado: estadoDoJogo(jogo, estadosJogos) })),
      condicoes: condicoesFinais(condicoes, versaoWindows),
    });
    const soltos: ArquivoDaRodada[] = [];
    for (const b of BATERIA) {
      const arquivo = arquivos[b.id];
      if (arquivo && estados[b.id].estado !== 'pendente' && estados[b.id].arquivo) soltos.push({ chave: b.id, arquivo });
    }
    for (const j of jogos) {
      const arquivo = arquivos[`jogo:${j.id}`];
      const e = estadoDoJogo(j, estadosJogos);
      if (arquivo && e.estado !== 'pendente' && e.arquivo && ID_JOGO_ARQUIVO.test(j.id)) {
        soltos.push({ chave: `jogo:${j.id}`, arquivo });
      }
    }
    try {
      await salvarRodada(rodada, soltos);
    } catch {
      setSalvando(false);
      setErroSalvar(
        'Não deu pra salvar a rodada. Confira se os arquivos soltos ainda existem no lugar de onde vieram e tente de novo.',
      );
      return;
    }
    // Rascunho limpo: a próxima Nova rodada começa do zero.
    limparGuardados('nova.');
    irPara('rodadas', { rodadaId: rodada.id });
  }

  function cabecalho(p: Passo) {
    return (
      <>
        <span className="passo-num">Passo {p} de 4 · </span>
        {TITULOS[p]}
      </>
    );
  }

  function painelPasso(p: Passo, conteudo: ReactNode, comSelo = false) {
    const atual = passo === p;
    return (
      <Painel
        titulo={cabecalho(p)}
        exemplo={exemplo && comSelo && atual}
        className={atual ? 'passo passo--atual' : 'passo'}
        acoes={
          atual ? null : (
            <Button type="button" variant="outline" size="sm" onClick={() => setPasso(p)}>
              Abrir passo
            </Button>
          )
        }
      >
        {atual ? conteudo : <p className="passo-resumo">{resumo(p)}</p>}
      </Painel>
    );
  }

  return (
    <div className="tela nova-rodada">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Nova rodada</h1>
          <p className="tela-sub">Quatro passos: conferir, rodar a bateria, medir os jogos e concluir.</p>
        </div>
        {exemplo ? (
          <div className="seletor">
            <span className="seletor-rotulo" id={idCenario}>
              Exemplo
            </span>
            <RadioGroup
              className="segmentos"
              orientation="horizontal"
              aria-labelledby={idCenario}
              value={cenario}
              onValueChange={(v) => {
                if (v === 'primeira' || v === 'seguinte') setCenario(v);
              }}
            >
              <Label className="segmento" htmlFor={`${idCenario}-primeira`}>
                <RadioGroupItem id={`${idCenario}-primeira`} value="primeira" />
                <span className="segmento-texto" data-texto="primeira rodada">
                  primeira rodada
                </span>
              </Label>
              <Label className="segmento" htmlFor={`${idCenario}-seguinte`}>
                <RadioGroupItem id={`${idCenario}-seguinte`} value="seguinte" />
                <span className="segmento-texto" data-texto="rodada seguinte">
                  rodada seguinte
                </span>
              </Label>
            </RadioGroup>
          </div>
        ) : null}
      </div>

      <ol className="passos">
        <li>
          {painelPasso(
            1,
            <div className="passo-corpo">
              {cenario === 'primeira' ? (
                <Aviso tipo="info" titulo="Primeira rodada">
                  Para realizar a sua primeira rodada recomendamos que reset as configurações para de fábrica dos
                  componentes para usar como base
                </Aviso>
              ) : (
                <>
                  <div>
                    <p className="passo-intro">Antes de rodar os benchs, confira se:</p>
                    <p className="mudo passo-base">
                      Comparando com a {base ? base.nome : 'rodada anterior'}, a base da comparação.
                    </p>
                  </div>
                  {checklist.length > 0 ? (
                    <ul className="checklist">
                      {checklist.map((c) => (
                        <li key={c.id}>
                          <div className="checklist-item">
                            <Checkbox
                              id={`${idCenario}-${c.id}`}
                              checked={Boolean(conferidos[c.id])}
                              onCheckedChange={(marcado) => setConferidos((v) => ({ ...v, [c.id]: marcado === true }))}
                            />
                            <Label htmlFor={`${idCenario}-${c.id}`} className="checklist-texto">
                              {c.texto}
                            </Label>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mudo">Nenhuma rodada completa ainda: confira as condições abaixo com cuidado.</p>
                  )}
                  <p className="passo-alerta">ISSO PODE AFETAR O SEU TESTE</p>
                </>
              )}
              {exemplo ? null : (
                <fieldset className="condicoes">
                  <legend className="condicoes-titulo">Condições desta rodada</legend>
                  <p className="mudo condicoes-sub">
                    {anterior
                      ? `Vieram da ${nomeCurto(anterior).toLowerCase()}: mude o que estiver diferente hoje.`
                      : 'Ficam guardadas com a rodada, pra próxima comparar com elas.'}
                  </p>
                  <div className="condicoes-campos">
                    <CampoTexto
                      rotulo="Plano de energia"
                      valor={condicoes.planoEnergia}
                      aoMudar={(v) => mudarCondicoes({ planoEnergia: v })}
                      placeholder="Ex.: Alto desempenho"
                    />
                    <CampoTexto
                      rotulo="Versão do driver da GPU"
                      valor={condicoes.versaoDriverGpu}
                      aoMudar={(v) => mudarCondicoes({ versaoDriverGpu: v })}
                      placeholder="Ex.: Adrenalin 25.11.1"
                    />
                    <CampoTexto
                      rotulo="Perfil da BIOS"
                      valor={condicoes.perfilBios}
                      aoMudar={(v) => mudarCondicoes({ perfilBios: v })}
                      placeholder="Ex.: Padrão com XMP"
                    />
                    <CampoNumero
                      rotulo="Temperatura ambiente"
                      unidade="°C"
                      valor={condicoes.ambiente}
                      aoMudar={(v) => mudarCondicoes({ ambiente: v })}
                      dica="Opcional."
                    />
                  </div>
                  <div className="condicoes-marcas">
                    <div className="checklist-item">
                      <Checkbox
                        id={`${idCenario}-cond-gabinete`}
                        checked={condicoes.gabineteFechado}
                        onCheckedChange={(v) => mudarCondicoes({ gabineteFechado: v === true })}
                      />
                      <Label htmlFor={`${idCenario}-cond-gabinete`} className="checklist-texto">
                        Gabinete fechado
                      </Label>
                    </div>
                    <div className="checklist-item">
                      <Checkbox
                        id={`${idCenario}-cond-programas`}
                        checked={condicoes.programasFechados}
                        onCheckedChange={(v) => mudarCondicoes({ programasFechados: v === true })}
                      />
                      <Label htmlFor={`${idCenario}-cond-programas`} className="checklist-texto">
                        Programas em segundo plano fechados
                      </Label>
                    </div>
                  </div>
                  {windows ? <p className="mudo condicoes-sub">Windows: {windows} (lido sozinho).</p> : null}
                </fieldset>
              )}
              <div className="botoes">
                <Button type="button" onClick={() => setPasso(2)}>
                  Continuar para a bateria
                </Button>
              </div>
            </div>,
            cenario === 'seguinte',
          )}
        </li>

        <li>
          {painelPasso(
            2,
            <div className="passo-corpo">
              <p className="mudo">Rode na ordem abaixo. Para cada teste, importe o arquivo ou digite o resultado.</p>
              <ul className="bateria">
                {BATERIA.map((item) => (
                  <ItemBateriaView
                    key={item.id}
                    item={item}
                    estado={estados[item.id]}
                    notaSemImportar={notaSemImportar}
                    arquivoDeExemplo={arquivoDeExemplo}
                    versao={versoes[item.id] ?? ''}
                    aoMudarVersao={(v) => setVersoes((atual) => ({ ...atual, [item.id]: v }))}
                    aoArquivo={(arquivo) => {
                      void plataforma.lerArquivo(arquivo).then((lido) => {
                        setArquivos((a) => ({ ...a, [item.id]: arquivo }));
                        // Os números digitados (se houver) continuam: o arquivo é o original guardado.
                        setEstados((e) => ({
                          ...e,
                          [item.id]: { ...e[item.id], estado: e[item.id].valores ? 'digitado' : 'importado', arquivo: lido.nome },
                        }));
                      });
                    }}
                    aoDigitar={(valores) => setEstados((e) => ({ ...e, [item.id]: { ...e[item.id], estado: 'digitado', valores } }))}
                  />
                ))}
              </ul>
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => setPasso(1)}>
                  Voltar
                </Button>
                <Button type="button" onClick={() => setPasso(3)}>
                  Continuar para os jogos
                </Button>
              </div>
            </div>,
          )}
        </li>

        <li>
          {painelPasso(
            3,
            <div className="passo-corpo">
              <JogosRodada
                jogos={jogos}
                rodadas={rodadas}
                arquivoDeExemplo={arquivoDeExemplo}
                estados={estadosJogos}
                aoMudar={(id, e) => setEstadosJogos((v) => ({ ...v, [id]: e }))}
                aoArquivo={(jogo, arquivo) => {
                  void plataforma.lerArquivo(arquivo).then((lido) => {
                    setArquivos((a) => ({ ...a, [`jogo:${jogo.id}`]: arquivo }));
                    setEstadosJogos((v) => {
                      const atual = estadoDoJogo(jogo, v);
                      return {
                        ...v,
                        [jogo.id]: { ...atual, estado: atual.valores ? 'digitado' : 'importado', arquivo: lido.nome },
                      };
                    });
                  });
                }}
              />
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => setPasso(2)}>
                  Voltar
                </Button>
                <Button type="button" onClick={() => setPasso(4)}>
                  Continuar para concluir
                </Button>
              </div>
            </div>,
            true,
          )}
        </li>

        <li>
          {painelPasso(
            4,
            <div className="passo-corpo">
              <CampoTexto
                className="concluir-nome"
                rotulo="Nome da rodada"
                valor={nome}
                aoMudar={setNome}
                placeholder={exemplo ? 'Ex.: Rodada 4 · BIOS atualizada' : `Ex.: Rodada ${rodadas.length + 1} · BIOS atualizada`}
                dica={exemplo ? 'Até 60 caracteres.' : `Até 60 caracteres. Vazio: "Rodada ${rodadas.length + 1}".`}
              />
              <table className="tabela concluir-resumo">
                <caption className="sr-only">O que foi feito na bateria</caption>
                <thead>
                  <tr>
                    <th scope="col">Teste</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {BATERIA.map((b) => {
                    const e = estados[b.id];
                    return (
                      <tr key={b.id}>
                        <th scope="row">{b.nome}</th>
                        <td className={e.estado === 'pendente' ? 'mudo' : 'cor-ok'}>
                          {rotuloEstado(e.estado, arquivoDeExemplo)}
                          {e.estado !== 'pendente' && e.arquivo ? `: ${e.arquivo}` : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="concluir-jogos">
                {jogos.length === 0
                  ? 'Nenhum jogo acompanhado nesta rodada.'
                  : `Jogos medidos: ${jogosMedidos.length} de ${jogos.length} (fora da nota).`}
                {jogosMedidos.length > 0 ? (
                  <span className="mudo"> {jogosMedidos.map((j) => j.nome).join(', ')}.</span>
                ) : null}
              </p>
              {faltandoDaNota.length > 0 ? (
                <Aviso>
                  <strong className="cor-aviso">Sua nota será afetada:</strong> faltam testes da bateria (
                  {faltandoDaNota.map((b) => b.nome).join(', ')}). Rode a bateria inteira pra entrar no ranking com a
                  nota certa.
                </Aviso>
              ) : null}
              {erroSalvar ? (
                <p className="campo-erro" role="alert">
                  {erroSalvar}
                </p>
              ) : null}
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => setPasso(3)} disabled={salvando}>
                  Voltar
                </Button>
                {exemplo ? (
                  <Button type="button" onClick={() => irPara('nota')}>
                    Calcular nota
                  </Button>
                ) : (
                  <Button type="button" onClick={() => void salvar()} disabled={salvando}>
                    {salvando ? 'Salvando…' : 'Salvar rodada'}
                  </Button>
                )}
              </div>
            </div>,
          )}
        </li>
      </ol>
    </div>
  );
}
