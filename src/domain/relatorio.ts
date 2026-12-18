/**
 * Relatório para exportar (v0.10.0): o PDF (pra pessoa) e o .md (pra mandar a um agente de IA) saem
 * do mesmo objeto. Funções puras: a data, a versão do app e a marca de exemplo vêm de fora.
 *
 * Nunca entra no relatório: nome de usuário do Windows, caminho de pasta (nem o nome dos arquivos
 * soltos, que só vivem na pasta da rodada) e número de série. Os textos livres (nome da rodada,
 * detalhes das mudanças, condições) passam por `semDadosPessoais`, que troca qualquer caminho por
 * "[pasta]".
 *
 * v0.12.0: a bateria da rodada vai no cabeçalho; a nota, a posição (no placar da bateria) e a variação
 * (sobre a primeira rodada da mesma bateria) são dela. O histórico lista todas as rodadas, cada uma
 * com a sua bateria.
 */
import {
  emOrdemDeData,
  linhasPlacar,
  modeloDaNota,
  placarDaBateria,
  posicaoSeuPc,
  selosDaNota,
  type TipoSelo,
} from '../data/derivados';
import { ID_RELATORIO, type PedidoRelatorioPdf } from '../platform/ponte';
import type { BaseDePecas } from './base';
import { BASE_BLENDER } from './blender/baseBlenderDados';
import { medidasBlenderDaRodada } from './blender/notaBlender';
import { VERSAO_BLENDER, type BaseBlender, type TipoDispositivoGpu } from './blender/tipos';
import type { BuildDaBase } from './builds';
import { fmt, fmtPct } from './formato';
import { textoMudancas } from './mudancas';
import {
  linhaDoChipset,
  medidasDaRodada,
  NOTA_MAXIMA,
  ORDEM_NOTA,
  ROTULO_NOTA,
  TEXTO_CHIPSET_OUTRA_MARCA,
  textoNotaGeral,
  type NotaDaRodada,
} from './nota';
import { bateriaDe, NOME_BATERIA } from './perfil';
import { BENCH_DO_ALVO } from './rodada';
import type { Rodada, SpecsPerfil, TipoBateria, TipoNota } from './tipos';

/** O texto de cada selo (o mesmo do componente `SeloNota`). */
export const TEXTO_SELO: Readonly<Record<TipoSelo, string>> = {
  'fonte-unica': 'fonte única',
  estimativa: 'estimativa',
  'pela-base': 'pela base',
  referencia: 'referência',
};

export interface PecaRelatorio {
  tipo: TipoNota;
  /** "CPU", "Armazenamento"… */
  rotulo: string;
  /** O modelo usado na conta ("Ryzen 7 5700X"). */
  modelo: string;
  /** null = sem dado (fica fora da conta). */
  nota: number | null;
  /** "7.350", "+10.000" ou "—". */
  texto: string;
  peso: number;
  /** De 0 a 1, pra barra (presa em 10.000). */
  fracao: number;
  /** O que a rodada mediu ("CPU-Z 650 / 6.290"), ou "não medido nesta rodada". */
  medido: string;
  /** A comparação com a média pública do modelo, ou null. */
  media: string | null;
  /** "Melhor que 62% das …" (só GPU dedicada medida), ou null. */
  entreIguais: string | null;
  selos: string[];
  explicacao: string;
  avisos: string[];
}

export interface RodadaRelatorio {
  /** 1, 2, 3… na ordem de data. */
  numero: number;
  id: string;
  /** "16/11/2026". */
  data: string;
  nome: string;
  nota: number;
  texto: string;
  completa: boolean;
  /** "faltou o FurMark 2", ou null. */
  faltou: string | null;
  /** "Mudou: pasta térmica (CPU): MX-6…" (com os detalhes), "Linha de base"…, ou null (rodada de antes da 0.8.0). */
  mudancas: string | null;
  /** O mesmo sem os detalhes ("Mudou: pasta térmica (CPU)"): a tabela do PDF, que tem de caber em 2 páginas. */
  mudancasCurto: string | null;
  /** Pico da CPU no HWiNFO (°C), ou null. */
  picoCpu: number | null;
  /** É a rodada do relatório. */
  atual: boolean;
  /** v0.12.0: a bateria da rodada (sem o campo: a Clássica). */
  bateria: TipoBateria;
}

