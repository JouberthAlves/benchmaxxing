/**
 * Curva de temperatura do Comparar com dados reais (v0.8.0): a série e os trechos do log do HWiNFO
 * guardados na rodada (faixas por teste no fundo do gráfico). Com duas rodadas, as curvas são
 * alinhadas pelo início de um teste em comum (o log de cada uma pode ter sido ligado em outra hora).
 */
import type { FaixaGrafico, SerieTemperatura } from '../../components/GraficoTemperatura';
import type { ResultadoBench, Rodada, TesteTrecho } from '../../domain/tipos';

export const NOME_TRECHO: Record<TesteTrecho, { nome: string; curto?: string }> = {
  parado: { nome: 'Parado' },
  cpuz: { nome: 'CPU-Z' },
  furmark: { nome: 'FurMark 2', curto: 'FurMark' },
  crystaldiskmark: { nome: 'CrystalDiskMark', curto: 'CDM' },
  // v0.12.0: o render do Blender (bateria Blender).
  'blender-cpu': { nome: 'Blender no processador', curto: 'Blender CPU' },
  'blender-gpu': { nome: 'Blender na placa de vídeo', curto: 'Blender GPU' },
};

/**
 * O trecho que alinha as curvas, em ordem de preferência (o primeiro que as rodadas têm em comum).
 * v0.12.0: duas rodadas da bateria Blender alinham pelo render no processador (depois na placa de
 * vídeo); entre baterias diferentes, o CrystalDiskMark (as duas têm).
 */
const ALINHAR_POR: readonly TesteTrecho[] = ['cpuz', 'furmark', 'blender-cpu', 'blender-gpu', 'crystaldiskmark', 'parado'];

/** O resultado do HWiNFO com a série do log (importado), ou null. */
export function logDoHwinfo(r: Rodada): ResultadoBench | null {
  const h = r.resultados.find((x) => x.bench === 'hwinfo');
  return h?.serie && h.serie.some((p) => p.tempCpu !== null) ? h : null;
}

/**
 * Deslocamento (em segundos) de cada rodada pra que o trecho em comum comece no mesmo ponto do eixo
 * (o CPU-Z, senão o primeiro teste que as rodadas têm em comum). Ninguém vai pra trás do zero: a que
 * começou o teste mais tarde no log fica onde está. Sem trecho em comum: sem deslocamento e `teste`
 * null (as faixas, então, são só da primeira rodada).
 */
export function alinhamento(rodadas: readonly Rodada[]): { deslocamentosS: number[]; teste: TesteTrecho | null } {
  const trechos = rodadas.map((r) => logDoHwinfo(r)?.trechos ?? []);
  if (rodadas.length > 1) {
    for (const teste of ALINHAR_POR) {
      const inicios = trechos.map((ts) => ts.find((t) => t.teste === teste)?.inicio);
      if (inicios.every((i): i is number => i !== undefined)) {
        const maior = inicios.reduce((m, i) => Math.max(m, i), 0);
        return { deslocamentosS: inicios.map((i) => maior - i), teste };
      }
    }
  }
  return { deslocamentosS: rodadas.map(() => 0), teste: null };
}

/** A temperatura da CPU ao longo do log, com o minuto de cada ponto (deslocado pelo alinhamento). */
export function serieDaRodada(
  r: Rodada,
  rotulo: string,
  estilo: SerieTemperatura['estilo'],
  deslocamentoS = 0,
): SerieTemperatura | null {
  const pontos = (logDoHwinfo(r)?.serie ?? []).filter((p) => p.tempCpu !== null);
  if (pontos.length === 0) return null;
  return {
    rotulo,
    estilo,
    valores: pontos.map((p) => p.tempCpu as number),
    minutos: pontos.map((p) => (p.t + deslocamentoS) / 60),
  };
}

/** Faixas de fundo: o trecho de cada teste achado no log, em minutos (deslocado pelo alinhamento). */
export function faixasDaRodada(r: Rodada, deslocamentoS = 0): FaixaGrafico[] {
  return (logDoHwinfo(r)?.trechos ?? []).map((t) => ({
    ...NOME_TRECHO[t.teste],
    inicio: (t.inicio + deslocamentoS) / 60,
    fim: (t.fim + deslocamentoS) / 60,
  }));
}

/** Minutos do log mais longo entre as rodadas, com o deslocamento de cada uma (0 sem log). */
export function minutosDoLog(rodadas: readonly Rodada[], deslocamentosS: readonly number[] = []): number {
  let maior = 0;
  rodadas.forEach((r, i) => {
    const serie = logDoHwinfo(r)?.serie ?? [];
    const ultimo = serie[serie.length - 1];
    if (ultimo) maior = Math.max(maior, (ultimo.t + (deslocamentosS[i] ?? 0)) / 60);
  });
  return maior;
}
