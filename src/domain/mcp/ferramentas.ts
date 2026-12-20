/**
 * v1.4.0: as ferramentas do servidor MCP (só leitura), como funções puras sobre o resumo já lido
 * (`lerResumoMcp`). O servidor só embrulha: cada uma devolve os dados (com rótulos em português, que
 * viram o texto JSON da resposta) ou a frase do erro. Reaproveitam as contas das telas: a nota pela
 * bateria, o placar do Ranking (`rankingDaBateria`), as linhas do Comparar, o contexto das dicas com IA
 * (`contextoIaDaRodada`) e os candidatos de upgrade (`candidatosDeUpgrade`). Texto livre passa pelo
 * `textoSeguro` (sem caminhos de pasta); nunca vão as iniciais nem nomes de arquivo.
 */
import { emOrdemDeData, notasDasRodadas, rankingDaBateria, rodadaPorId, ultimaRodada } from '../../data/derivados';
import { comPorcentagem, linhasReaisPara, PECAS_DA_BATERIA, avisoDasBaterias } from '../../screens/Comparar/linhas';
import { candidatosDeUpgrade } from '../ia/candidatos';
import { textoSeguro } from '../ia/contexto';
import { contextoIaDaRodada } from '../ia/doApp';
import type { CandidatoUpgrade, ContextoIa } from '../ia/pedido';
import { textoMudancas } from '../mudancas';
import { ORDEM_NOTA, ROTULO_NOTA, type NotaDaRodada } from '../nota';
import { notaDaRodadaPelaBateria } from '../notaRodada';
import { nomeFonte, nomeRam } from '../pecas';
import { bateriaDe, NOME_BATERIA, TIPOS_BATERIA } from '../perfil';
import type { NotaPeca, Rodada, SeloNota, SpecsPerfil, TipoBateria } from '../tipos';
import type { ResumoMcp } from './resumo';

/** O fim de uma ferramenta: os dados (viram o texto JSON da resposta) ou a frase do erro. */
export type FimFerramenta<T> = { ok: true; dados: T } | { ok: false; erro: string };

export const ERRO_SEM_PECAS =
  'O Benchmaxxing ainda não tem as peças deste PC. Abra o app, preencha o Meu PC e tente de novo.';
export const ERRO_SEM_RODADAS = 'Ainda não há rodadas salvas no Benchmaxxing. Faça uma rodada no app primeiro.';
export const ERRO_RODADA_NAO_EXISTE = 'Não achei uma rodada com esse id. Use listar_rodadas para ver os ids.';
export const ERRO_LIMITE = 'O limite vai de 1 a 50.';
export const ERRO_IDS_PELA_METADE = 'Passe os dois ids (id_a e id_b) ou nenhum.';
export const ERRO_MESMA_RODADA = 'id_a e id_b são a mesma rodada: escolha duas diferentes.';
export const ERRO_POUCAS_RODADAS = 'É preciso ter duas rodadas da mesma bateria para comparar.';
export const ERRO_TIPO_PECA = 'O tipo vai como cpu, gpu, ram ou disco.';

/** `listar_rodadas`: o padrão e a faixa do `limite`. */
export const LIMITE_PADRAO = 20;
export const LIMITE_MAXIMO = 50;

/** Os tipos de peça do `pecas_compativeis` (os mesmos dos candidatos de upgrade). */
export const TIPOS_PECA_MCP = ['cpu', 'gpu', 'ram', 'disco'] as const;
export type TipoPecaMcp = (typeof TIPOS_PECA_MCP)[number];

const ROTULO_TIPO_PECA: Readonly<Record<CandidatoUpgrade['tipo'], string>> = {
  cpu: 'Processador',
  gpu: 'Placa de vídeo',
  ram: 'Memória RAM',
  disco: 'Disco',
};

const ROTULO_SELO: Readonly<Record<SeloNota, string>> = {
  medida: 'medida',
  'pela-base': 'pela base',
  estimativa: 'estimativa',
  referencia: 'referência',
  'sem-dado': 'sem dado',
};

/** Da mais nova pra mais velha (a data ISO ordena como texto). */
function daMaisNova(rodadas: readonly Rodada[]): Rodada[] {
  return emOrdemDeData(rodadas).reverse();
}

/**
 * As peças do PC: as do perfil; sem perfil, as da rodada mais nova que tem as dela. null = nenhuma.
 */
export function pecasDoResumo(resumo: ResumoMcp): SpecsPerfil | null {
  if (resumo.perfil) return resumo.perfil.specs;
  return daMaisNova(resumo.rodadas).find((r) => r.pecas)?.pecas ?? null;
}