export interface Relatorio {
  exemplo: boolean;
  /** "09/12/2026". */
  geradoEm: string;
  /** "2026-12-09" (o nome sugerido do arquivo). */
  dataArquivo: string;
  versaoApp: string;
  /** Data da base de peças (AAAA-MM-DD). */
  versaoBase: string;
  /** v0.12.0: a data do snapshot do Open Data da base Blender, numa rodada da bateria Blender; senão null. */
  versaoBaseBlender: string | null;
  /** v0.12.0: a bateria da rodada do relatório (o cabeçalho; a nota, o placar e a variação são dela). */
  bateria: TipoBateria;
  /** As 3 letras do Ranking, ou null. */
  iniciais: string | null;
  rodada: { id: string; nome: string; data: string; completa: boolean };
  /** As peças em texto curto ("Ryzen 7 5700X", "32 GB DDR4-3200 (2 pentes)"…). */
  pc: string[];
  geral: {
    nota: number;
    texto: string;
    acimaDoTopo: boolean;
    /** Posição desta rodada no placar das builds da bateria dela (1 = primeiro). */
    posicao: number;
    total: number;
    /**
     * Variação sobre a primeira rodada (%), ou null (é a primeira, ou só tem uma). v0.12.0: a primeira
     * da mesma bateria (notas de baterias diferentes não se comparam).
     */
    variacao: number | null;
  };
  /** "Nota incompleta: faltou …", ou null. */
  aviso: string | null;
  /** Rodada de antes da 0.9.0 (as peças são as do perfil atual), ou null. */
  avisoPecas: string | null;
  pecas: PecaRelatorio[];
  temperatura: { picoCpu: number | null; picoGpu: number | null; texto: string | null };
  /** O que mudou nesta rodada (com os detalhes), ou null. */
  mudancas: string | null;
  condicoes: { rotulo: string; valor: string }[];
  historico: RodadaRelatorio[];
  /** O parágrafo "o que mudou" do PDF e do .md. */
  resumo: string;
}

export interface OpcoesRelatorio {
  /** Hoje, AAAA-MM-DD (vem de fora pra função continuar pura). */
  hoje: string;
  versaoApp: string;
  /** "Dados de exemplo" ligado: a marca EXEMPLO no cabeçalho. */
  exemplo: boolean;
  iniciais?: string;
  /** As builds do placar (padrão: as do placar da bateria da rodada, `placarDaBateria`). */
  builds?: readonly BuildDaBase[];
  /** v0.12.0: a base Blender (a data vai no rodapé de uma rodada Blender). Padrão: a do app. */
  baseBlender?: Pick<BaseBlender, 'versao'>;
}

/** v0.12.0: o que cada bateria mede (a linha "Bateria" do .md). */
export const DESCRICAO_DA_BATERIA: Readonly<Record<TipoBateria, string>> = {
  classica: 'CPU-Z, FurMark 2, CrystalDiskMark e log do HWiNFO',
  blender: `Blender ${VERSAO_BLENDER} no processador e na placa de vídeo, CrystalDiskMark e log do HWiNFO`,
};

/* ------------------------------------------------------------------ */
/* Dados pessoais                                                      */
/* ------------------------------------------------------------------ */

/*
 * Um caminho vai até aspas, parêntese, ";", ",", "·" ou o fim da linha: o espaço não o encerra,
 * porque nome de usuário do Windows com espaço é comum ("C:\Users\Maria Souza\…"). Apaga a mais (o
 * resto da frase depois do caminho) em vez de deixar sair o sobrenome.
 */
