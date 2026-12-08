import { basePecas } from '../data/exemplo';
import { specsComBase } from '../domain/pecas';
import { ehSpecsPerfil, migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada, ehResultado } from '../domain/rodada';
import type { Perfil, Rodada } from '../domain/tipos';
import { conferirAchados } from './achados';
import type { Plataforma } from './plataforma';
import type { ArquivoAchadoDaRodada, ArquivoDaRodada, FimBench, LeituraDoPc, PonteBenchmaxxing, ProgressoBench } from './ponte';

type Objeto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);

/** O fim de um teste que veio da ponte: resultado só do Blender executado; erro sempre em texto. */
export function conferirFimBench(v: unknown): FimBench {
  if (!ehObjeto(v)) return { ok: false, erro: 'O teste terminou sem resposta.' };
  if (v.ok !== true) return { ok: false, erro: typeof v.erro === 'string' && v.erro ? v.erro.slice(0, 300) : 'O teste falhou.' };
  // A série vai junto com o resultado (a conferência da rodada já cobre a forma dela).
  const serie = Array.isArray(v.serie) ? v.serie : [];
  const resultado = v.resultado === undefined ? undefined : { ...(v.resultado as Objeto), serie };
  if (resultado !== undefined && !(ehResultado(resultado) && resultado.origem === 'executado' && resultado.blender)) {
    return { ok: false, erro: 'O resultado do teste veio num formato que o app não reconhece.' };
  }
  if (resultado === undefined && !ehResultado({ bench: 'furmark2', origem: 'executado', valores: {}, serie })) {
    return { ok: false, erro: 'A telemetria do teste veio num formato que o app não reconhece.' };
  }
  return { ok: true, ...(resultado ? { resultado } : {}), serie: resultado?.serie ?? serie };
}

export function conferirProgresso(v: unknown): ProgressoBench | null {
  if (!ehObjeto(v) || typeof v.id !== 'string' || typeof v.texto !== 'string') return null;
  const fracao = typeof v.fracao === 'number' && v.fracao >= 0 && v.fracao <= 1 ? v.fracao : undefined;
  return { id: v.id.slice(0, 20), texto: v.texto.slice(0, 200), ...(fracao === undefined ? {} : { fracao }) };
}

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
      return specsComBase(lido.specs, basePecas);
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
    async estadoBenchs() {
      const e = await ponte.estadoBenchs();
      const o = ehObjeto(e) ? e : {};
      return { blender: o.blender === true, furmark: o.furmark === true, rodando: o.rodando === true };
    },
    async baixarBlender() {
      const r = await ponte.baixarBlender();
      if (ehObjeto(r) && r.ok === true) return { ok: true };
      return { ok: false, erro: ehObjeto(r) && typeof r.erro === 'string' && r.erro ? r.erro.slice(0, 300) : 'O download falhou.' };
    },
    async executarBench(id) {
      return conferirFimBench(await ponte.executarBench(id));
    },
    async cancelarBench() {
      await ponte.cancelarBench();
    },
    aoProgressoBench(aviso) {
      return ponte.aoProgressoBench((p) => {
        const conferido = conferirProgresso(p);
        if (conferido) aviso(conferido);
      });
    },
    async lerPerfil() {
      try {
        // O renderer não confia no que vem: perfil que não passa na conferência vira null (boas-vindas).
        perfil = migrarPerfil(await ponte.lerPerfil());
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
