/**
 * Contas feitas em cima das rodadas (usadas por mais de uma tela). v0.7.0: as rodadas vêm sempre por
 * parâmetro (as de exemplo ou as salvas, conforme o `verExemplo`); notas, builds e o placar continuam
 * de exemplo até a 0.9.0.
 */
import type { EstiloRodada } from '../components/AmostraRodada';
import type { CategoriaBarras, SerieBarras } from '../components/BarrasRodadas';
import type { LinhaPlacar } from '../components/Placar';
import { medicaoDe } from '../domain/jogos';
import { calcularNotaGeral } from '../domain/nota';
import type { IdBench, MedicaoJogo, Rodada } from '../domain/tipos';
import { buildsExemplo, ID_RODADA_ATUAL, ID_SEU_PC, notasPorRodada } from './exemplo';

/** Nota geral de uma rodada de exemplo (rodada real ainda não tem nota: null). */
export function notaDaRodada(id: string): number | null {
  const notas = notasPorRodada[id];
  return notas ? calcularNotaGeral(notas) : null;
}

export function notaAtualSeuPc(): number {
  return notaDaRodada(ID_RODADA_ATUAL) ?? 0;
}

/** As 15 builds mais o seu PC, da maior para a menor pontuação. */
export function linhasPlacar(): LinhaPlacar[] {
  const linhas: LinhaPlacar[] = buildsExemplo.map((b) => ({ id: b.id, nome: b.nome, nota: b.nota, build: b }));
  linhas.push({ id: ID_SEU_PC, nome: 'Seu PC', nota: notaAtualSeuPc() });
  return linhas.sort((a, b) => b.nota - a.nota);
}

export function rodadaPorId(rodadas: readonly Rodada[], id: string | null | undefined): Rodada | undefined {
  return id ? rodadas.find((r) => r.id === id) : undefined;
}

/** "Rodada 1 · antes da pasta térmica" → "Rodada 1" */
export function nomeCurto(r: Rodada): string {
  return r.nome.split(' · ')[0] ?? r.nome;
}

export function valorBench(r: Rodada, bench: IdBench, chave: string): number | null {
  const v = r.resultados.find((x) => x.bench === bench)?.valores[chave];
  return typeof v === 'number' ? v : null;
}

/** Categorias das barras por peça (Ranking e Comparar). */
export const CATEGORIAS_BARRAS: readonly CategoriaBarras[] = [
  { tipo: 'cpu', rotulo: 'CPU' },
  { tipo: 'gpu', rotulo: 'GPU' },
  { tipo: 'armazenamento', rotulo: 'SSD' },
  { tipo: 'ram', rotulo: 'RAM' },
  { tipo: 'temperatura', rotulo: 'Temp.' },
];

export function serieBarras(r: Rodada, estilo: EstiloRodada): SerieBarras {
  const notas = notasPorRodada[r.id] ?? [];
  return {
    rotulo: nomeCurto(r),
    estilo,
    total: notaDaRodada(r.id) ?? 0,
    valores: CATEGORIAS_BARRAS.map((c) => notas.find((n) => n.tipo === c.tipo)?.nota ?? 0),
  };
}

/** Da mais antiga pra mais nova (a data ISO ordena como texto). */
export function emOrdemDeData(rodadas: readonly Rodada[]): Rodada[] {
  return [...rodadas].sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * A base da comparação: a rodada completa mais recente (por data). Nos exemplos, a Rodada 2 (a
 * Rodada 3 está incompleta). Usada no passo 1 da Nova rodada e na Conferência do FPS estimado.
 */
export function rodadaBase(rodadas: readonly Rodada[]): Rodada | undefined {
  return [...rodadas].filter((r) => r.completa).sort((a, b) => b.data.localeCompare(a.data))[0];
}

/**
 * A medição mais recente (por data) de um jogo, em qualquer rodada: a base da comparação de cada
 * jogo. Pode não ser a rodada base da bateria (ver rodadaBase).
 */
export function ultimaMedicao(
  rodadas: readonly Rodada[],
  jogoId: string,
): { rodada: Rodada; medicao: MedicaoJogo } | null {
  const ordenadas = [...rodadas].sort((a, b) => b.data.localeCompare(a.data));
  for (const r of ordenadas) {
    const m = medicaoDe(r, jogoId);
    if (m) return { rodada: r, medicao: m };
  }
  return null;
}

/** Os testes da bateria que faltam numa rodada (pelos resultados gravados). */
export function testesQueFaltam(r: Rodada, nomes: Readonly<Record<IdBench, string>>): string[] {
  return (Object.keys(nomes) as IdBench[])
    .filter((b) => !r.resultados.some((x) => x.bench === b))
    .map((b) => nomes[b]);
}

/**
 * v0.8.0: a "Versão do programa" mais recente gravada nas rodadas (por data). No CPU-Z é a CPUID
 * Benchmark Version, que precisa ser a mesma de uma rodada pra outra: a Preparar mostra e a Nova
 * rodada sugere.
 */
export function ultimaVersaoPrograma(rodadas: readonly Rodada[], bench: IdBench): string | null {
  const ordenadas = [...rodadas].sort((a, b) => b.data.localeCompare(a.data));
  for (const r of ordenadas) {
    const v = r.condicoes.versoesProgramas?.[bench]?.trim();
    if (v) return v;
  }
  return null;
}
