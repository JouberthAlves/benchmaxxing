/**
 * Leitor do `_scores.csv` do FurMark 2 (v0.8.0). O arquivo guarda o histórico de todos os testes:
 * vale a última linha (a mais recente).
 * Amostra: um `_scores.csv` real com 27 linhas (NVIDIA 3440×1440 e AMD 1080p).
 */
import { avisoTesteAntigo } from './avisoFurmark';
import {
  decodificar,
  dividirCsv,
  falha,
  isoSemFuso,
  linhasDe,
  numeroDe,
  separadorDe,
  type Leitura,
} from './comum';

export interface DetalhesFurmark {
  /** Ex.: "furmark-gl". */
  demo: string;
  /** Ex.: "OpenGL 3.2.0 Core Profile Context 26.10.1.261008". */
  api: string;
  /** "1920×1080". */
  resolucao: string;
  duracaoS: number | null;
  /** O `renderer` (nome da GPU). */
  gpu: string;
  /** Data e hora da linha ("AAAA-MM-DDTHH:MM:SS", hora local), ou null se não deu pra ler. */
  data: string | null;
}

export interface OpcoesFurmark {
  /** Início da rodada: linha mais antiga que isto ganha aviso. */
  inicioRodada?: Date;
}

/** As colunas que o leitor usa (o cabeçalho tem mais). */
const COLUNAS = ['date', 'demo', 'renderer', 'api_version', 'width', 'height', 'duration', 'max_gpu_temp', 'score', 'avg_fps', 'min_fps'] as const;

/** O demo do teste gráfico FurMark em OpenGL (o único da amostra real). */
const DEMO_PADRAO = 'furmark-gl';

export const AVISO_FORA_DO_PADRAO_FURMARK =
  'Este teste não foi no padrão da bateria (OpenGL, 1920×1080, 60 s): a comparação pode não valer.';

/** "2026.11.14@14:36:36" → ISO sem fuso. */
function dataDe(texto: string): string | null {
  const m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})@(\d{1,2}):(\d{1,2}):(\d{1,2})$/.exec(texto.trim());
  if (!m) return null;
  const [ano, mes, dia, h, min, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  return isoSemFuso(ano, mes, dia, h, min, s);
}

export { avisoTesteAntigo };

/** O cabeçalho é o do `_scores.csv` do FurMark 2? Pro `reconhecer`. */
export function pareceFurmark(texto: string): boolean {
  const primeira = linhasDe(texto.slice(0, 4096))[0] ?? '';
  const campos = dividirCsv(primeira, separadorDe(primeira)).map((c) => c.toLowerCase());
  return campos[0] === 'date' && campos.includes('demo') && campos.includes('score');
}

export function lerFurmark(bytes: Uint8Array, nome: string, opcoes: OpcoesFurmark = {}): Leitura<DetalhesFurmark> {
  void nome;
  const lido = decodificar(bytes);
  if (!lido.ok) return lido;
  const linhas = linhasDe(lido.texto);
  const primeira = linhas[0] ?? '';
  const separador = separadorDe(primeira);
  const cabecalho = dividirCsv(primeira, separador).map((c) => c.toLowerCase());
  if (!pareceFurmark(lido.texto) || COLUNAS.some((c) => !cabecalho.includes(c))) {
    return falha('Este arquivo não parece o _scores.csv do FurMark 2 (o cabeçalho começa com "date,demo,platform").');
  }
  const idx = Object.fromEntries(COLUNAS.map((c) => [c, cabecalho.indexOf(c)])) as Record<(typeof COLUNAS)[number], number>;

  // A última linha com pontuação (a mais recente); uma linha cortada no fim fica de fora.
  let campos: string[] | null = null;
  let cortada = false;
  for (let i = linhas.length - 1; i >= 1; i--) {
    const c = dividirCsv(linhas[i] as string, separador);
    if (c.length >= cabecalho.length && numeroDe(c[idx.score], '.') !== null) {
      campos = c;
      break;
    }
    if (i === linhas.length - 1) cortada = true;
  }
  if (!campos) return falha('O _scores.csv do FurMark 2 não tem nenhum teste completo.');
  const linha: string[] = campos;

  const num = (coluna: (typeof COLUNAS)[number]) => numeroDe(linha[idx[coluna]], '.');
  const pontos = num('score');
  const fpsMedio = num('avg_fps');
  if (pontos === null || fpsMedio === null) return falha('A última linha do FurMark 2 não tem pontos nem FPS médio.');

  const valores: Record<string, number> = { pontos, fpsMedio };
  const fpsMin = num('min_fps');
  const tempMaxGpu = num('max_gpu_temp');
  if (fpsMin !== null) valores.fpsMin = fpsMin;
  if (tempMaxGpu !== null) valores.tempMaxGpu = tempMaxGpu;

  const largura = num('width');
  const altura = num('height');
  // O FurMark grava a duração em milissegundos.
  const duracaoMs = num('duration');
  const duracaoS = duracaoMs === null ? null : Math.round(duracaoMs / 100) / 10;
  const api = linha[idx.api_version] ?? '';
  const demo = linha[idx.demo] ?? '';
  const data = dataDe(linha[idx.date] ?? '');

  const avisos: string[] = [];
  if (cortada) avisos.push('A última linha do arquivo estava cortada: vale o teste anterior a ela.');
  // O padrão: o teste gráfico FurMark ("furmark-gl", o da amostra), em OpenGL, 1920×1080, 60 s. Outro
  // demo (o Knot, o TessMark…) ou outra API dá outra pontuação. FALTA conferir numa amostra real o nome
  // dos outros demos: por isso só o "furmark-gl" passa sem aviso.
  const padrao =
    demo.toLowerCase() === DEMO_PADRAO &&
    (api === '' || /^opengl\b/i.test(api)) &&
    largura === 1920 &&
    altura === 1080 &&
    duracaoS !== null &&
    Math.abs(duracaoS - 60) <= 1;
  if (!padrao) {
    avisos.push(AVISO_FORA_DO_PADRAO_FURMARK);
  }
  const antigo = avisoTesteAntigo(data, opcoes.inicioRodada);
  if (antigo) avisos.push(antigo);

  return {
    ok: true,
    valores,
    avisos,
    detalhes: {
      demo,
      api,
      resolucao: largura !== null && altura !== null ? `${largura}×${altura}` : '',
      duracaoS,
      gpu: linha[idx.renderer] ?? '',
      data,
    },
  };
}
