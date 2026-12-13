import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { CampoNumero } from '../../components/Campo';
import { invalidosTudoOuNada } from '../../components/numeroDigitado';
import { BASE_BLENDER } from '../../domain/blender/baseBlenderDados';
import { CENAS_BLENDER, VERSAO_BLENDER, type AlvoBlender, type CenaBlender } from '../../domain/blender/tipos';
import type { EstadoBlender } from '../../domain/rodada';
import type { SpecsPerfil } from '../../domain/tipos';
import { useEstadoGuardado } from '../../estadoGuardado';
import { usePlataforma, type DispositivosBlender, type StatusBlender } from '../../platform/plataforma';
import {
  anuncioDoBaixar,
  avisoEspaco,
  AVISO_AMD_BLENDER,
  digitadoDoEstado,
  digitadoLimpo,
  estimativaDoStatus,
  faltaDoStatus,
  fracaoDoBaixar,
  linhasDoPlano,
  NO_ALVO,
  NOME_ALVO,
  planoDaTela,
  previaDoPlano,
  problemaDoDigitado,
  prontoDoStatus,
  resumoBlender,
  rotuloDoBaixar,
  rotuloRodar,
  suporteBlenderDoPerfil,
  textoDoAdiado,
  textoDoBaixar,
  textoTempoDoPlano,
  type DigitadoBlender,
  type PlanoNaTela,
} from './blender';
import { ITEM_BLENDER } from './bateria';
import { MensagensLeitura } from './ItemBateria';
import {
  baixarBlender,
  cancelarTarefaBlender,
  ERRO_BAIXAR,
  esquecerFimDownload,
  marcarBlenderPronto,
  rodarBlender,
  useTarefaBlender,
} from './tarefaBlender';
import type { EtiquetaItem } from './vez';

interface Props {
  estado: EstadoBlender;
  /** "agora", "feito", "próximo" ou "pendente" (a vez segue a bateria). */
  etiqueta: EtiquetaItem;
  /**
   * 'rodar': o app roda o Blender (desktop com os canais do Blender e dados reais); 'digitar': no
   * navegador ou com os dados de exemplo, a pessoa digita as amostras por minuto.
   */
  modo: 'rodar' | 'digitar';
  /** No modo 'digitar': por que digitar (`notaDoDigitar`: o navegador, os dados de exemplo…). */
  notaDigitar: string;
  /** As peças do perfil (o plano: o processador, a placa e se ela roda no Blender 4.5). */
  pecas: SpecsPerfil;
  /** O HWiNFO ainda sem o início marcado: o plano lembra de começar o log antes. */
  lembrarHwinfo: boolean;
  /** As mensagens da última execução (as falhas e os avisos do `montarResultado`), ou o cancelamento. */
  mensagens: readonly string[];
  aoDigitar: (valores: DigitadoBlender) => void;
}

const ERRO_STATUS = 'Não deu pra conferir se o Blender está no PC. Tente de novo.';
const ERRO_DISPOSITIVOS = 'Não deu pra perguntar ao Blender quais dispositivos ele vê. Tente de novo.';

const CLASSE_ETIQUETA: Record<EtiquetaItem, string> = {
  agora: 'etiqueta--vez',
  feito: 'etiqueta--ok',
  próximo: 'etiqueta--mudo',
  'em andamento': 'etiqueta--mudo',
  pendente: 'etiqueta--mudo',
};

const ALVOS: readonly AlvoBlender[] = ['cpu', 'gpu'];