const CAMINHOS: readonly RegExp[] = [
  // C:\Users\fulano\…  ou  C:/Users/…
  /\b[A-Za-z]:[\\/][^"'<>|\r\n();,·]*/g,
  // \\servidor\pasta
  /\\\\[^"'<>|\r\n();,·]+/g,
  // %USERPROFILE%\…
  /%[A-Za-z_]+%[^"'<>|\r\n();,·]*/g,
  // \Users\fulano\… (sem a letra do disco), /Users/fulano/…, /home/fulano/…, ~/…
  /(?:[\\/](?:Users|home)[\\/]|~[\\/])[^"'<>|\r\n();,·]*/gi,
];

/**
 * O texto livre sem caminho de pasta (que traz o nome do usuário do Windows), sem quebra de linha e
 * sem caractere de controle.
 */
export function semDadosPessoais(texto: string): string {
  let saida = texto;
  // O espaço que o caminho levou no fim fica (antes de um "·", por exemplo).
  for (const re of CAMINHOS) saida = saida.replace(re, (c) => `[pasta]${/\s*$/.exec(c)?.[0] ?? ''}`);
  // eslint-disable-next-line no-control-regex
  return saida.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

/** A data local de `d` em AAAA-MM-DD (o "hoje" do relatório e do nome do arquivo). */
export function dataLocalIso(d: Date): string {
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** "2026-11-16" (ou com hora) → "16/11/2026". */
function dataCompleta(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia ?? ''}/${mes ?? ''}/${ano ?? ''}`;
}

function graus(v: number): string {
  return `${fmt(v)} °C`;
}

function valorHwinfo(r: Rodada, chave: string): number | null {
  const v = r.resultados.find((x) => x.bench === 'hwinfo')?.valores[chave];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function detalhe(n: { detalhes: { rotulo: string; valor: string }[] }, rotulo: string): string | undefined {
  return n.detalhes.find((d) => d.rotulo === rotulo)?.valor;
}

/** As peças do PC em texto curto, na ordem do Meu PC. */
export function linhaDoPc(s: SpecsPerfil): string[] {
  const pentes = s.ram.modulos === 1 ? '1 pente' : `${fmt(s.ram.modulos)} pentes`;
  return [
    s.cpu.nome,
    s.gpu.nome,
    `${fmt(s.ram.gb)} GB ${s.ram.ddr}-${s.ram.mhz} (${pentes})`,
    ...s.armazenamento.map((d) => d.nome),
    ...(s.placa ? [s.placa.nome] : []),
    ...(s.fonte ? [`${fmt(s.fonte.watts)} W ${s.fonte.certificacao}`] : []),
  ]
    .map(semDadosPessoais)
    .filter((p) => p !== '');
}

const NAO_MEDIDO = 'não medido nesta rodada';

/** v0.12.0: as amostras por minuto do Blender com até 1 casa ("190,3"). */
const fmtBlender = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** v0.12.0: como cada backend da placa de vídeo aparece no texto. */
const NOME_BACKEND: Readonly<Record<TipoDispositivoGpu, string>> = { OPTIX: 'OptiX', HIP: 'HIP', ONEAPI: 'oneAPI' };

/**
 * v0.12.0: o Blender que a rodada mediu no processador ou na placa de vídeo ("Blender 190,3
 * amostras/min"; na placa, com o backend quando o app rodou: "(HIP)").
 */
function medidoBlender(alvo: 'cpu' | 'gpu', rodada: Rodada): string {
  const m = medidasBlenderDaRodada(rodada);
  const pontos = alvo === 'cpu' ? m.pontosCpu : m.pontosGpu;
  if (pontos === undefined) return NAO_MEDIDO;
  const backend = rodada.resultados.find((x) => x.bench === BENCH_DO_ALVO[alvo])?.blender?.backend;
  const doBackend = alvo === 'gpu' && backend && backend !== 'CPU' ? ` (${NOME_BACKEND[backend]})` : '';
  return `Blender ${fmtBlender.format(pontos)} amostras/min${doBackend}`;
}

/** O que a rodada mediu de cada item (RAM, placa e fonte vêm do Meu PC). */
function medidoDe(tipo: TipoNota, rodada: Rodada, nota: NotaDaRodada): string {
  const m = medidasDaRodada(rodada);
  const n = nota.pecas.find((p) => p.tipo === tipo);
  const s = nota.specs;
  const blender = bateriaDe(rodada) === 'blender';
  switch (tipo) {
    case 'cpu': {
      if (blender) return medidoBlender('cpu', rodada);
      if (m.single !== undefined && m.multi !== undefined) return `CPU-Z ${fmt(m.single)} / ${fmt(m.multi)}`;
      if (m.single !== undefined) return `CPU-Z single ${fmt(m.single)}`;
      if (m.multi !== undefined) return `CPU-Z multi ${fmt(m.multi)}`;
      return NAO_MEDIDO;
    }
    case 'gpu':
      if (blender) return medidoBlender('gpu', rodada);
      return m.pontos !== undefined ? `FurMark 2: ${fmt(m.pontos)}` : NAO_MEDIDO;
    case 'armazenamento': {
      const v = [m.leituraSeq, m.escritaSeq, m.leitura4k, m.escrita4k];
      if (v.every((x) => x === undefined)) return NAO_MEDIDO;
      return `${v.map((x) => (x === undefined ? '—' : fmt(x))).join(' / ')} MB/s`;
    }
    case 'temperatura': {
      if (m.tempMaxCpu === undefined) return NAO_MEDIDO;
      const limite = n ? detalhe(n, 'Limite (TjMax)') : undefined;
      return `pico ${graus(m.tempMaxCpu)}${limite ? `, limite ${limite}` : ''}`;
    }
    case 'ram':
      return `${fmt(s.ram.gb)} GB ${s.ram.ddr}-${s.ram.mhz}, ${s.ram.modulos === 1 ? '1 pente' : `${fmt(s.ram.modulos)} pentes`}`;
    case 'fonte': {
      if (!s.fonte) return 'não informada';
      const consumo = n ? detalhe(n, 'Consumo') : undefined;
      if (!consumo) return `${fmt(s.fonte.watts)} W ${s.fonte.certificacao}`;
      // Sem o consumo do HWiNFO, o número é o TDP das peças na base: diz que é estimado.
      const estimado = n?.origemBase === 'tdp' ? ' estimado (TDP das peças)' : '';
      return `consumo${estimado} ${consumo} de ${fmt(s.fonte.watts)} W`;
    }
    case 'placa': {
      const chipset = n ? detalhe(n, 'Chipset') : undefined;
      // v1.1.0: chipset da outra marca (o detalhe é "B550 (AMD)"): diz que não combina, como o Meu PC. A nota
      // só fica assim com a marca do processador conhecida e diferente, então o processador é da outra marca.
      if (n?.explicacao === TEXTO_CHIPSET_OUTRA_MARCA) {
        const linha = linhaDoChipset(chipset?.split(' ')[0]);
        if (linha) {
          const doProcessador = linha.marca === 'AMD' ? 'Intel' : 'AMD';
          return `chipset ${linha.chipset}, de placa ${linha.marca}: não combina com o processador ${doProcessador}`;
        }
      }
      return chipset ? `chipset ${chipset}` : 'chipset não informado';
    }
  }
}

function pecaDoRelatorio(tipo: TipoNota, rodada: Rodada, nota: NotaDaRodada): PecaRelatorio | null {
  const n = nota.pecas.find((p) => p.tipo === tipo);
  if (!n) return null;
  const semDado = n.selo === 'sem-dado';
  const medias = n.medias ?? [];
  const media =
    medias.length === 0 ? null : medias.map((l) => (medias.length > 1 ? `${l.rotulo}: ${l.texto}` : l.texto)).join('; ');
  return {
    tipo,
    rotulo: ROTULO_NOTA[tipo],
    modelo: semDadosPessoais(modeloDaNota(n, nota.specs)),
    nota: semDado ? null : n.nota,
    texto: semDado ? '—' : textoNotaGeral(n.nota),
    peso: n.peso,
    fracao: semDado ? 0 : Math.min(1, Math.max(0, n.nota / NOTA_MAXIMA)),
    medido: semDado && !['ram', 'placa', 'fonte'].includes(tipo) ? NAO_MEDIDO : medidoDe(tipo, rodada, nota),
    media,
    entreIguais: n.entreIguais ? n.entreIguais.replace(/\.$/, '') : null,
    selos: selosDaNota(n).map((s) => TEXTO_SELO[s]),
    explicacao: semDadosPessoais(n.explicacao),
    avisos: (n.avisos ?? []).map(semDadosPessoais),
  };
}

function condicoesDe(r: Rodada): { rotulo: string; valor: string }[] {
  const c = r.condicoes;
  const linhas: { rotulo: string; valor: string }[] = [
    { rotulo: 'Gabinete', valor: c.gabineteFechado ? 'fechado' : 'aberto' },
    { rotulo: 'Plano de energia', valor: semDadosPessoais(c.planoEnergia) },
    { rotulo: 'Driver da GPU', valor: semDadosPessoais(c.versaoDriverGpu) },
    { rotulo: 'Perfil da BIOS', valor: semDadosPessoais(c.perfilBios) },
    ...(typeof c.ambienteC === 'number' ? [{ rotulo: 'Temperatura ambiente', valor: graus(c.ambienteC) }] : []),
    { rotulo: 'Programas em segundo plano', valor: c.programasFechados ? 'fechados' : 'abertos' },
    ...(c.windows ? [{ rotulo: 'Windows', valor: semDadosPessoais(c.windows) }] : []),
  ];
  return linhas.filter((l) => l.valor !== '');
}

function mudancasDe(r: Rodada, comDetalhes = true): string | null {
  const texto = textoMudancas(r.mudancas, comDetalhes);
  // Detalhe que já termina em ponto, juntado com "; ": sem o ".;".
  return texto ? semDadosPessoais(texto).replace(/[.!?…]+;/g, ';') : null;
}

/** "faltou o FurMark 2" (sem o "Nota incompleta: "), ou null. */
function faltouDe(aviso: string | null): string | null {
  if (!aviso) return null;
  const i = aviso.indexOf(': ');
  return i === -1 ? aviso : aviso.slice(i + 2);
}

/** v0.12.0: o histórico do relatório tem rodadas de outra bateria que não a da rodada do relatório? */
export function historicoMisturado(rel: Pick<Relatorio, 'historico' | 'bateria'>): boolean {
  return rel.historico.some((h) => h.bateria !== rel.bateria);
}

function resumoDe(rel: Pick<Relatorio, 'mudancas' | 'historico' | 'geral' | 'bateria'>): string {
  const frases: string[] = [];
  if (rel.mudancas === null) frases.push('Esta rodada não registrou o que mudou.');
  else if (rel.mudancas === 'Linha de base') frases.push('Linha de base: é a primeira rodada, a referência das outras.');
  else if (rel.mudancas === 'Nada mudou') frases.push('Nada mudou desde a rodada anterior: só medi de novo.');
  // O detalhe que já termina em ponto não ganha outro ("…de novo..").
  else frases.push(`${rel.mudancas.replace(/^Mudou: /, 'Mudou desde a rodada anterior: ').replace(/[.!?…]+$/, '')}.`);

  const atual = rel.historico.find((h) => h.atual);
  // v0.12.0: a primeira rodada da mesma bateria (notas de baterias diferentes não se comparam).
  const primeira = rel.historico.find((h) => h.bateria === rel.bateria);
  const misturado = historicoMisturado(rel);
  const nomeBateria = NOME_BATERIA[rel.bateria];
  if (atual && primeira && primeira.id === atual.id && misturado) {
    frases.push(`É a primeira rodada da bateria ${nomeBateria}: as rodadas da outra bateria não se comparam com ela.`);
  }
  if (atual && primeira && primeira.id !== atual.id) {
    const nomePrimeira = primeira.nome.split(' · ')[0] ?? primeira.nome;
    const desde = misturado
      ? `Desde a primeira rodada da bateria ${nomeBateria} (${nomePrimeira})`
      : `Desde a primeira rodada (${nomePrimeira})`;
    const v = rel.geral.variacao;
    let frase =
      v === null || Math.round(v * 10) === 0
        ? `${desde}, a nota ficou igual`
        : `${desde}, a nota ${v > 0 ? 'subiu' : 'caiu'} ${fmtPct(v).replace(/^[+−]/, '')} (de ${primeira.texto} para ${atual.texto})`;
    if (primeira.picoCpu !== null && atual.picoCpu !== null) {
      const d = Math.round(atual.picoCpu - primeira.picoCpu);
      frase +=
        d === 0
          ? ' e o pico de temperatura da CPU ficou igual'
          : `; o pico de temperatura da CPU ${d < 0 ? 'caiu' : 'subiu'} ${graus(Math.abs(d))}`;
    }
    frases.push(`${frase}.`);
  }
  return frases.join(' ');
}

/**
 * O relatório da rodada escolhida, com a lista de todas as rodadas como histórico. `specs` são as
 * peças que descrevem o PC (as da rodada: `nota.specs`); `base` dá a data da base no rodapé.
 */
export function montarRelatorio(
  rodada: Rodada,
  nota: NotaDaRodada,
  rodadas: readonly Rodada[],
  notas: ReadonlyMap<string, NotaDaRodada>,
  specs: SpecsPerfil,
  base: Pick<BaseDePecas, 'versao'>,
  opcoes: OpcoesRelatorio,
): Relatorio {
  // v0.12.0: a posição é no placar da bateria da rodada (as builds da Clássica ou as da Blender).
  const bateria = bateriaDe(rodada);
  const linhas = linhasPlacar(opcoes.builds ?? placarDaBateria(bateria).builds, nota.geral);
  const ordenadas = emOrdemDeData(rodadas.some((r) => r.id === rodada.id) ? rodadas : [...rodadas, rodada]);
  const historico: RodadaRelatorio[] = ordenadas.map((r, i) => {
    const n = r.id === rodada.id ? nota : notas.get(r.id);
    const geral = n?.geral ?? 0;
    return {
      numero: i + 1,
      id: r.id,
      data: dataCompleta(r.data),
      nome: semDadosPessoais(r.nome),
      nota: geral,
      texto: n ? textoNotaGeral(geral) : '—',
      completa: r.completa,
      faltou: faltouDe(n?.aviso ?? null),
      mudancas: mudancasDe(r),
      mudancasCurto: mudancasDe(r, false),
      picoCpu: valorHwinfo(r, 'tempMaxCpu'),
      atual: r.id === rodada.id,
      bateria: bateriaDe(r),
    };
  });
  // A variação é sobre a primeira rodada da mesma bateria.
  const primeira = ordenadas.find((r) => bateriaDe(r) === bateria);
  const notaPrimeira = primeira ? (primeira.id === rodada.id ? nota : notas.get(primeira.id)) : undefined;
  const variacao =
    primeira && primeira.id !== rodada.id && notaPrimeira && notaPrimeira.geral !== 0
      ? ((nota.geral - notaPrimeira.geral) / notaPrimeira.geral) * 100
      : null;
  const temperatura = nota.pecas.find((p) => p.tipo === 'temperatura');
  const iniciais = opcoes.iniciais && /^[A-Z]{3}$/.test(opcoes.iniciais) ? opcoes.iniciais : null;

  const parcial = {
    exemplo: opcoes.exemplo,
    geradoEm: dataCompleta(opcoes.hoje),
    dataArquivo: opcoes.hoje.slice(0, 10),
    versaoApp: opcoes.versaoApp,
    versaoBase: base.versao,
    versaoBaseBlender: bateria === 'blender' ? (opcoes.baseBlender ?? BASE_BLENDER).versao : null,
    bateria,
    iniciais,
    rodada: { id: rodada.id, nome: semDadosPessoais(rodada.nome), data: dataCompleta(rodada.data), completa: rodada.completa },
    pc: linhaDoPc(specs),
    geral: {
      nota: nota.geral,
      texto: textoNotaGeral(nota.geral),
      acimaDoTopo: nota.acimaDoTopo,
      posicao: posicaoSeuPc(linhas) ?? linhas.length,
      total: linhas.length,
      variacao,
    },
    aviso: nota.aviso,
    avisoPecas: nota.avisoPecas,
    pecas: ORDEM_NOTA.map((t) => pecaDoRelatorio(t, rodada, nota)).filter((p): p is PecaRelatorio => p !== null),
    temperatura: {
      picoCpu: valorHwinfo(rodada, 'tempMaxCpu'),
      picoGpu: valorHwinfo(rodada, 'tempMaxGpu'),
      texto: temperatura && temperatura.selo !== 'sem-dado' ? semDadosPessoais(temperatura.explicacao) : null,
    },
    mudancas: mudancasDe(rodada),
    condicoes: condicoesDe(rodada),
    historico,
  };
  return { ...parcial, resumo: resumoDe(parcial) };
}

/* ------------------------------------------------------------------ */
/* Markdown                                                            */
/* ------------------------------------------------------------------ */

/** Texto de uma célula de tabela: sem barra vertical solta nem quebra de linha. */
function celula(texto: string): string {
  return texto.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
}

/** O nome sugerido do arquivo: `benchmaxxing-AAAA-MM-DD.md` (ou `.pdf`). */
export function nomeDoArquivo(rel: Pick<Relatorio, 'dataArquivo'>, extensao: 'md' | 'pdf'): string {
  return `benchmaxxing-${rel.dataArquivo}.${extensao}`;
}

/**
 * A linha final do .md e o rodapé do PDF. v0.12.0: numa rodada da bateria Blender, também a data da
 * base Blender (o snapshot do Open Data).
 */
export function linhaGerado(rel: Pick<Relatorio, 'versaoApp' | 'versaoBase' | 'versaoBaseBlender'>): string {
  const blender = rel.versaoBaseBlender ? ` e a base Blender (Open Data de ${rel.versaoBaseBlender})` : '';
  return `Gerado pelo Benchmaxxing v${rel.versaoApp} com a base de peças de ${rel.versaoBase}${blender}`;
}

/** v0.12.0: "no placar" (Clássica, como antes) ou "no placar Blender". */
export function textoDoPlacar(bateria: TipoBateria): string {
  return bateria === 'blender' ? `no placar ${NOME_BATERIA.blender}` : 'no placar';
}

/**
 * O relatório em Markdown (pra colar num chat de IA): título com a data, a linha do PC, a nota geral
 * e a posição, a tabela das peças, temperatura, o que mudou, condições, as rodadas e a linha final.
 */
export function relatorioEmMarkdown(rel: Relatorio): string {
  const l: string[] = [];
  l.push(`# Benchmaxxing · relatório (${rel.geradoEm})${rel.exemplo ? ' · EXEMPLO' : ''}`, '');
  if (rel.exemplo) l.push('> EXEMPLO: números de exemplo, não são de um PC de verdade.', '');
  l.push(`Rodada: ${rel.rodada.nome} (${rel.rodada.data})${rel.rodada.completa ? '' : ', incompleta'}`);
  l.push(`Bateria: ${NOME_BATERIA[rel.bateria]} (${DESCRICAO_DA_BATERIA[rel.bateria]})`);
  l.push(`PC: ${rel.pc.join(' · ')}`);
  const de = rel.geral.acimaDoTopo ? 'acima da escala de 10.000' : 'de 10.000';
  l.push(
    `Nota geral: ${rel.geral.texto} ${de} (posição ${rel.geral.posicao} de ${rel.geral.total} ${textoDoPlacar(rel.bateria)})`,
  );
  if (rel.aviso) l.push(`${rel.aviso}.`);
  if (rel.avisoPecas) l.push(`${rel.avisoPecas}.`);
  l.push('');

  l.push('| Peça | Nota | Medido | Média do modelo | Selos |', '|---|---|---|---|---|');
  for (const p of rel.pecas) {
    const media = [p.media, p.entreIguais].filter((x): x is string => x !== null).join('; ') || '—';
    const selos = p.selos.length > 0 ? p.selos.join(', ') : '—';
    l.push(`| ${celula(p.rotulo)} | ${p.texto} | ${celula(p.medido)} | ${celula(media)} | ${celula(selos)} |`);
  }
  l.push('');

  const semDado = rel.pecas.filter((p) => p.nota === null);
  if (semDado.length > 0) {
    l.push('Sem dado (fora da conta):');
    for (const p of semDado) l.push(`- ${p.rotulo}: ${p.explicacao}`);
    l.push('');
  }

  l.push('## Temperatura', '');
  if (rel.temperatura.texto) l.push(rel.temperatura.texto);
  else l.push('Sem o pico de temperatura do processador nesta rodada.');
  if (rel.temperatura.picoGpu !== null) l.push(`Pico da GPU: ${graus(rel.temperatura.picoGpu)}.`);
  l.push('');

  l.push('## O que mudou', '', rel.resumo, '');

  if (rel.condicoes.length > 0) {
    l.push('## Condições da rodada', '');
    for (const c of rel.condicoes) l.push(`- ${c.rotulo}: ${c.valor}`);
    l.push('');
  }

  l.push('## Rodadas', '');
  // v0.12.0: rodadas de baterias diferentes: cada linha diz a bateria (as notas não se comparam).
  const misturado = historicoMisturado(rel);
  if (misturado) l.push('Rodadas de baterias diferentes (Clássica e Blender): CPU, GPU e a nota geral não se comparam.', '');
  for (const h of rel.historico) {
    const partes = [
      h.data,
      h.nome,
      ...(misturado ? [`bateria ${NOME_BATERIA[h.bateria]}`] : []),
      h.texto,
      ...(h.mudancas ? [h.mudancas] : []),
    ];
    const incompleta = h.completa ? '' : h.faltou ? ` (incompleta: ${h.faltou})` : ' (incompleta)';
    l.push(`${h.numero}. ${partes.join(' · ')}${incompleta}${h.atual ? ' ← esta' : ''}`);
  }
  l.push('', linhaGerado(rel), '');
  return l.join('\n');
}

/**
 * O pedido do modo relatório na URL (`?relatorio=<id>`, e `&exemplo=1` nos dados de exemplo), ou
 * null fora dele. Id fora do formato: o modo relatório abre e diz que a rodada não existe (id vazio).
 */
export function pedidoDoRelatorio(busca: string): PedidoRelatorioPdf | null {
  const p = new URLSearchParams(busca);
  const id = p.get('relatorio');
  if (id === null) return null;
  return { rodadaId: ID_RELATORIO.test(id) ? id : '', exemplo: p.get('exemplo') === '1' };
}

/** A rodada curta pro eixo dos gráficos ("R1") e o nome completo (dica). */
export function eixoDoHistorico(h: readonly RodadaRelatorio[]): { curto: string; completo: string }[] {
  return h.map((r) => ({ curto: `R${r.numero}`, completo: `${r.nome} (${r.data})` }));
}
