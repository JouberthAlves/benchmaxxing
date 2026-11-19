import { useId, type ReactNode } from 'react';
import { Selo } from './Selo';

interface Props {
  titulo?: ReactNode;
  /** Mostra o selo EXEMPLO no canto. */
  exemplo?: boolean;
  className?: string;
  /** Rótulo acessível quando não há título visível. */
  rotulo?: string;
  acoes?: ReactNode;
  children: ReactNode;
}

export function Painel({ titulo, exemplo = false, className, rotulo, acoes, children }: Props) {
  const id = useId();
  const classes = ['painel', className].filter(Boolean).join(' ');
  return (
    <section className={classes} aria-labelledby={titulo ? id : undefined} aria-label={titulo ? undefined : rotulo}>
      {titulo ? (
        <header className="painel-cab">
          <h2 className="painel-titulo" id={id}>
            {titulo}
          </h2>
          {acoes || exemplo ? (
            <div className="painel-cab-lado">
              {acoes}
              {exemplo ? <Selo /> : null}
            </div>
          ) : null}
        </header>
      ) : exemplo ? (
        <div className="painel-selo-solto">
          <Selo />
        </div>
      ) : null}
      {children}
    </section>
  );
}
