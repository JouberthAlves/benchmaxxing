import { afterEach, describe, expect, it, vi } from 'vitest';
import { perfilExemplo, rodadasExemplo } from '../data/exemplo';
import type { Perfil, Rodada } from '../domain/tipos';
import { aplicarNaLista, criarPlataformaNavegador, mesclarPerfil } from './navegador';

const CHAVE = 'benchmaxxing:rodadas';
const CHAVE_PERFIL = 'benchmaxxing.perfil.v1';

/** Um localStorage em memória, dividido entre várias "abas". */
function armazenamento() {
  const dados = new Map<string, string>();
  return {
    dados,
    localStorage: {
      getItem: (k: string) => dados.get(k) ?? null,
      setItem: (k: string, v: string) => void dados.set(k, v),
      removeItem: (k: string) => void dados.delete(k),
    },
  };
}

/** Abre uma "aba": a plataforma com um window de mentira que usa o armazenamento dado. */
function abrirAba(arm: ReturnType<typeof armazenamento>) {
  const ouvintes: ((e: { key: string | null }) => void)[] = [];
  vi.stubGlobal('window', {
    localStorage: arm.localStorage,
    addEventListener: (tipo: string, f: (e: { key: string | null }) => void) => {
      if (tipo === 'storage') ouvintes.push(f);
    },
  });
  const plataforma = criarPlataformaNavegador();
  return { plataforma, avisar: (key: string | null) => ouvintes.forEach((f) => f({ key })) };
}

// As rodadas de exemplo, com id no formato que a conferência aceita (UUID).
const [r1, r2, r3] = rodadasExemplo
  .slice(0, 3)
  .map((r, i): Rodada => ({ ...r, id: `0f8e2c1a-1111-4222-8333-94445555666${i}` })) as [Rodada, Rodada, Rodada];
const nomes = (rs: Rodada[]) => rs.map((r) => r.nome);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('aplicarNaLista (v0.13.0)', () => {
  it('troca a rodada de mesmo id, tira a excluída e mantém as entradas que não reconhece', () => {
    const estranha = { id: 'x', formato: 'futuro' };
    expect(aplicarNaLista([estranha, r1], r1.id, r2)).toEqual([estranha, r2]);
    expect(aplicarNaLista([estranha, r1, r2], r1.id, null)).toEqual([estranha, r2]);
  });
});

describe('mesclarPerfil (v0.13.0)', () => {
  it('só o que esta aba mudou vai por cima do gravado', () => {
    const visto = { iniciais: 'JXA', tema: 'padrao', specs: { cpu: 'a', gpu: 'b' } };
    const novo = { iniciais: 'JXA', tema: 'occt', specs: { cpu: 'a', gpu: 'c' } };
    const gravado = { iniciais: 'QWE', tema: 'padrao', specs: { cpu: 'z', gpu: 'b' } };
    expect(mesclarPerfil(visto, novo, gravado)).toEqual({ iniciais: 'QWE', tema: 'occt', specs: { cpu: 'z', gpu: 'c' } });
  });

  it('campo tirado por esta aba sai; sem mudança, fica o gravado', () => {
    const visto: Record<string, unknown> = { a: 1, b: 2 };
    expect(mesclarPerfil(visto, { a: 1 }, { a: 5, b: 2 })).toEqual({ a: 5 });
    expect(mesclarPerfil(visto, { a: 1, b: 2 }, { a: 5, b: 9 })).toEqual({ a: 5, b: 9 });
  });
});

describe('mesclarPerfil com listas de id (v0.13.0)', () => {
  const g = (id: string, preset = 'Alto') => ({ id, preset });

  it('o jogo que a outra aba pôs não some quando esta aba põe outro', () => {
    const visto = { jogos: [g('a')] };
    expect(mesclarPerfil(visto, { jogos: [g('a'), g('b')] }, { jogos: [g('a'), g('c')] })).toEqual({ jogos: [g('a'), g('c'), g('b')] });
  });

  it('o jogo que a outra aba tirou não volta; o que esta aba tirou sai', () => {
    const visto = { jogos: [g('a'), g('b')] };
    expect(mesclarPerfil(visto, { jogos: [g('a'), g('b'), g('c')] }, { jogos: [g('a')] })).toEqual({ jogos: [g('a'), g('c')] });
    expect(mesclarPerfil(visto, { jogos: [g('b')] }, { jogos: [g('a'), g('b'), g('d')] })).toEqual({ jogos: [g('b'), g('d')] });
  });

  it('só a entrada que esta aba mudou vai por cima', () => {
    const visto = { jogos: [g('a'), g('b')] };
    const gravado = { jogos: [g('a', 'Ultra'), g('b')] };
    expect(mesclarPerfil(visto, { jogos: [g('a'), g('b', 'Baixo')] }, gravado)).toEqual({ jogos: [g('a', 'Ultra'), g('b', 'Baixo')] });
  });

  it('lista sem id (discos) continua indo inteira', () => {
    const visto = { discos: [{ nome: 'x' }] };
    expect(mesclarPerfil(visto, { discos: [{ nome: 'y' }] }, { discos: [{ nome: 'z' }] })).toEqual({ discos: [{ nome: 'y' }] });
  });
});

