/** Peças do perfil: converte uma peça da base ("Trocar") no formato de `Specs` e monta o texto de cada linha. */
import {
  acharCpu,
  acharDisco,
  acharGpu,
  acharIgpu,
  BASE,
  cpuPorId,
  ehNomeDeIgpu,
  metricaPrincipal,
  SUFIXOS_DE_LINHA,
  type BaseDePecas,
  type PecaBaseCpu,
  type PecaBaseDisco,
  type PecaBaseGpu,
  type PecaBaseIgpu,
  type PecaDaBase,
} from './base';
import { fmt, lerNumero } from './formato';
import { chipsetDaPlaca, chipsetSemNotaDaPlaca, linhaDoChipset, textoDoChipsetSemNota, vramDaPeca, type MarcaChipset } from './nota';
import type { Armazenamento, Peca, Specs, SpecsPerfil, TipoDdr } from './tipos';

export { SUFIXOS_DE_LINHA };

/**
 * v1.2.0: o tipo de memória que o soquete aceita, quando ele só aceita um: AM5, LGA1851 e sTR5 só usam
 * DDR5; AM4, LGA1200, LGA2066 e LGA2011-v3, só DDR4. LGA1700 (DDR4 ou DDR5, pela placa), LGA1151 (DDR4
 * ou DDR3L) e os BGA: null, vale o que o Windows ou a pessoa disser.
 */
export function ddrDoSoquete(soquete: string): TipoDdr | null {
  if (soquete === 'AM5' || soquete === 'LGA1851' || soquete === 'sTR5') return 'DDR5';
  if (soquete === 'AM4' || soquete === 'LGA1200' || soquete === 'LGA2066' || soquete === 'LGA2011-v3') return 'DDR4';
  return null;
}

/** v1.2.0: o tipo de memória que o processador aceita (pelo soquete na base), ou null quando aceita os dois ou não está na base. */
export function ddrDaPlataforma(cpu: Pick<Peca, 'nome' | 'baseId'> | null, base: BaseDePecas = BASE): TipoDdr | null {
  if (!cpu) return null;
  const naBase = cpuPorId(cpu.baseId, base) ?? acharCpu(cpu.nome, base);
  return naBase ? ddrDoSoquete(naBase.soquete) : null;
}

/**
 * v1.2.0: a RAM lida do Windows com o tipo que o soquete exige; a mesma RAM quando ele aceita os dois ou
 * ela já combina. Só na leitura: lá a velocidade é a medida, e só o tipo pode ter vindo errado.
 */
function ramDaPlataforma(ram: SpecsPerfil['ram'], ddr: TipoDdr | null): SpecsPerfil['ram'] {
  return ddr && ram.ddr !== ddr ? { ...ram, ddr } : ram;
}

/** v1.2.0: a dica do campo Tipo da memória quando o escolhido não combina com o processador. */
export function dicaDoDdr(escolhido: TipoDdr, daPlataforma: TipoDdr | null): string | undefined {
  return daPlataforma && escolhido !== daPlataforma ? `Este processador só usa ${daPlataforma}.` : undefined;
}

/**
 * v0.9.0: peça da base real (CPU, placa de vídeo ou iGPU) no formato do perfil, com o `baseId`.
 * "Trocar peça" no Meu PC e na boas-vindas.
 */
export function pecaDeBase(p: PecaBaseCpu | PecaBaseGpu | PecaBaseIgpu): Peca {
  if ('soquete' in p) {
    const detalhes: Record<string, string> = p.nucleos > 0 ? { núcleos: `${p.nucleos} núcleos, ${p.threads} threads` } : {};
    return { tipo: 'cpu', nome: p.nome, detalhes, baseId: p.id };
  }
  if ('cpu' in p) return { tipo: 'gpu', nome: p.nome, detalhes: { vídeo: 'Integrado ao processador' }, baseId: p.id };
  return { tipo: 'gpu', nome: p.nome, detalhes: p.vram ? { memória: `${p.vram} GB` } : {}, baseId: p.id };
}

/** v0.9.0: disco da base real no formato do perfil, com o `baseId`. */
export function discoDeBase(p: PecaBaseDisco): Armazenamento {
  return { nome: p.nome, tipo: p.tipo, gb: p.gb ?? 0, baseId: p.id };
}