/** A nota de uma rodada (as peças dela, ou as do PC numa rodada antiga); null sem peças nenhuma. */
function notaDe(r: Rodada, pecas: SpecsPerfil | null): NotaDaRodada | null {
  const specs = r.pecas ?? pecas;
  return specs ? notaDaRodadaPelaBateria(r, specs) : null;
}

/** Uma casa, sem o −0. */
function umaCasa(n: number): number {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r;
}

/** A variação de `antes` pra `depois`, em % com uma casa; null sem os dois números ou com o antes 0. */
function variacao(antes: number | null, depois: number | null): number | null {
  if (antes === null || depois === null || antes === 0 || !Number.isFinite(antes) || !Number.isFinite(depois)) return null;
  return umaCasa(((depois - antes) / Math.abs(antes)) * 100);
}

function pecasNoResumo(s: SpecsPerfil) {
  return {
    processador: textoSeguro(s.cpu.nome, 120),
    placaDeVideo: textoSeguro(s.gpu.nome, 120),
    placaMae: s.placa ? textoSeguro(s.placa.nome, 120) : null,
    ram: textoSeguro(nomeRam(s.ram), 80),
    fonte: s.fonte ? textoSeguro(nomeFonte(s.fonte), 80) : null,
    discos: s.armazenamento.map((d) => ({ nome: textoSeguro(d.nome, 120), tipo: d.tipo, gb: d.gb })),
  };
}

/**
 * Um item da nota. Sem dado (ex.: a placa-mãe "Não sei"): nota null e fora da geral (o peso dele vai pros
 * outros), como nas barras do app e no `comparar_rodadas`; o peso fica, como na tela da Nota.
 */
function notaDaPeca(n: NotaPeca) {
  const temDado = n.selo !== 'sem-dado';
  return {
    item: ROTULO_NOTA[n.tipo],
    nota: temDado ? n.nota : null,
    contaNaGeral: temDado,
    peso: n.peso,
    selo: ROTULO_SELO[n.selo],
    explicacao: textoSeguro(n.explicacao, 400),
  };
}

function rodadaCurta(r: Rodada) {
  return { id: r.id, data: r.data, nome: textoSeguro(r.nome, 60), bateria: NOME_BATERIA[bateriaDe(r)], completa: r.completa };
}

/* ------------------------------------------------------------------ */
/* resumo_do_pc                                                        */
/* ------------------------------------------------------------------ */

/**
 * `resumo_do_pc`: as peças, a nota atual do Ranking (a da última rodada da bateria escolhida no perfil;
 * na Blender sem rodada, a das peças pela base), a nota de cada item com peso e selo, a posição no placar,
 * quantas rodadas, a data da última e quando o app gravou o resumo.
 */
export function resumoDoPc(resumo: ResumoMcp) {
  const pecas = pecasDoResumo(resumo);
  if (!pecas) return { ok: false, erro: ERRO_SEM_PECAS } as const;
  const bateria = bateriaDe(resumo.perfil ?? {});
  const notas = notasDasRodadas(resumo.rodadas, pecas);
  const ranking = rankingDaBateria(bateria, resumo.rodadas, notas, pecas);
  const ultima = ultimaRodada(resumo.rodadas);
  const dados = {
    pecas: pecasNoResumo(pecas),
    bateria: NOME_BATERIA[bateria],
    notaAtual: ranking.seuPc
      ? {
          geral: ranking.seuPc.geral,
          acimaDoTopo: ranking.seuPc.acimaDoTopo,
          origem: ranking.seuPc.pelaBase
            ? 'Peças pela base (ainda não há rodada desta bateria)'
            : 'Última rodada desta bateria, como no Ranking',
          rodada: ranking.ultima && !ranking.seuPc.pelaBase ? rodadaCurta(ranking.ultima) : null,
          porItem: ranking.seuPc.pecas.map(notaDaPeca),
        }
      : null,
    semNotaPorque:
      ranking.seuPc === null
        ? ranking.foraDoPlacar
          ? textoSeguro(ranking.foraDoPlacar, 400)
          : `Ainda não há rodada da bateria ${NOME_BATERIA[bateria]}.`
        : null,
    placar: { posicao: ranking.posicao, de: ranking.linhas.length },
    variacaoSobreAPrimeiraPct: ranking.variacao === null ? null : umaCasa(ranking.variacao),
    rodadas: resumo.rodadas.length,
    rodadasDestaBateria: ranking.rodadas.length,
    ultimaRodadaEm: ultima?.data ?? null,
    resumoGeradoEm: resumo.geradoEm || null,
    versaoDoApp: resumo.app || null,
  };
  return { ok: true, dados } as const;
}

/* ------------------------------------------------------------------ */
/* listar_rodadas                                                      */
/* ------------------------------------------------------------------ */

