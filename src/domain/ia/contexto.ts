/**
 * v0.14.0: o montador do contexto das dicas com IA: só os números, as condições, o que mudou, os nomes
 * dos modelos das peças, as notas, os avisos e os candidatos. Nunca o nome da rodada, nomes de arquivo,
 * caminhos, as iniciais, ids, a série do HWiNFO ou os detalhes lidos do Windows; caminhos digitados num
 * texto livre viram "[caminho]". Função pura (sem a base: quem chama já calculou a nota e os avisos).
 */
import type { Aviso } from '../avisos/sinais';
import type { NotaDaRodada } from '../nota';
import { bateriaDe } from '../perfil';
import type { Rodada, SpecsPerfil } from '../tipos';
import type {
  AvisoNoContexto,
  CandidatoUpgrade,
  ContextoIa,
  DiferencaNoContexto,
  MudancasNoContexto,
  NotaNoContexto,
  PecasNoContexto,
  RodadaNoContexto,
} from './pedido';
import { MAX_CANDIDATOS } from './pedido';

export interface EntradaContextoIa {
  rodada: Rodada;
  /** A rodada anterior do mesmo PC (`rodadaAnteriorDoPc`), ou null. */
  anterior: Rodada | null;
  /** As peças da conta (as da rodada, ou as do perfil numa rodada antiga). */
  specs: SpecsPerfil;
  /** A nota da rodada (`notaDaRodadaPelaBateria`). */
  nota: Pick<NotaDaRodada, 'geral' | 'pecas'>;
  /** Os avisos que aparecem e os dispensados (`separarDispensados`). */
  avisos: readonly Aviso[];
  dispensados: readonly Aviso[];
  /** Os candidatos de upgrade (`candidatosDeUpgrade`). */
  candidatos: readonly CandidatoUpgrade[];
}

/** Teto de cada texto livre no contexto. */
const MAX_TEXTO = 300;

/**
 * Caminhos do Windows ("C:\Users\…", "\\servidor\…") e de pasta de usuário ("/Users/…", "/home/…") num
 * texto livre viram "[caminho]". v0.14.0: atravessa espaço no nome de uma pasta quando vem outra barra
 * depois ("C:\Users\Maria Silva\Documents\hw.csv"); só o último pedaço para no espaço. Depois de
 * "Users\" ou "/home/", a pasta do usuário vai inteira mesmo sem barra depois ("C:\Users\Maria Silva").
 * Dois caminhos na mesma frase podem virar um "[caminho]" só (tira a mais, nunca a menos).
 */
