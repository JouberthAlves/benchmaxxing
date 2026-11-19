/** Contas feitas em cima dos dados de exemplo (usadas por mais de uma tela). */
import type { EstiloRodada } from '../components/AmostraRodada';
import type { CategoriaBarras, SerieBarras } from '../components/BarrasRodadas';
import type { LinhaPlacar } from '../components/Placar';
import { calcularNotaGeral } from '../domain/nota';
import type { IdBench, Rodada } from '../domain/tipos';
import { buildsExemplo, ID_RODADA_ATUAL, ID_SEU_PC, notasPorRodada, rodadasExemplo } from './exemplo';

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

export function rodadaPorId(id: string | null | undefined): Rodada | undefined {
  return id ? rodadasExemplo.find((r) => r.id === id) : undefined;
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

/**
 * A base da comparação: a rodada completa mais recente (por data). Nos exemplos, a Rodada 2 (a
 * Rodada 3 está incompleta). Usada no passo 1 da Nova rodada e na Conferência do FPS estimado.
 */
export function rodadaBase(rodadas: readonly Rodada[] = rodadasExemplo): Rodada | undefined {
  return [...rodadas].filter((r) => r.completa).sort((a, b) => b.data.localeCompare(a.data))[0];
}
