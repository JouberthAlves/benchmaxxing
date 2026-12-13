/**
 * v0.13.0: os textos da lista de rodadas que dependem da plataforma ou que precisam casar com o que
 * está escrito no botão.
 */

/** Nome acessível que começa com as palavras do botão (WCAG 2.5.3): "Ver nota" → "Ver nota da …". */
export function rotuloVerNota(nome: string): string {
  return `Ver nota da ${nome}`;
}

/** Idem pro "Abrir pasta" (só no desktop). */
export function rotuloAbrirPasta(nome: string): string {
  return `Abrir pasta da ${nome}`;
}

/** O texto da confirmação de excluir: a pasta com os originais só existe no desktop. */
export function textoExcluirRodada(desktop: boolean): string {
  return desktop
    ? 'A pasta com os arquivos originais também é apagada. Não dá pra desfazer.'
    : 'Não dá pra desfazer.';
}
