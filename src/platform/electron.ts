import { migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import type { Perfil } from '../domain/tipos';
import { criarPartesDoNavegador } from './navegador';
import type { Plataforma } from './plataforma';
import type { PonteBenchmaxxing } from './ponte';

/**
 * Plataforma do desktop (v0.6.0). Só o perfil é de verdade: vai e volta do SQLite pela ponte do
 * preload. Arquivos, programas, specs e rodadas fazem o mesmo que no navegador até a 0.7.0, e o
 * perfil nunca passa pelo localStorage.
 */
export function criarPlataformaElectron(ponte: PonteBenchmaxxing): Plataforma {
  // Reserva em memória: se a ponte falhar, o app segue com o último perfil que conhece.
  let perfil: Perfil | null = null;

  return {
    ...criarPartesDoNavegador(),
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
