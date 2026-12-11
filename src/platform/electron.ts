import { ehFonteDeFps } from '../domain/fontesFps';
import { perfilComBaseId, specsComBase } from '../domain/pecas';
import { ehSpecsPerfil, migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada } from '../domain/rodada';
import type { Perfil, Rodada } from '../domain/tipos';
import { arquivoAchado, conferirAchados } from './achados';
import type { Plataforma } from './plataforma';
import {
  ERRO_FURMARK,
  MAX_TEXTO_CONDICAO,
  type ArquivoAchadoDaRodada,
  type ArquivoDaRodada,
  type CondicoesDoPc,
  type FimExportar,
  type FimFurmark,
  type LeituraDoPc,
  type PonteBenchmaxxing,
  type StatusFurmark,
} from './ponte';

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** v0.9.1: o status do FurMark 2 que veio da ponte, conferido. */
export function conferirStatusFurmark(v: unknown): StatusFurmark {
  if (!ehObjeto(v) || v.instalado !== true) return { instalado: false, caminho: null };
  const caminho = typeof v.caminho === 'string' && v.caminho !== '' && v.caminho.length <= 1024 ? v.caminho : null;
  return { instalado: true, caminho };
}

/** v0.9.1: o fim do "Rodar pelo app" que veio da ponte, conferido (o `_scores.csv` só com a forma certa). */
export function conferirFimFurmark(v: unknown): FimFurmark {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_FURMARK };
  if (v.ok === true) {
    const arquivo = arquivoAchado(v.arquivo);
    return arquivo ? { ok: true, arquivo } : { ok: false, erro: ERRO_FURMARK };
  }
  if (v.cancelado === true) return { ok: false, cancelado: true };
  return { ok: false, erro: typeof v.erro === 'string' && v.erro !== '' ? v.erro.slice(0, 300) : ERRO_FURMARK };
}

/** v0.9.1: o plano de energia e o driver que vieram da ponte, conferidos (texto curto ou null). */
export function conferirCondicoes(v: unknown): CondicoesDoPc {
  const curto = (x: unknown): string | null =>
    typeof x === 'string' && x.trim() !== '' && x.length <= MAX_TEXTO_CONDICAO ? x.trim() : null;
  if (!ehObjeto(v)) return { planoEnergia: null, driverGpu: null };
  return { planoEnergia: curto(v.planoEnergia), driverGpu: curto(v.driverGpu) };
}

/** v0.10.0: quando a exportação falha sem dizer por quê. */
export const ERRO_EXPORTAR = 'Não deu pra exportar. Tente de novo.';

/** v0.10.0: o fim de um "Exportar" que veio da ponte, conferido (erro só como texto curto). */
export function conferirFimExportar(v: unknown): FimExportar {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_EXPORTAR };
  if (v.ok === true) return { ok: true };
  if (v.cancelado === true) return { ok: false, cancelado: true };
  return { ok: false, erro: typeof v.erro === 'string' && v.erro !== '' ? v.erro.slice(0, 300) : ERRO_EXPORTAR };
}

/**
 * Plataforma do desktop. v0.6.0: o perfil vai e volta do SQLite pela ponte do preload, nunca pelo
 * localStorage. v0.7.0: rodadas salvas de verdade (banco + pasta com os originais) e as peças lidas
 * do Windows. O renderer não confia no que vem da ponte: confere perfil, rodadas e peças.
 * v0.8.0: tutoriais (site oficial, pasta do log, "Abrir a pasta") e os arquivos achados pela procura.
 * v0.9.1: o FurMark 2 rodando pelo app (status, rodar, cancelar), com a resposta conferida, e o
 * plano de energia e o driver da GPU lidos do Windows.
 * v0.10.0: exportar o relatório (PDF e .md) pelo diálogo de salvar do processo principal.
 * v0.11.0: o link das fontes do FPS estimado (só a lista fixa de domínios).
 */
