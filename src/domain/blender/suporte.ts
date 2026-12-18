/**
 * Bateria Blender (v0.12.0): o que o Blender 4.5 consegue usar. Lê a lista do `devices` do launcher,
 * diz o backend de cada fabricante, se a placa de vídeo tem suporte e qual item da lista é a placa
 * do PC. Funções puras. Spec: `_spec/v0.12.0-blender.md`, seção 5.
 */
import type { PecaBaseGpu, PecaBaseIgpu } from '../base';
import { ehNomeDeIgpu } from '../videoIntegrado';
import { normalizarNomeDispositivo } from './saidaLauncher';
import {
  TEXTO_IGPU_FORA_DA_BASE,
  TEXTO_IGPU_SEM_SUPORTE,
  TEXTO_POLARIS_SEM_SUPORTE,
  TIPOS_DISPOSITIVO,
  type TipoDispositivo,
  type TipoDispositivoGpu,
} from './tipos';

/** Um item do `devices --blender-version 4.5.0`. */
export interface DispositivoListado {
  /** O nome com `normalizarNomeDispositivo` (sem " (Display)", espaços juntados): é o que se compara. */
  nome: string;
  tipo: TipoDispositivo;
  /**
   * O nome exatamente como o launcher imprimiu (só sem espaço nas pontas), pro `--device-name`: a
   * seção 2 da spec pede o nome exato, e falta conferir se o launcher aceita sem " (Display)".
   */
  nomeLauncher: string;
}

export const TEXTO_PLACA_DESCONHECIDA = 'Não sei se o Blender 4.5 consegue usar esta placa de vídeo.';
export const TEXTO_DRIVER_ANTIGO =
  'O Blender só achou a placa no modo CUDA. Atualize o driver da NVIDIA (535 ou mais novo) e tente de novo.';
export const TEXTO_NAO_LISTADA = 'O Blender não achou a placa de vídeo. Atualize o driver e tente de novo.';

function ehTipoDispositivo(t: string): t is TipoDispositivo {
  return (TIPOS_DISPOSITIVO as readonly string[]).includes(t);
}

/** Saída do `devices` (`nome<TAB>tipo` por linha, CRLF ou LF) → a lista; linha fora do formato fica de fora. */
export function lerDispositivos(stdout: string): DispositivoListado[] {
  const lista: DispositivoListado[] = [];
  for (const linha of stdout.split(/\r?\n/)) {
    const tab = linha.indexOf('\t');
    if (tab < 0) continue;
    const bruto = linha.slice(0, tab).trim();
    const nome = normalizarNomeDispositivo(bruto);
    const tipo = linha.slice(tab + 1).trim();
    if (nome === '' || !ehTipoDispositivo(tipo)) continue;
    lista.push({ nome, tipo, nomeLauncher: bruto });
  }
  return lista;
}

/** NVIDIA → OptiX (nunca CUDA), AMD → HIP, Intel → oneAPI; outro fabricante → null. */
export function backendDoFabricante(fabricante: string): TipoDispositivoGpu | null {
  switch (fabricante.trim().toLowerCase()) {
    case 'nvidia':
      return 'OPTIX';
    case 'amd':
      return 'HIP';
    case 'intel':
      return 'ONEAPI';
    default:
      return null;
  }
}

export type SuporteGpu = { suportada: true; tipo: TipoDispositivoGpu } | { suportada: false; motivo: string };

const semSuporte = (motivo: string): SuporteGpu => ({ suportada: false, motivo });
const com = (tipo: TipoDispositivoGpu): SuporteGpu => ({ suportada: true, tipo });

/** Placa fora da base: pelo nome que o Windows leu. */
function suportePeloNome(nome: string): SuporteGpu {
  if (/geforce|rtx|gtx|quadro|nvidia/i.test(nome)) return com('OPTIX');
  if (/radeon\s+rx\s*[4-5]\d{2}\b/i.test(nome)) return semSuporte(TEXTO_POLARIS_SEM_SUPORTE);
  if (/radeon\s+rx\s*[5-9]\d{3}\b/i.test(nome)) return com('HIP');
  if (/intel.*\barc\b|\barc\s+[ab]\d{3}/i.test(nome)) return com('ONEAPI');
  if (/vega/i.test(nome)) return semSuporte(TEXTO_IGPU_SEM_SUPORTE);
  // "Radeon Graphics" pode ser Vega ou RDNA (Ryzen 7000): o texto não afirma que é Vega. v1.0.0: o
  // vídeo integrado da Intel (UHD, HD, Iris, "Intel(R) Graphics") também fica fora da nota de GPU.
  if (/radeon\(tm\)\s+graphics|radeon\s+graphics/i.test(nome) || ehNomeDeIgpu(nome)) return semSuporte(TEXTO_IGPU_FORA_DA_BASE);
  return semSuporte(TEXTO_PLACA_DESCONHECIDA);
}

