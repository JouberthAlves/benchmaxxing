import { useMemo } from 'react';
import { useNotasDaTela } from '../../dados';
import { perfilExemplo } from '../../data/exemplo';
import type { Aviso } from '../../domain/avisos';
import type { AvisoDispensado } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { avisosPorRodada } from './logicaAvisos';

/**
 * v0.14.0: os avisos das rodadas da tela (as de exemplo, com `verExemplo`, ou as salvas), com as mesmas
 * funções nos dois modos, e as dispensas que valem: as do perfil, ou as do perfil de exemplo.
 */
export function useAvisosDaTela(): {
  avisos: ReadonlyMap<string, Aviso[]>;
  dispensas: readonly AvisoDispensado[] | undefined;
} {
  const { rodadas, exemplo, pecas } = useNotasDaTela();
  const { perfil } = usePerfil();
  const avisos = useMemo(() => avisosPorRodada(rodadas, pecas), [rodadas, pecas]);
  return { avisos, dispensas: exemplo ? perfilExemplo.avisosDispensados : perfil.avisosDispensados };
}
