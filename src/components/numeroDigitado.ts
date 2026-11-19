/** Campos de número: só dígitos e uma vírgula, até 7 dígitos. */
export const MAX_DIGITOS = 7;
export const MAX_TEXTO = 60;

export function limparNumero(texto: string): string {
  let saida = '';
  let digitos = 0;
  let temVirgula = false;
  for (const c of texto) {
    if (c >= '0' && c <= '9') {
      if (digitos < MAX_DIGITOS) {
        saida += c;
        digitos += 1;
      }
    } else if (c === ',' && !temVirgula) {
      temVirgula = true;
      saida += c;
    }
  }
  return saida;
}

export function contarDigitos(texto: string): number {
  let n = 0;
  for (const c of texto) if (c >= '0' && c <= '9') n += 1;
  return n;
}
