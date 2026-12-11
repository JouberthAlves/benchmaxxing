/**
 * Bateria Blender (v0.12.0): junta as cenas medidas de um alvo (CPU ou GPU) num resultado com a
 * pontuação (soma das amostras por minuto das 3 cenas, como o Open Data) e diz a bateria de uma
 * rodada. Funções puras. Spec: `_spec/v0.12.0-blender.md`, seção 4.
 */
import { arredondar } from '../importar/comum';
import {
  BENCH_BLENDER,
  CENAS_BLENDER,
  type AlvoBlender,
  type CenaBlender,
  type CenaMedida,
  type ResultadoBlender,
  type TipoBateria,
} from './tipos';

export const AVISO_DISPOSITIVOS_DIFERENTES = 'As cenas não rodaram todas no mesmo dispositivo: a pontuação não vale.';
export const AVISO_BATERIAS_DIFERENTES =
  'As duas rodadas usaram baterias diferentes (Clássica e Blender): CPU e GPU não se comparam.';

/** "a", "a e b", "a, b e c". */
function emLista(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** "Faltou a cena junkshop" / "Faltaram as cenas junkshop e classroom". */
function avisoFaltando(faltam: readonly CenaBlender[]): string {
  return faltam.length === 1 ? `Faltou a cena ${faltam[0]}` : `Faltaram as cenas ${emLista(faltam)}`;
}

/**
 * As cenas de um alvo → o resultado, na ordem de CENAS_BLENDER (cena repetida: vale a última). A
 * pontuação só sai com as 3 cenas no mesmo dispositivo, tipo e versão; senão fica null, com o aviso.
 * Threads abaixo do Windows em mais de uma cena: o aviso diz o menor número. Lista vazia, ou sem
 * nenhuma cena de CENAS_BLENDER → null.
 */
export function montarResultado(
  alvo: AlvoBlender,
  cenas: readonly CenaMedida[],
  opcoes: { threadsWindows?: number } = {},
): ResultadoBlender | null {
  if (cenas.length === 0) return null;
  const avisos: string[] = [];

  const porCena = new Map<CenaBlender, CenaMedida>();
  const repetidas = new Set<CenaBlender>();
  for (const c of cenas) {
    if (porCena.has(c.cena)) repetidas.add(c.cena);
    porCena.set(c.cena, c);
  }
  for (const cena of CENAS_BLENDER) {
    if (repetidas.has(cena)) avisos.push(`A cena ${cena} rodou mais de uma vez: valeu a última.`);
  }

  const ordenadas = CENAS_BLENDER.flatMap((cena) => {
    const c = porCena.get(cena);
    return c ? [c] : [];
  });
  const primeira = ordenadas[0];
  // Nenhuma cena de CENAS_BLENDER (dado de fora sem validação): não há resultado.
  if (primeira === undefined) return null;

  const mesmoLugar = ordenadas.every(
    (c) =>
      c.tipoDispositivo === primeira.tipoDispositivo &&
      c.dispositivo === primeira.dispositivo &&
      c.versaoBlender === primeira.versaoBlender,
  );
  if (!mesmoLugar) avisos.push(AVISO_DISPOSITIVOS_DIFERENTES);

  const faltam = CENAS_BLENDER.filter((cena) => !porCena.has(cena));
  if (faltam.length > 0) avisos.push(avisoFaltando(faltam));

  const w = opcoes.threadsWindows;
  if (alvo === 'cpu' && w !== undefined && Number.isFinite(w) && w > 0) {
    const menores = ordenadas
      .map((c) => c.threadsCpu)
      .filter((t): t is number => t !== undefined && t < w);
    if (menores.length > 0) {
      const t = menores.reduce((a, b) => (b < a ? b : a));
      avisos.push(
        `O Blender usou ${t} de ${w} threads do processador (no Windows 10, só 64 por programa): a pontuação pode sair menor.`,
      );
    }
  }

  const pontuacao =
    mesmoLugar && faltam.length === 0
      ? arredondar(
          ordenadas.reduce((soma, c) => soma + c.amostrasPorMinuto, 0),
          2,
        )
      : null;

  return {
    alvo,
    tipoDispositivo: primeira.tipoDispositivo,
    dispositivo: primeira.dispositivo,
    versaoBlender: primeira.versaoBlender,
    cenas: ordenadas,
    pontuacao,
    avisos,
  };
}

/** Os valores que a rodada guarda: as amostras por minuto de cada cena que terminou e `pontos`, quando há. */
export function valoresDoResultado(r: ResultadoBlender): Record<string, number> {
  const valores: Record<string, number> = {};
  for (const c of r.cenas) valores[c.cena] = c.amostrasPorMinuto;
  if (r.pontuacao !== null) valores.pontos = r.pontuacao;
  return valores;
}

const BENCHS_BLENDER: readonly string[] = Object.values(BENCH_BLENDER);
const BENCHS_CLASSICA: readonly string[] = ['cpuz', 'furmark2'];

/** A bateria de uma rodada pelos `bench` dos resultados: Blender vence a Clássica; nenhum dos dois → null. */
export function bateriaDaRodada(r: { resultados: readonly { bench: string }[] }): TipoBateria | null {
  if (r.resultados.some((x) => BENCHS_BLENDER.includes(x.bench))) return 'blender';
  if (r.resultados.some((x) => BENCHS_CLASSICA.includes(x.bench))) return 'classica';
  return null;
}

/** Aviso pro Comparar quando as duas rodadas têm baterias conhecidas e diferentes. */
export function avisoBateriasDiferentes(a: TipoBateria | null, b: TipoBateria | null): string | null {
  return a !== null && b !== null && a !== b ? AVISO_BATERIAS_DIFERENTES : null;
}
