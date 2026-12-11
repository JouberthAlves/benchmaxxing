/**
 * FPS estimado (v0.11.0, opção B do canvas): a tabela jogo × resolução e os textos do painel que
 * explica o número escolhido, em funções puras (a tela só desenha; os testes ficam em tabela.test.ts).
 * Os números saem da conta (`domain/fps.ts`) com a entrada das peças da tela (`entradaFps`); nada
 * daqui é gravado.
 */
import { ultimaMedicao } from '../../data/derivados';
import {
  arredondarFps,
  conferirMedido,
  estimarFps,
  faixaParaMostrar,
  type Conferencia,
  type EntradaFps,
  type FpsPublicado,
  type MotivoSemFps,
  type MotivoSemSegunda,
  type ResultadoFps,
} from '../../domain/fps';
import { DADOS_FPS, type DadosFps } from '../../domain/fpsDados';
import { idDoJogo, JOGOS_CONHECIDOS, RESOLUCOES_JOGO } from '../../domain/jogos';
import { pecasNaBase } from '../../domain/nota';
import { ehPresetAltoDoArquivo } from '../../domain/rodada';
import type { JogoAcompanhado, MedicaoJogo, Resolucao, Rodada } from '../../domain/tipos';

/* ------------------------------------------------------------------ */
/* Números                                                             */
/* ------------------------------------------------------------------ */

const ateUmaCasa = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const umaCasa = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const duasCasas = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** FPS pra mostrar, já arredondado como a conta manda (`arredondarFps`): "12,5", "118", "175". */
export function fmtFps(valor: number, tipo: 'faixa' | 'publicado' = 'publicado'): string {
  return ateUmaCasa.format(arredondarFps(valor, tipo));
}

/** Índice da placa (FPS médio da Tom's): "98,3". */
export function fmtIndice(valor: number): string {
  return umaCasa.format(valor);
}

/** Peso do jogo e razões: "1,94". */
export function fmtPeso(valor: number): string {
  return duasCasas.format(valor);
}

/** "2025-06-04" ou "2022-03" → "06/2025" (a data do artigo). */
export function fmtMesAno(data: string): string {
  const [ano, mes] = data.split('-');
  return mes && ano ? `${mes}/${ano}` : data;
}

/** "Mediana de 3 fontes, de 2 sites" / "Mediana de 2 fontes" / "Uma fonte só". */
export function resumoPublicado(r: Pick<FpsPublicado, 'fontes' | 'sites'>): string {
  if (r.fontes <= 1) return 'Uma fonte só';
  const sites = r.sites < r.fontes ? `, de ${r.sites} ${r.sites === 1 ? 'site' : 'sites'}` : '';
  return `Mediana de ${r.fontes} fontes${sites}`;
}

/* ------------------------------------------------------------------ */
/* Tabela                                                              */
/* ------------------------------------------------------------------ */

export interface CelulaFps {
  resolucao: Resolucao;
  resultado: ResultadoFps;
  /** O que a célula mostra: "118" (publicado), "175–265" (estimativa) ou "—". */
  texto: string;
  /** Pro leitor de tela: "Death Stranding, 1080p, estimativa de 160 a 235 FPS". */
  rotulo: string;
}

/** A medição mais recente do jogo (coluna "Você mediu"). */
export interface MedidoFps {
  rodada: Rodada;
  medicao: MedicaoJogo;
  /** A rodada foi feita com outra placa de vídeo (pelas peças dela): o painel não confere o número. */
  outraPlaca: boolean;
}

export interface LinhaFps {
  jogoId: string;
  nome: string;
  /** O preset da tabela (o da pesquisa; num jogo adicionado, o que o usuário acompanha). */
  preset: string;
  /** Um dos 7 jogos da pesquisa (false: o usuário adicionou, sem estimativa). */
  daPesquisa: boolean;
  /** Na ordem de `RESOLUCOES_JOGO` (1080p, 1440p, 4K). */
  celulas: CelulaFps[];
  medido: MedidoFps | null;
}

/** A célula escolhida (a que o painel ao lado explica). */
export interface SelecaoFps {
  jogoId: string;
  resolucao: Resolucao;
}

