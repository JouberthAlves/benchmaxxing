/**
 * A Bungee não tem algarismos de largura fixa (sem `tnum`): cada dígito vai numa célula da
 * largura do "0", para os números ficarem em coluna como num placar.
 */
export function NumeroFixo({ texto }: { texto: string }) {
  return (
    <>
      <span className="sr-only">{texto}</span>
      <span className="numero-fixo" aria-hidden="true">
        {[...texto].map((c, i) => (
          <span key={i} className={c >= '0' && c <= '9' ? 'numero-fixo-dig' : 'numero-fixo-sep'}>
            {c}
          </span>
        ))}
      </span>
    </>
  );
}
