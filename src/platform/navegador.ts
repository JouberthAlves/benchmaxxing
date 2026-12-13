import { perfilComBaseId } from '../domain/pecas';
import { migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada } from '../domain/rodada';
import type { Perfil, Rodada } from '../domain/tipos';
import type { FimExportar, PedidoRelatorioPdf, Plataforma } from './plataforma';

const CHAVE = 'benchmaxxing:rodadas';
/** Perfil do usuário (v0.4.0), só no navegador. No desktop vai para o SQLite (platform/electron.ts). */
const CHAVE_PERFIL = 'benchmaxxing.perfil.v1';

/**
 * v0.13.0: a lista crua gravada (sem conferir), ou null quando não dá pra ler (sem localStorage ou JSON
 * quebrado). Crua de propósito: quem grava mexe só na rodada da vez e devolve as outras como estavam.
 */
function lerCruas(): unknown[] | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (!bruto) return [];
    const dado: unknown = JSON.parse(bruto);
    return Array.isArray(dado) ? dado : null;
  } catch {
    return null;
  }
}

/** Rodada que não passa na conferência (editada à mão, de versão velha) fica de fora da lista. */
function conferidas(cruas: readonly unknown[]): Rodada[] {
  return cruas.map(conferirRodada).filter((r): r is Rodada => r !== null);
}

function idDaCrua(crua: unknown): unknown {
  return typeof crua === 'object' && crua !== null ? (crua as { id?: unknown }).id : undefined;
}

/**
 * v0.13.0: grava a rodada (ou tira, com `rodada` null) na lista crua que está no localStorage agora,
 * não numa cópia velha desta aba: assim uma segunda aba aberta não apaga o que a outra salvou nem
 * traz de volta o que ela excluiu. As entradas que esta versão não reconhece ficam como estavam.
 */
export function aplicarNaLista(cruas: readonly unknown[], id: string, rodada: Rodada | null): unknown[] {
  const outras = cruas.filter((c) => idDaCrua(c) !== id);
  return rodada ? [...outras, rodada] : outras;
}

function gravarCruas(cruas: readonly unknown[]): boolean {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(cruas));
    return true;
  } catch {
    // Sem localStorage (modo privado, bloqueado, cheio): fica só em memória.
    return false;
  }
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function iguais(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** v0.13.0: lista em que toda entrada é um objeto com `id` (os jogos acompanhados). */
function listaComId(v: unknown): v is Record<string, unknown>[] {
  return Array.isArray(v) && v.every((e) => ehObjeto(e) && 'id' in e);
}

/**
 * v0.13.0: a lista com id mesclada entrada a entrada: sai o que esta aba tirou, entra o que ela pôs,
 * a entrada que ela mudou vai por cima, e o resto fica como a outra aba gravou (inclusive o que ela pôs
 * ou tirou). Antes a lista ia inteira e um jogo adicionado numa aba sumia quando a outra salvava.
 */
function mesclarListaComId(
  visto: Record<string, unknown>[],
  novo: Record<string, unknown>[],
  gravado: Record<string, unknown>[],
): Record<string, unknown>[] {
  const vistoPorId = new Map(visto.map((e) => [e.id, e]));
  const idsNovos = new Set(novo.map((e) => e.id));
  const saida = gravado.filter((e) => !(vistoPorId.has(e.id) && !idsNovos.has(e.id)));
  for (const e of novo) {
    const i = saida.findIndex((g) => g.id === e.id);
    const antes = vistoPorId.get(e.id);
    if (i >= 0) {
      if (antes === undefined || !iguais(e, antes)) saida[i] = e;
    } else if (antes === undefined) {
      saida.push(e);
    }
    // Esta aba via e não mudou, mas não está mais gravada: a outra aba tirou, e fica fora.
  }
  return saida;
}

/**
 * v0.13.0: junta o perfil novo desta aba com o que está gravado agora. `visto` é o perfil que esta aba
 * conhecia; só o que ela mudou em relação a ele vai por cima de `gravado` (campo a campo, entrando nos
 * objetos; listas com id entrada a entrada, as outras inteiras). Assim outra aba que trocou as iniciais
 * não perde a troca quando esta aba escolhe um tema.
 */
export function mesclarPerfil<T>(visto: T, novo: T, gravado: T): T {
  if (iguais(novo, visto)) return gravado;
  if (listaComId(visto) && listaComId(novo) && listaComId(gravado)) return mesclarListaComId(visto, novo, gravado) as T;
  if (!ehObjeto(visto) || !ehObjeto(novo) || !ehObjeto(gravado)) return novo;
  const saida: Record<string, unknown> = { ...gravado };
  for (const chave of new Set([...Object.keys(novo), ...Object.keys(visto)])) {
    if (iguais(novo[chave], visto[chave])) continue;
    if (!(chave in novo)) delete saida[chave];
    else saida[chave] = mesclarPerfil(visto[chave], novo[chave], gravado[chave]);
  }
  return saida as T;
}

function lerPerfilSalvo(): Perfil | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE_PERFIL);
    if (!bruto) return null;
    const lido = migrarPerfil(JSON.parse(bruto));
    if (!lido) {
      window.localStorage.removeItem(CHAVE_PERFIL);
      return null;
    }
    // Perfil de antes da 0.9.0: as peças que casam com a base pelo nome ganham o `baseId`.
    const perfil = perfilComBaseId(lido);
    if (perfil !== lido) gravarPerfil(perfil);
    return perfil;
  } catch {
    // JSON quebrado ou sem localStorage: descarta e começa do perfil de exemplo.
    return null;
  }
}

