import { lerNumero } from '../domain/formato';

/**
 * Campos de número: só dígitos e uma vírgula, até 7 dígitos. v0.13.0: ou um ponto sozinho, que é a
 * vírgula decimal (CPU-Z, CrystalDiskMark, HWiNFO e Blender mostram "559.6").
 */
export const MAX_DIGITOS = 7;
export const MAX_TEXTO = 60;

/**
 * v0.13.0: o ponto só fica quando é o único e não há vírgula ("559.6" = 559,6, que o `lerNumero` lê).
 * Com vírgula ("6.710,5") ou com mais de um ponto ("1.234.567"), os pontos são de milhar e saem.
 */
export function limparNumero(texto: string): string {
  const pontoDecimal = !texto.includes(',') && texto.indexOf('.') !== -1 && texto.indexOf('.') === texto.lastIndexOf('.');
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
    } else if (c === '.' && pontoDecimal) {
      saida += c;
    }
  }
  return saida;
}

/** v0.13.0: "559.6" (ponto decimal), "559,6" ou "1.234,5" / "1.234.567" (pontos de milhar bem agrupados). */
const COLAGEM_VALIDA = [/^\d*\.?\d*$/, /^\d*,?\d*$/, /^\d{1,3}(\.\d{3})+(,\d*)?$/];

/**
 * v0.13.0: o texto colado vale se, inteiro, já é um número (senão "12a,3,4" viraria um número
 * inventado): devolve o texto sem espaço nas pontas, ou null pra ignorar a colagem.
 */
export function textoColado(texto: string): string | null {
  const t = texto.trim();
  return COLAGEM_VALIDA.some((r) => r.test(t)) ? t : null;
}

/**
 * v0.13.0: se a tecla (um caractere) não entra no campo de número. `restante` é o valor sem a parte
 * selecionada (o que a tecla substitui). A vírgula é uma só. O ponto decimal também é um só e não vem
 * depois de vírgula: senão o `limparNumero` lê os pontos como de milhar e some com eles ("559.6." vira
 * "5596", dez vezes maior). A vírgula depois de ponto passa ("1.234,5").
 */
export function teclaNumeroBloqueada(tecla: string, restante: string): boolean {
  if (tecla === ',') return restante.includes(',');
  if (tecla === '.') return restante.includes('.') || restante.includes(',');
  if (tecla < '0' || tecla > '9') return true;
  return contarDigitos(restante) >= MAX_DIGITOS;
}

export function contarDigitos(texto: string): number {
  let n = 0;
  for (const c of texto) if (c >= '0' && c <= '9') n += 1;
  return n;
}

/**
 * v0.13.0: a mensagem de um campo de número ao tentar salvar: vazio e exigido pede pra preencher; com
 * texto que não é número ("," sozinha) pede um número. undefined = o campo está bom.
 */
export function erroDoNumero(texto: string, exigido: boolean): string | undefined {
  const t = texto.trim();
  if (t === '') return exigido ? 'Preencha este campo.' : undefined;
  return lerNumero(t) === null ? 'Digite um número.' : undefined;
}

/**
 * v0.13.0: campos em grupos "tudo ou nada" (o Blender: as 3 cenas de cada alvo, ou nenhuma; cada uma
 * um número maior que 0; pelo menos um grupo inteiro). Devolve os campos ([grupo, campo]) do primeiro
 * problema, na mesma ordem do `problemaDoDigitado`: o que não é número (ou é ≤ 0), as cenas vazias de
 * um grupo pela metade ou, tudo vazio, o primeiro campo. Lista vazia = pode salvar.
 */
export function invalidosTudoOuNada(grupos: readonly (readonly string[])[]): [number, number][] {
  let algumInteiro = false;
  for (const [g, campos] of grupos.entries()) {
    const vazios: [number, number][] = [];
    for (const [i, texto] of campos.entries()) {
      const t = texto.trim();
      if (t === '') {
        vazios.push([g, i]);
        continue;
      }
      const n = lerNumero(t);
      if (n === null || n <= 0) return [[g, i]];
    }
    if (vazios.length > 0 && vazios.length < campos.length) return vazios;
    if (campos.length > 0 && vazios.length === 0) algumInteiro = true;
  }
  return algumInteiro || grupos.length === 0 ? [] : [[0, 0]];
}
