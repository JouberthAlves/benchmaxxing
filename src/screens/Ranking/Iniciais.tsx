import { useId, useState, type KeyboardEvent } from 'react';
import { limparIniciais, TOTAL_INICIAIS as TOTAL } from '../../domain/iniciais';

interface Props {
  valor: string;
  aoConfirmar: (iniciais: string) => void;
}

/**
 * Campo de verdade com visual de fliperama: 3 letras grandes e cursor "_" na casa da próxima letra
 * (pisca com o campo em foco). Com as 3 letras, nada depois da última (v0.7.0).
 */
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

  // Só as 3 casas (sem uma 4ª depois da última letra): a barrinha fica na casa da próxima letra
  // e some quando as 3 estão preenchidas.
  const slots = Array.from({ length: TOTAL }, (_, i) => ({
    chave: i,
    letra: texto[i] ?? '',
    cursor: i === texto.length,
  }));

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
            setTexto(limparIniciais(e.target.value));
            setMensagem('');
          }}
          onKeyDown={aoTeclar}
        />
        <span className="iniciais-letras" aria-hidden="true">
          {slots.map((s) => (
            <span key={s.chave} className="iniciais-slot">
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
