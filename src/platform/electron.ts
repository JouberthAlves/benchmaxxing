import { perfilComBaseId, specsComBase } from '../domain/pecas';
import { ehSpecsPerfil, migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada } from '../domain/rodada';
import type { Perfil, Rodada } from '../domain/tipos';
import { conferirAchados } from './achados';
import type { Plataforma } from './plataforma';
import type { ArquivoAchadoDaRodada, ArquivoDaRodada, LeituraDoPc, PonteBenchmaxxing } from './ponte';

/**
 * Plataforma do desktop. v0.6.0: o perfil vai e volta do SQLite pela ponte do preload, nunca pelo
 * localStorage. v0.7.0: rodadas salvas de verdade (banco + pasta com os originais) e as peças lidas
 * do Windows. O renderer não confia no que vem da ponte: confere perfil, rodadas e peças.
 * v0.8.0: tutoriais (site oficial, pasta do log, "Abrir a pasta") e os arquivos achados pela procura.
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
