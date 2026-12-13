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
  descartarTarefaBlender,
  ERRO_BAIXAR,
  ERRO_RODAR,
  esquecerFimDownload,
  esquecerFimRodada,
  lerTarefaBlender,
  marcarBlenderPronto,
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

  it('baixando → o progresso (a troca de etapa na hora, os bytes no máximo a cada 150 ms) → livre e pronto', async () => {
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
    expect(lerTarefaBlender()).toMatchObject({ tarefa: { tipo: 'livre' }, fimDownload: { ok: true }, pronto: true });
  });

  it('v0.12.1: o Blender e as cenas chegam com os bytes (a barra do launcher), também com o total de cada uma', async () => {
    const d = adiado<FimBaixarBlender>();
    let avisar: (p: ProgressoBaixarBlender) => void = () => undefined;
    const fim = baixarBlender((aoProgresso) => {
      avisar = aoProgresso;
      return d.promessa;
    });
    avisar({ etapa: 'blender', bytes: 0, total: 399_946_398 });
    expect(lerTarefaBlender().tarefa).toMatchObject({ progresso: { etapa: 'blender', bytes: 0, total: 399_946_398 } });
    vi.advanceTimersByTime(150);
    avisar({ etapa: 'cenas', bytes: 0, total: 76_502_876 });
    avisar({ etapa: 'cenas', bytes: 38_251_438, total: 76_502_876 });
    vi.advanceTimersByTime(150);
    expect(lerTarefaBlender().tarefa).toMatchObject({ progresso: { etapa: 'cenas', bytes: 38_251_438, total: 76_502_876 } });
    d.resolver({ ok: true });
    await fim;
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
    expect(lerTarefaBlender()).toMatchObject({ fimDownload: { ok: false, erro: 'Sem internet.' }, pronto: false });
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

  it('v0.12.1: os avisos de fase passam pela fila; o início da cena fica o do primeiro aviso', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      const d = adiado<FimBlender>();
      let avisar: (p: ProgressoBlender) => void = () => undefined;
      const fim = rodarBlender(
        (_plano, aoProgresso) => {
          avisar = aoProgresso;
          return d.promessa;
        },
        PLANO,
        ROTULOS,
      );
      const base: ProgressoBlender = { alvo: 'cpu', cena: 'monster', indice: 1, total: 6, estado: 'comecou' };
      vi.setSystemTime(11_000);
      avisar(base);
      vi.setSystemTime(12_300);
      avisar({ ...base, fase: 'aquecendo' });
      vi.setSystemTime(19_000);
      avisar({ ...base, fase: 'renderizando' });
      const t = lerTarefaBlender().tarefa;
      expect(t.tipo === 'rodando' && t.fila[0]).toEqual({
        alvo: 'cpu',
        cena: 'monster',
        estado: 'rodando',
        inicio: 11_000,
        aquecendo: 12_300,
        renderizando: 19_000,
      });
      d.resolver(FIM);
      await fim;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('tarefa do Blender: pronto nesta abertura do app (v0.12.1)', () => {
  beforeEach(() => {
    reiniciarTarefaBlender();
  });

  it('o status disse pronto: vale até o app fechar (marcar de novo não muda nada)', () => {
    expect(lerTarefaBlender().pronto).toBe(false);
    marcarBlenderPronto();
    const pronto = lerTarefaBlender();
    expect(pronto.pronto).toBe(true);
    marcarBlenderPronto();
    expect(lerTarefaBlender()).toBe(pronto);
  });

  it('uma bateria que achou arquivos faltando desfaz o pronto; as outras falhas, o cancelamento e o sucesso, não', async () => {
    marcarBlenderPronto();
    await rodarBlender(() => Promise.resolve({ ...FIM, falhaGeral: 'sem-internet', erroGeral: 'Sem internet.' }), PLANO, ROTULOS);
    expect(lerTarefaBlender().pronto).toBe(true);
    await rodarBlender(() => Promise.resolve({ ...FIM, cancelado: true }), PLANO, ROTULOS);
    expect(lerTarefaBlender().pronto).toBe(true);
    await rodarBlender(() => Promise.resolve(FIM), PLANO, ROTULOS);
    expect(lerTarefaBlender().pronto).toBe(true);
    const faltando = { ...FIM, falhaGeral: 'arquivos-faltando' as const, erroGeral: 'Faltam arquivos do Blender ou das cenas.' };
    await rodarBlender(() => Promise.resolve(faltando), PLANO, ROTULOS);
    expect(lerTarefaBlender()).toMatchObject({ pronto: false, tarefa: { tipo: 'livre' }, fimRodada: { fim: faltando } });
  });

  it('um download que deu certo também deixa pronto; o que falhou, não', async () => {
    await baixarBlender(() => Promise.resolve({ ok: false, erro: 'Sem internet.' }));
    expect(lerTarefaBlender().pronto).toBe(false);
    await baixarBlender(() => Promise.resolve({ ok: true }));
    expect(lerTarefaBlender().pronto).toBe(true);
    // Um download que falhou depois não desfaz.
    await baixarBlender(() => Promise.resolve({ ok: false, erro: 'Sem internet.' }));
    expect(lerTarefaBlender().pronto).toBe(true);
  });
});

describe('tarefa do Blender: "Recomeçar rodada" descarta a tarefa (v0.12.1)', () => {
  beforeEach(() => {
    reiniciarTarefaBlender();
  });

  it('no meio do download: cancela uma vez, e o fim (cancelado) não volta pro item como "Download cancelado"', async () => {
    const d = adiado<FimBaixarBlender>();
    const fim = baixarBlender(() => d.promessa);
    const cancelar = vi.fn(() => Promise.resolve());
    descartarTarefaBlender(cancelar);
    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(lerTarefaBlender().tarefa).toMatchObject({ tipo: 'baixando', cancelando: true });
    d.resolver({ ok: false, cancelado: true });
    await fim;
    expect(lerTarefaBlender()).toMatchObject({ tarefa: { tipo: 'livre' }, fimDownload: null, pronto: false });
  });

  it('o download que terminou antes de o cancelamento chegar: o fim sai, mas o pronto vale (o Blender está no PC)', async () => {
    const d = adiado<FimBaixarBlender>();
    const fim = baixarBlender(() => d.promessa);
    descartarTarefaBlender(() => Promise.resolve());
    d.resolver({ ok: true });
    await fim;
    expect(lerTarefaBlender()).toMatchObject({ fimDownload: null, pronto: true });
  });

  it('já cancelando pelo "Cancelar o download": não pede de novo, e o fim também é descartado', async () => {
    const d = adiado<FimBaixarBlender>();
    const fim = baixarBlender(() => d.promessa);
    const cancelar = vi.fn(() => Promise.resolve());
    cancelarTarefaBlender(cancelar);
    descartarTarefaBlender(cancelar);
    expect(cancelar).toHaveBeenCalledTimes(1);
    d.resolver({ ok: false, cancelado: true });
    await fim;
    expect(lerTarefaBlender().fimDownload).toBeNull();
  });

  it('no meio da bateria: cancela, e o fim não chega à Nova rodada (nem os avisos do cancelamento)', async () => {
    const d = adiado<FimBlender>();
    const fim = rodarBlender(() => d.promessa, PLANO, ROTULOS);
    const cancelar = vi.fn(() => Promise.resolve());
    descartarTarefaBlender(cancelar);
    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(lerTarefaBlender().tarefa).toMatchObject({ tipo: 'rodando', cancelando: true });
    d.resolver({ ...FIM, cancelado: true });
    await fim;
    expect(lerTarefaBlender()).toMatchObject({ tarefa: { tipo: 'livre' }, fimRodada: null });
  });

  it('sem tarefa: não cancela nada, esquece os fins que sobraram, e o fim da próxima tarefa fica', async () => {
    await baixarBlender(() => Promise.resolve({ ok: false, erro: 'Sem internet.' }));
    await rodarBlender(() => Promise.resolve(FIM), PLANO, ROTULOS);
    expect(lerTarefaBlender().fimDownload).not.toBeNull();
    expect(lerTarefaBlender().fimRodada).not.toBeNull();
    const cancelar = vi.fn(() => Promise.resolve());
    descartarTarefaBlender(cancelar);
    expect(cancelar).not.toHaveBeenCalled();
    expect(lerTarefaBlender()).toMatchObject({ fimDownload: null, fimRodada: null });
    await baixarBlender(() => Promise.resolve({ ok: false, erro: 'Sem internet.' }));
    expect(lerTarefaBlender().fimDownload).toEqual({ ok: false, erro: 'Sem internet.' });
  });

  it('a bateria descartada que achou arquivos faltando: o fim sai, mas o pronto desfaz (o Blender não está mais no PC)', async () => {
    marcarBlenderPronto();
    const d = adiado<FimBlender>();
    const fim = rodarBlender(() => d.promessa, PLANO, ROTULOS);
    descartarTarefaBlender(() => Promise.resolve());
    d.resolver({ ...FIM, falhaGeral: 'arquivos-faltando', erroGeral: 'Faltam arquivos do Blender ou das cenas.' });
    await fim;
    expect(lerTarefaBlender()).toMatchObject({ tarefa: { tipo: 'livre' }, fimRodada: null, pronto: false });
  });

  it('o descarte vale só pra tarefa que rodava: a bateria seguinte entrega o fim', async () => {
    const d = adiado<FimBaixarBlender>();
    const fim = baixarBlender(() => d.promessa);
    descartarTarefaBlender(() => Promise.resolve());
    d.resolver({ ok: false, cancelado: true });
    await fim;
    await rodarBlender(() => Promise.resolve(FIM), PLANO, ROTULOS);
    expect(lerTarefaBlender().fimRodada?.fim).toEqual(FIM);
  });
});