describe('criarPlataformaNavegador com duas abas (v0.13.0)', () => {
  it('uma aba não apaga a rodada que a outra salvou', async () => {
    const arm = armazenamento();
    arm.dados.set(CHAVE, JSON.stringify([r1]));
    const aba1 = abrirAba(arm);
    const aba2 = abrirAba(arm);
    await aba1.plataforma.salvarRodada(r2, []);
    await aba2.plataforma.salvarRodada(r3, []);
    expect(nomes(await aba1.plataforma.listarRodadas())).toEqual(nomes([r1, r2, r3]));
    expect(nomes(await aba2.plataforma.listarRodadas())).toEqual(nomes([r1, r2, r3]));
  });

  it('rodada excluída numa aba não volta quando a outra salva', async () => {
    const arm = armazenamento();
    arm.dados.set(CHAVE, JSON.stringify([r1, r2]));
    const aba1 = abrirAba(arm);
    const aba2 = abrirAba(arm);
    await aba1.plataforma.excluirRodada(r1.id);
    await aba2.plataforma.salvarRodada(r3, []);
    expect(nomes(await aba1.plataforma.listarRodadas())).toEqual(nomes([r2, r3]));
  });

  it('o perfil mudado numa aba não é desfeito pela outra', async () => {
    const arm = armazenamento();
    arm.dados.set(CHAVE_PERFIL, JSON.stringify({ ...perfilExemplo, iniciais: 'JXA' }));
    const aba1 = abrirAba(arm);
    const aba2 = abrirAba(arm);
    const visto1 = (await aba1.plataforma.lerPerfil()) as Perfil;
    const visto2 = (await aba2.plataforma.lerPerfil()) as Perfil;
    await aba1.plataforma.salvarPerfil({ ...visto1, iniciais: 'QWE' });
    aba2.avisar(CHAVE_PERFIL);
    await aba2.plataforma.salvarPerfil({ ...visto2, tema: 'occt' });
    const gravado = () => JSON.parse(arm.dados.get(CHAVE_PERFIL) ?? '{}') as Perfil;
    expect(gravado().iniciais).toBe('QWE');
    expect(gravado().tema).toBe('occt');
    // Outra mudança da aba 2 (que ainda mostra JXA) também não desfaz a troca da aba 1.
    await aba2.plataforma.salvarPerfil({ ...visto2, tema: 'occt', boasVindasConcluida: true });
    expect(gravado().iniciais).toBe('QWE');
    // E a aba 2, ao reler, vê o perfil junto.
    expect((await aba2.plataforma.lerPerfil())?.iniciais).toBe('QWE');
  });

  it('jogo adicionado numa aba não some quando a outra, aberta antes, adiciona outro', async () => {
    const arm = armazenamento();
    arm.dados.set(CHAVE_PERFIL, JSON.stringify({ ...perfilExemplo, jogos: [] }));
    const aba1 = abrirAba(arm);
    const aba2 = abrirAba(arm);
    const visto1 = (await aba1.plataforma.lerPerfil()) as Perfil;
    const visto2 = (await aba2.plataforma.lerPerfil()) as Perfil;
    const jogo = (id: string) => ({ id, nome: id, resolucao: '1080p' as const, preset: 'Alto', trecho: 't' });
    await aba1.plataforma.salvarPerfil({ ...visto1, jogos: [jogo('g1')] });
    await aba2.plataforma.salvarPerfil({ ...visto2, jogos: [jogo('g2')] });
    const gravado = JSON.parse(arm.dados.get(CHAVE_PERFIL) ?? '{}') as Perfil;
    expect(gravado.jogos.map((j) => j.id)).toEqual(['g1', 'g2']);
  });

  it('sem localStorage, as rodadas ficam em memória', async () => {
    const bloqueado = () => {
      throw new Error('bloqueado');
    };
    vi.stubGlobal('window', {
      localStorage: { getItem: bloqueado, setItem: bloqueado, removeItem: bloqueado },
      addEventListener: () => undefined,
    });
    const p = criarPlataformaNavegador();
    await p.salvarRodada(r1, []);
    await p.salvarRodada(r2, []);
    await p.excluirRodada(r1.id);
    expect(nomes(await p.listarRodadas())).toEqual(nomes([r2]));
  });

  it('gravação que falha (armazenamento cheio) não tira a rodada da lista', async () => {
    const arm = armazenamento();
    const aba = abrirAba(arm);
    arm.localStorage.setItem = () => {
      throw new Error('cheio');
    };
    await aba.plataforma.salvarRodada(r1, []);
    expect(nomes(await aba.plataforma.listarRodadas())).toEqual(nomes([r1]));
  });
});