/** O texto da célula: o publicado inteiro, a faixa da estimativa ("175–265") ou "—". */
export function textoDaCelula(r: ResultadoFps): string {
  if (r.tipo === 'publicado') return fmtFps(r.fps, 'publicado');
  if (r.tipo === 'estimativa') {
    const { min, max } = faixaParaMostrar(r);
    return `${ateUmaCasa.format(min)}–${ateUmaCasa.format(max)}`;
  }
  return '—';
}

/** O rótulo da célula pro leitor de tela (o botão é lido com ele). */
export function rotuloDaCelula(nome: string, r: ResultadoFps): string {
  const inicio = `${nome}, ${r.resolucao}`;
  if (r.tipo === 'publicado') return `${inicio}, ${fmtFps(r.fps, 'publicado')} FPS publicado por review`;
  if (r.tipo === 'estimativa') {
    const { min, max } = faixaParaMostrar(r);
    return `${inicio}, estimativa de ${ateUmaCasa.format(min)} a ${ateUmaCasa.format(max)} FPS`;
  }
  return `${inicio}, sem estimativa`;
}

/**
 * As linhas da tabela: os 7 jogos da pesquisa, na ordem dos `JOGOS_CONHECIDOS`, e depois os jogos que
 * o usuário adicionou (acompanhados, fora da pesquisa: "—" nas três resoluções). Cada célula é o
 * resultado da conta para as peças da tela; a última coluna, a medição mais recente do jogo.
 */
export function linhasDaTabela(
  jogos: readonly JogoAcompanhado[],
  rodadas: readonly Rodada[],
  entrada: EntradaFps,
  dados: DadosFps = DADOS_FPS,
): LinhaFps[] {
  const daPesquisa = new Set(dados.jogos.map((j) => j.id));
  const conhecidos = JOGOS_CONHECIDOS.map((j) => ({ id: idDoJogo(j.nome), nome: j.nome, preset: j.preset }));
  const ids = new Set(conhecidos.map((j) => j.id));
  const adicionados = jogos.filter((j) => !ids.has(j.id)).map((j) => ({ id: j.id, nome: j.nome, preset: j.preset }));
  return [...conhecidos, ...adicionados].map((j) => ({
    jogoId: j.id,
    nome: j.nome,
    preset: j.preset,
    daPesquisa: daPesquisa.has(j.id),
    celulas: RESOLUCOES_JOGO.map((resolucao) => {
      const resultado = estimarFps(j.id, resolucao, entrada, dados);
      return { resolucao, resultado, texto: textoDaCelula(resultado), rotulo: rotuloDaCelula(j.nome, resultado) };
    }),
    medido: medidoDoJogo(rodadas, j.id, entrada),
  }));
}

/**
 * A medição mais recente do jogo, com a placa em que a rodada foi feita conferida com a da entrada
 * (a mesma regra do `cyberpunkMedido`: rodada de antes da 0.9.0, sem peças, conta como o PC de agora).
 */
function medidoDoJogo(rodadas: readonly Rodada[], jogoId: string, entrada: EntradaFps): MedidoFps | null {
  const m = ultimaMedicao(rodadas, jogoId);
  if (!m) return null;
  const outraPlaca = m.rodada.pecas !== undefined && (pecasNaBase(m.rodada.pecas).gpu?.id ?? '') !== (entrada.gpu?.id ?? '');
  return { ...m, outraPlaca };
}

/**
 * A resolução em destaque: a mais usada nos jogos acompanhados (empate: a menor); sem jogo
 * acompanhado, 1080p.
 */
export function resolucaoEmDestaque(jogos: readonly Pick<JogoAcompanhado, 'resolucao'>[]): Resolucao {
  let melhor: Resolucao = '1080p';
  let vezes = 0;
  for (const resolucao of RESOLUCOES_JOGO) {
    const n = jogos.filter((j) => j.resolucao === resolucao).length;
    if (n > vezes) {
      melhor = resolucao;
      vezes = n;
    }
  }
  return melhor;
}

/**
 * A célula que o painel abre de início: a primeira estimativa da resolução em destaque; sem nenhuma,
 * o primeiro publicado dela; sem nenhum, a primeira célula dela. null sem linhas.
 */
export function celulaInicial(linhas: readonly LinhaFps[], destaque: Resolucao): SelecaoFps | null {
  const naColuna = (tipo: ResultadoFps['tipo']) =>
    linhas.find((l) => l.celulas.some((c) => c.resolucao === destaque && c.resultado.tipo === tipo));
  const linha = naColuna('estimativa') ?? naColuna('publicado') ?? linhas[0];
  return linha ? { jogoId: linha.jogoId, resolucao: destaque } : null;
}

