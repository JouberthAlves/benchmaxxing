import { perfilComBaseId } from '../domain/pecas';
import { migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada } from '../domain/rodada';
import type { Perfil, Rodada } from '../domain/tipos';
import type { FimExportar, PedidoRelatorioPdf, Plataforma } from './plataforma';

const CHAVE = 'benchmaxxing:rodadas';
/** Perfil do usuário (v0.4.0), só no navegador. No desktop vai para o SQLite (platform/electron.ts). */
const CHAVE_PERFIL = 'benchmaxxing.perfil.v1';

function lerSalvas(): Rodada[] {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (!bruto) return [];
    const dado: unknown = JSON.parse(bruto);
    if (!Array.isArray(dado)) return [];
    // Rodada que não passa na conferência (editada à mão, de versão velha) fica de fora.
    return dado.map(conferirRodada).filter((r): r is Rodada => r !== null);
  } catch {
    return [];
  }
}

function gravarSalvas(rodadas: Rodada[]): void {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(rodadas));
  } catch {
    // Sem localStorage (modo privado, bloqueado): fica só em memória.
  }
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

function gravarPerfil(perfil: Perfil): void {
  try {
    window.localStorage.setItem(CHAVE_PERFIL, JSON.stringify({ ...perfil, versao: VERSAO_PERFIL }));
  } catch {
    // Sem localStorage: o perfil fica só em memória enquanto o app estiver aberto.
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
  let salvas: Rodada[] = lerSalvas();
  let perfil: Perfil | null = lerPerfilSalvo();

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
      salvas = [...salvas.filter((r) => r.id !== rodada.id), rodada];
      gravarSalvas(salvas);
    },
    async listarRodadas() {
      return [...salvas];
    },
    async excluirRodada(id) {
      salvas = salvas.filter((r) => r.id !== id);
      gravarSalvas(salvas);
    },
    async lerPerfil() {
      return perfil;
    },
    async salvarPerfil(novo) {
      perfil = { ...novo, versao: VERSAO_PERFIL };
      gravarPerfil(novo);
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
