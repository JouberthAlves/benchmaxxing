import { basePecas } from '../data/exemplo';
import { specsComBase } from '../domain/pecas';
import { ehSpecsPerfil, migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada } from '../domain/rodada';
import type { Perfil, Rodada } from '../domain/tipos';
import type { Plataforma } from './plataforma';
import type { LeituraDoPc, PonteBenchmaxxing } from './ponte';

/**
 * Plataforma do desktop. v0.6.0: o perfil vai e volta do SQLite pela ponte do preload, nunca pelo
 * localStorage. v0.7.0: rodadas salvas de verdade (banco + pasta com os originais) e as peças lidas
 * do Windows. O renderer não confia no que vem da ponte: confere perfil, rodadas e peças.
 */
export function criarPlataformaElectron(ponte: PonteBenchmaxxing): Plataforma {
  // Reserva em memória: se a ponte falhar, o app segue com o último perfil que conhece.
  let perfil: Perfil | null = null;
  // Uma leitura das peças por abertura (o processo principal também guarda a dele). Leitura que
  // falhou (`specs: null`) não fica guardada: a próxima tenta de novo, como no processo principal.
  let leitura: Promise<LeituraDoPc | null> | null = null;
  // A versão do Windows chega junto com qualquer leitura, até a que falhou nas peças.
  let windows: string | null = null;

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
      // O original vai pra pasta da rodada ao salvar; os números do arquivo são lidos a partir da 0.8.0.
      return { nome: arquivo.name, tamanhoBytes: arquivo.size, exemplo: false };
    },
    podeRodarPrograma() {
      return false;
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
      await ponte.salvarRodada(rodada, arquivos);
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
