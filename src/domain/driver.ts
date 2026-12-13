/**
 * v0.14.0: o texto do driver da placa de vídeo comparado entre duas rodadas (ou com o lido do Windows).
 * Uma regra só pro checklist da Nova rodada (`comparacaoComLidas`) e pro sinal 3 dos avisos
 * (`sinalCondicoesDiferentes`): a mesma versão é o mesmo driver, seja qual for o nome do pacote.
 */

/** O texto sem diferença de maiúscula nem de espaço. */
export function normalizado(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
}

/** A versão do texto do driver ("AMD Software 26.11.2" → "26.11.2"; "Adrenalin 26.11.2" → "26.11.2"). */
export function versaoDoDriver(texto: string): string | null {
  return /\d+(?:\.\d+)+/.exec(texto)?.[0] ?? null;
}

/**
 * O texto de reserva, quando o pacote do fabricante não foi achado: a versão do Windows ("driver
 * 32.0.32029.2010"), que não se compara com a do pacote ("AMD Software 26.11.2").
 */
export function ehVersaoDoWindows(texto: string): boolean {
  return /^driver\s/i.test(texto.trim());
}

/**
 * v0.14.0: os dois textos são do mesmo driver? true = mesmo (a mesma versão quando os dois têm número,
 * senão o mesmo texto), false = diferente, null = não se comparam (um é a versão do Windows, "driver
 * 32.0…", e o outro a do pacote).
 */
export function mesmoDriver(a: string, b: string): boolean | null {
  if (ehVersaoDoWindows(a) !== ehVersaoDoWindows(b)) return null;
  const va = versaoDoDriver(a);
  const vb = versaoDoDriver(b);
  return va && vb ? va === vb : normalizado(a) === normalizado(b);
}