/** `listar_rodadas`: da mais nova pra mais velha, até `limite` (1 a 50; padrão 20). */
export function listarRodadas(resumo: ResumoMcp, limite: number = LIMITE_PADRAO) {
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAXIMO) return { ok: false, erro: ERRO_LIMITE } as const;
  const pecas = pecasDoResumo(resumo);
  const lista = daMaisNova(resumo.rodadas)
    .slice(0, limite)
    .map((r) => {
      const mudou = textoMudancas(r.mudancas, true);
      return {
        ...rodadaCurta(r),
        notaGeral: notaDe(r, pecas)?.geral ?? null,
        oQueMudou: mudou === null ? null : textoSeguro(mudou, 400),
      };
    });
  return { ok: true, dados: { total: resumo.rodadas.length, mostrando: lista.length, rodadas: lista } } as const;
}

/* ------------------------------------------------------------------ */
/* comparar_rodadas                                                    */
/* ------------------------------------------------------------------ */

/**
 * Sem ids: a primeira e a última da bateria do perfil (a outra bateria, se a do perfil não tem duas).
 */
function parPadrao(resumo: ResumoMcp): [Rodada, Rodada] | null {
  const doPerfil = bateriaDe(resumo.perfil ?? {});
  const ordem: TipoBateria[] = [doPerfil, ...TIPOS_BATERIA.filter((b) => b !== doPerfil)];
  for (const b of ordem) {
    const daBateria = emOrdemDeData(resumo.rodadas.filter((r) => bateriaDe(r) === b));
    const primeira = daBateria[0];
    const ultima = daBateria[daBateria.length - 1];
    if (primeira && ultima && primeira.id !== ultima.id) return [primeira, ultima];
  }
  return null;
}

/**
 * `comparar_rodadas`: `id_a` (antes) e `id_b` (depois), ou nenhum (a primeira e a última da mesma
 * bateria). Para cada teste, o valor das duas e a variação em %; a nota de cada item e a geral. Rodadas
 * de baterias diferentes: o aviso do Comparar e só o que dá pra comparar (CPU, GPU e a geral ficam fora).
 */
export function compararRodadas(resumo: ResumoMcp, idA?: string, idB?: string) {
  if ((idA === undefined) !== (idB === undefined)) return { ok: false, erro: ERRO_IDS_PELA_METADE } as const;
  let a: Rodada | undefined;
  let b: Rodada | undefined;
  if (idA !== undefined && idB !== undefined) {
    a = rodadaPorId(resumo.rodadas, idA);
    b = rodadaPorId(resumo.rodadas, idB);
    if (!a || !b) return { ok: false, erro: ERRO_RODADA_NAO_EXISTE } as const;
    if (a.id === b.id) return { ok: false, erro: ERRO_MESMA_RODADA } as const;
  } else {
    if (resumo.rodadas.length === 0) return { ok: false, erro: ERRO_SEM_RODADAS } as const;
    const par = parPadrao(resumo);
    if (!par) return { ok: false, erro: ERRO_POUCAS_RODADAS } as const;
    [a, b] = par;
  }
  const antes = a;
  const depois = b;
  const aviso = avisoDasBaterias(antes, depois);
  const pecas = pecasDoResumo(resumo);
  const testes = linhasReaisPara([antes, depois])
    .filter((l) => comPorcentagem(l, antes, depois))
    .map((l) => {
      const va = l.valor(antes);
      const vb = l.valor(depois);
      return {
        teste: l.rotulo,
        unidade: l.unidade,
        antes: va,
        depois: vb,
        variacaoPct: variacao(va, vb),
        ...(l.menorMelhor ? { menorEMelhor: true } : {}),
      };
    })
    .filter((t) => t.antes !== null || t.depois !== null);
  const notaA = notaDe(antes, pecas);
  const notaB = notaDe(depois, pecas);
  const mesmaBateria = aviso === null;
  const notasPorItem = ORDEM_NOTA.filter((t) => mesmaBateria || !PECAS_DA_BATERIA.includes(t)).map((t) => {
    const na = notaA?.pecas.find((p) => p.tipo === t);
    const nb = notaB?.pecas.find((p) => p.tipo === t);
    const valorA = na && na.selo !== 'sem-dado' ? na.nota : null;
    const valorB = nb && nb.selo !== 'sem-dado' ? nb.nota : null;
    return { item: ROTULO_NOTA[t], antes: valorA, depois: valorB, variacaoPct: variacao(valorA, valorB) };
  });
  const geralA = notaA?.geral ?? null;
  const geralB = notaB?.geral ?? null;
  const dados = {
    antes: rodadaCurta(antes),
    depois: rodadaCurta(depois),
    aviso,
    testes,
    notasPorItem,
    notaGeral: mesmaBateria ? { antes: geralA, depois: geralB, variacaoPct: variacao(geralA, geralB) } : null,
  };
  return { ok: true, dados } as const;
}

