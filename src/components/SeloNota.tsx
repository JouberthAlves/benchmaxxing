import type { TipoSelo } from '../data/derivados';

const SELOS: Readonly<Record<TipoSelo, { texto: string; titulo: string }>> = {
  'fonte-unica': { texto: 'fonte única', titulo: 'Valor de uma fonte só' },
  estimativa: { texto: 'estimativa', titulo: 'Menos de 3 fontes: estimativa' },
  'pela-base': { texto: 'pela base', titulo: 'Esta rodada não mediu; usei a média pública do modelo' },
  referencia: { texto: 'referência', titulo: 'A build não tem medição de temperatura' },
};

/**
 * Selo de origem da nota de uma peça (v0.9.0), no estilo do selo EXEMPLO: texto curto e o `title`
 * com o porquê. O texto do title também vai para o leitor de tela (o title sozinho não é lido).
 */
export function SeloNota({ tipo, titulo: outroTitulo }: { tipo: TipoSelo; titulo?: string }) {
  const { texto } = SELOS[tipo];
  const titulo = outroTitulo ?? SELOS[tipo].titulo;
  return (
    <span className="selo selo-nota" title={titulo}>
      {texto}
      <span className="sr-only">: {titulo}</span>
    </span>
  );
}

/** Os selos de uma nota, lado a lado (nada quando a lista é vazia); `titulos` troca o `title` padrão. */
export function SelosNota({ tipos, titulos = {} }: { tipos: readonly TipoSelo[]; titulos?: Partial<Record<TipoSelo, string>> }) {
  if (tipos.length === 0) return null;
  return (
    <span className="selos-nota">
      {tipos.map((t) => (
        <SeloNota key={t} tipo={t} titulo={titulos[t]} />
      ))}
    </span>
  );
}
