import { describe, expect, it, vi } from 'vitest';
import { atualizarNaPlataforma } from './dados';
import { rodadasExemplo } from './data/exemplo';
import type { Plataforma } from './platform/plataforma';

const rodada = { ...rodadasExemplo[0], ressalvas: ['sem-hwinfo'] };

function plataforma(tipo: Plataforma['tipo'], extra: Record<string, unknown> = {}) {
  const salvarRodada = vi.fn(async () => undefined);
  return { p: { tipo, salvarRodada, ...extra } as unknown as Plataforma, salvarRodada };
}

describe('atualizarNaPlataforma (v0.14.0)', () => {
  it('usa o atualizarRodada da plataforma quando ela tem', async () => {
    const atualizarRodada = vi.fn(async () => undefined);
    const { p, salvarRodada } = plataforma('desktop', { atualizarRodada });
    await atualizarNaPlataforma(p, rodada);
    expect(atualizarRodada).toHaveBeenCalledWith(rodada);
    expect(salvarRodada).not.toHaveBeenCalled();
  });

  it('no navegador, o salvarRodada (que troca a do mesmo id), sem arquivos', async () => {
    const { p, salvarRodada } = plataforma('navegador');
    await atualizarNaPlataforma(p, rodada);
    expect(salvarRodada).toHaveBeenCalledWith(rodada, []);
  });

  it('plataforma de desktop sem o canal (falsa) lança e nunca grava de novo pelo salvarRodada', async () => {
    const { p, salvarRodada } = plataforma('desktop');
    await expect(atualizarNaPlataforma(p, rodada)).rejects.toThrow(/ainda não grava/);
    expect(salvarRodada).not.toHaveBeenCalled();
  });
});
