import { useEffect, useId, type ReactNode } from 'react';
import { useEstadoGuardado } from '../../estadoGuardado';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Aviso } from '../../components/Aviso';
import { CampoTexto } from '../../components/Campo';
import { Painel } from '../../components/Painel';
import { nomeCurto } from '../../data/derivados';
import { rodadasExemplo } from '../../data/exemplo';
import type { IdBench } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePlataforma } from '../../platform/plataforma';
import { BATERIA } from './bateria';
import { ItemBateriaView, type EstadoItem } from './ItemBateria';
import './NovaRodada.css';

type Cenario = 'primeira' | 'seguinte';
type Passo = 1 | 2 | 3;

const TITULOS: Record<Passo, string> = {
  1: 'Antes de rodar',
  2: 'Bateria',
  3: 'Concluir',
};

function estadosIniciais(): Record<IdBench, EstadoItem> {
  return {
    hwinfo: { estado: 'pendente' },
    cinebench2024: { estado: 'pendente' },
    cpuz: { estado: 'pendente' },
    furmark2: { estado: 'pendente' },
    crystaldiskmark: { estado: 'pendente' },
    cyberpunk: { estado: 'pendente' },
  };
}

export function NovaRodada() {
  const plataforma = usePlataforma();
  const irPara = useIrPara();
  const idCenario = useId();
  const [cenario, setCenario] = useEstadoGuardado<Cenario>('nova.cenario', 'seguinte');
  const [passo, setPasso] = useEstadoGuardado<Passo>('nova.passo', 1);
  const [conferidos, setConferidos] = useEstadoGuardado<Record<string, boolean>>('nova.conferidos', {});
  const [estados, setEstados] = useEstadoGuardado<Record<IdBench, EstadoItem>>('nova.estados', estadosIniciais);
  const [nome, setNome] = useEstadoGuardado('nova.nome', '');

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

  const base = rodadasExemplo[0];
  const cond = base?.condicoes;
  const nomeBase = base ? nomeCurto(base).toLowerCase() : 'rodada anterior';
  const checklist = cond
    ? [
        { id: 'gabinete', texto: `${cond.gabineteFechado ? 'Gabinete fechado' : 'Gabinete aberto'} (como na ${nomeBase})` },
        { id: 'energia', texto: `Mesmo plano de energia (${cond.planoEnergia})` },
        { id: 'driver', texto: `Mesma versão do driver da GPU (${cond.versaoDriverGpu})` },
        { id: 'bios', texto: `Mesmo perfil da BIOS (${cond.perfilBios})` },
        {
          id: 'ambiente',
          texto: `Temperatura ambiente parecida${cond.ambienteC !== undefined ? ` (${cond.ambienteC} °C na ${nomeBase})` : ''}`,
        },
        { id: 'programas', texto: 'Programas em segundo plano fechados' },
      ]
    : [];
  const totalConferidos = checklist.filter((c) => conferidos[c.id]).length;

  const daNota = BATERIA.filter((b) => !b.foraDaNota);
  const feitosDaNota = daNota.filter((b) => estados[b.id].estado !== 'pendente');
  const faltandoDaNota = daNota.filter((b) => estados[b.id].estado === 'pendente');
  const cyberpunkFeito = estados.cyberpunk.estado !== 'pendente';

  const notaSemImportar = plataforma.podeRodarPrograma()
    ? 'O app roda este teste sozinho.'
    : 'O app roda sozinho na versão de desktop. No navegador: digite o resultado.';

  function resumo(p: Passo): string {
    if (p === 1) {
      return cenario === 'primeira'
        ? 'Primeira rodada: comece com as configurações de fábrica.'
        : `${totalConferidos} de ${checklist.length} itens conferidos.`;
    }
    if (p === 2) {
      return `${feitosDaNota.length} de ${daNota.length} testes da nota feitos${cyberpunkFeito ? ', mais o Cyberpunk 2077' : ''}.`;
    }
    return 'Resumo, nome da rodada e cálculo da nota.';
  }

  function cabecalho(p: Passo) {
    return (
      <>
        <span className="passo-num">Passo {p} de 3 · </span>
        {TITULOS[p]}
      </>
    );
  }

  function painelPasso(p: Passo, conteudo: ReactNode, exemplo = false) {
    const atual = passo === p;
    return (
      <Painel
        titulo={cabecalho(p)}
        exemplo={exemplo && atual}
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
          <p className="tela-sub">Três passos: conferir, rodar a bateria e concluir.</p>
        </div>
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
                  <p className="passo-alerta">ISSO PODE AFETAR O SEU TESTE</p>
                </>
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
                    aoArquivo={(arquivo) => {
                      void plataforma.lerArquivo(arquivo).then((lido) => {
                        setEstados((e) => ({ ...e, [item.id]: { estado: 'importado', arquivo: lido.nome } }));
                      });
                    }}
                    aoDigitar={(valores) => setEstados((e) => ({ ...e, [item.id]: { estado: 'digitado', valores } }))}
                  />
                ))}
              </ul>
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => setPasso(1)}>
                  Voltar
                </Button>
                <Button type="button" onClick={() => setPasso(3)}>
                  Continuar para concluir
                </Button>
              </div>
            </div>,
          )}
        </li>

        <li>
          {painelPasso(
            3,
            <div className="passo-corpo">
              <CampoTexto
                className="concluir-nome"
                rotulo="Nome da rodada"
                valor={nome}
                aoMudar={setNome}
                placeholder="Ex.: Rodada 4 · BIOS atualizada"
                dica="Até 60 caracteres."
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
                        <th scope="row">
                          {b.nome}
                          {b.foraDaNota ? <span className="mudo"> (fora da nota)</span> : null}
                        </th>
                        <td className={e.estado === 'pendente' ? 'mudo' : 'cor-ok'}>
                          {e.estado === 'pendente'
                            ? 'pendente'
                            : e.estado === 'importado'
                              ? `importado (exemplo)${e.arquivo ? `: ${e.arquivo}` : ''}`
                              : 'digitado'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {faltandoDaNota.length > 0 ? (
                <Aviso>
                  <strong className="cor-aviso">Sua nota será afetada:</strong> faltam testes da bateria (
                  {faltandoDaNota.map((b) => b.nome).join(', ')}). Rode a bateria inteira pra entrar no ranking com a
                  nota certa.
                </Aviso>
              ) : null}
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => setPasso(2)}>
                  Voltar
                </Button>
                <Button type="button" onClick={() => irPara('nota')}>
                  Calcular nota
                </Button>
              </div>
            </div>,
          )}
        </li>
      </ol>
    </div>
  );
}
