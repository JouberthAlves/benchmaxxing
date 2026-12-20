/**
 * Builds do ranking (v0.9.0). `src/data/builds.json` é digitado só com ids da base e especificações
 * (nenhuma nota); a nota de cada build sai das mesmas regras da nota do seu PC (`notasDoPc`), com os
 * valores da base e a temperatura de referência (5.000).
 */
import dados from '../data/builds.json';
import { BASE, cpuPorId, discoPorId, gpuPorId, igpuPorId, type BaseDePecas } from './base';
import { calcularNotaGeral, CHIPSETS, NOTA_MAXIMA, notasDoPc, type Chipset } from './nota';
import { discoDeBase, pecaDeBase } from './pecas';
import { ehNumero, ehObjeto } from './perfil';
import type { FaixaBuild, NotaPeca, SpecsPerfil, TipoDdr } from './tipos';

/** Uma build como está no `builds.json`. */
export interface DefBuild {
  id: string;
  nome: string;
  /** id do CPU na base. */
  cpu: string;
  /** id da placa de vídeo na base (ausente na build de vídeo integrado). */
  gpu?: string;
  /** id da iGPU na base (só na build sem placa de vídeo). */
  igpu?: string;
  /** id do disco na base. */
  disco: string;
  ram: { gb: number; mts: number; pentes: number; ddr: TipoDdr };
  placa: { nome: string; chipset: Chipset };
  /** `selo` no texto do Meu PC ("Sem certificação", "80 Plus", "80 Plus Bronze"…). */
  fonte: { watts: number; selo: string };
}

export interface BuildDaBase {
  id: string;
  nome: string;
  faixa: FaixaBuild;
  /** Nota geral, sem teto (a Threadripper passa de 10.000). */
  nota: number;
  acimaDoTopo: boolean;
  threadripper: boolean;
  /** As 7 notas, na ORDEM_NOTA, cada uma com o selo da métrica que usou. */
  notas: NotaPeca[];
  /** As peças no formato do perfil (com o baseId de CPU, vídeo e disco). */
  specs: SpecsPerfil;
}

function ehTexto(v: unknown): v is string {
  return typeof v === 'string' && v !== '';
}

function ehDefBuild(v: unknown): v is DefBuild {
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
if (!Array.isArray(lidas) || !lidas.every(ehDefBuild)) throw new Error('src/data/builds.json não tem a forma das builds.');

/** As builds do builds.json, na ordem da lista (a nota sobe com a lista). */
export const DEFS_BUILDS: readonly DefBuild[] = lidas;

/**
 * v1.3.0: as 6 builds AM5 e LGA1851 com DDR5 que entraram no placar da Clássica. O placar Blender continua com
 * a escada dele (16 builds): a base Blender ainda não tem esses processadores.
 */
export const IDS_BUILDS_V130: ReadonlySet<string> = new Set([
  'am5-integrado',
  'am5-rx-9060-xt',
  'intel-rtx-5060',
  'am5-rx-9070-xt',
  'intel-rtx-5070',
  'intel-rtx-4090',
]);

/** Faixa pela nota: < 4.000 entrada · < 6.000 médio · < 7.500 alto · < 9.000 entusiasta · resto topo; Threadripper = acima. */
export function faixaDaNota(nota: number, threadripper = false): FaixaBuild {
  if (threadripper) return 'acima';
  if (nota < 4000) return 'entrada';
  if (nota < 6000) return 'médio';
  if (nota < 7500) return 'alto';
  if (nota < 9000) return 'entusiasta';
  return 'topo';
}

function precisa<T>(achado: T | null, rotulo: string, id: string): T {
  if (!achado) throw new Error(`builds.json: ${rotulo} "${id}" não existe na base de peças.`);
  return achado;
}

/** As peças da build no formato do perfil. Lança erro se algum id não existe na base. */
export function specsDaBuild(d: DefBuild, base: BaseDePecas = BASE): SpecsPerfil {
  const cpu = precisa(cpuPorId(d.cpu, base), 'CPU', d.cpu);
  const video = d.gpu ? precisa(gpuPorId(d.gpu, base), 'GPU', d.gpu) : precisa(igpuPorId(d.igpu, base), 'iGPU', d.igpu ?? '');
  const disco = precisa(discoPorId(d.disco, base), 'disco', d.disco);
  return {
    cpu: pecaDeBase(cpu),
    gpu: pecaDeBase(video),
    placa: { tipo: 'placa', nome: d.placa.nome, detalhes: { chipset: d.placa.chipset } },
    fonte: { watts: d.fonte.watts, certificacao: d.fonte.selo },
    ram: { gb: d.ram.gb, mhz: d.ram.mts, modulos: d.ram.pentes, ddr: d.ram.ddr },
    armazenamento: [discoDeBase(disco)],
  };
}

/** A nota da build: as regras da seção 2 com os valores da base e a temperatura de referência. */
export function calcularBuild(d: DefBuild, base: BaseDePecas = BASE): BuildDaBase {
  const specs = specsDaBuild(d, base);
  const notas = notasDoPc(specs, {}, { build: true }, base);
  const nota = calcularNotaGeral(notas);
  const threadripper = cpuPorId(d.cpu, base)?.threadripper === true;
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

/** As builds de PC comum (21 desde a 1.3.0) e a Threadripper, com a nota calculada, na ordem do builds.json. */
export const BUILDS: readonly BuildDaBase[] = DEFS_BUILDS.map((d) => calcularBuild(d));

/** "Notas calculadas da base de peças (versão 2026-12-08)" (detalhe de cada build). */
export function textoFonteDasBuilds(base: BaseDePecas = BASE): string {
  return `Notas calculadas da base de peças (versão ${base.versao})`;
}
