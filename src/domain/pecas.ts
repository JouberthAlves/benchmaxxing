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