function gravarPerfil(perfil: Perfil): boolean {
  try {
    window.localStorage.setItem(CHAVE_PERFIL, JSON.stringify({ ...perfil, versao: VERSAO_PERFIL }));
    return true;
  } catch {
    // Sem localStorage: o perfil fica só em memória enquanto o app estiver aberto.
    return false;
  }
}

/** v0.10.0: o navegador bloqueou a janela do relatório. */
export const ERRO_JANELA_BLOQUEADA =
  'O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.';

/** v0.10.0: o endereço do app em modo relatório (`?relatorio=<id>`, e `&exemplo=1` nos dados de exemplo). */
export function enderecoRelatorioNavegador(atual: string, pedido: PedidoRelatorioPdf): string {
  const u = new URL(atual);
  u.search = '';
  u.hash = '';
  u.searchParams.set('relatorio', pedido.rodadaId);
  if (pedido.exemplo) u.searchParams.set('exemplo', '1');
  return u.href;
}

/** v0.10.0: o .md baixa por um link com Blob (o navegador escolhe a pasta de downloads). */
function baixarTexto(texto: string, nome: string): FimExportar {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  // O download já começou; o endereço do Blob pode ir embora depois.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { ok: true };
}

/**
 * Implementação do navegador (a demonstração): não roda programa, não lê as peças, os arquivos são
 * lidos (v0.8.0) mas o original não é guardado, e rodadas e perfil ficam no localStorage (memória
 * como reserva). v0.10.0: o .md baixa por Blob e o PDF é a impressão do navegador.
 */
export function criarPlataformaNavegador(): Plataforma {
  // v0.13.0: a memória é reserva. Com o localStorage funcionando, toda leitura e gravação parte do
  // que está gravado agora (outra aba pode ter mexido). Se uma gravação falhar, a memória passa a
  // valer até a próxima gravação dar certo, pra nada sumir da lista.
  let cruas: unknown[] = lerCruas() ?? [];
  let rodadasSoEmMemoria = false;
  let perfil: Perfil | null = lerPerfilSalvo();
  let perfilSoEmMemoria = false;
  // O perfil que o app desta aba conhece (o último lido ou salvo): a base da mescla em salvarPerfil.
  let perfilVisto: Perfil | null = perfil;

  function cruasAgora(): unknown[] {
    if (!rodadasSoEmMemoria) cruas = lerCruas() ?? cruas;
    return cruas;
  }

  function perfilAgora(): Perfil | null {
    if (!perfilSoEmMemoria) perfil = lerPerfilSalvo() ?? perfil;
    return perfil;
  }

  function gravarRodadas(id: string, rodada: Rodada | null): void {
    cruas = aplicarNaLista(cruasAgora(), id, rodada);
    rodadasSoEmMemoria = !gravarCruas(cruas);
  }

  // v0.13.0: outra aba do app gravou (o navegador só avisa as outras abas): a cópia em memória acompanha.
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === CHAVE) cruasAgora();
    if (e.key === null || e.key === CHAVE_PERFIL) perfilAgora();
  });

  return {
    tipo: 'navegador',
    async lerArquivo(arquivo) {
      // Os números são lidos de verdade (v0.8.0); o original é que não fica guardado.
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      return { nome: arquivo.name, tamanhoBytes: arquivo.size, bytes, exemplo: true };
    },
    async lerSpecsDoPc() {
      return null;
    },
    async versaoDoWindows() {
      return null;
    },
    async salvarRodada(rodada) {
      // Os arquivos não são guardados no navegador: só a rodada.
      gravarRodadas(rodada.id, rodada);
    },
    async listarRodadas() {
      return conferidas(cruasAgora());
    },
    async excluirRodada(id) {
      gravarRodadas(id, null);
    },
    async lerPerfil() {
      perfilVisto = perfilAgora();
      return perfilVisto;
    },
    async salvarPerfil(novo) {
      const gravado = perfilAgora();
      const base: Perfil = { ...novo, versao: VERSAO_PERFIL };
      // Sem nada gravado (ou sem o que esta aba viu): vale o perfil novo inteiro, como antes.
      const junto = gravado && perfilVisto ? mesclarPerfil(perfilVisto, base, gravado) : base;
      perfil = junto;
      perfilVisto = base;
      perfilSoEmMemoria = !gravarPerfil(junto);
    },
    async exportarMarkdown(texto, nome) {
      try {
        return baixarTexto(texto, nome);
      } catch (erro) {
        console.warn('Não deu pra baixar o .md.', erro);
        return { ok: false, erro: 'Não deu pra baixar o arquivo.' };
      }
    },
    async exportarPdf(pedido) {
      // Antes de qualquer await: o navegador só deixa abrir janela no clique.
      const nova = window.open(enderecoRelatorioNavegador(window.location.href, pedido), '_blank');
      if (!nova) return { ok: false, erro: ERRO_JANELA_BLOQUEADA };
      return { ok: true };
    },
    relatorioPronto(ok) {
      if (!ok) return;
      // Depois que a janela pinta: a impressão do navegador tem o "Salvar como PDF".
      window.setTimeout(() => window.print(), 50);
    },
  };
}
