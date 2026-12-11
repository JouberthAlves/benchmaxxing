/**
 * "O que você mudou?" (v0.8.0, Parte 3): o que a pessoa mudou no PC desde a última rodada, por peça
 * e em texto livre. Serve de contexto pros resumos (0.14.0) e pra reiniciar avisos. Sem DOM e sem
 * Electron: o main confere com `ehMudancas`, a Nova rodada monta com `mudancasDoRascunho`.
 */
import { ehListaDensa, ehObjeto } from './perfil';
import type { Mudancas, PecaAfetada, TipoMudanca } from './tipos';

/** Teto do texto livre de cada mudança. */
export const MAX_DETALHES_MUDANCA = 300;

/** Quantas mudanças uma rodada guarda. */
export const MAX_MUDANCAS = 10;

/** Os tipos, na ordem do Select. `curto` = como aparece na linha da rodada ("Mudou: pasta térmica (GPU)"). */
export const TIPOS_MUDANCA: readonly { id: TipoMudanca; rotulo: string; curto: string }[] = [
  { id: 'pastaTermica', rotulo: 'Pasta térmica', curto: 'pasta térmica' },
  { id: 'disco', rotulo: 'Disco (SSD/HD)', curto: 'disco' },
  { id: 'overclockBios', rotulo: 'Overclock ou ajuste da BIOS', curto: 'overclock ou BIOS' },
  { id: 'driverWindows', rotulo: 'Driver ou Windows', curto: 'driver ou Windows' },
  { id: 'refrigeracao', rotulo: 'Refrigeração ou fans', curto: 'refrigeração ou fans' },
  { id: 'pecaNova', rotulo: 'Peça nova', curto: 'peça nova' },
  { id: 'limpeza', rotulo: 'Limpeza', curto: 'limpeza' },
  { id: 'outro', rotulo: 'Outro', curto: 'outro' },
];

/** As peças, na ordem dos Checkbox. `curto` = como aparece entre parênteses na linha da rodada. */
export const PECAS_AFETADAS: readonly { id: PecaAfetada; rotulo: string; curto: string }[] = [
  { id: 'cpu', rotulo: 'CPU', curto: 'CPU' },
  { id: 'gpu', rotulo: 'GPU', curto: 'GPU' },
  { id: 'disco', rotulo: 'Disco', curto: 'disco' },
  { id: 'ram', rotulo: 'RAM', curto: 'RAM' },
  { id: 'placa', rotulo: 'Placa-mãe', curto: 'placa-mãe' },
  { id: 'fonte', rotulo: 'Fonte', curto: 'fonte' },
  { id: 'fans', rotulo: 'Fans/gabinete', curto: 'fans/gabinete' },
];

export function ehTipoMudanca(v: unknown): v is TipoMudanca {
  return TIPOS_MUDANCA.some((t) => t.id === v);
}

export function ehPecaAfetada(v: unknown): v is PecaAfetada {
  return PECAS_AFETADAS.some((p) => p.id === v);
}

/* ------------------------------------------------------------------ */
/* Rascunho (o que a Nova rodada guarda enquanto a pessoa preenche)    */
/* ------------------------------------------------------------------ */

export interface MudancaRascunho {
  /** Chave da lista na tela (não vai pra rodada). */
  chave: string;
  /** '' = ainda não escolheu. */
  tipo: TipoMudanca | '';
  pecas: PecaAfetada[];
  detalhes: string;
}

export interface MudancasRascunho {
  /** "Nada mudou, só quero medir de novo": esconde a lista e conta como resposta. */
  nadaMudou: boolean;
  itens: MudancaRascunho[];
}

/** Uma mudança nova, em branco. */
export function mudancaEmBranco(): MudancaRascunho {
  return { chave: crypto.randomUUID(), tipo: '', pecas: [], detalhes: '' };
}

/** O rascunho do começo: uma mudança em branco à vista, "Nada mudou" desmarcado. */
export function rascunhoInicial(): MudancasRascunho {
  return { nadaMudou: false, itens: [mudancaEmBranco()] };
}

/** Mudança ainda sem nada preenchido: não conta, nem trava (a pessoa pode ter clicado em "Adicionar" à toa). */
function emBranco(m: MudancaRascunho): boolean {
  return m.tipo === '' && m.pecas.length === 0 && m.detalhes.trim() === '';
}

/** O campo de uma mudança que ainda falta preencher. */
export type CampoQueFalta = 'tipo' | 'pecas' | 'detalhes';

/**
 * O primeiro campo que falta numa mudança (null = completa ou ainda em branco, que não conta). A tela
 * marca esse campo com `aria-invalid` e leva o foco até ele quando o botão está travado.
 */
