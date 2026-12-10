/**
 * Base Blender (v0.12.0): a conferência do `src/data/base/blender.json` (gerado do snapshot CC0 do
 * Open Data por `scripts/gerar-base-blender.mjs`) e a busca da referência de cada peça. Funções puras;
 * nenhum `import` de JSON aqui: a integração importa o arquivo e chama `validarBaseBlender`.
 */
import { ehNumero, ehObjeto } from '../perfil';
import { VERSAO_BLENDER, type BaseBlender, type ReferenciaBlender, type ReferenciaBlenderGpu } from './tipos';

/** Os backends de placa de vídeo que a base aceita (nunca CUDA nem METAL). */
const TIPOS_GPU: readonly string[] = ['OPTIX', 'HIP', 'ONEAPI'];
const SISTEMAS: readonly string[] = ['windows', 'todos'];

/** Execuções a partir das quais a referência é "fonte única" (1 a 4 = estimativa). */
const AMOSTRA_FONTE_UNICA = 5;

function ehTexto(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '';
}

/** O problema de uma referência (sem o ponto final), ou null se ela está certa. */
function problemaDaReferencia(v: unknown, gpu: boolean): string | null {
  if (!ehObjeto(v)) return 'não é um objeto';
  if (!ehNumero(v.valor) || v.valor <= 0) return 'o valor tem de ser um número maior que 0';
  if (!ehNumero(v.amostra) || !Number.isInteger(v.amostra) || v.amostra < 1) return 'a amostra tem de ser um inteiro de 1 ou mais';
  const seloCerto = v.amostra >= AMOSTRA_FONTE_UNICA ? 'fonte-unica' : 'estimativa';
  if (v.selo !== seloCerto) return `o selo não bate com a amostra (${v.amostra} ${v.amostra === 1 ? 'execução' : 'execuções'})`;
  if (!SISTEMAS.includes(v.sistema as string)) return 'o sistema tem de ser windows ou todos';
  // 'windows' só com 5 execuções ou mais no Windows; com menos, a referência usa todos os sistemas.
  if (v.sistema === 'windows' && v.amostra < AMOSTRA_FONTE_UNICA) return 'o sistema windows precisa de 5 execuções ou mais';
  if (!ehTexto(v.nomeOpenData)) return 'falta o nome no Open Data';
  const comp = v.compartilhadaCom;
  if (comp !== undefined && !(Array.isArray(comp) && comp.every(ehTexto))) return 'compartilhadaCom tem de ser uma lista de textos';
  if (gpu && !TIPOS_GPU.includes(v.tipoDispositivo as string)) return 'o tipo de dispositivo tem de ser OPTIX, HIP ou ONEAPI';
  return null;
}

/** O primeiro problema de uma lista de referências (`cpus` ou `gpus`), ou null. */
function problemaDaLista(v: unknown, gpu: boolean): string | null {
  const rotulo = gpu ? 'da placa de vídeo' : 'do processador';
  if (!ehObjeto(v)) return `A base Blender não tem a lista ${gpu ? 'de placas de vídeo' : 'de processadores'}.`;
  for (const [id, ref] of Object.entries(v)) {
    const problema = problemaDaReferencia(ref, gpu);
    if (problema) return `Referência inválida ${rotulo} ${id}: ${problema}.`;
  }
  return null;
}

/** O problema de uma âncora (tem de existir na lista com o mesmo valor), ou null. */
function problemaDaAncora(v: unknown, lista: Record<string, unknown>, gpu: boolean): string | null {
  const nome = gpu ? 'GPU' : 'CPU';
  if (!ehObjeto(v) || !ehTexto(v.id) || !ehNumero(v.valor) || v.valor <= 0) return `A âncora de ${nome} da base Blender não tem id e valor.`;
  const ref = Object.hasOwn(lista, v.id) ? lista[v.id] : undefined;
  if (!ehObjeto(ref)) return `A âncora de ${nome} (${v.id}) não está ${gpu ? 'nas placas de vídeo' : 'nos processadores'} da base Blender.`;
  if (ref.valor !== v.valor) return `A âncora de ${nome} (${v.id}) tem valor diferente da referência dela.`;
  return null;
}

/**
 * Confere a base Blender inteira (a forma de `BaseBlender`). O erro diz o primeiro problema achado:
 * versão do Blender, data, snapshot, cada referência (valor, amostra, selo coerente com a amostra,
 * sistema ('windows' só com 5 execuções ou mais), nome no Open Data, compartilhadaCom e, na GPU, o
 * backend), as âncoras e as sem suporte.
 */
export function validarBaseBlender(dados: unknown): { ok: true; base: BaseBlender } | { ok: false; erro: string } {
  const falha = (erro: string) => ({ ok: false as const, erro });
  if (!ehObjeto(dados)) return falha('A base Blender não é um objeto.');
  if (!ehTexto(dados.versaoBlender)) return falha('A base Blender não diz a versão do Blender.');
  if (dados.versaoBlender !== VERSAO_BLENDER) {
    return falha(`A base Blender é do Blender ${dados.versaoBlender}; a bateria usa o ${VERSAO_BLENDER}.`);
  }
  if (typeof dados.versao !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dados.versao)) {
    return falha('A base Blender não tem a data do snapshot (AAAA-MM-DD).');
  }
  const s = dados.snapshot;
  if (!ehObjeto(s) || !ehTexto(s.arquivo) || !ehTexto(s.sha256)) {
    return falha('A base Blender não diz de que snapshot veio (arquivo e SHA-256).');
  }
  const doCpu = problemaDaLista(dados.cpus, false);
  if (doCpu) return falha(doCpu);
  const doGpu = problemaDaLista(dados.gpus, true);
  if (doGpu) return falha(doGpu);
  const a = dados.ancoras;
  if (!ehObjeto(a)) return falha('A base Blender não tem as âncoras.');
  const cpus = dados.cpus as Record<string, unknown>;
  const gpus = dados.gpus as Record<string, unknown>;
  const daAncora = problemaDaAncora(a.cpu, cpus, false) ?? problemaDaAncora(a.gpu, gpus, true);
  if (daAncora) return falha(daAncora);
  const sem = dados.semSuporteGpu;
  if (!ehObjeto(sem) || !Object.values(sem).every(ehTexto)) {
    return falha('A lista de placas sem suporte (semSuporteGpu) tem de ter só textos.');
  }
  return { ok: true, base: dados as unknown as BaseBlender };
}

/** A referência Blender do processador pelo id da base de peças, ou null. */
export function referenciaCpu(base: BaseBlender, id: string | undefined): ReferenciaBlender | null {
  return id && Object.hasOwn(base.cpus, id) ? (base.cpus[id] ?? null) : null;
}

/** A referência Blender da placa de vídeo pelo id da base de peças, ou null. */
export function referenciaGpu(base: BaseBlender, id: string | undefined): ReferenciaBlenderGpu | null {
  return id && Object.hasOwn(base.gpus, id) ? (base.gpus[id] ?? null) : null;
}

/** "Blender 4.5.0 · Open Data de 2026-12-10 (CC0)". */
export function textoFonteBlender(base: BaseBlender): string {
  return `Blender ${base.versaoBlender} · Open Data de ${base.versao} (CC0)`;
}
