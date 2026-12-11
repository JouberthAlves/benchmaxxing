/**
 * Ligação dos leitores de arquivo com a Nova rodada (v0.8.0): qual leitor cada item usa, a mensagem
 * quando o arquivo foi solto no item errado e os números lidos como texto pra "Editar números". Sem
 * React: testável no Vitest. Carrega sob demanda (import dinâmico na Nova rodada): os leitores ficam
 * fora do pacote principal.
 */
import { juntarTrechosDoBlender, trechosDaBateriaBlender } from '../../domain/blender/trechos';
import type { AlvoBlender } from '../../domain/blender/tipos';
import { lerCrystalDiskMark } from '../../domain/importar/crystaldiskmark';
import { decodificar } from '../../domain/importar/comum';
import { lerCyberpunk, tipoCyberpunk, type ArquivoBytes } from '../../domain/importar/cyberpunk';
import { lerFurmark } from '../../domain/importar/furmark';
import { lerHwinfo, type OpcoesHwinfo } from '../../domain/importar/hwinfo';
import { NOME_FORMATO, reconhecer, type FormatoArquivo } from '../../domain/importar/reconhecer';
import { ehPresetAltoDoArquivo } from '../../domain/rodada';
import type { IdBateria, PontoSerie, TipoBateria, TrechoBateria } from '../../domain/tipos';
import { erroGrandeDemais, MAX_BYTES_LEITURA } from './numerosLidos';

export { MAX_BYTES_LEITURA };

export type Importacao =
  | {
      ok: true;
      importados: Record<string, number>;
      avisos: string[];
      /** HWiNFO: a série reduzida, os trechos e a hora da 1ª linha do log. */
      serie?: PontoSerie[];
      trechos?: TrechoBateria[];
      inicioLog?: string;
      /**
       * FurMark 2: data e hora da linha lida (pro aviso de teste de antes da rodada, montado na hora de
       * mostrar: o início da rodada muda quando o log do HWiNFO chega depois).
       */
      dataTeste?: string;
      /**
       * v0.11.0, Cyberpunk 2077: o `presetName` e o `rayTracingEnabled` do summary.json (só com o
       * frames.csv, não vêm).
       */
      presetDoArquivo?: string;
      rayTracing?: boolean;
    }
  | { ok: false; erro: string };

export interface ContextoImportacao {
  /** Início desta rodada (o FurMark avisa se o teste do arquivo é de antes). */
  inicioRodada?: Date;
  /** HWiNFO (Parte 2): a hora em que cada teste foi marcado como feito (desempata os trechos). */
  marcas?: OpcoesHwinfo['marcas'];
  /** HWiNFO (Parte 2): os trechos conferidos à mão ("Confirmar trechos"). */
  trechos?: readonly TrechoBateria[];
  /** v0.12.0, HWiNFO: a bateria do perfil (na Blender, os trechos do render no lugar do CPU-Z e do FurMark 2). */
  bateria?: TipoBateria;
  /**
   * v0.12.0, HWiNFO na Blender: o início e o fim de cada alvo que o app rodou (`execucoesDoBlender`).
   * Com elas, os trechos do render saem das horas do app (o palpite pela carga fica de fora).
   */
  execucoesBlender?: readonly { alvo: AlvoBlender; inicio: Date; fim: Date }[];
}

/**
 * v0.12.0: a segunda leitura (com os trechos dados) marca todos com a confiança alta. Os que vieram
 * do palpite pela carga (o parado e o CrystalDiskMark, quando o app não tem as horas deles) voltam com
 * a confiança que tinham, pra conferência continuar pedindo "confira" neles.
 */
export function comConfiancaDeAntes(
  lidos: readonly TrechoBateria[],
  dados: readonly TrechoBateria[],
): TrechoBateria[] {
  return lidos.map((t) => ({ ...t, confianca: dados.find((d) => d.teste === t.teste)?.confianca ?? t.confianca }));
}

/**
 * O log do HWiNFO. v0.12.0: na Blender com o Blender rodado pelo app, duas leituras: a primeira acha
 * os trechos pela carga e dá o início do log; os do render vêm das horas do app
 * (`trechosDaBateriaBlender`), entram no lugar dos achados (`juntarTrechosDoBlender`) e a segunda
 * leitura tira os números deles. Trechos conferidos à mão ("Confirmar trechos") valem como vieram.
 */
function lerLogHwinfo(bytes: Uint8Array, nome: string, contexto: ContextoImportacao) {
  const base: OpcoesHwinfo = {
    ...(contexto.marcas ? { marcas: contexto.marcas } : {}),
    ...(contexto.bateria ? { bateria: contexto.bateria } : {}),
  };
  const r = lerHwinfo(bytes, nome, { ...base, ...(contexto.trechos ? { trechos: contexto.trechos } : {}) });
  const execucoes = contexto.execucoesBlender ?? [];
  if (!r.ok || contexto.trechos || contexto.bateria !== 'blender' || execucoes.length === 0) return r;
  const doApp = trechosDaBateriaBlender(r.detalhes.inicio, execucoes);
  // O app rodou fora do log (o log começou depois, ou é de outro dia): fica o palpite pela carga.
  if (doApp.length === 0) return r;
  const juntos = juntarTrechosDoBlender(r.detalhes.trechos, doApp);
  const relido = lerHwinfo(bytes, nome, { ...base, trechos: juntos });
  if (!relido.ok) return r;
  return { ...relido, detalhes: { ...relido.detalhes, trechos: comConfiancaDeAntes(relido.detalhes.trechos, juntos) } };
}