export function campoQueFalta(m: MudancaRascunho): CampoQueFalta | null {
  if (emBranco(m)) return null;
  if (m.tipo === '') return 'tipo';
  if (m.pecas.length === 0) return 'pecas';
  if (m.tipo === 'outro' && m.detalhes.trim() === '') return 'detalhes';
  return null;
}

/** O que falta numa mudança começada, pra dica do botão (null = está completa). */
function faltaNaMudanca(m: MudancaRascunho, n: number, total: number): string | null {
  const qual = total > 1 ? ` na mudança ${n}` : '';
  switch (campoQueFalta(m)) {
    case 'tipo':
      return `Falta escolher o tipo${qual}.`;
    case 'pecas':
      return `Falta marcar ao menos uma peça afetada${qual}.`;
    case 'detalhes':
      return `No tipo "Outro", escreva os detalhes${qual}.`;
    default:
      return null;
  }
}

export const DICA_SEM_RESPOSTA = "Diga o que mudou, ou marque 'Nada mudou'";

/**
 * O passo 1 pode seguir? Sim com o "Nada mudou" marcado, ou com pelo menos uma mudança com tipo e
 * ao menos uma peça (e, no "Outro", os detalhes). Mudança começada e incompleta trava, com a dica do
 * que falta; mudança em branco é ignorada.
 */
export function respostaDasMudancas(r: MudancasRascunho): { pode: true } | { pode: false; dica: string } {
  if (r.nadaMudou) return { pode: true };
  const comecadas = r.itens.map((m, i) => ({ m, n: i + 1 })).filter(({ m }) => !emBranco(m));
  if (comecadas.length === 0) return { pode: false, dica: DICA_SEM_RESPOSTA };
  for (const { m, n } of comecadas) {
    const falta = faltaNaMudanca(m, n, r.itens.length);
    if (falta) return { pode: false, dica: falta };
  }
  return { pode: true };
}

/**
 * Onde a pessoa tem de mexer pra destravar: a primeira mudança começada e incompleta, com o campo que
 * falta. null = nada começado (vale a primeira mudança ou o "Nada mudou") ou nada faltando.
 */
export function ondeFalta(r: MudancasRascunho): { chave: string; campo: CampoQueFalta } | null {
  if (r.nadaMudou) return null;
  for (const m of r.itens) {
    const campo = campoQueFalta(m);
    if (campo) return { chave: m.chave, campo };
  }
  return null;
}

/**
 * A trava do passo 1 inteira: primeira rodada (o bloco nem aparece) e "Dados de exemplo" (o bloco é
 * demonstração) não travam; nos outros casos vale a resposta das mudanças.
 */
export function passo1PodeSeguir(
  r: MudancasRascunho,
  contexto: { primeira: boolean; exemplo: boolean },
): { pode: true } | { pode: false; dica: string } {
  if (contexto.primeira || contexto.exemplo) return { pode: true };
  return respostaDasMudancas(r);
}

function pecasEmOrdem(pecas: readonly PecaAfetada[]): PecaAfetada[] {
  return PECAS_AFETADAS.map((p) => p.id).filter((id) => pecas.includes(id));
}

/**
 * O rascunho → `Mudancas` da rodada (null = ainda sem resposta válida). Na primeira rodada, sempre a
 * "linha de base". Detalhes sem espaço nas pontas e no teto; vazio sai.
 */
export function mudancasDoRascunho(r: MudancasRascunho, primeira: boolean): Mudancas | null {
  if (primeira) return { tipo: 'linhaDeBase' };
  if (!respostaDasMudancas(r).pode) return null;
  if (r.nadaMudou) return { tipo: 'nada' };
  const itens = r.itens
    .filter((m) => !emBranco(m))
    .slice(0, MAX_MUDANCAS)
    .flatMap((m) => {
      if (m.tipo === '') return [];
      const detalhes = m.detalhes.trim().slice(0, MAX_DETALHES_MUDANCA);
      return [{ tipo: m.tipo, pecas: pecasEmOrdem(m.pecas), ...(detalhes ? { detalhes } : {}) }];
    });
  return itens.length > 0 ? { tipo: 'lista', itens } : null;
}

/** O que a Nova rodada decide com o "O que você mudou?" (ver `mudancasDaTela`). */
export interface MudancasNaTela {
  /** Primeira rodada: com dados reais, nenhuma salva; com "Dados de exemplo", o seletor do exemplo. */
  primeira: boolean;
  /** O bloco aparece no passo 1 (não aparece na primeira rodada). */
  mostrarBloco: boolean;
  /** A trava do "Continuar para a bateria" e do "Salvar rodada". */
  trava: { pode: true } | { pode: false; dica: string };
  /** O que vai pra rodada ao salvar (null = não salva: falta resposta, ou são os dados de exemplo). */
  paraSalvar: Mudancas | null;
}

