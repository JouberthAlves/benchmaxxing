import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { perfilExemplo, rodadasExemplo, specsExemplo } from './data/exemplo';
import { emOrdemDeData, entradaFps, notasDasRodadas } from './data/derivados';
import type { EntradaFps } from './domain/fps';
import type { NotaDaRodada } from './domain/nota';
import type { JogoAcompanhado, Rodada, SpecsPerfil } from './domain/tipos';
import { usePerfil } from './perfil';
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
  /**
   * v0.14.0: grava de novo uma rodada já salva (as `ressalvas` do "Usar mesmo assim" e as `dicasIa`),
   * sem arquivos. Lança quando a plataforma não consegue (ver `atualizarNaPlataforma`).
   */
  atualizarRodada: (rodada: Rodada) => Promise<void>;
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

/**
 * v0.9.0: as rodadas da tela com a nota de cada uma, calculada com as mesmas funções nos dois modos.
 * As peças de reserva (rodada de antes da 0.9.0, sem `pecas`) são as do perfil; no exemplo, as do
 * PC de exemplo. v0.12.0: a nota de cada rodada sai pela bateria dela (`notasDasRodadas`); as rodadas
 * de exemplo são todas da Clássica.
 */
export function useNotasDaTela(): {
  rodadas: readonly Rodada[];
  exemplo: boolean;
  carregando: boolean;
  /** As peças que valem quando a rodada não tem as dela. */
  pecas: SpecsPerfil;
  notas: ReadonlyMap<string, NotaDaRodada>;
} {
  const { rodadas, exemplo, carregando } = useRodadasDaTela();
  const { perfil } = usePerfil();
  const pecas = exemplo ? specsExemplo : perfil.specs;
  const notas = useMemo(() => notasDasRodadas(rodadas, pecas), [rodadas, pecas]);
  return { rodadas, exemplo, carregando, pecas, notas };
}

/**
 * v0.11.0: o que a aba FPS estimado precisa, com as mesmas funções nos dois modos: as peças (as do PC
 * de exemplo ou as do perfil, como em `useNotasDaTela`), os jogos acompanhados (no exemplo, os do
 * perfil de exemplo) e a entrada da conta (placa e processador casados com a base, o CPU-Z single e o
 * Cyberpunk 2077 medido por último).
 */
export function useFpsDaTela(): {
  rodadas: readonly Rodada[];
  exemplo: boolean;
  carregando: boolean;
  pecas: SpecsPerfil;
  jogos: readonly JogoAcompanhado[];
  entrada: EntradaFps;
} {
  const { rodadas, exemplo, carregando } = useRodadasDaTela();
  const { perfil } = usePerfil();
  const pecas = exemplo ? specsExemplo : perfil.specs;
  const jogos = exemplo ? perfilExemplo.jogos : perfil.jogos;
  const entrada = useMemo(() => entradaFps(rodadas, pecas), [rodadas, pecas]);
  return { rodadas, exemplo, carregando, pecas, jogos, entrada };
}

/**
 * v0.14.0: grava de novo a rodada. Com o `atualizarRodada` da plataforma (o desktop: UPDATE na linha e
 * o resumo.json reescrito), por ele; no navegador, pelo `salvarRodada` (que troca a rodada do mesmo id);
 * plataforma de desktop sem o canal lança (nunca chama o `salvarRodada` de novo com o mesmo id: ele cria
 * a pasta e faz um INSERT, então a segunda gravação falharia).
 */
export async function atualizarNaPlataforma(plataforma: Plataforma, rodada: Rodada): Promise<void> {
  if (plataforma.atualizarRodada) return plataforma.atualizarRodada(rodada);
  if (plataforma.tipo === 'navegador') return plataforma.salvarRodada(rodada, []);
  throw new Error('Esta versão do app ainda não grava mudanças numa rodada já salva.');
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

  const atualizarRodada = useCallback(
    async (rodada: Rodada) => {
      await atualizarNaPlataforma(plataforma, rodada);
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
      atualizarRodada,
      excluirRodada,
      abrirPastaRodada,
      recarregar,
    }),
    [rodadas, carregando, verExemplo, salvarRodada, atualizarRodada, excluirRodada, abrirPastaRodada, recarregar],
  );
}
