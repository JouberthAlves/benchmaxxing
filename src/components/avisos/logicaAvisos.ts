/**
 * v0.14.0: a lógica do painel "Avisos desta rodada" (Nota) e do selo de avisos (Rodadas), em funções
 * puras: o que cada classe oferece, a lista com o "ver mais" e os dispensados, a linha de quando não há
 * aviso, o selo com a contagem e os textos das dicas com IA. A tela só desenha o que sai daqui.
 */
import { MAX_AVISOS_VISIVEIS, separarDispensados, type Aviso, type ClasseAviso, type GravidadeAviso } from '../../domain/avisos';
import { avisosDaRodadaNoApp } from '../../domain/avisos/entrada';
import { BASE, type BaseDePecas } from '../../domain/base';
import { fmtDataHora } from '../../domain/formato';
import { isoLocal } from '../../domain/rodada';
import { ID_RAM_DOIS_PENTES } from '../../domain/ia/candidatos';
import type { CandidatoUpgrade } from '../../domain/ia/pedido';
import { PROVEDORES_IA, provedorDasDicas } from '../../domain/ia/provedor';
import type {
  AvisoDispensado,
  ConfiancaIa,
  DicasIa,
  PecaGargalo,
  ProvedorIa,
  RespostaIa,
  Rodada,
  SpecsPerfil,
} from '../../domain/tipos';
import type { FimDicasIa, StatusIa } from '../../platform/plataforma';

/** v0.14.0: o que cada classe quer dizer, na etiqueta do aviso. */
export const ROTULO_CLASSE: Readonly<Record<ClasseAviso, string>> = {
  A: 'validade da rodada',
  B: 'condição do PC',
  C: 'risco ao hardware',
};

export const ROTULO_GRAVIDADE: Readonly<Record<GravidadeAviso, string>> = {
  media: 'atenção',
  grave: 'grave',
};

export const ROTULO_CONFIANCA: Readonly<Record<ConfiancaIa, string>> = {
  alta: 'confiança alta',
  media: 'confiança média',
  baixa: 'confiança baixa',
};

export const ROTULO_GARGALO: Readonly<Record<PecaGargalo, string>> = {
  cpu: 'Processador',
  gpu: 'Placa de vídeo',
  ram: 'Memória RAM',
  disco: 'Disco',
  fonte: 'Fonte',
  placa: 'Placa-mãe',
  refrigeracao: 'Refrigeração',
};

/**
 * v0.14.0: os avisos de cada rodada da lista (já ordenados), com a anterior do mesmo PC procurada na
 * própria lista e as peças de reserva (as do perfil, ou as do PC de exemplo) pras rodadas antigas.
 */
export function avisosPorRodada(
  rodadas: readonly Rodada[],
  pecas: SpecsPerfil,
  base: BaseDePecas = BASE,
): ReadonlyMap<string, Aviso[]> {
  return new Map(rodadas.map((r) => [r.id, avisosDaRodadaNoApp(r, rodadas, pecas, base)]));
}

/* ------------------------------------------------------------------ */
/* Os botões de cada aviso                                             */
/* ------------------------------------------------------------------ */

/**
 * v0.14.0: o que o aviso oferece. A: "Usar mesmo assim" (grava a ressalva na rodada) ou, já aceito, só a
 * marca. B: "Já sei, não avisar de novo neste PC" (grava a dispensa no perfil). C: "Entendi" (só recolhe
 * na tela; volta em toda rodada em que o sinal existir).
 */
export type AcaoAviso = 'usar-mesmo-assim' | 'aceito' | 'dispensar' | 'entendi';

export function acaoDoAviso(aviso: Pick<Aviso, 'id' | 'classe'>, ressalvas: readonly string[] | undefined): AcaoAviso {
  if (aviso.classe === 'A') return ressalvas?.includes(aviso.id) ? 'aceito' : 'usar-mesmo-assim';
  return aviso.classe === 'B' ? 'dispensar' : 'entendi';
}