/* ------------------------------------------------------------------ */
/* detalhes_da_rodada                                                  */
/* ------------------------------------------------------------------ */

/**
 * `detalhes_da_rodada`: a rodada `id` (padrão: a mais nova) com o mesmo contexto das dicas com IA
 * (`contextoIaDaRodada`): números, condições, o que mudou, notas, avisos, ressalvas e as diferenças pra
 * rodada anterior do mesmo PC.
 */
export function detalhesDaRodada(resumo: ResumoMcp, id?: string) {
  if (resumo.rodadas.length === 0) return { ok: false, erro: ERRO_SEM_RODADAS } as const;
  const rodada = id === undefined ? ultimaRodada(resumo.rodadas) : rodadaPorId(resumo.rodadas, id);
  if (!rodada) return { ok: false, erro: ERRO_RODADA_NAO_EXISTE } as const;
  // Rodada antiga (sem as peças dela): as do PC, com a mesma volta das outras ferramentas (sem perfil, as
  // da rodada mais nova que tem as dela), pra não dar erro aqui e nota no `listar_rodadas`.
  const specs = rodada.pecas ?? pecasDoResumo(resumo);
  if (!specs) return { ok: false, erro: ERRO_SEM_PECAS } as const;
  const contexto: ContextoIa = contextoIaDaRodada(rodada, resumo.rodadas, {
    specs,
    avisosDispensados: resumo.perfil?.avisosDispensados,
  });
  return { ok: true, dados: { rodada: rodadaCurta(rodada), detalhes: contexto } } as const;
}

/* ------------------------------------------------------------------ */
/* pecas_compativeis                                                   */
/* ------------------------------------------------------------------ */

export function ehTipoPecaMcp(v: unknown): v is TipoPecaMcp {
  return typeof v === 'string' && (TIPOS_PECA_MCP as readonly string[]).includes(v);
}

/**
 * Por que não veio candidato de um tipo, pelas regras do `candidatosDeUpgrade` e pelas peças do PC
 * (a frase de cada tipo; sem filtro, a de todos).
 */
function motivoSemCandidato(s: SpecsPerfil, tipo: TipoPecaMcp): string {
  switch (tipo) {
    case 'cpu':
      return 'Processador: está fora da base (ou sem os números do CPU-Z nela), já é o melhor do soquete ou é soldado na placa.';
    case 'gpu':
      return s.fonte
        ? 'Placa de vídeo: nenhuma da base com nota maior cabe na fonte, ou a placa atual está fora da base.'
        : 'Placa de vídeo: a fonte não está no Meu PC, e sem ela não dá pra saber qual placa cabe.';
    case 'ram':
      return s.ram.modulos >= 2
        ? 'Memória RAM: já está em dois pentes ou mais.'
        : 'Memória RAM: sem candidato pela memória informada.';
    case 'disco':
      return s.armazenamento[0]?.tipo === 'NVMe'
        ? 'Disco: o do sistema já é NVMe.'
        : s.armazenamento[0]
          ? 'Disco: nenhum NVMe da base tem nota maior que a do disco do sistema.'
          : 'Disco: o Meu PC não tem o disco do sistema.';
  }
}

function porQueSemCandidato(s: SpecsPerfil, tipo: TipoPecaMcp | undefined): string {
  const tipos = tipo === undefined ? TIPOS_PECA_MCP : [tipo];
  return `Nenhum candidato na base. ${tipos.map((t) => motivoSemCandidato(s, t)).join(' ')}`;
}

/**
 * `pecas_compativeis`: os candidatos de upgrade da base pras peças do PC (`candidatosDeUpgrade`: mesmo
 * soquete, cabe na fonte, NVMe no lugar do SATA, dois pentes), com nome, tipo e o motivo; `tipo` filtra.
 */
export function pecasCompativeis(resumo: ResumoMcp, tipo?: string) {
  if (tipo !== undefined && !ehTipoPecaMcp(tipo)) return { ok: false, erro: ERRO_TIPO_PECA } as const;
  const specs = pecasDoResumo(resumo);
  if (!specs) return { ok: false, erro: ERRO_SEM_PECAS } as const;
  const candidatos = candidatosDeUpgrade({ specs })
    .filter((c) => tipo === undefined || c.tipo === tipo)
    .map((c) => ({ nome: textoSeguro(c.nome, 200), tipo: ROTULO_TIPO_PECA[c.tipo], motivo: textoSeguro(c.motivo, 400) }));
  return {
    ok: true,
    dados: {
      pecasDoPc: pecasNoResumo(specs),
      candidatos,
      ...(candidatos.length === 0 ? { observacao: porQueSemCandidato(specs, tipo) } : {}),
    },
  } as const;
}