/** A linha e a célula de uma seleção; null quando ela não existe mais (outro jogo, outro modo). */
export function acharSelecao(
  linhas: readonly LinhaFps[],
  selecao: SelecaoFps | null,
): { linha: LinhaFps; celula: CelulaFps } | null {
  if (!selecao) return null;
  const linha = linhas.find((l) => l.jogoId === selecao.jogoId);
  const celula = linha?.celulas.find((c) => c.resolucao === selecao.resolucao);
  return linha && celula ? { linha, celula } : null;
}

/**
 * A coluna "Você mediu": o FPS médio ("110 FPS") e a resolução quando ela não é a da coluna em
 * destaque (null quando é).
 */
export function medidoParaMostrar(m: MedicaoJogo, destaque: Resolucao): { fps: string; outraResolucao: Resolucao | null } {
  return { fps: `${fmtFps(m.fpsMedio)} FPS`, outraResolucao: m.resolucao === destaque ? null : m.resolucao };
}

/* ------------------------------------------------------------------ */
/* Painel ao lado                                                      */
/* ------------------------------------------------------------------ */

/** O que o usuário mediu perto do número escolhido (mesmo jogo e resolução). */
export type ConferenciaDoMedido =
  | ({ tipo: 'conferido' } & MedidoFps & { conferencia: Conferencia })
  | ({ tipo: 'outro-preset' } & MedidoFps)
  | ({ tipo: 'outra-placa' } & MedidoFps);

/**
 * Confere a medição mais recente do jogo com o número da célula, quando ela é da mesma resolução: no
 * mesmo preset da tabela, "dentro", "acima" ou "abaixo do esperado"; noutro preset ou com outra placa
 * de vídeo, não dá pra comparar. null sem medição nessa resolução ou sem número.
 */
export function conferenciaDaCelula(linha: LinhaFps, celula: CelulaFps): ConferenciaDoMedido | null {
  const medido = linha.medido;
  if (!medido || medido.medicao.resolucao !== celula.resolucao || celula.resultado.tipo === 'sem') return null;
  if (medido.outraPlaca) return { tipo: 'outra-placa', ...medido };
  if (medido.medicao.preset !== linha.preset) return { tipo: 'outro-preset', ...medido };
  const conferencia = conferirMedido(celula.resultado, medido.medicao.fpsMedio);
  return conferencia ? { tipo: 'conferido', ...medido, conferencia } : null;
}

/** Para onde a ação de um caso "sem estimativa" leva. */
export type AbaDaAcao = 'nova-rodada' | 'meu-pc';

export interface ExplicacaoSem {
  titulo: string;
  texto: string;
  acao?: { rotulo: string; aba: AbaDaAcao };
}

/**
 * O motivo de não haver número e o que fazer (os textos do canvas "Casos especiais"). `placa` é o
 * nome da placa de vídeo do PC da tela (a do vídeo integrado, nesse caso).
 */
export function explicarSem(
  motivo: MotivoSemFps,
  contexto: { jogo: string; resolucao: Resolucao; placa: string },
  dados: DadosFps = DADOS_FPS,
): ExplicacaoSem {
  const medir = { rotulo: 'Medir na Nova rodada', aba: 'nova-rodada' as const };
  const aparece = 'O que você medir aparece na coluna "Você mediu".';
  switch (motivo) {
    case 'video-integrado':
      return {
        titulo: 'Sem estimativa no vídeo integrado',
        texto: `Seu PC usa o vídeo do processador: ${contexto.placa}. Os reviews não testam esses jogos no vídeo integrado, então o app não estima. ${aparece}`,
        acao: { rotulo: 'Medir um jogo na Nova rodada', aba: 'nova-rodada' },
      };
    case 'placa-fora-da-base':
      return {
        titulo: 'Escolha a sua placa no Meu PC',
        texto: `A placa do seu PC, "${contexto.placa}", não está na base. Escolha a placa certa (ou a mais parecida) e a estimativa aparece.`,
        acao: { rotulo: 'Abrir o Meu PC', aba: 'meu-pc' },
      };
    case 'jogo-sem-pesquisa':
      return {
        titulo: `${contexto.jogo} não está na pesquisa`,
        texto: `A pesquisa cobre ${dados.jogos.length} jogos. Para os outros, o app mostra só o FPS que você medir, sem estimativa.`,
        acao: medir,
      };
    case 'minecraft':
      return {
        titulo: 'Sem estimativa no Minecraft',
        texto: `O Minecraft depende mais do processador, e nenhum site testa o jogo puro. ${aparece}`,
        acao: medir,
      };
    case 'placa-sem-indice':
      return {
        titulo: 'Sem estimativa para esta placa',
        texto: `A ${contexto.placa} não tem índice de força em ${contexto.resolucao}: nem a Tom's Hardware testou, nem a pesquisa tem números dela que bastem pra calcular. ${aparece}`,
        acao: medir,
      };
    case 'sem-bancada':
      return {
        titulo: 'Sem estimativa nesta resolução',
        texto: `Nenhum review testou placas que bastem de ${contexto.jogo} em ${contexto.resolucao} pra calcular o peso do jogo. ${aparece}`,
      };
  }
}