/**
 * v0.12.0: o item Blender do passo 2 (bateria Blender), no visual dos outros itens (`.bench`):
 * - no desktop: confere se o Blender está no PC (`blenderStatus`); faltando, o cartão de preparo com o
 *   tamanho e o tempo (`estimativaPreparo`) e "Baixar agora" / "Agora não" (nada baixa sem o sim);
 *   baixando, a etapa, os bytes e "Cancelar"; pronto, o plano pela lista do launcher
 *   (`blenderDispositivos`) e "Rodar o Blender" (ou "Rodar só o processador"), que abre a tela cheia;
 *   feito, a linha com as amostras por minuto e "Rodar de novo". v0.12.1: o status diz se o Blender e as
 *   cenas já estão no PC (`prontoParaRodar`): depois de reabrir o app, o item vai direto pro plano;
 * - no navegador e com os dados de exemplo: "Digitar resultado", as 3 cenas no processador e na placa.
 * O download e a bateria vivem em `tarefaBlender.ts`: sair da aba não perde o andamento.
 */
export function ItemBlenderView({ estado, etiqueta, modo, notaDigitar, pecas, lembrarHwinfo, mensagens, aoDigitar }: Props) {
  const idForm = useId();
  const [formAberto, setFormAberto] = useState(false);
  // Feito: "Rodar de novo" abre o plano embaixo da linha.
  const [refazer, setRefazer] = useState(false);
  const feito = estado.estado !== 'pendente';
  const daVez = etiqueta === 'agora';
  const resumo = resumoBlender(estado);

  const nome = (
    // tabIndex -1: recebe o foco quando a tela cheia fecha (e quando o cartão dos achados fecha).
    <h3 className="bench-nome" tabIndex={-1}>
      {ITEM_BLENDER.nome}
    </h3>
  );
  const rotuloEtiqueta = (
    <span className={`etiqueta ${CLASSE_ETIQUETA[etiqueta]}`}>
      <span className="sr-only">Estado: </span>
      {etiqueta}
    </span>
  );

  const formulario = formAberto ? (
    <FormularioBlender
      id={idForm}
      iniciais={digitadoDoEstado(estado)}
      aoSalvar={(v) => {
        aoDigitar(v);
        setFormAberto(false);
      }}
      aoCancelar={() => setFormAberto(false)}
    />
  ) : null;

  const linkDigitar = (
    <Button
      type="button"
      variant="ghost"
      size="texto"
      className="bench-link"
      aria-expanded={formAberto}
      aria-controls={formAberto ? idForm : undefined}
      onClick={() => setFormAberto((a) => !a)}
    >
      {feito ? 'Editar números' : 'Digitar resultado'}
      <span className="sr-only"> do Blender</span>
    </Button>
  );

  const corpoRodar = (
    <CorpoRodar pecas={pecas} lembrarHwinfo={lembrarHwinfo} aoRodar={() => setRefazer(false)} />
  );

  let topo: ReactNode;
  if (feito) {
    topo = (
      <div className="bench-linha">
        {nome}
        {rotuloEtiqueta}
        {resumo ? <span className="bench-resumo num">{resumo}</span> : null}
        <span className="bench-links">
          {modo === 'digitar' ? (
            linkDigitar
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="texto"
              className="bench-link"
              aria-expanded={refazer}
              onClick={() => setRefazer((r) => !r)}
            >
              {refazer ? 'Fechar' : 'Rodar de novo'}
              <span className="sr-only"> o Blender</span>
            </Button>
          )}
        </span>
      </div>
    );
  } else if (daVez) {
    topo = (
      <div className="bench-topo">
        <div className="bench-linha">
          {nome}
          {rotuloEtiqueta}
        </div>
        {/* Só o app de desktop roda o Blender: no navegador e com os dados de exemplo, digita-se. */}
        <p className="bench-mede">
          {ITEM_BLENDER.mede}
          {modo === 'rodar' ? ' O app roda tudo sozinho.' : ''}
        </p>
      </div>
    );
  } else {
    topo = (
      <div className="bench-linha">
        {nome}
        <span className="bench-curta">{ITEM_BLENDER.curta}</span>
        {rotuloEtiqueta}
      </div>
    );
  }

  let corpo: ReactNode = null;
  if (modo === 'rodar') {
    corpo = !feito || refazer ? corpoRodar : null;
  } else if (!feito) {
    corpo = (
      <div className="bench-acoes blender-digitar">
        <p className="bench-sem-importar">
          {notaDigitar} No Blender Benchmark ({VERSAO_BLENDER}), rode as 3 cenas no processador e na placa de vídeo e
          digite as amostras por minuto de cada uma.
        </p>
        <Button
          type="button"
          variant="outline"
          aria-expanded={formAberto}
          aria-controls={formAberto ? idForm : undefined}
          onClick={() => setFormAberto((a) => !a)}
        >
          Digitar resultado
        </Button>
      </div>
    );
  }

  return (
    <li
      className={`bench bench--blender ${feito ? 'bench--feito' : daVez ? 'bench--vez' : 'bench--pendente'}`}
      data-estado={estado.estado}
    >
      {topo}
      {corpo}
      {formulario}
      <MensagensLeitura avisos={mensagens} />
    </li>
  );
}

