import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react';
import { limparGuardados, useEstadoGuardado, useValorGuardado } from '../../estadoGuardado';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Aviso } from '../../components/Aviso';
import { CampoNumero, CampoTexto } from '../../components/Campo';
import { Painel } from '../../components/Painel';
import { useDados, useRodadasDaTela } from '../../dados';
import { nomeCurto, rodadaBase, ultimaVersaoPrograma } from '../../data/derivados';
import { lerNumero } from '../../domain/formato';
import { avisoTesteAntigo, dataLocal } from '../../domain/importar/avisoFurmark';
import { mudancasDaTela, rascunhoInicial, type MudancasRascunho } from '../../domain/mudancas';
import { bateriaDe } from '../../domain/perfil';
import {
  execucoesDoBlender,
  medicaoCompleta,
  montarRodada,
  nomePadraoRodada,
  type EstadoBlender,
} from '../../domain/rodada';
import type { Condicoes, IdBateria, IdBench, JogoAcompanhado, Rodada, TrechoBateria } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePerfil } from '../../perfil';
import {
  usePlataforma,
  type ArquivoDaRodada,
  type ArquivoLido,
  type CondicoesDoPc,
  type GrupoAchado,
  type TesteAchado,
} from '../../platform/plataforma';
import { Achados, type ItemAchado } from './Achados';
import {
  ITEM_BLENDER,
  itensDeArquivo,
  ITENS_DA_BATERIA,
  nomeDoItem,
  rotuloEstado,
  TESTES_DA_BATERIA,
  TITULO_DO_PASSO_BATERIA,
} from './bateria';
import {
  estadoDoFim,
  faltasDoBlender,
  marcasDoBlender,
  marcasDoDigitado,
  notaDoDigitar,
  processadorDoPerfil,
  resumoBlender,
  rotuloEstadoBlender,
} from './blender';
import { MAX_TEXTO_CONDICAO } from '../../platform/ponte';
import { comparacaoComLidas, condicoesComLidas, type CampoLido, type CamposDigitados } from './condicoesLidas';
import { ConferirTrechos } from './ConferirTrechos';
import { estadoDoJogo, ID_CYBERPUNK, type EstadoJogo } from './estadoJogo';
import { cabeNaPasta, erroGrandeDemais, inicioDaRodada, MAX_BYTES_LEITURA } from './numerosLidos';
import {
  achadoGrandeDemais,
  comoPegarAbreSozinho,
  desdeDaProcura,
  ERRO_ACHADO_GRANDE,
  ERRO_ACHADO_SUMIU,
  mensagemDaProcura,
  type ResultadoUso,
} from './procura';
import { ItemBateriaView, type EstadoItem } from './ItemBateria';
import { ItemBlenderView } from './ItemBlender';
import { AVISO_RECOMECADA, blenderEmAndamento, rascunhoTemAlgo } from './recomecar';
import { RecomecarRodada } from './RecomecarRodada';
import { descartarTarefaBlender, esquecerFimRodada, lerTarefaBlender, useTarefaBlender } from './tarefaBlender';
import { TelaBlender } from './TelaBlender';
import { etiquetaDoItem } from './vez';
import { JogosRodada } from './JogosRodada';
import { MudancasRodada } from './MudancasRodada';
import { RodarFurmark } from './RodarFurmark';
import '../../components/jogos/jogos.css';
import './NovaRodada.css';
import './Blender.css';

type Cenario = 'primeira' | 'seguinte';
type Passo = 1 | 2 | 3 | 4;

/** O título de cada passo (v0.12.0: o 2 segue a bateria do perfil, "Bateria" ou "Bateria Blender"). */
const TITULOS: Record<Exclude<Passo, 2>, string> = {
  1: 'Antes de rodar',
  3: 'Jogos (fora da nota)',
  4: 'Concluir',
};

/** Id de jogo que pode virar chave de arquivo (`jogo:<id>`); o processo principal confere o mesmo formato. */
const ID_JOGO_ARQUIVO = /^[a-z0-9-]{1,80}$/;

/**
 * v0.8.0 (Parte 2): as marcas da bateria, em ISO. `inicio` = "Marcar início da bateria" (no item do
 * HWiNFO); cada teste grava a hora em que foi marcado como feito (digitado ou com arquivo solto):
 * são as `marcas` que desempatam os trechos do log do HWiNFO. v0.12.0: o Blender rodado pelo app grava
 * o fim de cada alvo (o início e o fim de cada um ficam no item, pros trechos do HWiNFO); digitado, a
 * hora em que foi salvo.
 */
interface MarcasRodada {
  inicio?: string;
  cpuz?: string;
  furmark?: string;
  crystaldiskmark?: string;
  'blender-cpu'?: string;
  'blender-gpu'?: string;
}

type TesteComMarca = Exclude<keyof MarcasRodada, 'inicio'>;

/** O teste da bateria → a chave da marca dele (o HWiNFO não tem: é o log da bateria inteira). */
const MARCA_DO_TESTE: Partial<Record<IdBateria, TesteComMarca>> = {
  cpuz: 'cpuz',
  furmark2: 'furmark',
  crystaldiskmark: 'crystaldiskmark',
};

/** O que a procura achou, pronto pro cartão (o FurMark 2 já vem lido: só entra se a última linha é de hoje). */
interface AchadoPronto {
  item: ItemAchado;
  grupo: GrupoAchado;
  /** Os arquivos já lidos (o FurMark 2, conferido na procura). */
  arquivos?: File[];
}

const NOME_ACHADO: Record<TesteAchado, string> = {
  hwinfo: 'HWiNFO',
  furmark2: 'FurMark 2',
  crystaldiskmark: 'CrystalDiskMark',
  cyberpunk: 'Cyberpunk 2077',
};

