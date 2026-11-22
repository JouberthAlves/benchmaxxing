import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { rodadasExemplo } from './data/exemplo';
import { emOrdemDeData } from './data/derivados';
import type { Rodada } from './domain/tipos';
import type { ArquivoDaRodada, Plataforma } from './platform/plataforma';

/**
 * Dados reais × dados de exemplo (v0.7.0). `rodadas` são só as salvas (na ordem de data); com
 * `verExemplo` ligado as telas mostram as de `data/exemplo.ts`, com o selo EXEMPLO, e as reais não
 * aparecem misturadas. `verExemplo` fica só em memória: volta ao padrão ao reabrir (desligado no
 * desktop, ligado no navegador, que é a demonstração).
 */
export interface DadosValor {
  rodadas: Rodada[];
  carregando: boolean;
  verExemplo: boolean;
  setVerExemplo: (v: boolean) => void;
  salvarRodada: (rodada: Rodada, arquivos: ArquivoDaRodada[]) => Promise<void>;
  excluirRodada: (id: string) => Promise<void>;
  /** Só no desktop. */
  abrirPastaRodada: ((id: string) => Promise<void>) | undefined;
  recarregar: () => Promise<void>;
}

export const DadosContexto = createContext<DadosValor | null>(null);

export function useDados(): DadosValor {
  const valor = useContext(DadosContexto);
  if (!valor) throw new Error('DadosContexto sem valor');
  return valor;
}

/** As rodadas que a tela mostra: as de exemplo (com `verExemplo`) ou as salvas. */
export function useRodadasDaTela(): { rodadas: readonly Rodada[]; exemplo: boolean; carregando: boolean } {
  const { rodadas, verExemplo, carregando } = useDados();
  return verExemplo
    ? { rodadas: rodadasExemplo, exemplo: true, carregando: false }
    : { rodadas, exemplo: false, carregando };
}

/** Monta o valor do contexto (o App provê). */
export function useValorDados(plataforma: Plataforma): DadosValor {
  const [rodadas, setRodadas] = useState<Rodada[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [verExemplo, setVerExemplo] = useState(plataforma.tipo === 'navegador');
  const vivo = useRef(true);

  const recarregar = useCallback(async () => {
    try {
      const lidas = await plataforma.listarRodadas();
      if (vivo.current) setRodadas(emOrdemDeData(lidas));
    } catch (erro) {
      console.warn('Não deu pra ler as rodadas.', erro);
    } finally {
      if (vivo.current) setCarregando(false);
    }
  }, [plataforma]);

  // Primeira leitura (e de novo se a plataforma mudar).
  useEffect(() => {
    vivo.current = true;
    plataforma.listarRodadas().then(
      (lidas) => {
        if (!vivo.current) return;
        setRodadas(emOrdemDeData(lidas));
        setCarregando(false);
      },
      (erro: unknown) => {
        console.warn('Não deu pra ler as rodadas.', erro);
        if (vivo.current) setCarregando(false);
      },
    );
    return () => {
      vivo.current = false;
    };
  }, [plataforma]);

  const salvarRodada = useCallback(
    async (rodada: Rodada, arquivos: ArquivoDaRodada[]) => {
      await plataforma.salvarRodada(rodada, arquivos);
      await recarregar();
    },
    [plataforma, recarregar],
  );

  const excluirRodada = useCallback(
    async (id: string) => {
      await plataforma.excluirRodada(id);
      await recarregar();
    },
    [plataforma, recarregar],
  );

  const abrirPastaRodada = useMemo(
    () => (plataforma.abrirPastaRodada ? (id: string) => plataforma.abrirPastaRodada?.(id) ?? Promise.resolve() : undefined),
    [plataforma],
  );

  return useMemo(
    () => ({
      rodadas,
      carregando,
      verExemplo,
      setVerExemplo,
      salvarRodada,
      excluirRodada,
      abrirPastaRodada,
      recarregar,
    }),
    [rodadas, carregando, verExemplo, salvarRodada, excluirRodada, abrirPastaRodada, recarregar],
  );
}
