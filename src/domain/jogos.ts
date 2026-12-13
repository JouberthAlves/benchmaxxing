/** Jogos acompanhados (v0.4.0): catálogo, sugestões e métricas. Os jogos ficam fora da nota. */
import type { JogoAcompanhado, MedicaoJogo, Resolucao, Rodada } from './tipos';

/**
 * Os 7 jogos sugeridos, com o preset de cada um. É a fonte única dos presets e a ordem das linhas da
 * tabela do FPS estimado (v0.11.0: os 7 da pesquisa de FPS por jogo, `src/data/fps/fps.json`).
 */
export const JOGOS_CONHECIDOS: readonly { nome: string; preset: string; trecho: string }[] = [
  { nome: 'Fortnite', preset: 'Épico', trecho: '1 minuto fixo de jogo' },
  { nome: 'Cyberpunk 2077', preset: 'Alto', trecho: 'benchmark do jogo' },
  { nome: 'PUBG: Battlegrounds', preset: 'Ultra', trecho: '1 minuto fixo de jogo' },
  { nome: 'Call of Duty: Warzone', preset: 'Alto', trecho: 'benchmark do jogo' },
  { nome: 'Counter-Strike 2', preset: 'Muito alto', trecho: 'mapa de benchmark da comunidade' },
  { nome: 'Minecraft', preset: 'Java, 16 chunks, sem shaders', trecho: '1 minuto fixo de jogo' },
  { nome: 'Death Stranding', preset: 'Muito alto', trecho: '1 minuto fixo de jogo' },
];

export const RESOLUCOES_JOGO: readonly Resolucao[] = ['1080p', '1440p', '4K'];

export function ehResolucao(v: unknown): v is Resolucao {
  return typeof v === 'string' && (RESOLUCOES_JOGO as readonly string[]).includes(v);
}

export const PRESETS_JOGO: readonly string[] = [
  'Baixo',
  'Médio',
  'Alto',
  'Muito alto',
  'Ultra',
  'Épico',
  'Ray tracing: baixo',
  'Ray tracing: ultra',
];

/** v0.13.0: "+ Outro jogo" para de adicionar com 50 jogos acompanhados (o perfil:salvar aceita até 50 + os conhecidos). */
export const MAX_JOGOS = 50;

/** Nome de jogo livre ("+ Outro jogo"): até 60 caracteres. Trecho: até 80. */
export const MAX_NOME_JOGO = 60;
export const MAX_TRECHO = 80;

/** "Counter-Strike 2" → "counter-strike-2". Nome sem a–z nem 0–9 ("???", "ゼルダ") dá "". */
export function idDoJogo(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Id de um jogo novo que não colide com nenhum dos `ocupados`: "elden-ring" e, se já existir,
 * "elden-ring-2", "elden-ring-3"… Nome que não dá id (sem a–z nem 0–9) vira "jogo-2", "jogo-3"…
 */
export function idNovoJogo(nome: string, ocupados: ReadonlySet<string>): string {
  const slug = idDoJogo(nome);
  if (slug && !ocupados.has(slug)) return slug;
  const base = slug || 'jogo';
  for (let n = 2; ; n++) {
    const id = `${base}-${n}`;
    if (!ocupados.has(id)) return id;
  }
}

/** Mesmo nome, sem diferença de maiúsculas nem de espaços nas pontas. */
export function mesmoNome(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');
}

/** Jogo novo com resolução, preset e trecho já sugeridos (1080p e o preset da tabela de FPS). */
export function sugerirJogo(nome: string, id: string = idDoJogo(nome)): JogoAcompanhado {
  const conhecido = JOGOS_CONHECIDOS.find((j) => j.nome === nome);
  return {
    id,
    nome,
    resolucao: '1080p',
    preset: conhecido?.preset ?? 'Alto',
    trecho: conhecido?.trecho ?? '1 minuto fixo de jogo',
  };
}

/** Opções do Select de preset: as genéricas, mais o preset da tabela e o valor atual. */
export function presetsPara(nome: string, atual?: string): string[] {
  const daTabela = JOGOS_CONHECIDOS.find((j) => j.nome === nome)?.preset;
  return [...new Set([...(daTabela ? [daTabela] : []), ...PRESETS_JOGO, ...(atual ? [atual] : [])])];
}

export type ChaveMetrica = 'fpsMedio' | 'low1' | 'low01' | 'minimo';

/** As 4 métricas, na ordem: médio, 1% low, 0,1% low e mínimo. Maior é melhor em todas. */
export const METRICAS: readonly { chave: ChaveMetrica; rotulo: string; dica: string }[] = [
  { chave: 'fpsMedio', rotulo: 'FPS médio', dica: 'média de quadros por segundo no trecho medido' },
  { chave: 'low1', rotulo: '1% low', dica: 'média do 1% de quadros mais lentos' },
  { chave: 'low01', rotulo: '0,1% low', dica: 'média do 0,1% de quadros mais lentos' },
  { chave: 'minimo', rotulo: 'Mínimo', dica: 'o quadro mais lento do trecho medido' },
];

/**
 * Confere a ordem das métricas digitadas: o 1% low não passa do FPS médio e o 0,1% low não passa do
 * 1% low. Devolve a mensagem do primeiro problema, ou undefined.
 */
export function conferirMetricas(v: Partial<Record<ChaveMetrica, number | null>>): string | undefined {
  const { fpsMedio, low1, low01 } = v;
  if (typeof fpsMedio === 'number' && typeof low1 === 'number' && low1 > fpsMedio) {
    return 'Confira: o 1% low não pode ser maior que o FPS médio.';
  }
  if (typeof low1 === 'number' && typeof low01 === 'number' && low01 > low1) {
    return 'Confira: o 0,1% low não pode ser maior que o 1% low.';
  }
  return undefined;
}

/** "1080p · Alto" */
export function condicaoJogo(m: { resolucao: Resolucao; preset: string }): string {
  return `${m.resolucao} · ${m.preset}`;
}

/** "1080p · Alto · benchmark do jogo"; sem trecho, só "1080p · Alto" (sem "· " sobrando). */
export function descricaoJogo(m: { resolucao: Resolucao; preset: string }, trecho: string): string {
  const t = trecho.trim();
  return t ? `${condicaoJogo(m)} · ${t}` : condicaoJogo(m);
}

export function medicaoDe(r: Rodada | undefined, jogoId: string): MedicaoJogo | undefined {
  return r?.jogos?.find((m) => m.jogoId === jogoId);
}

/** Mesma resolução e preset: só assim a comparação vale. */
export function mesmasCondicoes(
  a: { resolucao: Resolucao; preset: string },
  b: { resolucao: Resolucao; preset: string },
): boolean {
  return a.resolucao === b.resolucao && a.preset === b.preset;
}
