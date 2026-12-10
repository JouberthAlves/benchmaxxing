/**
 * Ranking Blender (v0.12.0): as builds do `src/data/builds-blender.json` com a nota da bateria Blender
 * (`notasDoPcBlender` com os valores da base Blender e a temperatura de referência). A lista é a mesma
 * escada da Clássica com 4 trocas (decisão do usuário, 2026-12-10): nenhuma build de vídeo integrado
 * nem de placa sem suporte no Blender 4.5. A regra de "fora do ranking" continua como proteção: vídeo
 * integrado, placa sem suporte e peça sem referência ficam fora, com o motivo.
 */
import dados from '../../data/builds-blender.json';
import { BASE, cpuPorId, gpuPorId, type BaseDePecas } from '../base';
import { faixaDaNota, specsDaBuild, type BuildDaBase, type DefBuild } from '../builds';
import { calcularNotaGeral, CHIPSETS, NOTA_MAXIMA } from '../nota';
import { ehNumero, ehObjeto } from '../perfil';
import { referenciaCpu, referenciaGpu } from './baseBlender';
import { notasDoPcBlender } from './notaBlender';
import type { BaseBlender } from './tipos';

/* ------------------------------------------------------------------ */
/* Lista de builds (conferida na carga, como o builds.ts confere a dele) */
/* ------------------------------------------------------------------ */

function ehTexto(v: unknown): v is string {
  return typeof v === 'string' && v !== '';
}

/** A forma de uma build do JSON: ids em texto, só uma de `gpu`/`igpu`, RAM, placa (chipset conhecido) e fonte. */
export function ehDefBuildBlender(v: unknown): v is DefBuild {
  if (!ehObjeto(v) || !ehTexto(v.id) || !ehTexto(v.nome) || !ehTexto(v.cpu) || !ehTexto(v.disco)) return false;
  if ((v.gpu === undefined) === (v.igpu === undefined)) return false;
  if (v.gpu !== undefined && !ehTexto(v.gpu)) return false;
  if (v.igpu !== undefined && !ehTexto(v.igpu)) return false;
  const { ram, placa, fonte } = v;
  return (
    ehObjeto(ram) &&
    ehNumero(ram.gb) &&
    ehNumero(ram.mts) &&
    ehNumero(ram.pentes) &&
    (ram.ddr === 'DDR4' || ram.ddr === 'DDR5') &&
    ehObjeto(placa) &&
    ehTexto(placa.nome) &&
    CHIPSETS.some((c) => c.chipset === placa.chipset) &&
    ehObjeto(fonte) &&
    ehNumero(fonte.watts) &&
    ehTexto(fonte.selo)
  );
}

const lidas: unknown = dados;
if (!Array.isArray(lidas) || !lidas.every(ehDefBuildBlender)) {
  throw new Error('src/data/builds-blender.json não tem a forma das builds.');
}

/** As builds do ranking Blender (builds-blender.json), na ordem da lista (a nota sobe com a lista). */
export const DEFS_BUILDS_BLENDER: readonly DefBuild[] = lidas;

/* ------------------------------------------------------------------ */
/* Nota de cada build                                                  */
/* ------------------------------------------------------------------ */

/** Uma build que fica fora do ranking Blender, com o motivo. */
export interface BuildForaBlender {
  id: string;
  nome: string;
  motivo: string;
}

export const MOTIVO_VIDEO_INTEGRADO = 'Vídeo integrado: sem suporte no Blender 4.5.';

function semReferencia(nome: string): string {
  return `Sem referência do Blender 4.5 para o ${nome}.`;
}

/**
 * A nota Blender da build, ou o motivo de ela ficar fora: vídeo integrado; placa sem suporte no
 * Blender 4.5 (o motivo da base); CPU ou placa sem referência. Lança erro se algum id não existe na
 * base de peças (como `specsDaBuild`).
 */
export function calcularBuildBlender(d: DefBuild, baseBlender: BaseBlender, base: BaseDePecas = BASE): BuildDaBase | BuildForaBlender {
  const specs = specsDaBuild(d, base);
  const fora = (motivo: string): BuildForaBlender => ({ id: d.id, nome: d.nome, motivo });
  if (d.igpu || !d.gpu) return fora(MOTIVO_VIDEO_INTEGRADO);
  if (Object.hasOwn(baseBlender.semSuporteGpu, d.gpu)) return fora(baseBlender.semSuporteGpu[d.gpu]);
  const cpu = cpuPorId(d.cpu, base);
  if (!referenciaCpu(baseBlender, d.cpu)) return fora(semReferencia(cpu?.nome ?? d.cpu));
  if (!referenciaGpu(baseBlender, d.gpu)) return fora(semReferencia(gpuPorId(d.gpu, base)?.nome ?? d.gpu));
  const notas = notasDoPcBlender(specs, {}, baseBlender, { build: true }, base);
  const nota = calcularNotaGeral(notas);
  const threadripper = cpu?.threadripper === true;
  return {
    id: d.id,
    nome: d.nome,
    faixa: faixaDaNota(nota, threadripper),
    nota,
    acimaDoTopo: nota > NOTA_MAXIMA,
    threadripper,
    notas,
    specs,
  };
}

function ehFora(b: BuildDaBase | BuildForaBlender): b is BuildForaBlender {
  return 'motivo' in b;
}

/**
 * As builds com nota Blender (na ordem da lista; por padrão a do builds-blender.json) e as que ficaram
 * fora, com o motivo.
 */
export function rankingBlender(
  baseBlender: BaseBlender,
  base: BaseDePecas = BASE,
  defs: readonly DefBuild[] = DEFS_BUILDS_BLENDER,
): { builds: BuildDaBase[]; fora: BuildForaBlender[] } {
  const builds: BuildDaBase[] = [];
  const fora: BuildForaBlender[] = [];
  for (const d of defs) {
    const b = calcularBuildBlender(d, baseBlender, base);
    if (ehFora(b)) fora.push(b);
    else builds.push(b);
  }
  return { builds, fora };
}

/** "Notas calculadas da base Blender (Open Data de 2026-12-10)" (detalhe de cada build). */
export function textoFonteDasBuildsBlender(baseBlender: BaseBlender): string {
  return `Notas calculadas da base Blender (Open Data de ${baseBlender.versao})`;
}
