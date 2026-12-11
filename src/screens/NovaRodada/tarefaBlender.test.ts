import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FimBaixarBlender,
  FimBlender,
  PlanoBlender,
  ProgressoBaixarBlender,
  ProgressoBlender,
} from '../../platform/plataforma';
import {
  baixarBlender,
  cancelarTarefaBlender,
  ERRO_BAIXAR,
  ERRO_RODAR,
  esquecerFimDownload,
  esquecerFimRodada,
  lerTarefaBlender,
  reiniciarTarefaBlender,
  rodarBlender,
} from './tarefaBlender';

/** Uma promessa que o teste resolve na hora que quiser (a plataforma falsa: nada baixa nem roda). */
function adiado<T>() {
  let resolver!: (v: T) => void;
  let rejeitar!: (e: unknown) => void;
  const promessa = new Promise<T>((res, rej) => {
    resolver = res;
    rejeitar = rej;
  });
  return { promessa, resolver, rejeitar };
}

const PLANO: PlanoBlender = { cpu: true, gpu: { tipo: 'OPTIX', nome: 'NVIDIA GeForce RTX 3060' } };
const ROTULOS = { cpu: 'Ryzen 5 5600', gpu: { nome: 'NVIDIA GeForce RTX 3060', backend: 'OPTIX' as const } };
const FIM: FimBlender = { cenas: [], cancelado: false, falhaGeral: null, erroGeral: null, execucoes: [] };

describe('tarefa do Blender: download', () => {
  beforeEach(() => {
    reiniciarTarefaBlender();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('baixando → o progresso (a troca de etapa na hora, os bytes no máximo a cada 150 ms) → livre e baixado', async () => {
    const d = adiado<FimBaixarBlender>();
    let avisar: (p: ProgressoBaixarBlender) => void = () => undefined;
    const fim = baixarBlender((aoProgresso) => {
      avisar = aoProgresso;
      return d.promessa;
    });
    expect(lerTarefaBlender().tarefa).toEqual({ tipo: 'baixando', progresso: null, cancelando: false });
    avisar({ etapa: 'launcher' });
    expect(lerTarefaBlender().tarefa).toMatchObject({ progresso: { etapa: 'launcher' } });
    avisar({ etapa: 'blender', bytes: 1, total: 10 });
    avisar({ etapa: 'blender', bytes: 2, total: 10 });
    avisar({ etapa: 'blender', bytes: 3, total: 10 });
    // A troca de etapa entrou na hora; os bytes logo depois esperam.
    expect(lerTarefaBlender().tarefa).toMatchObject({ progresso: { etapa: 'blender', bytes: 1 } });
    vi.advanceTimersByTime(150);
    expect(lerTarefaBlender().tarefa).toMatchObject({ progresso: { etapa: 'blender', bytes: 3 } });
    d.resolver({ ok: true });
    await fim;
    expect(lerTarefaBlender()).toMatchObject({ tarefa: { tipo: 'livre' }, fimDownload: { ok: true }, baixado: true });
  });

  it('uma tarefa por vez: outro download ou a bateria no meio do download não fazem nada', async () => {
    const d = adiado<FimBaixarBlender>();
    const fim = baixarBlender(() => d.promessa);
    const outro = vi.fn(() => Promise.resolve({ ok: true } as const));
    const rodar = vi.fn(() => Promise.resolve(FIM));
    await baixarBlender(outro);
    await rodarBlender(rodar, PLANO, ROTULOS);
    expect(outro).not.toHaveBeenCalled();
    expect(rodar).not.toHaveBeenCalled();
    d.resolver({ ok: false, erro: 'Sem internet.' });
    await fim;
    expect(lerTarefaBlender()).toMatchObject({ fimDownload: { ok: false, erro: 'Sem internet.' }, baixado: false });
    esquecerFimDownload();
    expect(lerTarefaBlender().fimDownload).toBeNull();
  });

  it('a plataforma que lança vira o erro do download; cancelar avisa a plataforma uma vez só', async () => {
    const d = adiado<FimBaixarBlender>();
    const fim = baixarBlender(() => d.promessa);
    const cancelar = vi.fn(() => Promise.reject(new Error('já fechou')));
    cancelarTarefaBlender(cancelar);
    cancelarTarefaBlender(cancelar);
    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(lerTarefaBlender().tarefa).toMatchObject({ tipo: 'baixando', cancelando: true });
    d.rejeitar(new Error('caiu'));
    await fim;
    expect(lerTarefaBlender().fimDownload).toEqual({ ok: false, erro: ERRO_BAIXAR });
  });
});

describe('tarefa do Blender: bateria', () => {
  beforeEach(() => {
    reiniciarTarefaBlender();
  });

  it('rodando com a fila do plano → as cenas pelo progresso → o fim guardado até a Nova rodada pegar', async () => {
    const d = adiado<FimBlender>();
    let avisar: (p: ProgressoBlender) => void = () => undefined;
    const fim = rodarBlender(
      (plano, aoProgresso) => {
        expect(plano).toBe(PLANO);
        avisar = aoProgresso;
        return d.promessa;
      },
      PLANO,
      ROTULOS,
    );
    const t = lerTarefaBlender().tarefa;
    if (t.tipo !== 'rodando') throw new Error('não abriu a tela cheia');
    expect(t.fila).toHaveLength(6);
    expect(t.rotulos).toBe(ROTULOS);
    avisar({ alvo: 'cpu', cena: 'monster', indice: 1, total: 6, estado: 'comecou' });
    const depois = lerTarefaBlender().tarefa;
    expect(depois.tipo === 'rodando' && depois.fila[0]?.estado).toBe('rodando');
    d.resolver({ ...FIM, cancelado: true });
    await fim;
    const lido = lerTarefaBlender();
    expect(lido.tarefa).toEqual({ tipo: 'livre' });
    expect(lido.fimRodada).toEqual({ id: t.id, fim: { ...FIM, cancelado: true } });
    // Outro id não apaga; o certo, sim.
    esquecerFimRodada(t.id + 1);
    expect(lerTarefaBlender().fimRodada).not.toBeNull();
    esquecerFimRodada(t.id);
    expect(lerTarefaBlender().fimRodada).toBeNull();
  });

  it('a plataforma que lança vira um fim com a falha geral; cada bateria tem um id novo', async () => {
    await rodarBlender(() => Promise.reject(new Error('caiu')), PLANO, ROTULOS);
    const primeiro = lerTarefaBlender().fimRodada;
    expect(primeiro?.fim).toEqual({ ...FIM, falhaGeral: 'desconhecida', erroGeral: ERRO_RODAR });
    await rodarBlender(() => Promise.resolve(FIM), PLANO, ROTULOS);
    expect(lerTarefaBlender().fimRodada?.id).toBe((primeiro?.id ?? 0) + 1);
  });

  it('sem tarefa, cancelar não faz nada', () => {
    const cancelar = vi.fn(() => Promise.resolve());
    cancelarTarefaBlender(cancelar);
    expect(cancelar).not.toHaveBeenCalled();
  });
});