/** As peças que se trocam pela base, no Meu PC (todas escolhidas) e na boas-vindas (podem faltar). */
export interface PecasTrocaveis {
  cpu: Peca | null;
  gpu: Peca | null;
  placa: Peca | null;
  ram: SpecsPerfil['ram'] | null;
  armazenamento: readonly (Armazenamento | null)[];
}

/** Chave da linha de um disco: "disco-0", "disco-1"… */
export function chaveDisco(i: number): string {
  return `disco-${i}`;
}

/**
 * Troca uma peça pela escolhida na base real ("Trocar peça" no Meu PC e na boas-vindas), com o
 * `baseId`. `chave` é 'cpu', 'gpu' ou 'disco-N'. Placa-mãe (pelo chipset), RAM e fonte não vêm da
 * base: são digitadas.
 */
export function comPecaDaBase<T extends PecasTrocaveis>(s: T, chave: string, p: PecaDaBase): T {
  if ('classe' in p) {
    if (!chave.startsWith('disco-')) return s;
    const i = Number(chave.replace('disco-', ''));
    return { ...s, armazenamento: s.armazenamento.map((d, j) => (j === i ? discoDeBase(p) : d)) };
  }
  // v1.2.0: trocar o processador não mexe na memória (a velocidade é da memória antiga); se o tipo não
  // combinar com o soquete novo, a linha da RAM avisa (`detalheRam` com o tipo da plataforma).
  if (chave === 'cpu' && 'soquete' in p) return { ...s, cpu: pecaDeBase(p) };
  if (chave === 'gpu' && !('soquete' in p)) return { ...s, gpu: pecaDeBase(p) };
  return s;
}

/** Texto curto de uma peça da base na busca do Meu PC: núcleos e soquete, VRAM, tipo do disco. */
export function detalheDaPecaBase(p: PecaDaBase): string {
  if ('soquete' in p) {
    const nucleos = p.nucleos > 0 ? `${p.nucleos} núcleos, ${p.threads} threads` : '';
    return [nucleos, p.soquete].filter((t) => t !== '').join(' · ');
  }
  if ('classe' in p) return p.tipo;
  if ('cpu' in p) return `Vídeo integrado do ${p.cpu}`;
  return p.vram ? `${p.vram} GB` : p.fabricante;
}

/**
 * O texto da busca do Meu PC e da boas-vindas: sem acento, minúsculas, espaços únicos. v1.0.0: hífen e
 * sublinhado viram espaço, então "i5 12400f" acha o "Core i5-12400F".
 */
