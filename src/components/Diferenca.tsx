import { fmtPct } from '../domain/formato';

interface Props {
  a: number | null | undefined;
  b: number | null | undefined;
  /** Temperatura: menor é melhor. */
  menorMelhor?: boolean;
  /** A comparação não vale (resolução ou preset mudou): a diferença vai em --muted, sem verde nem vermelho. */
  neutra?: boolean;
}

/** Diferença de b em relação a a, em %: --ok quando melhorou, --erro quando piorou (Comparar e jogos). */
export function Diferenca({ a, b, menorMelhor = false, neutra = false }: Props) {
  if (a === null || a === undefined || b === null || b === undefined || a === 0) return <span className="mudo">—</span>;
  const pct = ((b - a) / a) * 100;
  const arred = Math.round(pct * 10) / 10;
  if (arred === 0) return <span className="mudo">{fmtPct(0)}</span>;
  if (neutra) {
    return (
      <span className="mudo">
        {fmtPct(pct)}
        <span className="sr-only"> (a comparação não vale)</span>
      </span>
    );
  }
  const melhorou = menorMelhor ? arred < 0 : arred > 0;
  return (
    <span className={melhorou ? 'cor-ok' : 'cor-erro'}>
      {fmtPct(pct)}
      <span className="sr-only">{melhorou ? ' (melhorou)' : ' (piorou)'}</span>
    </span>
  );
}
