/**
 * v0.14.0: a resposta das dicas com IA e a conferência dela. Sem a base de peças, sem DOM e sem
 * Electron: o processo principal confere a resposta do modelo (`validarRespostaIa`) e a rodada confere
 * as dicas guardadas (`ehDicasIa`).
 */
import { ehListaDensa, ehObjeto } from '../perfil';
import type { ConfiancaIa, DicasIa, ItemDicaIa, PecaGargalo, RespostaIa } from '../tipos';
import { ehProvedorIa } from './provedor';

export type { ConfiancaIa, DicasIa, ItemDicaIa, PecaGargalo, RespostaIa } from '../tipos';

/** v0.14.0: os tetos da resposta (o que passa disso vira erro, não é cortado). */
export const LIMITES_IA = {
  itens: 3,
  titulo: 100,
  /** Cada um de viu, porque e fazer. */
  texto: 600,
  explicacaoGargalo: 600,
  motivoUpgrade: 600,
  /** O id de um candidato (os da base têm menos de 80). */
  idCandidato: 80,
  /** O nome do modelo guardado nas dicas ("claude-opus-5-5", "gpt-6.3-astra", "gemini-4-carbon"). */
  modelo: 80,
} as const;

export const CONFIANCAS_IA: readonly ConfiancaIa[] = ['alta', 'media', 'baixa'];

export const PECAS_GARGALO: readonly PecaGargalo[] = ['cpu', 'gpu', 'ram', 'disco', 'fonte', 'placa', 'refrigeracao'];

/** v0.14.0: a mensagem de erro de toda resposta que não passa (a tela mostra esta frase). */
export const ERRO_FORMATO_IA = 'A IA respondeu fora do formato esperado. Tente pedir de novo.';

export type ValidacaoIa = { ok: true; resposta: RespostaIa } | { ok: false; erro: string };

/** Data ISO (AAAA-MM-DD, com hora e fuso opcionais), como as da rodada. */
const DATA_ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/** Texto com algo além de espaço, já sem os espaços das pontas, até `max`; senão null. */
function texto(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t !== '' && t.length <= max ? t : null;
}

function item(v: unknown): ItemDicaIa | null {
  if (!ehObjeto(v)) return null;
  const titulo = texto(v.titulo, LIMITES_IA.titulo);
  const viu = texto(v.viu, LIMITES_IA.texto);
  const porque = texto(v.porque, LIMITES_IA.texto);
  const fazer = texto(v.fazer, LIMITES_IA.texto);
  const confianca = CONFIANCAS_IA.includes(v.confianca as ConfiancaIa) ? (v.confianca as ConfiancaIa) : null;
  if (!titulo || !viu || !porque || !fazer || !confianca) return null;
  return { titulo, viu, porque, fazer, confianca };
}

/**
 * A resposta conferida e limpa, ou null. `idsAceitos` = os ids dos candidatos enviados; null = qualquer
 * id curto (as dicas já guardadas, conferidas sem a lista).
 */
function respostaLimpa(v: unknown, idsAceitos: ReadonlySet<string> | null): RespostaIa | null {
  if (!ehObjeto(v) || !ehListaDensa(v.itens) || v.itens.length > LIMITES_IA.itens) return null;
  const itens: ItemDicaIa[] = [];
  for (const x of v.itens) {
    const i = item(x);
    if (!i) return null;
    itens.push(i);
  }
  let gargalo: RespostaIa['gargalo'] = null;
  if (v.gargalo !== null) {
    if (!ehObjeto(v.gargalo) || !PECAS_GARGALO.includes(v.gargalo.peca as PecaGargalo)) return null;
    const explicacao = texto(v.gargalo.explicacao, LIMITES_IA.explicacaoGargalo);
    if (!explicacao) return null;
    gargalo = { peca: v.gargalo.peca as PecaGargalo, explicacao };
  }
  let upgrade: RespostaIa['upgrade'] = null;
  if (v.upgrade !== null) {
    if (!ehObjeto(v.upgrade)) return null;
    const id = texto(v.upgrade.id, LIMITES_IA.idCandidato);
    const motivo = texto(v.upgrade.motivo, LIMITES_IA.motivoUpgrade);
    if (!id || !motivo || (idsAceitos !== null && !idsAceitos.has(id))) return null;
    upgrade = { id, motivo };
  }
  return { itens, gargalo, upgrade };
}

/**
 * v0.14.0: confere a resposta do modelo (o texto JSON da saída estruturada, ou o objeto já lido): no
 * máximo 3 itens com título, viu, porque, fazer e confiança; textos com teto; o gargalo com a peça e a
 * explicação, ou null; o upgrade só com o id de um dos `candidatos` enviados, ou null. Campos a mais
 * ficam de fora. O que não passa vira `{ ok: false }` com a frase pra tela.
 */
export function validarRespostaIa(json: unknown, candidatos: readonly (string | { id: string })[]): ValidacaoIa {
  let dado = json;
  if (typeof json === 'string') {
    try {
      dado = JSON.parse(json);
    } catch {
      return { ok: false, erro: ERRO_FORMATO_IA };
    }
  }
  const ids = new Set(candidatos.map((c) => (typeof c === 'string' ? c : c.id)));
  const resposta = respostaLimpa(dado, ids);
  return resposta ? { ok: true, resposta } : { ok: false, erro: ERRO_FORMATO_IA };
}

/** v0.14.0: a forma da resposta guardada (sem a lista de candidatos: o upgrade vale com qualquer id curto). */
export function ehRespostaIa(v: unknown): v is RespostaIa {
  return respostaLimpa(v, null) !== null;
}

/**
 * v0.14.0: as dicas guardadas na rodada: o modelo, a data ISO e a resposta (`ehRespostaIa`). v0.15.0: e
 * o provedor, opcional (sem ele, as da 0.14.0: Anthropic); um provedor desconhecido (de um app mais novo)
 * recusa as dicas, que saem da rodada e podem ser pedidas de novo.
 */
export function ehDicasIa(v: unknown): v is DicasIa {
  return (
    ehObjeto(v) &&
    texto(v.modelo, LIMITES_IA.modelo) !== null &&
    typeof v.data === 'string' &&
    DATA_ISO.test(v.data) &&
    (v.provedor === undefined || ehProvedorIa(v.provedor)) &&
    ehRespostaIa(v.resposta)
  );
}

/**
 * v0.14.0: cópia só com os campos das dicas (quem chama já conferiu com `ehDicasIa`). v0.15.0: o
 * provedor vai junto quando tem; sem ele continua sem (o `provedorDasDicas` lê como Anthropic).
 */
export function limparDicasIa(d: DicasIa): DicasIa {
  const r = respostaLimpa(d.resposta, null) as RespostaIa;
  return {
    modelo: d.modelo.trim(),
    data: d.data,
    resposta: r,
    ...(d.provedor === undefined ? {} : { provedor: d.provedor }),
  };
}
