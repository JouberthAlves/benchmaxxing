/**
 * Conferência, no renderer, do que a procura de arquivos devolve pela ponte (v0.8.0): o renderer não
 * confia no que vem, como no perfil e nas rodadas. Grupo ou arquivo com forma errada fica de fora.
 */
import type { ArquivoAchado, GrupoAchado, TesteAchado } from './ponte';

const TESTES: readonly TesteAchado[] = ['hwinfo', 'furmark2', 'crystaldiskmark', 'cyberpunk'];
const MAX_GRUPOS = 10;
const MAX_TEXTO = 1024;

function ehTexto(v: unknown): v is string {
  return typeof v === 'string' && v !== '' && v.length <= MAX_TEXTO;
}

/** Um arquivo achado com a forma certa (caminho, nome, data ISO e tamanho), ou null. */
export function arquivoAchado(v: unknown): ArquivoAchado | null {
  if (typeof v !== 'object' || v === null) return null;
  const { caminho, nome, modificadoEm, tamanho } = v as Record<string, unknown>;
  if (!ehTexto(caminho) || !ehTexto(nome) || !ehTexto(modificadoEm) || Number.isNaN(Date.parse(modificadoEm))) return null;
  if (typeof tamanho !== 'number' || !Number.isFinite(tamanho) || tamanho < 0) return null;
  return { caminho, nome, modificadoEm, tamanho };
}

/** Os grupos achados, conferidos (o Cyberpunk 2077 tem 1 ou 2 arquivos; os outros, 1). */
export function conferirAchados(dado: unknown): GrupoAchado[] {
  if (!Array.isArray(dado)) return [];
  const saida: GrupoAchado[] = [];
  for (const g of dado.slice(0, MAX_GRUPOS)) {
    if (typeof g !== 'object' || g === null) continue;
    const { teste, pasta, arquivos } = g as Record<string, unknown>;
    if (!TESTES.includes(teste as TesteAchado) || !ehTexto(pasta) || !Array.isArray(arquivos)) continue;
    const max = teste === 'cyberpunk' ? 2 : 1;
    const lidos = arquivos.slice(0, max).map(arquivoAchado);
    if (lidos.length === 0 || lidos.some((a) => a === null)) continue;
    // Um teste só aparece uma vez.
    if (saida.some((s) => s.teste === teste)) continue;
    saida.push({ teste: teste as TesteAchado, pasta, arquivos: lidos as ArquivoAchado[] });
  }
  return saida;
}
