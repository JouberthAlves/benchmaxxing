import { lerWatts } from '../../domain/pecas';
import type { SpecsPerfil } from '../../domain/tipos';

/**
 * v0.13.0: a fonte que o campo de watts grava quando a pessoa sai dele (ou aperta Enter). Antes cada
 * tecla gravava: digitando "2500", o "250" do meio já ia pro perfil e os 600 de antes se perdiam.
 * undefined = não grava nada: o texto não é um número válido (fica a fonte gravada) ou não mudou.
 * Vazio grava null ("Não sei").
 */
export function fonteAoConfirmar(
  texto: string,
  atual: SpecsPerfil['fonte'],
  certificacao: string,
): SpecsPerfil['fonte'] | undefined {
  const n = lerWatts(texto);
  if (n === 'invalido') return undefined;
  if (n === null) return atual === null ? undefined : null;
  if (atual && atual.watts === n) return undefined;
  return { watts: n, certificacao: atual?.certificacao ?? certificacao };
}

/** v0.13.0: a linha de status depois de trocar uma peça ("CPU: Ryzen 3 1200."). */
export function anuncioDaPeca(rotulo: string, nome: string): string {
  return `${rotulo}: ${nome}.`;
}