export function criarPlataformaElectron(ponte: PonteBenchmaxxing): Plataforma {
  // Reserva em memória: se a ponte falhar, o app segue com o último perfil que conhece.
  let perfil: Perfil | null = null;
  // Uma leitura das peças por abertura (o processo principal também guarda a dele). Leitura que
  // falhou (`specs: null`) não fica guardada: a próxima tenta de novo, como no processo principal.
  let leitura: Promise<LeituraDoPc | null> | null = null;
  // A versão do Windows chega junto com qualquer leitura, até a que falhou nas peças.
  let windows: string | null = null;
  // v0.8.0: o `File` montado com os bytes de um arquivo achado lembra o caminho dele no disco: ao
  // salvar, o original vai pra pasta da rodada por esse caminho (não há arquivo solto pra o preload).
  const caminhosAchados = new WeakMap<File, string>();

  function lerOPc(): Promise<LeituraDoPc | null> {
    if (leitura) return leitura;
    const atual: Promise<LeituraDoPc | null> = ponte.lerSpecsDoPc().then(
      (lido) => {
        if (typeof lido?.windows === 'string' && lido.windows.length <= 200) windows = lido.windows;
        if (!lido || lido.specs === null) leitura = null;
        return lido;
      },
      (erro: unknown) => {
        console.warn('Não deu pra ler as peças do PC.', erro);
        leitura = null;
        return null;
      },
    );
    leitura = atual;
    return atual;
  }

  return {
    tipo: 'desktop',
    async lerArquivo(arquivo) {
      // Os números saem dos leitores (v0.8.0, no renderer); o original vai pra pasta da rodada ao salvar.
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      return { nome: arquivo.name, tamanhoBytes: arquivo.size, bytes, exemplo: false };
    },
    async lerSpecsDoPc() {
      const lido = await lerOPc();
      if (!lido || !ehSpecsPerfil(lido.specs)) return null;
      // v0.9.0: casamento com a base real (grava o baseId).
      return specsComBase(lido.specs);
    },
    async versaoDoWindows() {
      if (windows !== null) return windows;
      await (leitura ?? lerOPc());
      return windows;
    },
    async salvarRodada(rodada, arquivos) {
      const paraPonte: (ArquivoDaRodada | ArquivoAchadoDaRodada)[] = arquivos.map((a) => {
        const caminhoAchado = caminhosAchados.get(a.arquivo);
        return caminhoAchado ? { chave: a.chave, caminhoAchado } : a;
      });
      await ponte.salvarRodada(rodada, paraPonte);
    },
    async listarRodadas() {
      const lidas = await ponte.listarRodadas();
      if (!Array.isArray(lidas)) return [];
      return lidas.map(conferirRodada).filter((r): r is Rodada => r !== null);
    },
    async excluirRodada(id) {
      await ponte.excluirRodada(id);
    },
    async abrirPastaRodada(id) {
      await ponte.abrirPastaRodada(id);
    },
    async abrirSiteOficial(url) {
      await ponte.abrirSiteOficial(url);
    },
    async escolherPasta(atual) {
      const escolhida = await ponte.escolherPasta(atual);
      return typeof escolhida === 'string' && escolhida !== '' && escolhida.length <= 1024 ? escolhida : null;
    },
    async procurarArquivos(pedido) {
      return conferirAchados(await ponte.procurarArquivos(pedido));
    },
    async lerArquivoAchado(achado) {
      const bytes = await ponte.lerArquivoAchado(achado.caminho);
      if (!(bytes instanceof Uint8Array)) throw new Error('A leitura do arquivo achado não devolveu bytes.');
      const quando = Date.parse(achado.modificadoEm);
      // O ArrayBuffer próprio (o da ponte pode ser maior que os bytes do arquivo).
      const arquivo = new File([bytes.slice()], achado.nome, Number.isNaN(quando) ? {} : { lastModified: quando });
      caminhosAchados.set(arquivo, achado.caminho);
      return arquivo;
    },
    async abrirPastaDoPrograma(qual, pastaLog) {
      await ponte.abrirPastaDoPrograma(qual, pastaLog);
    },
    async furmarkStatus() {
      try {
        return conferirStatusFurmark(await ponte.furmarkStatus());
      } catch {
        return { instalado: false, caminho: null };
      }
    },
    async rodarFurmark() {
      try {
        return conferirFimFurmark(await ponte.rodarFurmark());
      } catch {
        return { ok: false, erro: ERRO_FURMARK };
      }
    },
    async cancelarFurmark() {
      try {
        await ponte.cancelarFurmark();
      } catch {
        // O processo principal já registrou; quem chama não tem o que fazer com o erro.
      }
    },
    async lerCondicoesDoPc() {
      try {
        return conferirCondicoes(await ponte.lerCondicoes());
      } catch (erro) {
        console.warn('Não deu pra ler o plano de energia e o driver do PC.', erro);
        return { planoEnergia: null, driverGpu: null };
      }
    },
    async exportarMarkdown(texto) {
      // O nome sugerido e a pasta saem do processo principal: daqui só vai o texto.
      try {
        return conferirFimExportar(await ponte.exportarMd(texto));
      } catch (erro) {
        console.warn('Não deu pra exportar o .md.', erro);
        return { ok: false, erro: ERRO_EXPORTAR };
      }
    },
    async exportarPdf(pedido) {
      try {
        return conferirFimExportar(await ponte.exportarPdf({ rodadaId: pedido.rodadaId, exemplo: pedido.exemplo }));
      } catch (erro) {
        console.warn('Não deu pra exportar o PDF.', erro);
        return { ok: false, erro: ERRO_EXPORTAR };
      }
    },
    relatorioPronto(ok) {
      ponte.relatorioPronto(ok).catch((erro: unknown) => {
        console.warn('Não deu pra avisar que o relatório está pronto.', erro);
      });
    },
    async abrirFonteFps(url) {
      // v0.11.0: conferido aqui também (o processo principal confere de novo): fora da lista nem vai.
      if (!ehFonteDeFps(url)) throw new Error('Este endereço não é de uma fonte da lista.');
      await ponte.abrirFonteFps(url);
    },
    async lerPerfil() {
      try {
        // O renderer não confia no que vem: perfil que não passa na conferência vira null (boas-vindas).
        const lido = migrarPerfil(await ponte.lerPerfil());
        // Perfil de antes da 0.9.0: as peças que casam com a base pelo nome ganham o `baseId` (e o
        // perfil é gravado de novo, uma vez).
        perfil = lido ? perfilComBaseId(lido) : null;
        if (lido && perfil && perfil !== lido) {
          await ponte.salvarPerfil({ ...perfil, versao: VERSAO_PERFIL }).catch((erro: unknown) => {
            console.warn('Não deu pra gravar o id da base nas peças do perfil; fica só em memória.', erro);
          });
        }
      } catch (erro) {
        console.warn('Não deu pra ler o perfil do banco; segue com o que está em memória.', erro);
      }
      return perfil;
    },
    async salvarPerfil(novo) {
      perfil = { ...novo, versao: VERSAO_PERFIL };
      try {
        await ponte.salvarPerfil(perfil);
      } catch (erro) {
        console.warn('Não deu pra salvar o perfil no banco; ele fica só em memória.', erro);
      }
    },
  };
}
