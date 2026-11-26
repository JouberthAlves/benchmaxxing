/**
 * Aviso do FurMark 2 de teste de antes do início da rodada (v0.8.0). Num arquivo à parte, sem os
 * leitores: a Nova rodada monta o aviso na hora de mostrar (o início da rodada muda quando o log do
 * HWiNFO chega depois do FurMark) sem puxar os leitores pro pacote principal.
 */

/** "2026-11-26T03:22:27" → "26/11/2026 às 03:22" (pra aviso). */
export function dataHoraLegivel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]} às ${m[4]}:${m[5]}` : iso;
}

/** "AAAA-MM-DDTHH:MM:SS" (hora local) → Date; inválida → null. */
export function dataLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** O aviso quando o teste lido (`data`, hora local) é de antes do início da rodada; senão null. */
export function avisoTesteAntigo(data: string | null, inicioRodada: Date | undefined): string | null {
  if (!data || !inicioRodada) return null;
  const quando = dataLocal(data);
  if (!quando || quando.getTime() >= inicioRodada.getTime()) return null;
  return `O teste mais recente do arquivo é de ${dataHoraLegivel(data)}, antes do início desta rodada: confira se o FurMark 2 rodou de novo.`;
}