export const ROTULO_ACAO: Readonly<Record<Exclude<AcaoAviso, 'aceito'>, string>> = {
  'usar-mesmo-assim': 'Usar mesmo assim',
  dispensar: 'Já sei, não avisar de novo neste PC',
  entendi: 'Entendi',
};

/* ------------------------------------------------------------------ */
/* A lista do painel                                                   */
/* ------------------------------------------------------------------ */

export interface ListaDoPainel {
  /** Os que aparecem agora (no máximo 5 sem o "ver mais"), na ordem: classe C, grave, média. */
  mostrados: Aviso[];
  /** Quantos ficam no "ver mais" (0 = sem o botão). */
  escondidos: number;
  /** Os dispensados neste PC (o "dispensados (N)" recolhido). */
  dispensados: Aviso[];
}

/**
 * v0.14.0: a lista do painel: os avisos que valem (sem os dispensados que ainda valem), cortados em 5
 * sem o "ver mais", e os dispensados à parte. `avisos` já vem ordenado (`avisosDaRodada`).
 */
export function listaDoPainel(
  avisos: readonly Aviso[],
  dispensas: readonly AvisoDispensado[] | undefined,
  rodada: Rodada,
  rodadas: readonly Rodada[],
  verMais: boolean,
): ListaDoPainel {
  const { visiveis, dispensados } = separarDispensados(avisos, dispensas, rodada, rodadas);
  const mostrados = verMais ? visiveis : visiveis.slice(0, MAX_AVISOS_VISIVEIS);
  return { mostrados, escondidos: visiveis.length - mostrados.length, dispensados };
}

/** v0.14.0: o rótulo do "ver mais" ("Ver mais 2 avisos"). */
export function rotuloVerMais(escondidos: number): string {
  return `Ver mais ${escondidos} ${escondidos === 1 ? 'aviso' : 'avisos'}`;
}

/**
 * v0.14.0: a linha positiva do painel quando nenhum aviso aparece. Com dispensados, diz que não há
 * nada novo (eles continuam no "dispensados (N)").
 */
export function linhaSemAvisos(dispensados: number): string {
  if (dispensados > 0) return 'Nada novo nesta rodada: só os avisos que você já dispensou neste PC.';
  return 'Nenhum aviso nesta rodada: as temperaturas, as condições e as peças ficaram dentro do esperado.';
}

/** v0.14.0: o rótulo do "dispensados (N)". */
export function rotuloDispensados(n: number): string {
  return `Dispensados (${n})`;
}

/* ------------------------------------------------------------------ */
/* O selo da lista de rodadas                                          */
/* ------------------------------------------------------------------ */

export interface SeloAvisos {
  /** "1 aviso", "3 avisos". */
  texto: string;
  /** Algum é grave ou da classe C (o selo fica na cor de erro). */
  grave: boolean;
  /** O nome acessível e a dica do selo ("3 avisos nesta rodada, 1 grave"). */
  titulo: string;
}

/**
 * v0.14.0: o selo de Rodadas com a contagem dos avisos que aparecem na Nota (sem os dispensados).
 * Nenhum: null (sem selo).
 */
export function seloDeAvisos(visiveis: readonly Pick<Aviso, 'classe' | 'gravidade'>[]): SeloAvisos | null {
  const n = visiveis.length;
  if (n === 0) return null;
  const graves = visiveis.filter((a) => a.classe === 'C' || a.gravidade === 'grave').length;
  const texto = `${n} ${n === 1 ? 'aviso' : 'avisos'}`;
  const extra = graves === 0 ? '' : `, ${graves} ${graves === 1 ? 'grave' : 'graves'}`;
  return { texto, grave: graves > 0, titulo: `${texto} nesta rodada${extra}` };
}

/** v0.14.0: o selo de uma rodada da lista: os avisos dela sem os dispensados que ainda valem. */
export function seloDaRodada(
  avisos: readonly Aviso[],
  dispensas: readonly AvisoDispensado[] | undefined,
  rodada: Rodada,
  rodadas: readonly Rodada[],
): SeloAvisos | null {
  return seloDeAvisos(separarDispensados(avisos, dispensas, rodada, rodadas).visiveis);
}

