/** Iniciais do placar: 3 letras de A a Z (Ranking, boas-vindas e validação do perfil). */
export const TOTAL_INICIAIS = 3;

/** Só A–Z, maiúsculas, no máximo 3 ("jba" vira "JBA"; acento vira a letra sem acento). */
export function limparIniciais(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, TOTAL_INICIAIS);
}

export function iniciaisCompletas(texto: string): boolean {
  return /^[A-Z]{3}$/.test(texto);
}