export function normalizarBusca(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** As peças da base que têm o texto digitado no nome, no detalhe ou num apelido (vazio = todas). */
export function buscarNaBase<P extends PecaDaBase>(pecas: readonly P[], texto: string): readonly P[] {
  const termo = normalizarBusca(texto);
  if (!termo) return pecas;
  return pecas.filter((p) => normalizarBusca(`${p.nome} ${detalheDaPecaBase(p)} ${p.apelidos.join(' ')}`).includes(termo));
}

/**
 * "Similares" da busca do Meu PC: as peças de desempenho mais parecido com a de referência, pela
 * métrica principal (CPU: multi do CPU-Z; GPU: FurMark; disco: 4K de leitura). A referência é a peça
 * atual na base ou, fora da base, `medida` (o valor da última rodada); sem nenhuma, lista vazia. Peça
 * sem a métrica não entra.
 */
export function pecasSimilares(
  pecas: readonly PecaDaBase[],
  atualId: string | undefined,
  medida?: number,
  quantas = 3,
): PecaDaBase[] {
  const comMetrica = pecas.flatMap((p) => {
    const m = metricaPrincipal(p);
    return m === null ? [] : [{ p, m }];
  });
  // A referência é a métrica da peça atual na base ou, fora da base, o valor medido na última rodada.
  // Sem nenhum dos dois não há "similar" a oferecer.
  const daBase = comMetrica.find((x) => x.p.id === atualId)?.m;
  const referencia = daBase ?? (typeof medida === 'number' && Number.isFinite(medida) && medida > 0 ? medida : undefined);
  if (referencia === undefined) return [];
  return comMetrica
    .filter((x) => x.p.id !== atualId)
    .sort((a, b) => Math.abs(a.m - referencia) - Math.abs(b.m - referencia) || a.p.nome.localeCompare(b.p.nome))
    .slice(0, quantas)
    .map((x) => x.p);
}

/**
 * Placa-mãe digitada no Meu PC e na boas-vindas (v0.9.0: a placa vale pelo chipset). Sem modelo, o
 * nome é "Placa-mãe B550"; sem chipset escolhido, vale o que o nome disser.
 */
export function placaDigitada(nome: string, chipset: string | null): Peca {
  const limpo = nome.trim();
  const doNome = limpo ? chipsetDaPlaca({ tipo: 'placa', nome: limpo, detalhes: {} }) : null;
  const escolhido = chipset ?? doNome;
  return {
    tipo: 'placa',
    nome: limpo || (escolhido ? `Placa-mãe ${escolhido}` : 'Placa-mãe'),
    detalhes: escolhido ? { chipset: escolhido } : {},
  };
}

/**
 * A placa depois de "Ler do PC de novo": a lida, mas a mesma placa cujo nome não diz o chipset (placa
 * OEM, "Dell 0K240Y") mantém o chipset escolhido no Meu PC. Placa que não deu pra ler fica a atual.
 */
export function placaRelida(lida: Peca | null, atual: Peca | null): Peca | null {
  if (!lida) return atual;
  const escolhido = atual?.detalhes.chipset;
  if (!escolhido || chipsetDaPlaca(lida) || lida.nome !== atual.nome) return lida;
  return { ...lida, detalhes: { ...lida.detalhes, chipset: escolhido } };
}

/**
 * v1.1.0: a linha da placa-mãe no Meu PC e na boas-vindas: "Chipset B760"; o chipset sem nota (W, Q, C,
 * X299, Z97…); o chipset da outra marca (não combina com o processador); ou `semChipset` quando o nome
 * não diz.
 * `escolher`: o Select de chipset aparece (o chipset falta ou é da outra marca).
 */
export function textoDaPlaca(
  placa: Peca | null,
  marca: MarcaChipset | null,
  semChipset: string,
): { texto: string; escolher: boolean } {
  const linha = linhaDoChipset(chipsetDaPlaca(placa, marca));
  if (linha && marca && linha.marca !== marca) {
    return {
      texto: `Chipset ${linha.chipset}, de placa ${linha.marca}: não combina com o processador ${marca}. Escolha o chipset certo.`,
      escolher: true,
    };
  }
  if (linha) return { texto: `Chipset ${linha.chipset}`, escolher: false };
  const semNota = chipsetSemNotaDaPlaca(placa);
  if (semNota) return { texto: `Chipset ${semNota}. ${textoDoChipsetSemNota(semNota)}`, escolher: false };
  return { texto: semChipset, escolher: true };
}

export function nomeRam(r: SpecsPerfil['ram']): string {
  const porModulo = r.modulos > 0 ? r.gb / r.modulos : r.gb;
  return `${r.modulos}×${fmt(porModulo)} GB ${r.ddr} ${r.mhz} MHz`;
}

/**
 * "Dual channel" ou "Single channel". v1.2.0: com o tipo que o processador aceita (`daPlataforma`) e a
 * memória do outro tipo (processador trocado, ou perfil gravado antes da 1.2.0), o aviso vai junto.
 */
export function detalheRam(r: SpecsPerfil['ram'], daPlataforma: TipoDdr | null = null): string {
  const canais = r.modulos >= 2 ? 'Dual channel' : 'Single channel';
  return daPlataforma && r.ddr !== daPlataforma ? `${canais} · Este processador só usa ${daPlataforma}: confira a memória.` : canais;
}

/** Chaves de `detalhes` que não são texto de tela (v0.9.0: o device PCI da placa de vídeo). */
const DETALHES_OCULTOS: ReadonlySet<string> = new Set(['deviceId']);

export function detalhePeca(p: Peca): string {
  return Object.entries(p.detalhes)
    .filter(([k]) => !DETALHES_OCULTOS.has(k))
    .map(([, v]) => v)
    .join(' · ');
}

/* ------------------------------------------------------------------ */
/* Peças lidas do PC × base de peças                                   */
/* ------------------------------------------------------------------ */

/** O que não ajuda a comparar nomes de peças (marca, "Processor", "(R)"…). */
const RUIDO_NOME = [/\(r\)/g, /\(tm\)/g, /[®™]/g, /-core\b/g, /\b(amd|intel|nvidia|processor|graphics)\b/g];

/** Palavras do nome em minúsculas, sem marca, "Processor", "-Core", "(R)", "(TM)" e "Graphics" (usado pelo Cyberpunk). */
export function palavrasDoNome(nome: string): string[] {
  let t = nome.toLowerCase();
  for (const r of RUIDO_NOME) t = t.replace(r, ' ');
  return t.split(/[\s,]+/).filter(Boolean);
}

/**
 * v0.9.0: peças lidas do PC casadas com a base real (seção 1.3 do spec). CPU, placa de vídeo (pelo
 * device PCI, nome e VRAM; sem placa de vídeo, a iGPU do processador) e discos ganham o nome da base
 * e o `baseId`. A placa-mãe ganha `detalhes.chipset` quando o nome diz. Sem par, a peça fica como
 * lida, sem `baseId` (o Meu PC mostra "fora da base").
 */
export function specsComBase(s: SpecsPerfil, base: BaseDePecas = BASE): SpecsPerfil {
  const cpuAchado = acharCpu(s.cpu.nome, base);
  const cpu: Peca = cpuAchado ? { ...s.cpu, nome: cpuAchado.nome, baseId: cpuAchado.id } : s.cpu;
  const gpuAchada = ehNomeDeIgpu(s.gpu.nome)
    ? acharIgpu(s.cpu.nome, base)
    : acharGpu(s.gpu.nome, s.gpu.detalhes.deviceId, undefined, base);
  const gpu: Peca = gpuAchada ? { ...s.gpu, nome: gpuAchada.nome, baseId: gpuAchada.id } : s.gpu;
  let placa = s.placa;
  if (placa && !placa.detalhes.chipset) {
    const chipset = chipsetDaPlaca(placa);
    if (chipset) placa = { ...placa, detalhes: { ...placa.detalhes, chipset } };
  }
  // v1.2.0: o Windows pode não saber o tipo da memória (SMBIOSMemoryType 0 vira DDR4 na leitura); num
  // soquete que só aceita um tipo, vale o do soquete.
  const ram = ramDaPlataforma(s.ram, cpuAchado ? ddrDoSoquete(cpuAchado.soquete) : null);
  return {
    ...s,
    cpu,
    gpu,
    placa,
    ram,
    armazenamento: s.armazenamento.map((d) => {
      const achado = acharDisco(d.nome, d.gb, base);
      // O tipo e o tamanho continuam os lidos do disco.
      return achado ? { ...d, nome: achado.nome, baseId: achado.id } : d;
    }),
  };
}

/**
 * v0.9.0, perfis gravados antes da 0.9.0 (sem `baseId`): CPU, placa de vídeo (ou a iGPU) e discos
 * que casam com a base pelo nome ganham o `baseId`, sem trocar o nome. Devolve o mesmo objeto quando
 * nada muda (quem carrega o perfil só grava de novo se mudou).
 */
export function comBaseIdPeloNome(s: SpecsPerfil, base: BaseDePecas = BASE): SpecsPerfil {
  let mudou = false;
  let cpu = s.cpu;
  if (!cpu.baseId) {
    const achado = acharCpu(cpu.nome, base);
    if (achado) {
      cpu = { ...cpu, baseId: achado.id };
      mudou = true;
    }
  }
  let gpu = s.gpu;
  if (!gpu.baseId) {
    const achada = ehNomeDeIgpu(gpu.nome)
      ? acharIgpu(s.cpu.nome, base)
      : acharGpu(gpu.nome, gpu.detalhes.deviceId, vramDaPeca(gpu), base);
    if (achada) {
      gpu = { ...gpu, baseId: achada.id };
      mudou = true;
    }
  }
  const armazenamento = s.armazenamento.map((d) => {
    if (d.baseId) return d;
    const achado = acharDisco(d.nome, d.gb, base);
    if (!achado) return d;
    mudou = true;
    return { ...d, baseId: achado.id };
  });
  return mudou ? { ...s, cpu, gpu, armazenamento } : s;
}

/** O perfil com `comBaseIdPeloNome` aplicado; o mesmo objeto quando nada muda. */
export function perfilComBaseId<P extends { specs: SpecsPerfil }>(perfil: P, base: BaseDePecas = BASE): P {
  const specs = comBaseIdPeloNome(perfil.specs, base);
  return specs === perfil.specs ? perfil : { ...perfil, specs };
}

/** v0.9.0: "fora da base" = a peça não tem `baseId` (não casou nem foi escolhida na busca). */
export function semBaseId(p: { baseId?: string } | null): boolean {
  return !p?.baseId;
}

/* ------------------------------------------------------------------ */
/* Fonte: watts digitados                                              */
/* ------------------------------------------------------------------ */

export const WATTS_MIN = 100;
export const WATTS_MAX = 2000;
export const ERRO_WATTS = `Use um valor entre ${WATTS_MIN} e ${WATTS_MAX} W.`;

/**
 * Lê o campo de watts: vazio = null ("Não sei"); inteiro de 100 a 2000 = o número; o resto
 * (0, 50, 2500, 650,5) = 'invalido', que nunca é gravado.
 */
export function lerWatts(texto: string): number | null | 'invalido' {
  if (texto.trim() === '') return null;
  const n = lerNumero(texto);
  if (n === null || !Number.isInteger(n) || n < WATTS_MIN || n > WATTS_MAX) return 'invalido';
  return n;
}

/** "600 W · 80 Plus", ou "Não sei". */
export function nomeFonte(fonte: Specs['fonte'] | null): string {
  return fonte ? `${fmt(fonte.watts)} W · ${fonte.certificacao}` : 'Não sei';
}

/* ------------------------------------------------------------------ */
/* RAM: digitada (v0.9.0)                                              */
/* ------------------------------------------------------------------ */

/** Limites dos campos da memória (total em GB, velocidade em MT/s, quantidade de pentes). */
export const LIMITES_RAM = {
  gb: { min: 1, max: 2048 },
  mts: { min: 800, max: 12000 },
  pentes: { min: 1, max: 16 },
} as const;

export interface TextosRam {
  gb: string;
  mts: string;
  pentes: string;
  ddr: TipoDdr;
}

export type ErrosRam = Partial<Record<'gb' | 'mts' | 'pentes', string>>;

function inteiroEntre(texto: string, min: number, max: number): number | null {
  const n = lerNumero(texto);
  return n !== null && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/**
 * Os campos da memória no Meu PC e na boas-vindas: a RAM do perfil, ou os erros de cada campo
 * (nada é gravado com erro).
 */
export function lerRam(t: TextosRam): { ram: SpecsPerfil['ram'] } | { erros: ErrosRam } {
  const gb = inteiroEntre(t.gb, LIMITES_RAM.gb.min, LIMITES_RAM.gb.max);
  const mts = inteiroEntre(t.mts, LIMITES_RAM.mts.min, LIMITES_RAM.mts.max);
  const pentes = inteiroEntre(t.pentes, LIMITES_RAM.pentes.min, LIMITES_RAM.pentes.max);
  if (gb !== null && mts !== null && pentes !== null) return { ram: { gb, mhz: mts, modulos: pentes, ddr: t.ddr } };
  const erros: ErrosRam = {};
  if (gb === null) erros.gb = `Use um número inteiro entre ${LIMITES_RAM.gb.min} e ${fmt(LIMITES_RAM.gb.max)} GB.`;
  if (mts === null) erros.mts = `Use um número inteiro entre ${fmt(LIMITES_RAM.mts.min)} e ${fmt(LIMITES_RAM.mts.max)} MT/s.`;
  if (pentes === null) erros.pentes = `Use de ${LIMITES_RAM.pentes.min} a ${LIMITES_RAM.pentes.max} pentes.`;
  return { erros };
}

/**
 * Os campos preenchidos com a memória atual (ou vazios). v1.2.0: vazios, o tipo começa no que o
 * processador aceita (`ddrPadrao`, DDR5 num AM5 ou LGA1851); sem ele, DDR4.
 */
export function textosDaRam(r: SpecsPerfil['ram'] | null, ddrPadrao: TipoDdr | null = null): TextosRam {
  return r
    ? { gb: String(r.gb), mts: String(r.mhz), pentes: String(r.modulos), ddr: r.ddr }
    : { gb: '', mts: '', pentes: '2', ddr: ddrPadrao ?? 'DDR4' };
}
