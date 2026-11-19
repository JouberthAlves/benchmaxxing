import { useId, useState, type KeyboardEvent } from 'react';

interface Props {
  valor: string;
  aoConfirmar: (iniciais: string) => void;
}

const TOTAL = 3;

/** Só A–Z, maiúsculas, no máximo 3 (acentos viram a letra sem acento). */
function limpar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, TOTAL);
}

/** Campo de verdade com visual de fliperama: 3 letras grandes e cursor "_" piscando. */
export function Iniciais({ valor, aoConfirmar }: Props) {
  const id = useId();
  const [texto, setTexto] = useState(valor);
  const [mensagem, setMensagem] = useState('');

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (texto.length === TOTAL) {
      aoConfirmar(texto);
      setMensagem(`Iniciais confirmadas: ${texto}.`);
    } else {
      setMensagem('Use 3 letras, de A a Z.');
    }
  }

  const posCursor = Math.min(texto.length, TOTAL);
  const slots = Array.from({ length: TOTAL + 1 }, (_, i) => {
    if (i < texto.length) return { chave: i, letra: texto[i] ?? '', cursor: false };
    return { chave: i, letra: '', cursor: i === posCursor };
  });

  return (
    <div className="iniciais">
      <label className="iniciais-titulo rotulo-caps" htmlFor={id}>
        Digite suas iniciais
      </label>
      <div className="iniciais-campo">
        <input
          id={id}
          className="iniciais-input"
          type="text"
          value={texto}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby={`${id}-dica ${id}-msg`}
          onChange={(e) => {
            setTexto(limpar(e.target.value));
            setMensagem('');
          }}
          onKeyDown={aoTeclar}
        />
        <span className="iniciais-letras" aria-hidden="true">
          {slots.map((s) => (
            <span key={s.chave} className={s.chave === TOTAL ? 'iniciais-slot iniciais-slot--fim' : 'iniciais-slot'}>
              {s.cursor ? <span className="iniciais-cursor">_</span> : s.letra}
            </span>
          ))}
        </span>
      </div>
      <p className="iniciais-dica" id={`${id}-dica`}>
        aparece quando o seu PC entra no placar
      </p>
      <p className="iniciais-msg" id={`${id}-msg`} role="status">
        {mensagem}
      </p>
    </div>
  );
}
