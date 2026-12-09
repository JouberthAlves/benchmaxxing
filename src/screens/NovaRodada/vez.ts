/**
 * Tela da bateria da Nova rodada (v0.9.1, opção B, "só o próximo aberto"): qual teste é o da vez, a
 * etiqueta de cada item e o resumo de uma linha do item feito. Funções puras (testadas em vez.test.ts).
 */
import { fmt } from '../../domain/formato';
import { valoresDoEstado, type EstadoTeste } from '../../domain/rodada';
import type { IdBateria } from '../../domain/tipos';
import { BATERIA } from './bateria';

type Estados = Readonly<Record<IdBateria, Pick<EstadoTeste, 'estado'>>>;

/**
 * O teste da vez: o primeiro pendente na ordem da bateria. Depois de "Marcar início da bateria", o
 * HWiNFO fica "em andamento" (o log está gravando) e não é o da vez; quando os outros três estiverem
 * feitos, a vez volta pra ele (parar o log e soltar o CSV). Tudo feito: null.
 */
export function testeDaVez(estados: Estados, inicioMarcado: boolean): IdBateria | null {
  const pendentes = BATERIA.map((b) => b.id).filter((id) => estados[id].estado === 'pendente');
  if (pendentes.length === 0) return null;
  if (inicioMarcado) return pendentes.find((id) => id !== 'hwinfo') ?? 'hwinfo';
  return pendentes[0] ?? null;
}

export type EtiquetaItem = 'agora' | 'feito' | 'próximo' | 'em andamento' | 'pendente';

/**
 * A etiqueta do item: "agora" (o da vez), "feito", "próximo" (o que vira o da vez depois deste),
 * "em andamento" (o HWiNFO gravando o log) ou "pendente".
 */
export function etiquetaDoItem(id: IdBateria, estados: Estados, inicioMarcado: boolean): EtiquetaItem {
  if (estados[id].estado !== 'pendente') return 'feito';
  const vez = testeDaVez(estados, inicioMarcado);
  if (id === vez) return 'agora';
  if (vez && testeDaVez({ ...estados, [vez]: { estado: 'digitado' } }, inicioMarcado) === id) return 'próximo';
  if (id === 'hwinfo' && inicioMarcado) return 'em andamento';
  return 'pendente';
}

const umaCasa = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** "5.786 / 5.207": os dois números (o que faltar vira "—"); nenhum dos dois, null. */
function par(a: number | undefined, b: number | undefined, formato: (n: number) => string): string | null {
  if (a === undefined && b === undefined) return null;
  return `${a === undefined ? '—' : formato(a)} / ${b === undefined ? '—' : formato(b)}`;
}

/**
 * O resumo de uma linha do item feito, com o que foi lido (ou digitado):
 * CPU-Z "single 559,6 · multi 6.049,1"; FurMark 2 "11.915 pontos"; CrystalDiskMark "5.786 / 5.207
 * MB/s · 4K 50,4 / 49,5"; HWiNFO "log de 32 min · 4 trechos" (digitado: as temperaturas máximas).
 * Sem número nenhum: "".
 */
export function resumoDoItem(
  id: IdBateria,
  estado: Pick<EstadoTeste, 'estado' | 'importados' | 'valores' | 'serie' | 'trechos'>,
): string {
  // Os mesmos números que a rodada salva: os lidos, com a correção feita à mão por cima.
  const v = valoresDoEstado(estado);
  const partes: string[] = [];
  switch (id) {
    case 'hwinfo': {
      const ultimo = estado.serie?.[estado.serie.length - 1];
      if (ultimo) partes.push(`log de ${Math.max(1, Math.round(ultimo.t / 60))} min`);
      const trechos = estado.trechos?.length ?? 0;
      if (trechos > 0) partes.push(`${trechos} ${trechos === 1 ? 'trecho' : 'trechos'}`);
      if (partes.length === 0) {
        if (v.tempMaxCpu !== undefined) partes.push(`CPU ${umaCasa.format(v.tempMaxCpu)} °C`);
        if (v.tempMaxGpu !== undefined) partes.push(`GPU ${umaCasa.format(v.tempMaxGpu)} °C`);
      }
      break;
    }
    case 'cpuz':
      if (v.single !== undefined) partes.push(`single ${umaCasa.format(v.single)}`);
      if (v.multi !== undefined) partes.push(`multi ${umaCasa.format(v.multi)}`);
      break;
    case 'furmark2':
      if (v.pontos !== undefined) partes.push(`${fmt(v.pontos)} pontos`);
      break;
    case 'crystaldiskmark': {
      const seq = par(v.leituraSeq, v.escritaSeq, fmt);
      const k4 = par(v.leitura4k, v.escrita4k, (n) => umaCasa.format(n));
      if (seq) partes.push(`${seq} MB/s`);
      if (k4) partes.push(`4K ${k4}`);
      break;
    }
  }
  return partes.join(' · ');
}
