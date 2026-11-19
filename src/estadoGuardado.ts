import { useCallback, useState, type SetStateAction } from 'react';

/**
 * Estado que sobrevive à troca de aba. A tela é remontada a cada visita (para as animações
 * tocarem de novo), então o que o usuário digitou fica guardado aqui, em memória, enquanto o app
 * estiver aberto.
 */
const guardado = new Map<string, unknown>();

export function useEstadoGuardado<T>(chave: string, inicial: T | (() => T), forcado?: T) {
  const [valor, setValor] = useState<T>(() => {
    // Valor vindo de uma navegação (ex.: "Comparar com…") vence o guardado e passa a ser o guardado.
    if (forcado !== undefined) {
      guardado.set(chave, forcado);
      return forcado;
    }
    if (guardado.has(chave)) return guardado.get(chave) as T;
    return typeof inicial === 'function' ? (inicial as () => T)() : inicial;
  });

  const definir = useCallback(
    (novo: SetStateAction<T>) => {
      setValor((anterior) => {
        const proximo = typeof novo === 'function' ? (novo as (a: T) => T)(anterior) : novo;
        guardado.set(chave, proximo);
        return proximo;
      });
    },
    [chave],
  );

  return [valor, definir] as const;
}