/** Uma nota curta sobre o Cyberpunk 2077 do usuário (por que ele não entrou como segunda estimativa). */
export interface NotaCyberpunk {
  titulo?: string;
  texto: string;
  /** O que fazer pra ele entrar. */
  dica?: string;
}

/** Por que a medição do Cyberpunk não serve de base, pelo que o arquivo disse (ou não disse). */
function porQueNaoServe(m: MedicaoJogo): string {
  if (m.origem === 'digitado') return 'Ele foi digitado: o app não sabe o preset nem o ray tracing do teste.';
  const presetOutro = m.presetDoArquivo !== undefined && !ehPresetAltoDoArquivo(m.presetDoArquivo);
  if (m.rayTracing === true && presetOutro) return `O arquivo do teste diz preset ${m.presetDoArquivo} com ray tracing.`;
  if (m.rayTracing === true) return 'O arquivo do teste diz ray tracing ligado.';
  if (presetOutro) return `O arquivo do teste diz preset ${m.presetDoArquivo}.`;
  if (m.presetDoArquivo !== undefined) return 'O arquivo do teste não diz se o ray tracing estava ligado.';
  if (m.rayTracing === false) return 'O arquivo do teste não diz o preset.';
  return 'O app não sabe o preset nem o ray tracing desse teste (só o summary.json do benchmark diz; medições de antes da 0.11.0 não guardaram).';
}

/**
 * A nota do painel sobre o Cyberpunk 2077 do usuário numa estimativa sem segunda estimativa (o canvas
 * "Cyberpunk medido com ray tracing" e os outros motivos). null quando não há o que dizer (o próprio
 * Cyberpunk, ou poucas placas com os dois jogos publicados).
 */
export function notaDoCyberpunk(
  motivo: MotivoSemSegunda | null,
  cyberpunk: MedicaoJogo | null,
  resolucao: Resolucao,
): NotaCyberpunk | null {
  switch (motivo) {
    case 'nao-elegivel':
      if (!cyberpunk) return null;
      return {
        titulo: 'Seu Cyberpunk não entra na conta',
        texto: `${porQueNaoServe(cyberpunk)} O número aparece em "Você mediu", mas não serve de base para estimar os outros jogos, que são sem ray tracing.`,
        dica:
          cyberpunk.origem === 'digitado'
            ? 'Importe o summary.json de um teste no preset Alto, sem ray tracing, para ele virar uma segunda estimativa.'
            : 'Rode no preset Alto, sem ray tracing, para ele virar uma segunda estimativa.',
      };
    case 'outra-placa':
      return { texto: 'Seu Cyberpunk 2077 foi medido com outra placa: ele só entra na conta com a placa de agora.' };
    case 'outra-resolucao':
      return cyberpunk
        ? { texto: `Seu Cyberpunk 2077 foi medido em ${cyberpunk.resolucao}: ele só entra na conta dos jogos em ${cyberpunk.resolucao}.` }
        : null;
    case 'sem-medicao':
      return {
        texto: `Meça o Cyberpunk 2077 em ${resolucao}, no preset Alto e sem ray tracing: ele vira uma segunda estimativa.`,
      };
    case 'mesmo-jogo':
    case 'poucas-placas':
    case null:
      return null;
  }
}
