import { describe, expect, it } from 'vitest';
import { sugerirJogo } from '../../domain/jogos';
import type { Rodada } from '../../domain/tipos';
import { jogosParaSalvar, novoOutroJogo } from './outroJogo';

const fortnite = sugerirJogo('Fortnite');

describe('novoOutroJogo (v0.13.0)', () => {
  it('nome novo vira jogo; vazio e repetido viram a mensagem', () => {
    const novo = novoOutroJogo('  Elden   Ring ', [fortnite], []);
    expect(typeof novo === 'string' ? novo : novo.nome).toBe('Elden Ring');
    expect(novoOutroJogo('   ', [], [])).toBe('Digite o nome do jogo.');
    expect(novoOutroJogo('fortnite', [], [])).toBe('Esse jogo já está na lista: é só ligar o chip dele.');
    expect(novoOutroJogo('elden ring', [sugerirJogo('Elden Ring', 'elden-ring')], [])).toBe('Esse jogo já está na lista.');
  });

  it('v0.13.0: com 50 jogos acompanhados, o 51º vira a mensagem (o perfil:salvar recusaria tudo depois)', () => {
    const cheia = Array.from({ length: 50 }, (_, i) => sugerirJogo(`Jogo ${i}`, `jogo-${i}`));
    expect(novoOutroJogo('Elden Ring', cheia, [])).toBe('Limite de 50 jogos acompanhados: desligue um pra adicionar outro.');
    expect(typeof novoOutroJogo('Elden Ring', cheia.slice(1), [])).not.toBe('string');
    expect(jogosParaSalvar('Elden Ring', cheia, [])).toEqual({ erro: 'Limite de 50 jogos acompanhados: desligue um pra adicionar outro.' });
  });

  it('jogo já medido numa rodada volta com o mesmo id', () => {
    const rodada = { jogos: [{ jogoId: 'elden-ring-2', nome: 'Elden Ring' }] } as unknown as Rodada;
    const novo = novoOutroJogo('Elden Ring', [], [rodada]);
    expect(typeof novo === 'string' ? novo : novo.id).toBe('elden-ring-2');
  });
});

describe('jogosParaSalvar (v0.13.0)', () => {
  it('o nome digitado e não adicionado entra na lista', () => {
    const r = jogosParaSalvar('Elden Ring', [fortnite], []);
    expect('jogos' in r ? r.jogos.map((j) => j.nome) : r.erro).toEqual(['Fortnite', 'Elden Ring']);
  });

  it('campo fechado ou vazio: a lista como está', () => {
    expect(jogosParaSalvar(null, [fortnite], [])).toEqual({ jogos: [fortnite] });
    expect(jogosParaSalvar('  ', [fortnite], [])).toEqual({ jogos: [fortnite] });
  });

  it('nome que não vale segura a gravação com o erro', () => {
    expect(jogosParaSalvar('Fortnite', [], [])).toEqual({ erro: 'Esse jogo já está na lista: é só ligar o chip dele.' });
  });
});