/* ------------------------------------------------------------------ */
/* Dicas com IA                                                        */
/* ------------------------------------------------------------------ */

/**
 * v0.14.0: o que o painel mostra das dicas com IA. `oculto`: no navegador (sem `iaStatus`), nada.
 * `exemplo`: com os dados de exemplo (agente: não se paga dica de rodada de mentira). `carregando`: o
 * status ainda não veio. `sem-chave`: a linha pra Configurações. `com-chave`: o botão e as dicas.
 */
export type ModoIa = 'oculto' | 'exemplo' | 'carregando' | 'sem-chave' | 'com-chave';

export function modoIa(p: { temIa: boolean; exemplo: boolean; status: StatusIa | null }): ModoIa {
  if (!p.temIa) return 'oculto';
  if (p.exemplo) return 'exemplo';
  if (!p.status) return 'carregando';
  return p.status.chaveSalva ? 'com-chave' : 'sem-chave';
}

/**
 * v0.14.0: as dicas que vão pra rodada (`dicasIa`) a partir do fim do pedido que deu certo; a data na hora
 * local com o fuso (como a da rodada), pro "às 21:40" sair na hora de quem pediu. v0.15.0: e o provedor.
 */
export function dicasDoFim(fim: Extract<FimDicasIa, { ok: true }>, agora: Date): DicasIa {
  return { modelo: fim.modelo, data: isoLocal(agora), resposta: fim.resposta, provedor: fim.provedor };
}

/** v0.14.0: a rodada com as dicas guardadas ("Pedir de novo" troca as de antes). */
export function rodadaComDicas<R extends Rodada>(rodada: R, dicas: DicasIa): R {
  return { ...rodada, dicasIa: dicas };
}

/** v0.15.0: o artigo de cada provedor nas frases ("a OpenAI", "o Google"). */
const ARTIGO_PROVEDOR: Readonly<Record<ProvedorIa, 'a' | 'o'>> = { anthropic: 'a', openai: 'a', google: 'o' };

/** v0.15.0: o nome do provedor na tela com o artigo ("a OpenAI (GPT)", "o Google (Gemini)"). */
export function oProvedor(p: ProvedorIa): string {
  return `${ARTIGO_PROVEDOR[p]} ${PROVEDORES_IA[p].nome}`;
}

/** v0.15.0: a empresa com a preposição ("da Anthropic", "do Google"). */
export function daEmpresa(p: ProvedorIa): string {
  return `${ARTIGO_PROVEDOR[p] === 'a' ? 'da' : 'do'} ${PROVEDORES_IA[p].empresa}`;
}

/**
 * v0.15.0: o nome do modelo pra tela: o da tabela quando é o modelo padrão do provedor ("Claude Opus
 * 5.5"); outro (o fallback do servidor, um modelo que mudou), o id como veio.
 */
export function nomeDoModelo(p: ProvedorIa, modelo: string): string {
  return modelo === PROVEDORES_IA[p].modelo ? PROVEDORES_IA[p].nomeModelo : modelo;
}

/**
 * v0.14.0: a linha de baixo das dicas: o modelo e quando. v0.15.0: e de quem ("Resposta de Claude Opus
 * 5.5 (Anthropic), 13/12/2026 às 21:40."); as da 0.14.0, sem o provedor, foram da Anthropic.
 */
export function textoDasDicas(d: Pick<DicasIa, 'modelo' | 'data' | 'provedor'>): string {
  const p = provedorDasDicas(d);
  return `Resposta de ${nomeDoModelo(p, d.modelo)} (${PROVEDORES_IA[p].empresa}), ${fmtDataHora(d.data)}.`;
}

/** v0.15.0: a linha sem chave, antes do botão "Configurações" (a frase termina com ele e um ponto). */
export function textoSemChaveDicas(p: ProvedorIa): string {
  return `Pra pedir dicas sobre esta rodada com ${oProvedor(p)}, a IA escolhida, salve a chave ${daEmpresa(p)} em`;
}