function horaCurta(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))} MB`;
}

/** O item do cartão "Achei N arquivos de hoje". `ultimaLinha`: a hora do teste lido no FurMark 2. */
function itemDoAchado(g: GrupoAchado, ultimaLinha?: string): ItemAchado {
  const primeiro = g.arquivos[0];
  const nome = NOME_ACHADO[g.teste];
  let titulo = `${nome} · ${primeiro?.nome ?? ''}`;
  if (g.teste === 'furmark2' && ultimaLinha) titulo += ` (última linha, ${ultimaLinha})`;
  if (g.teste === 'cyberpunk') {
    titulo = `${nome} · benchmark de ${primeiro ? horaCurta(primeiro.modificadoEm) : ''}${
      g.arquivos.length > 1 ? ' (summary + frames)' : ' (só o summary.json)'
    }`;
  }
  const quando = primeiro ? horaCurta(primeiro.modificadoEm) : '';
  const tamanho = g.arquivos.reduce((n, a) => n + a.tamanho, 0);
  // O log mudou no último minuto: o HWiNFO provavelmente ainda está gravando (a bateria não acabou).
  const gravando =
    g.teste === 'hwinfo' && primeiro !== undefined && Date.now() - Date.parse(primeiro.modificadoEm) < 60 * 1000
      ? 'ainda sendo gravado: pare o log antes de usar'
      : '';
  return {
    chave: `${g.teste}|${g.arquivos.map((a) => `${a.caminho}|${a.modificadoEm}`).join('|')}`,
    titulo,
    onde: [g.pasta, quando, tamanhoLegivel(tamanho), gravando].filter(Boolean).join(' · '),
    destino: g.teste === 'cyberpunk' ? 'jogo' : nome,
    jogo: g.teste === 'cyberpunk',
  };
}

function estadosIniciais(): Record<IdBateria, EstadoItem> {
  return {
    hwinfo: { estado: 'pendente' },
    cpuz: { estado: 'pendente' },
    furmark2: { estado: 'pendente' },
    crystaldiskmark: { estado: 'pendente' },
  };
}

const ERRO_ABRIR = 'Não deu pra abrir o arquivo. Confira se ele ainda está na pasta e solte de novo.';
/** O arquivo abriu, mas o leitor falhou de um jeito que não esperava (não é "confira se está na pasta"). */
const ERRO_LER = 'Não deu pra ler este arquivo. Confira se é o arquivo certo e solte de novo.';
const ERRO_GRANDE_PRA_PASTA =
  'O arquivo é grande demais pra guardar com a rodada (mais de 500 MB). Confira se é o arquivo certo.';

/** O objeto sem a chave. */
/** O foco vai pro nome do teste da vez (sem vez, tudo feito: pro primeiro item da bateria). */
function focarTesteDaVez(lista: HTMLUListElement | null) {
  const alvo =
    lista?.querySelector<HTMLElement>('.bench--vez .bench-nome') ?? lista?.querySelector<HTMLElement>('.bench-nome');
  alvo?.focus({ preventScroll: false });
}

/** v0.12.0: a tela cheia do Blender fechou: o foco vai pro nome do item Blender (o resultado e os avisos estão nele). */
function focarItemBlender(lista: HTMLUListElement | null) {
  const alvo = lista?.querySelector<HTMLElement>('.bench--blender .bench-nome');
  if (alvo) alvo.focus({ preventScroll: false });
  else focarTesteDaVez(lista);
}

function semChave<T>(registro: Record<string, T>, chave: string): Record<string, T> {
  const copia = { ...registro };
  delete copia[chave];
  return copia;
}

/**
 * Leitura que não deu: o item segue como estava antes do arquivo (pendente, ou com os números
 * digitados), sem nada do arquivo anterior, com o erro e o nome do arquivo (o original ainda vai pra
 * pasta, no desktop).
 */
function semLeitura<T extends EstadoItem | EstadoJogo>(atual: T, arquivo: string, erro: string): T {
  const digitado = atual.estado === 'digitado';
  return {
    ...atual,
    estado: digitado ? 'digitado' : 'pendente',
    valores: digitado ? atual.valores : undefined,
    importados: undefined,
    avisos: undefined,
    arquivo,
    erro,
  };
}

function testeComErro(atual: EstadoItem, arquivo: string, erro: string): EstadoItem {
  return {
    ...semLeitura(atual, arquivo, erro),
    serie: undefined,
    trechos: undefined,
    inicioLog: undefined,
    dataTeste: undefined,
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

/**
 * v0.12.1: o `useEstadoGuardado` do rascunho, que para de gravar depois do "Recomeçar rodada" (e do
 * salvar). A tela que sai pode ter uma leitura de arquivo em curso: quando ela acaba, o setter ainda
 * grava no guardado (o React calcula o estado novo mesmo com a tela desmontada) e um pedaço do rascunho
 * descartado voltaria na próxima visita.
 */
function useRascunho<T>(descartado: RefObject<boolean>, chave: string, inicial: T | (() => T)) {
  const [valor, definir] = useEstadoGuardado<T>(chave, inicial);
  const definirSeVale = useCallback(
    (novo: SetStateAction<T>) => {
      if (!descartado.current) definir(novo);
    },
    [descartado, definir],
  );
  return [valor, definirSeVale] as const;
}

/**
 * A Nova rodada. v0.12.1 (item 7): o "Recomeçar rodada" troca a chave e a tela remonta do zero, no
 * passo 1 (o estado dela mora no componente: limpar o guardado não bastaria). A região viva fica aqui
 * fora, pra sobreviver à troca e anunciar o recomeço.
 */
export function NovaRodada() {
  const [recomecos, setRecomecos] = useState(0);
  return (
    <>
      <TelaNovaRodada key={recomecos} recomecada={recomecos > 0} aoRecomecar={() => setRecomecos((n) => n + 1)} />
      {/* Sempre no DOM (muda só o texto); a chave troca o nó, pra anunciar de novo a cada recomeço. */}
      <p className="sr-only" role="status">
        {recomecos > 0 ? <span key={recomecos}>{AVISO_RECOMECADA}</span> : null}
      </p>
    </>
  );
}

interface PropsTela {
  /** A tela nasceu de um "Recomeçar rodada" (não da visita à aba): o foco vai pro título. */
  recomecada: boolean;
  /** "Recomeçar" confirmado, com o que rodava parado e o rascunho limpo: a tela nova, no passo 1. */
  aoRecomecar: () => void;
}

function TelaNovaRodada({ recomecada, aoRecomecar }: PropsTela) {
  const plataforma = usePlataforma();
  const irPara = useIrPara();
  const idCenario = useId();
  const { rodadas, exemplo } = useRodadasDaTela();
  // As salvas (não as de exemplo): a procura não volta a oferecer os arquivos da última rodada salva.
  const { salvarRodada, rodadas: rodadasSalvas, setVerExemplo } = useDados();
  // v0.12.1: true depois do "Recomeçar rodada" (ou do salvar): esta tela não grava mais no rascunho.
  const descartado = useRef(false);
  const [cenarioExemplo, setCenario] = useRascunho<Cenario>(descartado, 'nova.cenario', 'seguinte');
  const [passo, setPasso] = useRascunho<Passo>(descartado, 'nova.passo', 1);
  const [conferidos, setConferidos] = useRascunho<Record<string, boolean>>(descartado, 'nova.conferidos', {});
  const [estados, setEstados] = useRascunho<Record<IdBateria, EstadoItem>>(descartado, 'nova.estados', estadosIniciais);
  const [versoes, setVersoes] = useRascunho<Partial<Record<IdBench, string>>>(descartado, 'nova.versoes', {});
  const [nome, setNome] = useRascunho(descartado, 'nova.nome', '');
  const [estadosJogos, setEstadosJogos] = useRascunho<Record<string, EstadoJogo>>(descartado, 'nova.jogos', {});
  // Os arquivos soltos ficam em memória (por chave: id do bench ou jogo:<id>) até salvar a rodada. O
  // Cyberpunk 2077 pode ter dois (summary.json e frames.csv).
  const [arquivos, setArquivos] = useRascunho<Record<string, File[]>>(descartado, 'nova.arquivos', {});
  // Começo do rascunho (o FurMark 2 avisa quando o teste do arquivo é de antes da rodada). Guardado na
  // primeira visita: a tela remonta a cada visita, e o início não pode virar a hora da última.
  const inicioRascunho = useValorGuardado<string>('nova.inicio', () => new Date().toISOString());
  // Chave do arquivo sendo lido agora (id do bench ou jogo:<id>).
  const [lendo, setLendo] = useState<string | null>(null);
  // Condições desta rodada: null = ainda não mexeu (vale o pré-preenchido da rodada anterior).
  const [condEditadas, setCondEditadas] = useRascunho<CondicoesRascunho | null>(descartado, 'nova.condicoes', null);
  // v0.8.0 (Parte 3): "O que você mudou desde a última rodada?" (obrigatório, menos na primeira).
  const [mudancas, setMudancas] = useRascunho<MudancasRascunho>(descartado, 'nova.mudancas', rascunhoInicial);
  // Clicou num botão travado: o bloco leva o foco ao campo que falta (no próximo render do passo 1).
  const [focarMudancas, setFocarMudancas] = useState(false);
  const [windows, setWindows] = useState<string | null>(null);
  // v0.9.1: plano de energia e driver da GPU lidos do Windows (só no desktop) e os campos que a pessoa
  // digitou nesta rodada (o lido não passa por cima deles).
  const [lidas, setLidas] = useState<CondicoesDoPc | null>(null);
  // Lendo desde a abertura (a leitura começa sozinha), só onde dá pra ler.
  const [lendoCondicoes, setLendoCondicoes] = useState(() => plataforma.lerCondicoesDoPc !== undefined);
  const [camposDigitados, setCamposDigitados] = useRascunho<CamposDigitados>(descartado, 'nova.condDigitadas', {});
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState('');
  const { perfil } = usePerfil();
  const jogos = perfil.jogos;
  const arquivoDeExemplo = plataforma.tipo === 'navegador';
  // v0.12.0: a bateria escolhida no perfil (aba Configurações). A Nova rodada só lembra a escolha.
  const bateria = bateriaDe(perfil);
  const itensDaTela = ITENS_DA_BATERIA[bateria];
  const deArquivo = itensDeArquivo(bateria);
  // O item Blender: rodado pelo app (desktop) ou digitado (navegador e dados de exemplo).
  const [estadoBlender, setEstadoBlender] = useRascunho<EstadoBlender>(descartado, 'nova.blender', {
    estado: 'pendente',
  });
  const [mensagensBlender, setMensagensBlender] = useRascunho<string[]>(descartado, 'nova.blenderMensagens', []);
  const { blenderStatus, blenderBaixar, blenderDispositivos, blenderRodar, blenderCancelar } = plataforma;
  const modoBlender =
    plataforma.tipo === 'desktop' &&
    !exemplo &&
    Boolean(blenderStatus && blenderBaixar && blenderDispositivos && blenderRodar && blenderCancelar)
      ? 'rodar'
      : 'digitar';
  const processador = useMemo(() => processadorDoPerfil(perfil.specs), [perfil.specs]);
  // v0.8.0 (Parte 2): marcas da bateria, a procura dos arquivos de hoje (C) e a conferência dos trechos.
  const [marcas, setMarcas] = useRascunho<MarcasRodada>(descartado, 'nova.marcas', {});
  // v0.12.0: a bateria que terminou (na tela cheia) vira o item Blender uma vez só. O fim fica na tarefa
  // até esta tela aplicar (mesmo se ela estava fora quando terminou) e sai de lá logo depois. v0.12.1:
  // a tarefa em andamento entra no "Recomeçar rodada" (o botão aparece e o recomeço cancela ela).
  const { fimRodada, tarefa: tarefaBlender } = useTarefaBlender();
  const [fimAplicado, setFimAplicado] = useState<number | null>(null);
  if (fimRodada && fimRodada.id !== fimAplicado) {
    setFimAplicado(fimRodada.id);
    const r = estadoDoFim(fimRodada.fim, processador.threads === undefined ? {} : { threadsWindows: processador.threads });
    if (r.estado) {
      const novas = marcasDoBlender(r.estado.execucoes);
      setEstadoBlender(r.estado);
      setMarcas((m) => ({ ...m, ...novas }));
      setMensagensBlender(r.mensagens);
    } else {
      // Nada valeu (cancelado, ou nenhuma cena): o item fica como estava, e os avisos dele também.
      setMensagensBlender((antes) => [...new Set([...r.mensagens, ...antes])]);
    }
  }
  useEffect(() => {
    if (fimRodada) esquecerFimRodada(fimRodada.id);
  }, [fimRodada]);
  // Os arquivos já mostrados no cartão (usados ou deixados de lado): não voltam na próxima procura.
  const [vistos, setVistos] = useRascunho<string[]>(descartado, 'nova.achadosVistos', []);
  // A pessoa já respondeu ao cartão ("Usar" ou "Escolher à mão"): o "Como pegar" do Cyberpunk 2077
  // pendente abre sozinho.
  const [respondeuProcura, setRespondeuProcura] = useRascunho(descartado, 'nova.respondeuProcura', false);
  // Cada abertura do passo 2 (e o "Procurar de novo") é uma procura nova.
  const [aberturaBateria, setAberturaBateria] = useState(0);
  const [procura, setProcura] = useState<{ abertura: number; achados: AchadoPronto[] } | null>(null);
  const [usandoAchados, setUsandoAchados] = useState(false);
  // O que o cartão deu ("Usar" ou "Escolher à mão"), pra região viva do passo 2; some na procura nova.
  const [usoAchados, setUsoAchados] = useState<ResultadoUso | null>(null);
  // Fechou o cartão: o foco vai pro teste da vez (não cai no <body>).
  const [focarItens, setFocarItens] = useState(0);
  // Um item da bateria ficou feito (arquivo lido ou números salvos): a área de soltar ou o formulário
  // some e, se o foco estava lá, ele vai pro teste da vez.
  const [conferirFoco, setConferirFoco] = useState(0);
  const listaBateria = useRef<HTMLUListElement>(null);
  const [lendoTrechos, setLendoTrechos] = useState(false);
  const [erroTrechos, setErroTrechos] = useState('');
  // v0.12.1: o FurMark rodando pelo app (o RodarFurmark avisa): entra no "Recomeçar rodada".
  const [furmarkRodando, setFurmarkRodando] = useState(false);
  // v0.12.1: a confirmação do recomeço aberta segura o botão (o download do Blender pode acabar no meio
  // dela e deixar o rascunho sem nada).
  const [confirmandoRecomeco, setConfirmandoRecomeco] = useState(false);
  // v0.12.1: a tela remontou por um "Recomeçar rodada": o foco vai pro título (o botão saiu junto com a
  // tela antiga) e a janela volta pro topo, no passo 1. A região viva, lá fora, anuncia o recomeço.
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!recomecada) return;
    titulo.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [recomecada]);
  const pastaLog = perfil.preparacao?.pastaLogHwinfo;
  const procurar = plataforma.procurarArquivos;
  const lerAchado = plataforma.lerArquivoAchado;
  const versaoCpuzAnterior = ultimaVersaoPrograma(rodadas, 'cpuz');

  // O "O que você mudou?" decide num lugar só a primeira rodada (com dados reais, nenhuma salva; com o
  // exemplo, o seletor), o bloco, a trava dos dois botões e o que é salvo.
  const tela = mudancasDaTela({ salvas: rodadas.length, exemplo, cenarioExemplo, rascunho: mudancas });
  const cenario: Cenario = tela.primeira ? 'primeira' : 'seguinte';
  const dicaTrava = tela.trava.pode ? null : tela.trava.dica;
  const idDicaPasso1 = `${idCenario}-dica-passo1`;
  const idDicaSalvar = `${idCenario}-dica-salvar`;
  // v0.13.0: com os dados de exemplo, o passo 4 diz que a rodada não é salva e como salvar a sua.
  const idDicaExemplo = `${idCenario}-dica-exemplo`;
  // v0.13.0: o "Rodada N" do nome vazio não repete um nome salvo (depois de excluir uma rodada).
  const nomeVazio = nomePadraoRodada(rodadas.length, rodadas.map((r) => r.nome));
  const salvarRef = useRef<HTMLButtonElement>(null);
  // O "Desligar os dados de exemplo" some com o clique: o foco vai pro "Salvar rodada" que aparece.
  const focarSalvar = useRef(false);
  useEffect(() => {
    if (exemplo || !focarSalvar.current) return;
    focarSalvar.current = false;
    salvarRef.current?.focus();
  }, [exemplo]);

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

  // v0.9.1: o plano de energia e o driver da GPU, lidos uma vez ao abrir (só no desktop). Com os dados
  // de exemplo, não (o lido seria descartado: as condições nem aparecem).
  const lerCondicoes = plataforma.lerCondicoesDoPc;
  useEffect(() => {
    if (!lerCondicoes || exemplo) return;
    let vivo = true;
    void lerCondicoes()
      .then((lido) => {
        if (vivo) setLidas(lido);
      })
      .finally(() => {
        if (vivo) setLendoCondicoes(false);
      });
    return () => {
      vivo = false;
    };
  }, [plataforma, lerCondicoes, exemplo]);

  // C · "O app procura sozinho" (só no desktop): ao abrir o passo 2, os arquivos de hoje nos lugares
  // fixos e na pasta do log. O FurMark 2 já é lido aqui: só entra se a última linha é de hoje.
  const passoDaBateria = passo === 2;
  const inicioMarcado = marcas.inicio;
  useEffect(() => {
    if (!passoDaBateria || !procurar) return;
    let vivo = true;
    const desde = desdeDaProcura(
      inicioMarcado,
      rodadasSalvas.map((r) => r.data),
      Date.now(),
    );
    const desdeMs = new Date(desde).getTime();
    void (async () => {
      const grupos: GrupoAchado[] = await procurar({ desde, ...(pastaLog ? { pastaLog } : {}) }).catch(() => []);
      const prontos: AchadoPronto[] = [];
      for (const g of grupos) {
        // v0.12.0: na bateria Blender não tem FurMark 2 (nem lê o arquivo dele).
        if (g.teste === 'furmark2' && bateria === 'blender') continue;
        if (g.teste !== 'furmark2') {
          prontos.push({ item: itemDoAchado(g), grupo: g });
          continue;
        }
        const achado = g.arquivos[0];
        if (!achado || !lerAchado) continue;
        try {
          const arquivo = await lerAchado(achado);
          const lido = await plataforma.lerArquivo(arquivo);
          const { importarTeste } = await import('./importar');
          const r = importarTeste('furmark2', lido.bytes, lido.nome);
          const quando = r.ok && r.dataTeste ? dataLocal(r.dataTeste) : null;
          // A última linha é de antes da rodada (ou nem dá pra ler): o arquivo não entra no cartão.
          if (!quando || quando.getTime() < desdeMs) continue;
          const ultimaLinha = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          prontos.push({ item: itemDoAchado(g, ultimaLinha), grupo: g, arquivos: [arquivo] });
        } catch {
          // Não deu pra ler: fica de fora (soltar o arquivo à mão continua valendo).
        }
      }
      if (vivo) setProcura({ abertura: aberturaBateria, achados: prontos });
    })();
    return () => {
      vivo = false;
    };
  }, [passoDaBateria, procurar, lerAchado, plataforma, pastaLog, inicioMarcado, aberturaBateria, rodadasSalvas, bateria]);

  // O cartão fechou ("Usar" ou "Escolher à mão"): o foco vai pro teste da vez (senão, pro primeiro
  // item), em vez de cair no <body> com o cartão desmontado.
  useEffect(() => {
    if (focarItens === 0) return;
    focarTesteDaVez(listaBateria.current);
  }, [focarItens]);

  // Depois do commit em que o item ficou feito: só move o foco se ele caiu no <body>.
  useEffect(() => {
    if (conferirFoco === 0) return;
    const ativo = document.activeElement;
    if (ativo && ativo !== document.body) return;
    focarTesteDaVez(listaBateria.current);
  }, [conferirFoco]);

  /** Uma procura nova (abrir o passo 2 ou "Procurar de novo"). */
  function procurarDeNovo() {
    setAberturaBateria((n) => n + 1);
    setUsoAchados(null);
  }

  /** Troca de passo; abrir o passo 2 faz uma procura nova. */
  function irParaPasso(p: Passo) {
    if (p === 2 && passo !== 2) procurarDeNovo();
    setPasso(p);
  }

  /** Falta o "O que você mudou?": abre o passo 1 e leva o foco ao campo que falta. */
  function responderMudancas() {
    setPasso(1);
    setFocarMudancas(true);
  }

  // A base da comparação: a rodada completa mais recente (a bateria; cada jogo compara com a medição
  // mais recente dele, que pode ser de outra rodada).
  const base = rodadaBase(rodadas);
  const anterior = base ?? rodadas[rodadas.length - 1];
  const rascunhoCond = condEditadas ?? condicoesDe(anterior);
  // Com os dados de exemplo, nada do Windows (as condições nem aparecem).
  const lidasDaTela = exemplo ? null : lidas;
  const { condicoes, doWindows } = condicoesComLidas(rascunhoCond, lidasDaTela, camposDigitados);
  const cond = base?.condicoes;
  // v0.9.1: o plano e o driver de hoje contra os da base: igual marca sozinho; mudou mostra o de hoje.
  const comparacao = comparacaoComLidas(cond, lidasDaTela);
  const nomeBase = base ? nomeCurto(base).toLowerCase() : 'rodada anterior';
  const checklist = cond
    ? [
        {
          id: 'gabinete',
          texto: `${cond.gabineteFechado ? 'Gabinete fechado' : 'Gabinete aberto'} (como na ${nomeBase})`,
        },
        {
          id: 'energia',
          texto: `Mesmo plano de energia${cond.planoEnergia ? ` (${cond.planoEnergia})` : ''}`,
          lido: comparacao.energia,
        },
        {
          id: 'driver',
          texto: `Mesma versão do driver da GPU${cond.versaoDriverGpu ? ` (${cond.versaoDriverGpu})` : ''}`,
          lido: comparacao.driver,
        },
        { id: 'bios', texto: `Mesmo perfil da BIOS${cond.perfilBios ? ` (${cond.perfilBios})` : ''}` },
        {
          id: 'ambiente',
          texto: `Temperatura ambiente parecida${cond.ambienteC !== undefined ? ` (${cond.ambienteC} °C na ${nomeBase})` : ''}`,
        },
        { id: 'programas', texto: 'Programas em segundo plano fechados' },
      ]
    : [];
  /** O que o checklist marca sozinho: o plano e o driver iguais aos da base. */
  function conferidoPadrao(c: (typeof checklist)[number]): boolean {
    return 'lido' in c && c.lido?.igual === true;
  }
  /** Marcado: o que a pessoa marcou ou desmarcou; sem isso, o que o checklist marca sozinho. */
  function conferido(c: (typeof checklist)[number]): boolean {
    return conferidos[c.id] ?? conferidoPadrao(c);
  }
  const totalConferidos = checklist.filter(conferido).length;

  // A bateria inteira conta para a nota (os jogos ficam fora, no passo 3). v0.12.0: os itens da bateria
  // do perfil (na Blender, o item Blender conta pelo estado dele).
  const estadosDaVez = { ...estados, blender: estadoBlender };
  const pendenteNaTela = (id: (typeof itensDaTela)[number]) =>
    id === 'blender' ? estadoBlender.estado === 'pendente' : estados[id].estado === 'pendente';
  const feitosDaNota = itensDaTela.filter((id) => !pendenteNaTela(id));
  // O que falta pra nota, pelo nome (o Blender feito só com o processador ainda falta na placa de vídeo).
  const faltandoDaNota = itensDaTela.flatMap((id) => {
    if (id === 'blender') return faltasDoBlender(estadoBlender);
    return pendenteNaTela(id) ? [nomeDoItem(id)] : [];
  });
  // Medido = com as 4 métricas (o mesmo critério do montarRodada): só o summary.json não entra.
  const jogosMedidos = jogos.filter((j) => medicaoCompleta(estadoDoJogo(j, estadosJogos)));
  // O início da rodada pro aviso do FurMark 2: recalculado quando o log do HWiNFO chega depois.
  const inicioRodada = inicioDaRodada(inicioRascunho, estados.hwinfo.inicioLog);

  /** O item como aparece: no FurMark 2, com o aviso de teste de antes do início da rodada. */
  function estadoParaMostrar(id: IdBateria, e: EstadoItem): EstadoItem {
    if (id !== 'furmark2' || e.estado !== 'importado') return e;
    const antigo = avisoTesteAntigo(e.dataTeste ?? null, inicioRodada);
    return antigo ? { ...e, avisos: [...(e.avisos ?? []), antigo] } : e;
  }

  /** As marcas dos testes como datas (pro leitor do HWiNFO desempatar os trechos). */
  function marcasDosTestes(): Partial<Record<TesteComMarca, Date>> {
    const saida: Partial<Record<TesteComMarca, Date>> = {};
    for (const teste of ['cpuz', 'furmark', 'crystaldiskmark', 'blender-cpu', 'blender-gpu'] as const) {
      const iso = marcas[teste];
      const d = iso ? new Date(iso) : null;
      if (d && !Number.isNaN(d.getTime())) saida[teste] = d;
    }
    return saida;
  }

  /** O teste foi marcado como feito agora (digitado ou com arquivo solto): grava a hora, uma vez. */
  function marcarFeito(id: IdBateria) {
    const chave = MARCA_DO_TESTE[id];
    if (!chave) return;
    setMarcas((m) => (m[chave] ? m : { ...m, [chave]: new Date().toISOString() }));
  }

  // O cartão do C: o que a procura achou pra itens ainda pendentes e que ainda não foi mostrado.
  const procurando = passoDaBateria && Boolean(procurar) && procura?.abertura !== aberturaBateria;
  const achadosVisiveis = (procura?.achados ?? []).filter((a) => {
    if (vistos.includes(a.item.chave)) return false;
    if (a.grupo.teste === 'cyberpunk') {
      const jogo = jogos.find((j) => j.id === ID_CYBERPUNK);
      return jogo !== undefined && estadoDoJogo(jogo, estadosJogos).estado === 'pendente';
    }
    // v0.12.0: só os testes da bateria do perfil (na Blender, o FurMark 2 achado fica de fora).
    if (!itensDaTela.includes(a.grupo.teste)) return false;
    return estados[a.grupo.teste].estado === 'pendente';
  });
  const procuraFeita = Boolean(procurar) && procura !== null;
  // Depois da procura (cartão respondido, ou nada achado), o "Como pegar o arquivo" do Cyberpunk 2077
  // pendente abre sozinho (passo 3). Na bateria, v0.9.1: abre só o do teste da vez.
  const depoisDaProcura = comoPegarAbreSozinho({
    procuraFeita,
    usando: usandoAchados,
    respondeu: respondeuProcura,
    visiveis: achadosVisiveis.length,
  });
  const cdmAchado = achadosVisiveis.some((a) => a.grupo.teste === 'crystaldiskmark');
  const notaAchados =
    !cdmAchado && estados.crystaldiskmark.estado === 'pendente'
      ? 'Não achei o texto do CrystalDiskMark de hoje na pasta do log: salve o texto dele (veja "Como pegar o arquivo" no item) e solte no item.'
      : undefined;

  /** "Usar os N": lê cada arquivo marcado como se tivesse sido solto no item dele. */
  async function usarAchados(chaves: string[]) {
    setUsandoAchados(true);
    const escolhidos = achadosVisiveis.filter((a) => chaves.includes(a.item.chave));
    const uso: ResultadoUso = { lidos: [], falhas: [] };
    try {
      for (const a of escolhidos) {
        const nome = NOME_ACHADO[a.grupo.teste];
        let soltos: File[];
        // O `arquivos:ler` recusa acima de 100 MB: avisa o tamanho (solto à mão vai até 200 MB).
        const grande = !a.arquivos && achadoGrandeDemais(a.grupo.arquivos);
        try {
          if (grande) throw new Error('grande demais');
          soltos =
            a.arquivos ??
            (await Promise.all(
              a.grupo.arquivos.map((arq) => {
                if (!lerAchado) throw new Error('sem leitura');
                return lerAchado(arq);
              }),
            ));
        } catch {
          uso.falhas.push(nome);
          const erro = grande ? ERRO_ACHADO_GRANDE : ERRO_ACHADO_SUMIU;
          if (a.grupo.teste === 'cyberpunk') {
            const jogo = jogos.find((j) => j.id === ID_CYBERPUNK);
            if (jogo) setEstadosJogos((v) => ({ ...v, [jogo.id]: { ...estadoDoJogo(jogo, v), erro } }));
          } else {
            const teste = a.grupo.teste;
            setEstados((e) => ({ ...e, [teste]: { ...e[teste], erro } }));
          }
          continue;
        }
        uso.lidos.push(nome);
        if (a.grupo.teste === 'cyberpunk') {
          const jogo = jogos.find((j) => j.id === ID_CYBERPUNK);
          if (jogo) await importarArquivosDoJogo(jogo, soltos);
        } else {
          const [arquivo] = soltos;
          if (arquivo) await importarArquivoDoTeste(a.grupo.teste, arquivo);
        }
      }
    } finally {
      setVistos((v) => [...v, ...achadosVisiveis.map((a) => a.item.chave)]);
      setRespondeuProcura(true);
      setUsandoAchados(false);
      setUsoAchados(uso);
      setFocarItens((n) => n + 1);
    }
  }

  function escolherAMao() {
    setVistos((v) => [...v, ...achadosVisiveis.map((a) => a.item.chave)]);
    setRespondeuProcura(true);
    setUsoAchados({ lidos: [], falhas: [] });
    setFocarItens((n) => n + 1);
  }

  /** "Confirmar trechos": lê o log de novo com os trechos ajustados (os números saem deles). */
  async function confirmarTrechos(trechos: TrechoBateria[]) {
    const arquivo = arquivos.hwinfo?.[0];
    if (!arquivo) {
      setErroTrechos('O log não está mais aberto no app: solte o CSV do HWiNFO de novo.');
      return;
    }
    setErroTrechos('');
    setLendoTrechos(true);
    try {
      const lido = await plataforma.lerArquivo(arquivo);
      const { importarTeste } = await import('./importar');
      const r = importarTeste('hwinfo', lido.bytes, lido.nome, { marcas: marcasDosTestes(), trechos, bateria });
      if (!r.ok) {
        setErroTrechos(r.erro);
        return;
      }
      setEstados((e) => ({
        ...e,
        hwinfo: {
          ...e.hwinfo,
          importados: r.importados,
          avisos: r.avisos,
          ...(r.serie ? { serie: r.serie } : {}),
          ...(r.trechos ? { trechos: r.trechos } : {}),
          trechosConfirmados: true,
        },
      }));
    } catch {
      setErroTrechos(ERRO_LER);
    } finally {
      setLendoTrechos(false);
    }
  }

  /**
   * Arquivo solto num teste da bateria: lê com o leitor do item, preenche os números e marca
   * "importado". Arquivo que não dá pra ler vira mensagem no item, sem travar.
   */
  async function importarArquivoDoTeste(id: IdBateria, arquivo: File) {
    // Grande demais: nem lê pra memória (o tamanho vem do arquivo); acima do teto da cópia, nem vai
    // pra pasta da rodada (o processo principal recusaria a lista inteira no salvar).
    if (arquivo.size > MAX_BYTES_LEITURA) {
      setArquivos((a) => (cabeNaPasta(arquivo) ? { ...a, [id]: [arquivo] } : semChave(a, id)));
      setEstados((e) => ({ ...e, [id]: testeComErro(e[id], arquivo.name, erroGrandeDemais(arquivo.size)) }));
      return;
    }
    setLendo(id);
    setArquivos((a) => ({ ...a, [id]: [arquivo] }));
    let lido: ArquivoLido;
    try {
      lido = await plataforma.lerArquivo(arquivo);
    } catch {
      setEstados((e) => ({ ...e, [id]: testeComErro(e[id], arquivo.name, ERRO_ABRIR) }));
      setLendo(null);
      return;
    }
    try {
      // Os leitores carregam só quando a pessoa solta o primeiro arquivo (fora do pacote principal).
      // v0.12.0: o HWiNFO lê os trechos da bateria do perfil; na Blender, o render rodado pelo app sai
      // das horas de cada alvo.
      const { importarTeste } = await import('./importar');
      const contexto =
        id === 'hwinfo'
          ? {
              marcas: marcasDosTestes(),
              bateria,
              ...(bateria === 'blender' ? { execucoesBlender: execucoesDoBlender(estadoBlender) } : {}),
            }
          : {};
      const r = importarTeste(id, lido.bytes, lido.nome, contexto);
      setEstados((e) => ({
        ...e,
        [id]: r.ok
          ? {
              estado: 'importado',
              arquivo: lido.nome,
              importados: r.importados,
              avisos: r.avisos,
              ...(r.serie ? { serie: r.serie } : {}),
              ...(r.trechos ? { trechos: r.trechos } : {}),
              ...(r.inicioLog ? { inicioLog: r.inicioLog } : {}),
              ...(r.dataTeste ? { dataTeste: r.dataTeste } : {}),
            }
          : testeComErro(e[id], lido.nome, r.erro),
      }));
    } catch {
      setEstados((e) => ({ ...e, [id]: testeComErro(e[id], lido.nome, ERRO_LER) }));
    } finally {
      setLendo(null);
    }
  }

  /**
   * Arquivo(s) solto(s) num jogo. Cyberpunk 2077: lê o summary.json e o frames.csv (soltos juntos ou
   * um de cada vez: o novo troca só o do mesmo tipo; arquivo que não é do benchmark não desfaz o par
   * já lido). Outros jogos: o arquivo só fica guardado com a rodada (CapFrameX e PresentMon ficam pra
   * depois) e os números seguem digitados.
   */
  async function importarArquivosDoJogo(jogo: JogoAcompanhado, novos: File[]) {
    const chave = `jogo:${jogo.id}`;
    const soErro = (erro: string) =>
      setEstadosJogos((v) => ({ ...v, [jogo.id]: { ...estadoDoJogo(jogo, v), erro } }));
    if (jogo.id !== ID_CYBERPUNK) {
      const arquivo = novos[0];
      if (!arquivo) return;
      if (!cabeNaPasta(arquivo)) {
        soErro(ERRO_GRANDE_PRA_PASTA);
        return;
      }
      setArquivos((a) => ({ ...a, [chave]: [arquivo] }));
      setEstadosJogos((v) => ({ ...v, [jogo.id]: { ...estadoDoJogo(jogo, v), arquivo: arquivo.name, erro: undefined } }));
      return;
    }
    const grande = novos.find((f) => f.size > MAX_BYTES_LEITURA);
    if (grande) {
      soErro(erroGrandeDemais(grande.size));
      return;
    }
    setLendo(chave);
    try {
      let lidosNovos: ArquivoLido[];
      try {
        lidosNovos = await Promise.all(novos.map((f) => plataforma.lerArquivo(f)));
      } catch {
        // O par já lido (e os arquivos dele) continua como estava: o nome mostrado bate com os guardados.
        soErro(ERRO_ABRIR);
        return;
      }
      const anteriores = arquivos[chave] ?? [];
      const lidosAnteriores = await Promise.all(anteriores.map((f) => plataforma.lerArquivo(f).catch(() => null)));
      const { avisoArquivoDeFora, importarCyberpunk, tipoArquivoCyberpunk } = await import('./importar');
      // Um de cada tipo: o novo vence o anterior do mesmo tipo (e, entre os novos, o último).
      const porTipo = new Map<'frames' | 'summary', { arquivo: File; lido: ArquivoLido }>();
      anteriores.forEach((arquivo, i) => {
        const lido = lidosAnteriores[i];
        const tipo = lido ? tipoArquivoCyberpunk(lido.bytes) : null;
        if (lido && tipo) porTipo.set(tipo, { arquivo, lido });
      });
      const deFora: string[] = [];
      let reconhecidos = 0;
      novos.forEach((arquivo, i) => {
        const lido = lidosNovos[i] as ArquivoLido;
        const tipo = tipoArquivoCyberpunk(lido.bytes);
        if (tipo) {
          porTipo.set(tipo, { arquivo, lido });
          reconhecidos++;
        } else {
          deFora.push(avisoArquivoDeFora(lido.bytes, lido.nome));
        }
      });
      if (reconhecidos === 0 && porTipo.size > 0) {
        // Nenhum arquivo novo é do benchmark: o par já lido fica; só a mensagem (com o item certo).
        soErro(deFora.join(' '));
        return;
      }
      // Sem nada do benchmark nem antes: o leitor dá o erro (com o item certo), e o arquivo ainda vai
      // pra pasta da rodada.
      const juntos =
        reconhecidos === 0
          ? novos.map((arquivo, i) => ({ arquivo, lido: lidosNovos[i] as ArquivoLido }))
          : [...porTipo.values()];
      setArquivos((a) => ({ ...a, [chave]: juntos.map((j) => j.arquivo) }));
      const nomes = juntos.map((j) => j.lido.nome).join(' + ');
      const r = importarCyberpunk(
        juntos.map((j) => ({ bytes: j.lido.bytes, nome: j.lido.nome })),
        { cpu: perfil.specs.cpu.nome, gpu: perfil.specs.gpu.nome },
      );
      setEstadosJogos((v) => {
        const atual = estadoDoJogo(jogo, v);
        if (!r.ok) {
          // v0.11.0: o preset e o ray tracing do arquivo anterior saem junto com os números dele.
          const semAnterior = { ...semLeitura(atual, nomes, r.erro), presetDoArquivo: undefined, rayTracing: undefined };
          return { ...v, [jogo.id]: semAnterior };
        }
        // O que o arquivo não trouxe (só o summary.json: sem os lows e o mínimo) continua com o que já
        // estava digitado, agora como correção do importado.
        const digitados = Object.fromEntries(
          Object.entries(atual.estado === 'pendente' ? {} : (atual.valores ?? {})).filter(
            ([k]) => r.importados[k] === undefined,
          ),
        );
        return {
          ...v,
          [jogo.id]: {
            estado: 'importado',
            resolucao: atual.resolucao,
            preset: atual.preset,
            arquivo: nomes,
            importados: r.importados,
            avisos: [...r.avisos, ...deFora],
            ...(Object.keys(digitados).length > 0 ? { valores: digitados } : {}),
            // v0.11.0: o preset e o ray tracing do summary.json vão pra medição salva.
            ...(r.presetDoArquivo === undefined ? {} : { presetDoArquivo: r.presetDoArquivo }),
            ...(r.rayTracing === undefined ? {} : { rayTracing: r.rayTracing }),
          },
        };
      });
    } catch {
      soErro(ERRO_LER);
    } finally {
      setLendo(null);
    }
  }

  function mudarCondicoes(mudar: Partial<CondicoesRascunho>) {
    setCondEditadas({ ...rascunhoCond, ...mudar });
  }

  /** O plano ou o driver digitado: daqui em diante, nesta rodada, vale o da pessoa. */
  function digitar(campo: CampoLido, valor: string) {
    setCamposDigitados((d) => ({ ...d, [campo]: true }));
    mudarCondicoes({ [campo]: valor });
  }

  /** "Ler de novo": lê o Windows outra vez e o driver lido volta a valer (o plano digitado fica). */
  function lerCondicoesDeNovo() {
    if (!lerCondicoes || lendoCondicoes) return;
    setLendoCondicoes(true);
    // Já no clique: o que a pessoa digitar no driver durante a leitura vale (o lido não passa por cima).
    setCamposDigitados((d) => {
      const resto = { ...d };
      delete resto.versaoDriverGpu;
      return resto;
    });
    void lerCondicoes()
      .then((lido) => setLidas(lido))
      .finally(() => setLendoCondicoes(false));
  }

  function resumo(p: Passo): string {
    if (p === 1) {
      if (cenario === 'primeira') return 'Primeira rodada: comece com as configurações de fábrica.';
      const conferidosTexto = `${totalConferidos} de ${checklist.length} itens conferidos.`;
      return dicaTrava ? `${conferidosTexto} Falta dizer o que mudou.` : conferidosTexto;
    }
    if (p === 2) {
      return `${feitosDaNota.length} de ${itensDaTela.length} testes da nota feitos.`;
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
    // O "O que você mudou?" é obrigatório (menos na primeira rodada, que é a linha de base).
    const mudancasDaRodada = tela.paraSalvar;
    if (!mudancasDaRodada) {
      responderMudancas();
      return;
    }
    setSalvando(true);
    setErroSalvar('');
    // Clicou antes de a leitura do Windows voltar: espera ela (a versão entra nas condições).
    const versaoWindows = windows ?? (await plataforma.versaoDoWindows().catch(() => null));
    const rodada = montarRodada({
      id: crypto.randomUUID(),
      agora: new Date(),
      nome,
      quantasSalvas: rodadas.length,
      nomesSalvos: rodadas.map((r) => r.nome),
      bateria: estados,
      versoes,
      jogos: jogos.map((jogo) => ({ jogo, estado: estadoDoJogo(jogo, estadosJogos) })),
      condicoes: condicoesFinais(condicoes, versaoWindows),
      mudancas: mudancasDaRodada,
      // v0.9.0: a rodada guarda as peças do perfil (a nota é recalculada com elas).
      pecas: perfil.specs,
      // v0.12.0: a bateria do perfil e, na Blender, o item Blender (rodado pelo app ou digitado).
      tipoBateria: bateria,
      ...(bateria === 'blender' ? { blender: estadoBlender } : {}),
    });
    // Todo arquivo solto vai pra pasta da rodada, até o que não deu pra ler (o item ficou pendente),
    // menos o que passa do teto da cópia (o item já avisou). v0.12.0: só os testes da bateria do perfil.
    const soltos: ArquivoDaRodada[] = [];
    for (const b of deArquivo) {
      if (!estados[b.id].arquivo) continue;
      for (const arquivo of arquivos[b.id] ?? []) if (cabeNaPasta(arquivo)) soltos.push({ chave: b.id, arquivo });
    }
    for (const j of jogos) {
      const e = estadoDoJogo(j, estadosJogos);
      if (!e.arquivo || !ID_JOGO_ARQUIVO.test(j.id)) continue;
      for (const arquivo of arquivos[`jogo:${j.id}`] ?? []) {
        if (cabeNaPasta(arquivo)) soltos.push({ chave: `jogo:${j.id}`, arquivo });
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
    // Rascunho limpo: a próxima Nova rodada começa do zero (e um fim do Blender que sobrou não volta).
    // v0.12.1: e esta tela, que sai, não grava mais nele.
    descartado.current = true;
    limparGuardados('nova.');
    esquecerFimRodada();
    irPara('rodadas', { rodadaId: rodada.id });
  }

  /**
   * v0.12.1 (item 7): "Recomeçar" confirmado. Para o que roda pelo app (o download ou a bateria do
   * Blender, e o FurMark), limpa o rascunho como o salvar faz e pede a tela nova, no passo 1.
   */
  function recomecar() {
    // Daqui em diante esta tela (a que sai) não grava mais no rascunho.
    descartado.current = true;
    // O download ou a bateria do Blender para; o fim dela, quando vier, não volta (nem os que sobraram).
    descartarTarefaBlender(blenderCancelar);
    // O FurMark fecha já no clique (o RodarFurmark também fecharia ao sair da tela com a antiga).
    if (furmarkRodando) void plataforma.cancelarFurmark?.().catch(() => undefined);
    limparGuardados('nova.');
    aoRecomecar();
  }

  function cabecalho(p: Passo) {
    return (
      <>
        <span className="passo-num">Passo {p} de 4 · </span>
        {p === 2 ? TITULO_DO_PASSO_BATERIA[bateria] : TITULOS[p]}
      </>
    );
  }

  function painelPasso(p: Passo, conteudo: ReactNode, comSelo = false) {
    const atual = passo === p;
    // v0.12.0: no passo 2 aberto, o link pra trocar a bateria (a escolha mora no perfil).
    const acoesAtual =
      p === 2 ? (
        <Button type="button" variant="ghost" size="texto" className="bench-link" onClick={() => irPara('configuracoes')}>
          Trocar em Configurações<span className="sr-only">: a bateria de testes</span>
        </Button>
      ) : null;
    return (
      <Painel
        titulo={cabecalho(p)}
        exemplo={exemplo && comSelo && atual}
        className={atual ? 'passo passo--atual' : 'passo'}
        acoes={
          atual ? (
            acoesAtual
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => irParaPasso(p)}>
              Abrir passo
            </Button>
          )
        }
      >
        {atual ? conteudo : <p className="passo-resumo">{resumo(p)}</p>}
      </Painel>
    );
  }

  // v0.12.0: o item Blender (só na bateria Blender), entre o HWiNFO e o CrystalDiskMark.
  const itemBlender = (
    <ItemBlenderView
      key="blender"
      estado={estadoBlender}
      etiqueta={etiquetaDoItem('blender', estadosDaVez, Boolean(marcas.inicio), bateria)}
      modo={modoBlender}
      notaDigitar={notaDoDigitar({ navegador: arquivoDeExemplo, exemplo })}
      pecas={perfil.specs}
      lembrarHwinfo={!marcas.inicio && estados.hwinfo.estado === 'pendente'}
      mensagens={mensagensBlender}
      aoDigitar={(valores) => {
        const agora = new Date().toISOString();
        setMarcas((m) => ({ ...marcasDoDigitado(valores, agora), ...m }));
        setEstadoBlender({ estado: 'digitado', valores });
        setMensagensBlender([]);
        setConferirFoco((n) => n + 1);
      }}
    />
  );

  // v0.12.1 (item 7): o "Recomeçar rodada" só aparece com algo no rascunho ou um teste rodando pelo app
  // (o download ou a bateria do Blender que já está sendo cancelado não conta: vai parar de qualquer jeito),
  // e fica enquanto a confirmação está aberta.
  const temAlgo = rascunhoTemAlgo({
    passo,
    conferidos,
    conferidosPadrao: Object.fromEntries(checklist.map((c) => [c.id, conferidoPadrao(c)])),
    estados,
    jogos: estadosJogos,
    arquivos,
    versoes,
    condicoes: condEditadas,
    camposDigitados,
    mudancas,
    nome,
    marcas,
    blender: estadoBlender,
    mensagensBlender,
    blenderRodando: blenderEmAndamento(tarefaBlender),
    furmarkRodando,
  });
  const mostrarRecomecar = temAlgo || confirmandoRecomeco;

  return (
    <div className="tela nova-rodada">
      {/* v0.12.0: o Blender rodando, em tela cheia por cima do app (só enquanto a bateria roda). Ao
          fechar, o foco vai pro item Blender (no desenvolvimento, o StrictMode desmonta e remonta a
          tela cheia com a bateria ainda rodando: aí o foco fica nela). */}
      <TelaBlender
        aoFechar={() => {
          if (lerTarefaBlender().tarefa.tipo !== 'rodando') focarItemBlender(listaBateria.current);
        }}
      />
      <div className="tela-cab">
        <div>
          {/* tabIndex -1: recebe o foco depois do "Recomeçar rodada" (e quando o botão sai com o foco nele). */}
          <h1 className="tela-titulo" ref={titulo} tabIndex={-1}>
            Nova rodada
          </h1>
          <p className="tela-sub">Quatro passos: conferir, rodar a bateria, medir os jogos e concluir.</p>
        </div>
        {/* v0.12.1: à direita do título, o "Recomeçar rodada" e, com os dados de exemplo, o seletor. */}
        {mostrarRecomecar || exemplo ? (
          <div className="nova-cab-lado">
            {mostrarRecomecar ? (
              <RecomecarRodada
                desabilitado={salvando}
                aoMudarAberto={setConfirmandoRecomeco}
                focarSemBotao={() => titulo.current?.focus({ preventScroll: true })}
                aoRecomecar={recomecar}
              />
            ) : null}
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
                              checked={conferido(c)}
                              onCheckedChange={(marcado) => setConferidos((v) => ({ ...v, [c.id]: marcado === true }))}
                            />
                            <Label htmlFor={`${idCenario}-${c.id}`} className="checklist-texto">
                              {c.texto}
                              {'lido' in c && c.lido && !c.lido.igual ? (
                                <span className="checklist-hoje"> · hoje: {c.lido.hoje}</span>
                              ) : null}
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
                      aoMudar={(v) => digitar('planoEnergia', v)}
                      maxLength={MAX_TEXTO_CONDICAO}
                      placeholder="Ex.: Alto desempenho"
                      dica={doWindows.planoEnergia ? 'lido do Windows' : undefined}
                    />
                    <div className="condicoes-driver">
                      <CampoTexto
                        rotulo="Versão do driver da GPU"
                        valor={condicoes.versaoDriverGpu}
                        aoMudar={(v) => digitar('versaoDriverGpu', v)}
                        maxLength={MAX_TEXTO_CONDICAO}
                        placeholder="Ex.: Adrenalin 25.11.1"
                        dica={doWindows.versaoDriverGpu ? 'lido do Windows' : undefined}
                      />
                      {lerCondicoes ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="texto"
                          className="bench-link condicoes-reler"
                          disabled={lendoCondicoes}
                          onClick={lerCondicoesDeNovo}
                        >
                          {lendoCondicoes ? 'Lendo…' : 'Ler de novo'}
                          <span className="sr-only"> o plano de energia e o driver do Windows</span>
                        </Button>
                      ) : null}
                    </div>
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
              {tela.mostrarBloco ? (
                <MudancasRodada
                  rascunho={mudancas}
                  aoMudar={setMudancas}
                  exemplo={exemplo}
                  focar={focarMudancas}
                  aoFocado={() => setFocarMudancas(false)}
                />
              ) : null}
              <div className="botoes">
                {/* aria-disabled (não disabled): o botão continua no Tab, o leitor lê a dica e o clique
                    travado leva o foco ao campo que falta. */}
                <Button
                  type="button"
                  onClick={() => (dicaTrava ? setFocarMudancas(true) : irParaPasso(2))}
                  aria-disabled={dicaTrava ? true : undefined}
                  aria-describedby={dicaTrava ? idDicaPasso1 : undefined}
                >
                  Continuar para a bateria
                </Button>
                {/* Região viva sempre no DOM: a dica muda enquanto a pessoa preenche. */}
                <p className={dicaTrava ? 'mudo botoes-dica' : 'sr-only'} id={idDicaPasso1} role="status">
                  {dicaTrava}
                </p>
              </div>
            </div>,
            cenario === 'seguinte',
          )}
        </li>

        <li>
          {painelPasso(
            2,
            <div className="passo-corpo">
              {achadosVisiveis.length > 0 ? (
                <Achados
                  itens={achadosVisiveis.map((a) => a.item)}
                  usando={usandoAchados}
                  nota={notaAchados}
                  aoUsar={(chaves) => void usarAchados(chaves)}
                  aoEscolherAMao={escolherAMao}
                />
              ) : null}
              <div className="bateria-topo">
                <p className="mudo">
                  {bateria === 'blender'
                    ? `Rode na ordem abaixo: ${TESTES_DA_BATERIA.blender}${modoBlender === 'rodar' ? ' O Blender o app roda sozinho.' : ''}`
                    : 'Rode na ordem abaixo. Para cada teste, importe o arquivo ou digite o resultado.'}
                </p>
                {procurar ? (
                  <div className="bateria-procura">
                    <p className="mudo bateria-procura-texto" role="status">
                      {mensagemDaProcura({
                        procurando,
                        procuraFeita,
                        visiveis: achadosVisiveis.length,
                        uso: usoAchados,
                      })}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={procurando || usandoAchados}
                      onClick={procurarDeNovo}
                    >
                      Procurar de novo
                    </Button>
                  </div>
                ) : null}
              </div>
              <ul className="bateria" ref={listaBateria}>
                {itensDaTela.map((id) => {
                  if (id === 'blender') return itemBlender;
                  const item = deArquivo.find((b) => b.id === id);
                  if (!item) return null;
                  const e = estados[item.id];
                  const ehHwinfo = item.id === 'hwinfo';
                  const ehCpuz = item.id === 'cpuz';
                  return (
                    <ItemBateriaView
                      key={item.id}
                      item={item}
                      etiqueta={etiquetaDoItem(item.id, estadosDaVez, Boolean(marcas.inicio), bateria)}
                      estado={estadoParaMostrar(item.id, e)}
                      arquivoDeExemplo={arquivoDeExemplo}
                      lendo={lendo === item.id}
                      versao={versoes[item.id] ?? ''}
                      aoMudarVersao={(v) => setVersoes((atual) => ({ ...atual, [item.id]: v }))}
                      aoArquivo={(arquivo) => {
                        marcarFeito(item.id);
                        void importarArquivoDoTeste(item.id, arquivo).then(() => setConferirFoco((n) => n + 1));
                      }}
                      aoDigitar={(valores) => {
                        marcarFeito(item.id);
                        // CPU-Z: a versão do benchmark da rodada anterior entra sugerida (dá pra mudar).
                        if (ehCpuz && versaoCpuzAnterior && versoes.cpuz === undefined) {
                          setVersoes((atual) => ({ ...atual, cpuz: versaoCpuzAnterior }));
                        }
                        setEstados((todos) => {
                          const atual = todos[item.id];
                          // Importado: "Editar números" guarda só a correção (o resto continua do arquivo).
                          if (atual.estado === 'importado') {
                            return {
                              ...todos,
                              [item.id]: { ...atual, valores: Object.keys(valores).length ? valores : undefined },
                            };
                          }
                          return { ...todos, [item.id]: { ...atual, estado: 'digitado', valores, erro: undefined } };
                        });
                        setConferirFoco((n) => n + 1);
                      }}
                      pastaLog={pastaLog}
                      {...(ehCpuz
                        ? {
                            rotuloVersao: 'Versão do benchmark',
                            placeholderVersao: versaoCpuzAnterior ? `Ex.: ${versaoCpuzAnterior}` : 'Ex.: 17.01.64',
                            dicaVersao: versaoCpuzAnterior
                              ? `A CPUID Benchmark Version (embaixo da aba Bench). Na rodada anterior: ${versaoCpuzAnterior}; use a mesma.`
                              : 'A CPUID Benchmark Version (embaixo da aba Bench). Use a mesma em todas as rodadas.',
                          }
                        : {})}
                      acoesExtras={
                        ehHwinfo ? (
                          <div className="bench-marca">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setMarcas((m) => ({ ...m, inicio: new Date().toISOString() }))}
                            >
                              {marcas.inicio ? 'Marcar o início de novo' : 'Marcar início da bateria'}
                            </Button>
                            <span className="mudo bench-marca-texto" role="status">
                              {marcas.inicio ? `Início marcado às ${horaCurta(marcas.inicio)}.` : ''}
                            </span>
                          </div>
                        ) : item.id === 'furmark2' ? (
                          // v0.9.1: "Rodar pelo app" (só no desktop, com o FurMark 2 achado). O
                          // _scores.csv do fim segue o caminho de um arquivo solto no item.
                          <RodarFurmark
                            aoArquivo={(arquivo) => {
                              marcarFeito('furmark2');
                              void importarArquivoDoTeste('furmark2', arquivo).then(() =>
                                setConferirFoco((n) => n + 1),
                              );
                            }}
                            aoMudarRodando={setFurmarkRodando}
                          />
                        ) : undefined
                      }
                      depoisDosLidos={
                        ehHwinfo && e.estado === 'importado' && e.serie && e.serie.length > 1 && e.trechos ? (
                          <ConferirTrechos
                            bateria={bateria}
                            serie={e.serie}
                            trechos={e.trechos}
                            inicioLog={e.inicioLog}
                            importados={e.importados}
                            confirmados={Boolean(e.trechosConfirmados)}
                            lendo={lendoTrechos}
                            erro={erroTrechos || undefined}
                            aoConfirmar={(t) => void confirmarTrechos(t)}
                          />
                        ) : undefined
                      }
                    />
                  );
                })}
              </ul>
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => irParaPasso(1)}>
                  Voltar
                </Button>
                <Button type="button" onClick={() => irParaPasso(3)}>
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
                lendo={lendo?.startsWith('jogo:') ? lendo.slice(5) : null}
                aoMudar={(id, e) => setEstadosJogos((v) => ({ ...v, [id]: e }))}
                aoArquivos={(jogo, novos) => void importarArquivosDoJogo(jogo, novos)}
                depoisDaProcura={depoisDaProcura}
              />
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => irParaPasso(2)}>
                  Voltar
                </Button>
                <Button type="button" onClick={() => irParaPasso(4)}>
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
                placeholder={exemplo ? 'Ex.: Rodada 4 · BIOS atualizada' : `Ex.: ${nomeVazio} · BIOS atualizada`}
                dica={exemplo ? 'Até 60 caracteres.' : `Até 60 caracteres. Vazio: "${nomeVazio}".`}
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
                  {itensDaTela.map((id) => {
                    if (id === 'blender') {
                      const resumoDoBlender = resumoBlender(estadoBlender);
                      return (
                        <tr key={id}>
                          <th scope="row">{ITEM_BLENDER.nome}</th>
                          <td className={estadoBlender.estado === 'pendente' ? 'mudo' : 'cor-ok'}>
                            {rotuloEstadoBlender(estadoBlender)}
                            {resumoDoBlender ? `: ${resumoDoBlender}` : null}
                          </td>
                        </tr>
                      );
                    }
                    const e = estados[id];
                    const editado = e.estado === 'importado' && Object.keys(e.valores ?? {}).length > 0;
                    return (
                      <tr key={id}>
                        <th scope="row">{nomeDoItem(id)}</th>
                        <td className={e.estado === 'pendente' ? 'mudo' : 'cor-ok'}>
                          {rotuloEstado(e.estado, editado)}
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
                  {faltandoDaNota.join(', ')}). Rode a bateria inteira pra entrar no ranking com a nota certa.
                </Aviso>
              ) : null}
              {erroSalvar ? (
                <p className="campo-erro" role="alert">
                  {erroSalvar}
                </p>
              ) : null}
              <div className="botoes">
                <Button type="button" variant="outline" onClick={() => irParaPasso(3)} disabled={salvando}>
                  Voltar
                </Button>
                {exemplo ? (
                  // Com dados de exemplo nada é salvo: o botão só leva à nota (v0.9.0: calculada de verdade).
                  // v0.13.0: a dica diz isso e o desligar fica aqui mesmo (antes era um beco sem saída).
                  <>
                    <Button type="button" onClick={() => irPara('nota')} aria-describedby={idDicaExemplo}>
                      Ver a nota
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        focarSalvar.current = true;
                        setVerExemplo(false);
                      }}
                    >
                      Desligar os dados de exemplo
                    </Button>
                    <p className="mudo botoes-dica" id={idDicaExemplo}>
                      Com os dados de exemplo ligados, esta rodada não é salva e a Nota mostra a rodada de exemplo. Pra
                      salvar a sua, desligue os dados de exemplo: o que você fez aqui continua.
                    </p>
                  </>
                ) : (
                  <Button
                    ref={salvarRef}
                    type="button"
                    onClick={() => void salvar()}
                    disabled={salvando}
                    aria-disabled={dicaTrava ? true : undefined}
                    aria-describedby={dicaTrava ? idDicaSalvar : undefined}
                  >
                    {salvando ? 'Salvando…' : 'Salvar rodada'}
                  </Button>
                )}
                {!exemplo && dicaTrava ? (
                  <>
                    <p className="mudo botoes-dica" id={idDicaSalvar}>
                      Falta dizer o que mudou, no passo 1.
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={responderMudancas}>
                      Responder no passo 1
                    </Button>
                  </>
                ) : null}
              </div>
            </div>,
            true,
          )}
        </li>
      </ol>
    </div>
  );
}