/**
 * v1.0.0: o motivo padrão de um vídeo integrado da base sem nota de GPU no Blender: os da AMD são Vega
 * (o Blender 4.5 não renderiza neles); os da Intel (id "intel-…") ficam "só placa dedicada". v1.1.0: os
 * AMD RDNA (AM5, `rdna`) também ficam "só placa dedicada".
 */
export function textoIgpuDaBase(igpu: Pick<PecaBaseIgpu, 'id' | 'rdna'>): string {
  return igpu.id.startsWith('intel-') || igpu.rdna === true ? TEXTO_IGPU_FORA_DA_BASE : TEXTO_IGPU_SEM_SUPORTE;
}

/**
 * A placa de vídeo do PC roda no Blender 4.5? Na ordem: vídeo integrado da base (sem suporte; v1.0.0: o
 * da Intel fica "só placa dedicada", ver `textoIgpuDaBase`), id no mapa
 * `semSuporte` da base Blender, fabricante da peça da base e, fora da base, o nome lido.
 */
export function suporteGpuBlender(
  gpu: PecaBaseGpu | PecaBaseIgpu | null,
  nomeLido: string,
  semSuporteGpu: Readonly<Record<string, string>>,
): SuporteGpu {
  if (gpu === null) return suportePeloNome(nomeLido);
  if ('cpu' in gpu) return semSuporte(textoIgpuDaBase(gpu));
  const motivo = Object.hasOwn(semSuporteGpu, gpu.id) ? semSuporteGpu[gpu.id] : undefined;
  if (motivo !== undefined) return semSuporte(motivo);
  const tipo = backendDoFabricante(gpu.fabricante);
  return tipo ? com(tipo) : semSuporte(`Não sei se o Blender 4.5 consegue usar a ${gpu.nome}.`);
}

export type EscolhaGpu =
  | { ok: true; dispositivo: DispositivoListado }
  | { ok: false; motivo: 'nao-listada' | 'driver-antigo' | 'ambigua'; texto: string };

/** Chave pra comparar nomes de placa: minúsculas, sem fabricante, (R), (TM), ®, ™ e "graphics". */
function chave(nome: string): string {
  return nome
    .toLowerCase()
    .replace(/\(r\)|\(tm\)|®|™/g, ' ')
    .replace(/\b(nvidia|amd|intel|graphics)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vídeo integrado na lista do launcher ("Radeon", "Radeon 780M", "Radeon Vega 8"). */
function ehIntegrado(k: string): boolean {
  return k === 'radeon' || /\bradeon \d{3,4}m\b/.test(k) || /vega/.test(k);
}

/**
 * O item da lista do `devices` que é a placa do PC, no backend escolhido. Vídeo integrado nunca é
 * candidato. Um candidato só com a chave do `nomeGpu` → ok; dois ou mais com a mesma chave (duas placas
 * iguais) → ambígua, porque o mesmo `--device-name` não separa as duas. Sem candidato: OptiX com a placa
 * só em CUDA é driver antigo; senão a placa não foi listada.
 */
export function escolherDispositivoGpu(
  lista: readonly DispositivoListado[],
  tipo: TipoDispositivoGpu,
  nomeGpu: string,
): EscolhaGpu {
  const candidatos = lista.filter((d) => d.tipo === tipo && !ehIntegrado(chave(d.nome)));
  const alvo = chave(nomeGpu);
  const iguais = candidatos.filter((d) => chave(d.nome) === alvo);
  const [igual] = iguais;
  if (igual !== undefined && iguais.length === 1) return { ok: true, dispositivo: igual };
  const [unico] = candidatos;
  if (unico !== undefined && candidatos.length === 1) return { ok: true, dispositivo: unico };
  if (candidatos.length > 1) {
    return { ok: false, motivo: 'ambigua', texto: `Achei mais de uma placa de vídeo e não sei qual é a ${nomeGpu}.` };
  }
  if (tipo === 'OPTIX' && lista.some((d) => d.tipo === 'CUDA')) {
    return { ok: false, motivo: 'driver-antigo', texto: TEXTO_DRIVER_ANTIGO };
  }
  return { ok: false, motivo: 'nao-listada', texto: TEXTO_NAO_LISTADA };
}