/** v0.15.0: a linha de antes do primeiro pedido: o que a IA faz, quem responde e quem cobra. */
export function textoComChaveDicas(p: ProvedorIa): string {
  const info = PROVEDORES_IA[p];
  return `A IA lê os números desta rodada, os avisos e as peças e diz o que fazer primeiro. Usa ${oProvedor(p)}, modelo ${info.nomeModelo}, e cobra na sua conta ${daEmpresa(p)}: uns centavos por dica.`;
}

/**
 * v0.15.0: as dicas guardadas são de outro provedor que o escolhido agora: a linha que diz que o "Pedir
 * de novo" vai pro escolhido. Do mesmo: null.
 */
export function textoOutroProvedor(dicas: Pick<DicasIa, 'provedor'>, atual: ProvedorIa): string | null {
  const de = provedorDasDicas(dicas);
  if (de === atual) return null;
  return `Estas dicas vieram ${daEmpresa(de)}. "Pedir de novo" usa ${oProvedor(atual)}, a IA escolhida agora nas Configurações.`;
}

/**
 * v0.14.0: o nome do upgrade que a IA escolheu: o do candidato enviado (o mesmo id); senão, o da peça na
 * base; a RAM em dois pentes, "Dois pentes de RAM"; nada disso: o próprio id.
 */
export function nomeDoUpgrade(
  id: string,
  candidatos: readonly Pick<CandidatoUpgrade, 'id' | 'nome'>[],
  base?: Pick<BaseDePecas, 'cpus' | 'gpus' | 'discos'>,
): string {
  const c = candidatos.find((x) => x.id === id);
  if (c) return c.nome;
  if (id === ID_RAM_DOIS_PENTES) return 'Dois pentes de RAM';
  const naBase = base && [...base.cpus, ...base.gpus, ...base.discos].find((p) => p.id === id);
  return naBase ? naBase.nome : id;
}

/** v0.14.0: a resposta tem algo pra mostrar? (Sem itens, sem gargalo e sem upgrade: a frase de "nada a dizer".) */
export function respostaVazia(r: RespostaIa): boolean {
  return r.itens.length === 0 && r.gargalo === null && r.upgrade === null;
}

/** v0.14.0: a frase de quando a resposta veio sem nada (a IA não achou o que dizer). */
export const TEXTO_RESPOSTA_VAZIA = 'A IA não achou nada a melhorar nesta rodada.';

/** v0.14.0: a frase quando a dica chegou mas não deu pra guardar na rodada (ela fica só nesta tela). */
export const TEXTO_DICA_NAO_GUARDADA =
  'A dica chegou, mas não deu pra guardar na rodada: ela fica só até você sair desta tela.';

/**
 * v0.14.0: com os dados de exemplo os botões não salvam nada: a linha de status diz o que aconteceria
 * numa rodada de verdade.
 */
export const TEXTO_EXEMPLO_ACAO = {
  'usar-mesmo-assim': 'Exemplo: nada foi salvo. Numa rodada sua, ela ficaria marcada como "rodada com ressalva".',
  dispensar: 'Exemplo: nada foi salvo. No seu PC, o aviso iria pro "dispensados" e só voltaria se piorasse.',
  'avisar-de-novo': 'Exemplo: nada foi salvo. No seu PC, o aviso voltaria pra lista.',
} as const;

/** O prefixo que o Electron põe no erro de um `ipcRenderer.invoke` ("Error invoking remote method 'x': Error: "). */
const PREFIXO_IPC = /^Error invoking remote method '[^']*':\s*(?:[A-Za-z]*Error:\s*)?/;

/**
 * v0.14.0: a frase de um erro pra tela: a mensagem do `Error` (sem o prefixo do IPC do Electron) ou, sem
 * mensagem, a `padrao`.
 */
export function mensagemDeErro(erro: unknown, padrao: string): string {
  if (!(erro instanceof Error)) return padrao;
  const texto = erro.message.replace(PREFIXO_IPC, '').trim();
  return texto === '' ? padrao : texto;
}