/** Onde soltar cada formato (pra mensagem do arquivo no item errado). */
const ONDE: Record<FormatoArquivo, string> = {
  hwinfo: 'no item HWiNFO da bateria',
  furmark2: 'no item FurMark 2 da bateria',
  crystaldiskmark: 'no item CrystalDiskMark da bateria',
  cyberpunk: 'no Cyberpunk 2077, no passo dos jogos',
};

/** "Este arquivo parece ser do FurMark 2: solte-o no item FurMark 2 da bateria." (ou vazio). */
export function sugestaoDoItemCerto(bytes: Uint8Array, nome: string, esperado: FormatoArquivo): string {
  const formato = reconhecer(bytes, nome);
  if (!formato || formato === esperado) return '';
  return `Este arquivo parece ser do ${NOME_FORMATO[formato]}: solte-o ${ONDE[formato]}.`;
}

function comSugestao(erro: string, bytes: Uint8Array, nome: string, esperado: FormatoArquivo): string {
  const sugestao = sugestaoDoItemCerto(bytes, nome, esperado);
  return sugestao ? `${erro} ${sugestao}` : erro;
}

/** Lê o arquivo solto num item da bateria com o leitor dele. */
export function importarTeste(
  id: IdBateria,
  bytes: Uint8Array,
  nome: string,
  contexto: ContextoImportacao = {},
): Importacao {
  if (bytes.length > MAX_BYTES_LEITURA) return { ok: false, erro: erroGrandeDemais(bytes.length) };
  switch (id) {
    case 'hwinfo': {
      const r = lerLogHwinfo(bytes, nome, contexto);
      if (!r.ok) return { ok: false, erro: comSugestao(r.erro, bytes, nome, 'hwinfo') };
      return {
        ok: true,
        importados: r.valores,
        avisos: r.avisos,
        serie: r.detalhes.serie,
        trechos: r.detalhes.trechos,
        inicioLog: r.detalhes.inicio,
      };
    }
    case 'furmark2': {
      const r = lerFurmark(bytes, nome, contexto);
      if (!r.ok) return { ok: false, erro: comSugestao(r.erro, bytes, nome, 'furmark2') };
      return { ok: true, importados: r.valores, avisos: r.avisos, ...(r.detalhes.data ? { dataTeste: r.detalhes.data } : {}) };
    }
    case 'crystaldiskmark': {
      const r = lerCrystalDiskMark(bytes, nome);
      if (!r.ok) return { ok: false, erro: comSugestao(r.erro, bytes, nome, 'crystaldiskmark') };
      return { ok: true, importados: r.valores, avisos: r.avisos };
    }
    case 'cpuz':
      return { ok: false, erro: 'O CPU-Z não grava a pontuação do Bench em arquivo: digite os números.' };
  }
}

/**
 * v0.11.0: "O teste foi com ray tracing (ou preset {x}): …" quando o summary.json diz ray tracing ou
 * um preset que não é o High; null quando não diz nenhum dos dois (inclusive sem o summary.json).
 */
export function avisoCyberpunkForaDaEstimativa(preset: string | null, rayTracing: boolean | null): string | null {
  const presetOutro = preset !== null && !ehPresetAltoDoArquivo(preset) ? `preset ${preset}` : null;
  const como = [rayTracing === true ? 'ray tracing' : null, presetOutro].filter(Boolean).join(' e ');
  if (!como) return null;
  return `O teste foi com ${como}: ele conta como medido, mas não entra na estimativa dos outros jogos.`;
}

/**
 * Lê os arquivos do benchmark do Cyberpunk 2077 (summary.json e/ou frames.csv). v0.11.0: devolve
 * também o preset e o ray tracing do summary.json (pra medição salva), com o aviso quando o teste não
 * serve pra estimativa dos outros jogos.
 */
export function importarCyberpunk(arquivos: readonly ArquivoBytes[], pc: { cpu?: string; gpu?: string }): Importacao {
  const grande = arquivos.find((a) => a.bytes.length > MAX_BYTES_LEITURA);
  if (grande) return { ok: false, erro: erroGrandeDemais(grande.bytes.length) };
  const r = lerCyberpunk(arquivos, pc);
  if (r.ok) {
    const { preset, rayTracing } = r.detalhes;
    const aviso = avisoCyberpunkForaDaEstimativa(preset, rayTracing);
    return {
      ok: true,
      importados: r.valores,
      avisos: aviso ? [...r.avisos, aviso] : r.avisos,
      ...(preset === null ? {} : { presetDoArquivo: preset }),
      ...(rayTracing === null ? {} : { rayTracing }),
    };
  }
  const errado = arquivos.map((a) => sugestaoDoItemCerto(a.bytes, a.nome, 'cyberpunk')).find(Boolean);
  return { ok: false, erro: errado ? `${r.erro} ${errado}` : r.erro };
}

/**
 * Qual arquivo do Cyberpunk é este (pra trocar só o do mesmo tipo quando a pessoa solta um de cada
 * vez): o frames.csv, o summary.json, ou null (não é do benchmark: não troca nada).
 */
export function tipoArquivoCyberpunk(bytes: Uint8Array): 'frames' | 'summary' | null {
  const lido = decodificar(bytes);
  return lido.ok ? tipoCyberpunk(lido.texto) : null;
}

/** "x.csv não é do benchmark do Cyberpunk 2077 e ficou de fora." com a sugestão do item certo, se houver. */
export function avisoArquivoDeFora(bytes: Uint8Array, nome: string): string {
  const sugestao = sugestaoDoItemCerto(bytes, nome, 'cyberpunk');
  return `${nome} não é do benchmark do Cyberpunk 2077 e ficou de fora.${sugestao ? ` ${sugestao}` : ''}`;
}
