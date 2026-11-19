import type { ReactNode } from 'react';

interface Props {
  titulo?: ReactNode;
  children: ReactNode;
  tipo?: 'aviso' | 'info';
}

/** Caixa de aviso (estado --aviso). Cor chapada, sem ícone. */
export function Aviso({ titulo, children, tipo = 'aviso' }: Props) {
  return (
    <div className={`aviso aviso--${tipo}`} role="note">
      {titulo ? <p className="aviso-titulo">{titulo}</p> : null}
      <div className="aviso-texto">{children}</div>
    </div>
  );
}