/**
 * O corpo do item no desktop: o status, o preparo (download), o plano e o botão que abre a tela
 * cheia. As tarefas longas ficam em `tarefaBlender.ts`.
 */
function CorpoRodar({ pecas, lembrarHwinfo, aoRodar }: { pecas: SpecsPerfil; lembrarHwinfo: boolean; aoRodar: () => void }) {
  const plataforma = usePlataforma();
  const { blenderStatus, blenderBaixar, blenderDispositivos, blenderRodar, blenderCancelar } = plataforma;
  // v0.12.1: pronto = baixado nesta abertura do app ou dito pelo status (fica na tarefa, não se perde ao
  // sair da aba nem quando um status de depois volta sem saber, com o launcher ocupado).
  const { tarefa, fimDownload, pronto } = useTarefaBlender();
  const livre = tarefa.tipo === 'livre';
  // "Agora não": o cartão de preparo vira uma linha (até a pessoa pedir de novo, nesta rodada).
  const [adiado, setAdiado] = useEstadoGuardado('nova.blenderAdiado', false);
  // Cada "Tentar de novo" é uma consulta nova; a resposta guarda de que consulta veio. Aqui fica só o
  // status que não deu pra rodar (o que falta baixar) ou a falha da consulta.
  const [pedidoStatus, setPedidoStatus] = useState(0);
  const [status, setStatus] = useState<{ pedido: number; s: StatusBlender | null } | null>(null);
  const [pedidoDisp, setPedidoDisp] = useState(0);
  const [disp, setDisp] = useState<{ pedido: number; d: DispositivosBlender } | null>(null);
  const suporte = useMemo(() => suporteBlenderDoPerfil(pecas, BASE_BLENDER), [pecas]);
  const nomeGpu = pecas.gpu.nome;

  // O status só com o app parado (uma execução do launcher por vez) e enquanto não se sabe que está pronto.
  const consultarStatus = livre && !pronto;
  useEffect(() => {
    if (!consultarStatus || !blenderStatus) return;
    let vivo = true;
    void blenderStatus().then(
      (s) => {
        if (!vivo) return;
        // v0.12.1: o Blender e as cenas no PC → vale pra esta abertura do app (o item vai pro plano).
        if (prontoDoStatus(s)) marcarBlenderPronto();
        else setStatus({ pedido: pedidoStatus, s });
      },
      () => {
        if (vivo) setStatus({ pedido: pedidoStatus, s: null });
      },
    );
    return () => {
      vivo = false;
    };
  }, [consultarStatus, blenderStatus, pedidoStatus]);

  // A lista de dispositivos, quando o Blender está pronto (de novo depois de cada bateria).
  const consultarDisp = livre && pronto;
  useEffect(() => {
    if (!consultarDisp || !blenderDispositivos) return;
    let vivo = true;
    void blenderDispositivos(nomeGpu).then(
      (d) => {
        if (vivo) setDisp({ pedido: pedidoDisp, d });
      },
      () => {
        if (vivo) setDisp({ pedido: pedidoDisp, d: { ok: false, erro: ERRO_DISPOSITIVOS } });
      },
    );
    return () => {
      vivo = false;
    };
  }, [consultarDisp, blenderDispositivos, nomeGpu, pedidoDisp]);

  function baixar() {
    if (!blenderBaixar) return;
    setAdiado(false);
    void baixarBlender(blenderBaixar);
  }

  function rodar(p: PlanoNaTela) {
    if (!blenderRodar) return;
    aoRodar();
    esquecerFimDownload();
    // A lista é pedida de novo depois da bateria: "Rodar" espera a nova (o launcher roda um comando por
    // vez, e o `devices` de depois segura a trava por uns segundos). Rodando, nada é pedido por isso.
    setPedidoDisp((n) => n + 1);
    void rodarBlender(blenderRodar, p.plano, { cpu: p.cpu, gpu: p.gpu });
  }

  const previa = previaDoPlano(suporte, pecas.cpu.nome, pecas.gpu.nome);

  if (tarefa.tipo === 'rodando') {
    return (
      <p className="mudo blender-estado" role="status">
        O Blender está rodando na tela cheia.
      </p>
    );
  }

  if (tarefa.tipo === 'baixando') {
    const fracao = fracaoDoBaixar(tarefa.progresso);
    return (
      <div className="blender-baixando">
        <p className="blender-baixando-texto num">{textoDoBaixar(tarefa.progresso)}</p>
        {/* Sempre a barra: com os bytes e o total, a fração (v0.12.1: o Blender e as cenas também, pela
            barra do launcher); sem eles (o começo de cada etapa, ou o launcher sem dizer), sem medida,
            com um trecho correndo (o download não parou). */}
        <div className={fracao === null ? 'blender-barra blender-barra--sem-medida' : 'blender-barra'} aria-hidden="true">
          <span className="blender-barra-cheia" style={fracao === null ? undefined : { transform: `scaleX(${fracao})` }} />
        </div>
        <p className="sr-only" role="status">
          {anuncioDoBaixar(tarefa.progresso)}
        </p>
        <div className="botoes">
          {blenderCancelar ? (
            <Button
              type="button"
              variant="outline"
              disabled={tarefa.cancelando}
              onClick={() => cancelarTarefaBlender(blenderCancelar)}
            >
              {tarefa.cancelando ? 'Cancelando…' : 'Cancelar o download'}
            </Button>
          ) : null}
          <span className="mudo blender-baixando-nota">Dá pra sair da Nova rodada: o download continua.</span>
        </div>
      </div>
    );
  }

  // Pronto: o plano pela lista do launcher.
  if (pronto) {
    const plano = disp ? planoDaTela(disp.d, suporte, pecas.cpu.nome) : null;
    const carregando = !disp || disp.pedido !== pedidoDisp;
    return (
      <div className="blender-corpo">
        {/* v0.12.1: baixado agora ou dito pelo status (depois de reabrir o app), a mesma linha. */}
        <p className="cor-ok blender-estado" role="status">
          Pronto: o Blender {VERSAO_BLENDER} e as cenas estão no PC.
        </p>
        {plano && 'erro' in plano ? (
          <div className="blender-erro">
            <p className="campo-erro" role="alert">
              {plano.erro}
            </p>
            <Button type="button" variant="outline" size="sm" disabled={carregando} onClick={() => setPedidoDisp((n) => n + 1)}>
              Tentar de novo
            </Button>
          </div>
        ) : (
          <Plano
            linhas={linhasDoPlano(plano ?? previa)}
            // Pedindo a lista de novo (depois de uma bateria que não valeu), o plano de antes fica, mas o
            // título diz que está procurando e o "Rodar" espera a lista nova.
            titulo={plano && !carregando ? 'O app roda em sequência:' : 'Procurando o processador e a placa de vídeo no Blender…'}
            ocupado={!plano || carregando}
            acao={
              <Button type="button" disabled={!plano || carregando} onClick={() => plano && rodar(plano)}>
                {rotuloRodar(plano ?? previa)}
              </Button>
            }
            tempo={textoTempoDoPlano(Boolean((plano ?? previa).gpu))}
            lembrarHwinfo={lembrarHwinfo}
            amd={(plano ?? previa).gpu?.backend === 'HIP'}
          />
        )}
      </div>
    );
  }

  // Ainda conferindo o status.
  const statusAtual = status && status.pedido === pedidoStatus ? status : null;
  if (!statusAtual) {
    return (
      <p className="mudo blender-estado" role="status">
        Conferindo se o Blender está no PC…
      </p>
    );
  }
  if (!statusAtual.s) {
    return (
      <div className="blender-erro">
        <p className="campo-erro" role="alert">
          {ERRO_STATUS}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => setPedidoStatus((n) => n + 1)}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  // Falta baixar: o cartão de preparo (ou a linha, depois de "Agora não"). v0.12.1: com o launcher na
  // pasta do app (`prontoParaRodar` false), só o Blender e as cenas entram no download; e, com o `falta`
  // das listas, só o que falta (um download que parou no meio: só as cenas).
  const s = statusAtual.s;
  const estimativa = estimativaDoStatus(s, pronto, pecas.armazenamento[0]?.tipo ?? null);
  const semEspaco = avisoEspaco(s.espacoLivreBytes);
  const erroBaixar = fimDownload && !fimDownload.ok && !fimDownload.cancelado ? (fimDownload.erro ?? ERRO_BAIXAR) : undefined;
  const cancelouBaixar = fimDownload && !fimDownload.ok && fimDownload.cancelado === true;
  const rotuloBaixar = rotuloDoBaixar(estimativa);

  if (adiado) {
    return (
      <div className="blender-adiado">
        <p className="mudo">{textoDoAdiado(faltaDoStatus(s, pronto))}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setAdiado(false)}>
          Baixar o Blender…
        </Button>
      </div>
    );
  }

  return (
    <div className="blender-corpo">
      <section className="aviso blender-preparo" aria-label="Baixar o Blender">
        <p className="aviso-titulo">Antes da primeira rodada, o app precisa baixar o Blender</p>
        <p className="blender-preparo-texto">{estimativa?.texto}</p>
        {semEspaco ? (
          <p className="campo-erro" role="alert">
            {semEspaco}
          </p>
        ) : null}
        {erroBaixar ? (
          <p className="campo-erro" role="alert">
            {erroBaixar}
          </p>
        ) : null}
        {cancelouBaixar ? (
          <p className="mudo" role="status">
            Download cancelado.
          </p>
        ) : null}
        <div className="botoes blender-preparo-botoes">
          <Button type="button" disabled={Boolean(semEspaco) || !blenderBaixar} onClick={baixar}>
            {erroBaixar || cancelouBaixar ? 'Tentar de novo' : rotuloBaixar}
          </Button>
          {semEspaco ? (
            <Button type="button" variant="outline" onClick={() => setPedidoStatus((n) => n + 1)}>
              Conferir o espaço de novo
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={() => setAdiado(true)}>
            Agora não
          </Button>
          <span className="blender-preparo-nota">Do site oficial da Blender. Nada é enviado ao Open Data.</span>
        </div>
      </section>
      <Plano
        linhas={linhasDoPlano(previa)}
        titulo="Depois de baixar, o app roda em sequência:"
        ocupado={false}
        acao={
          <Button type="button" disabled>
            {rotuloRodar(previa)}
          </Button>
        }
        tempo={textoTempoDoPlano(Boolean(previa.gpu))}
        lembrarHwinfo={false}
        amd={previa.gpu?.backend === 'HIP'}
      />
    </div>
  );
}

/** O plano: o processador e a placa (ou por que ela fica de fora), o botão e o tempo. */
function Plano({
  linhas,
  titulo,
  ocupado,
  acao,
  tempo,
  lembrarHwinfo,
  amd,
}: {
  linhas: ReturnType<typeof linhasDoPlano>;
  titulo: string;
  /** Esperando a lista do launcher (o título é a região viva). */
  ocupado: boolean;
  acao: ReactNode;
  tempo: string;
  lembrarHwinfo: boolean;
  amd: boolean;
}) {
  return (
    <div className="blender-plano" aria-busy={ocupado || undefined}>
      <p className="blender-plano-titulo" role="status">
        {titulo}
      </p>
      <ul className="blender-plano-lista">
        {linhas.map((l) => (
          <li key={l.titulo} className={l.fora ? 'blender-plano-item blender-plano-item--fora' : 'blender-plano-item'}>
            <span className="blender-plano-alvo">{l.titulo}</span>
            <span className="blender-plano-detalhe">{l.detalhe}</span>
          </li>
        ))}
      </ul>
      <div className="blender-plano-acoes">
        {acao}
        <span className="mudo blender-plano-tempo">{tempo}</span>
      </div>
      {lembrarHwinfo ? (
        <p className="blender-lembrete">
          Antes de rodar, comece o log do HWiNFO e clique em <strong>Marcar início da bateria</strong>, no item HWiNFO.
        </p>
      ) : null}
      {amd ? <p className="mudo blender-nota">{AVISO_AMD_BLENDER}</p> : null}
    </div>
  );
}

/**
 * "Digitar resultado" do Blender: as amostras por minuto das 3 cenas no processador e na placa de
 * vídeo. Cada alvo vai inteiro ou em branco (a pontuação é a soma das 3).
 */
function FormularioBlender({
  id,
  iniciais,
  aoSalvar,
  aoCancelar,
}: {
  id: string;
  iniciais: DigitadoBlender;
  aoSalvar: (v: DigitadoBlender) => void;
  aoCancelar: () => void;
}) {
  const [valores, setValores] = useState<DigitadoBlender>(iniciais);
  const [tentou, setTentou] = useState(false);
  const problema = problemaDoDigitado(valores);
  // v0.13.0: os campos que a mensagem aponta ganham aria-invalid, e a cada envio recusado o foco vai
  // pro primeiro deles.
  const marcados = new Set(
    invalidosTudoOuNada(ALVOS.map((alvo) => CENAS_BLENDER.map((cena) => valores[alvo]?.[cena] ?? ''))).map(
      ([g, i]) => `${ALVOS[g]}.${CENAS_BLENDER[i]}`,
    ),
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [envios, setEnvios] = useState(0);
  useEffect(() => {
    if (envios > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [envios]);

  function mudar(alvo: AlvoBlender, cena: CenaBlender, valor: string) {
    setValores((v) => ({ ...v, [alvo]: { ...v[alvo], [cena]: valor } }));
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTentou(true);
    if (!problema) aoSalvar(digitadoLimpo(valores));
    else setEnvios((n) => n + 1);
  }

  return (
    <form
      ref={formRef}
      id={id}
      className="bench-form blender-form"
      onSubmit={enviar}
      noValidate
      aria-label="Resultado do Blender"
    >
      {ALVOS.map((alvo) => (
        <fieldset key={alvo} className="blender-form-grupo">
          <legend className="blender-form-titulo">{NOME_ALVO[alvo]}</legend>
          <div className="bench-form-campos">
            {CENAS_BLENDER.map((cena) => (
              <CampoNumero
                key={cena}
                rotulo={
                  <>
                    {cena}
                    <span className="sr-only"> {NO_ALVO[alvo]}</span>
                  </>
                }
                unidade="amostras/min"
                valor={valores[alvo]?.[cena] ?? ''}
                aoMudar={(v) => mudar(alvo, cena, v)}
                invalido={tentou && marcados.has(`${alvo}.${cena}`)}
              />
            ))}
          </div>
        </fieldset>
      ))}
      <p className="mudo blender-form-dica">
        Cada um com as 3 cenas, ou em branco: a pontuação é a soma das 3. Dá pra deixar a placa de vídeo em branco
        se ela não rodou.
      </p>
      {tentou && problema ? (
        <p className="campo-erro" role="alert">
          {problema}
        </p>
      ) : null}
      <div className="botoes">
        <Button type="submit">Salvar resultado</Button>
        <Button type="button" variant="outline" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