/**
 * Tudo o que a Nova rodada decide com o bloco, num lugar só: a trava dos dois botões e o que é salvo
 * vêm da mesma "primeira rodada", então não discordam. `salvas` = rodadas reais salvas; com
 * `exemplo`, a primeira rodada é a do seletor (`cenarioExemplo`), o bloco não trava e nada é salvo.
 */
export function mudancasDaTela(e: {
  salvas: number;
  exemplo: boolean;
  cenarioExemplo: 'primeira' | 'seguinte';
  rascunho: MudancasRascunho;
}): MudancasNaTela {
  const primeira = e.exemplo ? e.cenarioExemplo === 'primeira' : e.salvas === 0;
  const trava = passo1PodeSeguir(e.rascunho, { primeira, exemplo: e.exemplo });
  const paraSalvar = e.exemplo || !trava.pode ? null : mudancasDoRascunho(e.rascunho, primeira);
  return { primeira, mostrarBloco: !primeira, trava, paraSalvar };
}

/* ------------------------------------------------------------------ */
/* Conferência                                                         */
/* ------------------------------------------------------------------ */

function ehItem(v: unknown): boolean {
  if (!ehObjeto(v) || !ehTipoMudanca(v.tipo)) return false;
  const { pecas, detalhes } = v;
  if (!ehListaDensa(pecas) || pecas.length === 0 || pecas.length > PECAS_AFETADAS.length) return false;
  if (!pecas.every(ehPecaAfetada) || new Set(pecas).size !== pecas.length) return false;
  if (detalhes !== undefined && (typeof detalhes !== 'string' || detalhes.length > MAX_DETALHES_MUDANCA)) return false;
  // "Outro" sem dizer o quê não diz nada.
  return v.tipo !== 'outro' || (typeof detalhes === 'string' && detalhes.trim() !== '');
}

/** Confere as mudanças de uma rodada que chega de fora (renderer, banco ou arquivo). */
export function ehMudancas(v: unknown): v is Mudancas {
  if (!ehObjeto(v)) return false;
  if (v.tipo === 'linhaDeBase' || v.tipo === 'nada') return true;
  if (v.tipo !== 'lista') return false;
  const { itens } = v;
  return ehListaDensa(itens) && itens.length >= 1 && itens.length <= MAX_MUDANCAS && itens.every(ehItem);
}

/** Cópia só com os campos conhecidos (quem chama já conferiu com `ehMudancas`). */
export function limparMudancas(m: Mudancas): Mudancas {
  if (m.tipo !== 'lista') return { tipo: m.tipo };
  return {
    tipo: 'lista',
    itens: m.itens.map((i) => ({
      tipo: i.tipo,
      pecas: [...i.pecas],
      ...(i.detalhes === undefined ? {} : { detalhes: i.detalhes }),
    })),
  };
}

/**
 * As mudanças como a rodada nova guarda (`montarRodada`): detalhes sem espaço nas pontas e no teto
 * (vazio sai), peças sem repetir e na ordem da tela, no máximo 10 mudanças.
 */
export function normalizarMudancas(m: Mudancas): Mudancas {
  if (m.tipo !== 'lista') return { tipo: m.tipo };
  return {
    tipo: 'lista',
    itens: m.itens.slice(0, MAX_MUDANCAS).map((i) => {
      const detalhes = (i.detalhes ?? '').trim().slice(0, MAX_DETALHES_MUDANCA);
      return { tipo: i.tipo, pecas: pecasEmOrdem(i.pecas), ...(detalhes ? { detalhes } : {}) };
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Texto (aba Rodadas e Comparar)                                      */
/* ------------------------------------------------------------------ */

function curtoDoTipo(t: TipoMudanca): string {
  return TIPOS_MUDANCA.find((x) => x.id === t)?.curto ?? t;
}

function curtoDaPeca(p: PecaAfetada): string {
  return PECAS_AFETADAS.find((x) => x.id === p)?.curto ?? p;
}

/**
 * "Mudou: pasta térmica (GPU), driver ou Windows (GPU)" / "Nada mudou" / "Linha de base". Com
 * `comDetalhes` (Comparar), cada mudança leva o texto livre: "Mudou: pasta térmica (GPU): MX-6;
 * limpeza (fans/gabinete)". Rodada antiga, sem `mudancas`: null.
 */
export function textoMudancas(m: Mudancas | undefined, comDetalhes = false): string | null {
  if (!m) return null;
  if (m.tipo === 'linhaDeBase') return 'Linha de base';
  if (m.tipo === 'nada') return 'Nada mudou';
  const partes = m.itens.map((i) => {
    const base = `${curtoDoTipo(i.tipo)} (${i.pecas.map(curtoDaPeca).join(', ')})`;
    return comDetalhes && i.detalhes ? `${base}: ${i.detalhes}` : base;
  });
  const comTexto = comDetalhes && m.itens.some((i) => i.detalhes);
  return `Mudou: ${partes.join(comTexto ? '; ' : ', ')}`;
}