const CAMINHO =
  /(?:[A-Z]:[\\/]Users[\\/]|\/(?:Users|home)\/)[^\\/\n"<>|(),;]*(?:[\\/](?:[^\s"'<>|(),;\\/]*(?: +[^\s"'<>|(),;\\/]+)*[\\/])*[^\s"'<>|(),;]*)?|(?:[A-Z]:[\\/]|\\\\)(?:[^\s"'<>|(),;\\/]*(?: +[^\s"'<>|(),;\\/]+)*[\\/])*[^\s"'<>|(),;]*/gi;

/** v0.14.0: um texto livre pro contexto: sem caminhos, espaços juntos e no teto. */
export function textoSeguro(t: string, max = MAX_TEXTO): string {
  return t.replace(CAMINHO, '[caminho]').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Uma casa, sem o −0 (que o JSON não guarda). */
function umaCasa(n: number): number {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r;
}

function rodadaNoContexto(r: Rodada): RodadaNoContexto {
  const c = r.condicoes;
  return {
    data: r.data.slice(0, 10),
    bateria: bateriaDe(r),
    completa: r.completa,
    condicoes: {
      gabineteFechado: c.gabineteFechado,
      programasFechados: c.programasFechados,
      planoEnergia: textoSeguro(c.planoEnergia, 80),
      versaoDriverGpu: textoSeguro(c.versaoDriverGpu, 80),
      perfilBios: textoSeguro(c.perfilBios, 80),
      ambienteC: c.ambienteC ?? null,
      windows: c.windows === undefined ? null : textoSeguro(c.windows, 80),
    },
    resultados: r.resultados.map((x) => ({ teste: x.bench, origem: x.origem, valores: { ...x.valores } })),
    jogos: (r.jogos ?? []).map((m) => ({
      nome: textoSeguro(m.nome, 60),
      resolucao: m.resolucao,
      preset: textoSeguro(m.preset, 60),
      fpsMedio: m.fpsMedio,
      low1: m.low1,
      low01: m.low01,
      minimo: m.minimo,
      rayTracing: m.rayTracing ?? null,
    })),
  };
}

/** Os números que as duas rodadas têm, teste a teste: antes, agora e a variação. */
function diferencas(rodada: Rodada, anterior: Rodada | null): DiferencaNoContexto[] {
  if (!anterior) return [];
  const saida: DiferencaNoContexto[] = [];
  for (const x of rodada.resultados) {
    const antes = anterior.resultados.find((y) => y.bench === x.bench);
    if (!antes) continue;
    for (const [chave, agora] of Object.entries(x.valores)) {
      const a = antes.valores[chave];
      if (typeof a !== 'number' || !Number.isFinite(a) || !Number.isFinite(agora)) continue;
      saida.push({ teste: x.bench, chave, antes: a, agora, variacaoPct: a === 0 ? null : umaCasa(((agora - a) / Math.abs(a)) * 100) });
    }
  }
  return saida;
}

function mudancasNoContexto(r: Rodada): MudancasNoContexto {
  const m = r.mudancas;
  if (!m) return { tipo: 'naoInformado', itens: [] };
  if (m.tipo !== 'lista') return { tipo: m.tipo, itens: [] };
  return {
    tipo: 'lista',
    itens: m.itens.map((i) => ({
      tipo: i.tipo,
      pecas: [...i.pecas],
      detalhes: i.detalhes ? textoSeguro(i.detalhes) : null,
    })),
  };
}

function pecasNoContexto(s: SpecsPerfil): PecasNoContexto {
  const chipset = s.placa?.detalhes.chipset;
  return {
    processador: textoSeguro(s.cpu.nome, 120),
    placaDeVideo: textoSeguro(s.gpu.nome, 120),
    placaMae: s.placa ? textoSeguro(s.placa.nome, 120) : null,
    chipset: chipset ? textoSeguro(chipset, 40) : null,
    ram: { gb: s.ram.gb, mts: s.ram.mhz, pentes: s.ram.modulos, tipo: s.ram.ddr },
    fonte: s.fonte ? { watts: s.fonte.watts, certificacao: textoSeguro(s.fonte.certificacao, 40) } : null,
    discos: s.armazenamento.map((d) => ({ nome: textoSeguro(d.nome, 120), tipo: d.tipo, gb: d.gb })),
  };
}

function notaNoContexto(n: NotaDaRodada['pecas'][number]): NotaNoContexto {
  return {
    tipo: n.tipo,
    nota: n.nota,
    selo: n.selo,
    modelo: n.modelo ? textoSeguro(n.modelo, 120) : null,
    explicacao: textoSeguro(n.explicacao, 400),
    // v0.14.0: o disco vai em duas linhas (Sequencial e 4K), com o texto da tela (o do 4K diz que ele
    // depende também do processador e do Windows). O delta é fração: vezes 100 pra virar porcentagem.
    mediaDoModelo: (n.medias ?? []).map((m) => ({
      rotulo: m.rotulo,
      deltaPct: umaCasa(m.delta * 100),
      faixa: m.faixa,
      texto: textoSeguro(m.texto, 200),
    })),
  };
}

function avisoNoContexto(a: Aviso): AvisoNoContexto {
  return { id: a.id, classe: a.classe, gravidade: a.gravidade, peca: a.peca, valor: a.valor, titulo: a.titulo, viu: textoSeguro(a.viu, 400) };
}

/**
 * v0.14.0: o contexto das dicas com IA (JSON simples): a rodada e a anterior (só data, bateria, condições,
 * números e jogos), as diferenças, o "o que mudou", as peças (nomes dos modelos), a nota por peça com a
 * média do modelo, os avisos, os dispensados, as ressalvas e até 12 candidatos de upgrade.
 */
export function montarContextoIa(e: EntradaContextoIa): ContextoIa {
  return {
    versao: 1,
    rodada: rodadaNoContexto(e.rodada),
    anterior: e.anterior ? rodadaNoContexto(e.anterior) : null,
    diferencas: diferencas(e.rodada, e.anterior),
    mudancas: mudancasNoContexto(e.rodada),
    pecas: pecasNoContexto(e.specs),
    notas: { geral: e.nota.geral, pecas: e.nota.pecas.map(notaNoContexto) },
    avisos: e.avisos.map(avisoNoContexto),
    dispensados: e.dispensados.map(avisoNoContexto),
    ressalvas: [...(e.rodada.ressalvas ?? [])],
    candidatos: e.candidatos.slice(0, MAX_CANDIDATOS).map((c) => ({ id: c.id, tipo: c.tipo, nome: c.nome, motivo: c.motivo })),
  };
}
