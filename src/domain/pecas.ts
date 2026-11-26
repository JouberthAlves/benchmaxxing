/** Peças do perfil: converte uma peça da base ("Trocar") no formato de `Specs` e monta o texto de cada linha. */
import type { PecaBase } from '../data/exemplo';
import { fmt, lerNumero } from './formato';
import type { Armazenamento, Peca, Specs, SpecsPerfil, TipoArmazenamento } from './tipos';

export function pecaDaBase(p: PecaBase): Peca {
  return { tipo: p.tipo, nome: p.nome, detalhes: { detalhe: p.detalhe } };
}

/** "2×16 GB DDR4 3200 MHz" → { modulos: 2, gb: 32, mhz: 3200 } */
export function ramDaBase(p: PecaBase): SpecsPerfil['ram'] {
  const m = /^(\d+)\s*×\s*(\d+)\s*GB.*?(\d{3,5})\s*MHz/i.exec(p.nome);
  const modulos = m ? Number(m[1]) : 1;
  const porModulo = m ? Number(m[2]) : 8;
  const mhz = m ? Number(m[3]) : 3200;
  return { modulos, gb: modulos * porModulo, mhz, ddr: 'DDR4' };
}

/** "Kingston NV3 1 TB" + "NVMe PCIe 4.0" → { nome, tipo: 'NVMe', gb: 1000 } */
export function discoDaBase(p: PecaBase): Armazenamento {
  const tipo: TipoArmazenamento = /nvme/i.test(p.detalhe) ? 'NVMe' : /\bHD\b/.test(p.detalhe) ? 'HD' : 'SATA SSD';
  const m = /(\d+)\s*(TB|GB)\b/i.exec(p.nome);
  const gb = m ? Number(m[1]) * (m[2]?.toUpperCase() === 'TB' ? 1000 : 1) : 0;
  return { nome: p.nome, tipo, gb };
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
 * Troca uma peça pela escolhida na base ("Trocar" no Meu PC e na boas-vindas). `chave` é 'cpu',
 * 'gpu', 'placa', 'ram' ou 'disco-N'. A fonte não passa por aqui: os watts são digitados.
 */
export function comPecaDaBase<T extends PecasTrocaveis>(s: T, chave: string, p: PecaBase): T {
  if (chave === 'cpu') return { ...s, cpu: pecaDaBase(p) };
  if (chave === 'gpu') return { ...s, gpu: pecaDaBase(p) };
  if (chave === 'placa') return { ...s, placa: pecaDaBase(p) };
  if (chave === 'ram') return { ...s, ram: ramDaBase(p) };
  const i = Number(chave.replace('disco-', ''));
  return { ...s, armazenamento: s.armazenamento.map((d, j) => (j === i ? discoDaBase(p) : d)) };
}

export function nomeRam(r: SpecsPerfil['ram']): string {
  const porModulo = r.modulos > 0 ? r.gb / r.modulos : r.gb;
  return `${r.modulos}×${fmt(porModulo)} GB ${r.ddr} ${r.mhz} MHz`;
}

export function detalheRam(r: SpecsPerfil['ram']): string {
  return r.modulos >= 2 ? 'Dual channel' : 'Single channel';
}

export function detalhePeca(p: Peca): string {
  return Object.values(p.detalhes).join(' · ');
}

/* ------------------------------------------------------------------ */
/* v0.7.0: peças lidas do PC × base de peças                           */
/* ------------------------------------------------------------------ */

/** O que não ajuda a casar o nome lido do Windows com a base (marca, "Processor", "(R)"…). */
const RUIDO_NOME = [/\(r\)/g, /\(tm\)/g, /[®™]/g, /-core\b/g, /\b(amd|intel|nvidia|processor|graphics)\b/g];

/** Palavras do nome em minúsculas, sem marca, "Processor", "-Core", "(R)", "(TM)" e "Graphics". */
export function palavrasDoNome(nome: string): string[] {
  let t = nome.toLowerCase();
  for (const r of RUIDO_NOME) t = t.replace(r, ' ');
  return t.split(/[\s,]+/).filter(Boolean);
}

/**
 * Sufixo de linha que vem como palavra separada ("RX 6600 XT", "RTX 4070 SUPER", "RTX 4070 Ti"): é
 * outro modelo. Se sobra no nome lido sem estar na peça da base, a peça não serve.
 */
export const SUFIXOS_DE_LINHA: ReadonlySet<string> = new Set(['ti', 'super', 'xt', 'xtx', 'gre', 'x3d']);

/**
 * A peça da base cujas palavras estão todas no nome lido ("AMD Ryzen 7 5700X 8-Core Processor" →
 * "Ryzen 7 5700X"), sem que sobre no nome lido um sufixo de linha que a base não tem (a RX 6600 XT
 * não é a RX 6600). Havendo mais de uma, a de mais palavras (a mais específica). Sem par: null.
 */
export function casarComBase(nomeLido: string, tipo: PecaBase['tipo'], base: readonly PecaBase[]): PecaBase | null {
  const lidas = new Set(palavrasDoNome(nomeLido));
  let melhor: PecaBase | null = null;
  let tamanho = 0;
  for (const p of base) {
    if (p.tipo !== tipo) continue;
    const palavras = palavrasDoNome(p.nome);
    if (palavras.length <= tamanho || !palavras.every((w) => lidas.has(w))) continue;
    const daBase = new Set(palavras);
    if ([...lidas].some((w) => SUFIXOS_DE_LINHA.has(w) && !daBase.has(w))) continue;
    melhor = p;
    tamanho = palavras.length;
  }
  return melhor;
}

/**
 * Peças lidas do PC com os nomes da base quando casam (CPU, GPU, placa e discos). Sem par, fica o
 * nome lido: o Meu PC mostra a peça como "fora da base".
 */
export function specsComBase(s: SpecsPerfil, base: readonly PecaBase[]): SpecsPerfil {
  const trocar = (p: Peca): Peca => {
    const achada = casarComBase(p.nome, p.tipo, base);
    return achada ? pecaDaBase(achada) : p;
  };
  return {
    ...s,
    cpu: trocar(s.cpu),
    gpu: trocar(s.gpu),
    placa: s.placa ? trocar(s.placa) : null,
    armazenamento: s.armazenamento.map((d) => {
      const achado = casarComBase(d.nome, 'armazenamento', base);
      // O tipo e o tamanho continuam os lidos do disco.
      return achado ? { ...d, nome: achado.nome } : d;
    }),
  };
}

/** Meu PC e boas-vindas (v0.7.0): PC com DDR5 funciona, mas a memória ainda não tem nota. */
export const AVISO_DDR5 = 'Memória DDR5: ainda sem nota (a base é só DDR4 por enquanto). O resto funciona.';

/** A peça (pelo nome) não está na base de peças: ainda sem desempenho pra nota. */
export function foraDaBase(nome: string, tipo: PecaBase['tipo'], base: readonly PecaBase[]): boolean {
  return !base.some((p) => p.tipo === tipo && p.nome === nome);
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
