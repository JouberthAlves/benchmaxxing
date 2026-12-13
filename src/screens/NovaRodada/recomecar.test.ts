import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mudancaEmBranco, rascunhoInicial, type MudancaRascunho, type MudancasRascunho } from '../../domain/mudancas';
import {
  AVISO_RECOMECADA,
  blenderEmAndamento,
  CONFIRMAR_RECOMECAR,
  rascunhoTemAlgo,
  type RascunhoDaRodada,
} from './recomecar';

/** O rascunho de uma Nova rodada recém-aberta (os iniciais do `useEstadoGuardado('nova.*')`). */
function vazio(): RascunhoDaRodada {
  return {
    passo: 1,
    conferidos: {},
    conferidosPadrao: {},
    estados: {
      hwinfo: { estado: 'pendente' },
      cpuz: { estado: 'pendente' },
      furmark2: { estado: 'pendente' },
      crystaldiskmark: { estado: 'pendente' },
    },
    jogos: {},
    arquivos: {},
    versoes: {},
    condicoes: null,
    camposDigitados: {},
    mudancas: rascunhoInicial(),
    nome: '',
    marcas: {},
    blender: { estado: 'pendente' },
    mensagensBlender: [],
    blenderRodando: false,
    furmarkRodando: false,
  };
}

/** "O que você mudou?" com uma mudança só, com os campos dados (o resto em branco). */
function umaMudanca(campos: Partial<MudancaRascunho>): MudancasRascunho {
  return { nadaMudou: false, itens: [{ ...mudancaEmBranco(), ...campos }] };
}

const PENDENTES = vazio().estados;
/** O "Usar" do cartão dos achados que falhou: o item fica pendente, só com o erro. */
const SO_ERRO = { estado: 'pendente' as const, erro: 'O arquivo achado sumiu da pasta.' };
/** Um jogo em que a pessoa só trocou a resolução e o preset. */
const SO_PRESET = { estado: 'pendente' as const, resolucao: '1440p', preset: 'Ultra' };

describe('Recomeçar rodada: o rascunho tem algo? (v0.12.1, item 7)', () => {
  it('a Nova rodada recém-aberta não tem nada: o botão não aparece', () => {
    expect(rascunhoTemAlgo(vazio())).toBe(false);
  });

  it.each<[string, Partial<RascunhoDaRodada>]>([
    ['passo 2', { passo: 2 }],
    ['passo 4', { passo: 4 }],
    ['um item do checklist marcado', { conferidos: { gabinete: true } }],
    ['um item marcado sozinho e desmarcado', { conferidos: { energia: false }, conferidosPadrao: { energia: true } }],
    ['um teste lido do arquivo', { estados: { ...PENDENTES, hwinfo: { estado: 'importado', arquivo: 'log.csv' } } }],
    ['um teste digitado', { estados: { ...PENDENTES, cpuz: { estado: 'digitado' } } }],
    [
      'um arquivo solto que não deu pra ler (o item segue pendente)',
      { estados: { ...PENDENTES, furmark2: { estado: 'pendente', arquivo: 'x_scores.csv' } } },
    ],
    ['um jogo medido', { jogos: { 'cyberpunk-2077': { estado: 'digitado' } } }],
    ['um jogo com arquivo, mesmo sem números', { jogos: { cs2: { estado: 'pendente', arquivo: 'cs2.csv' } } }],
    ['um arquivo guardado pra rodada', { arquivos: { hwinfo: [{ nome: 'log.csv' }] } }],
    ['a versão de um programa', { versoes: { cpuz: '17.01.64' } }],
    ['as condições editadas', { condicoes: { gabineteFechado: false } }],
    ['o plano de energia digitado', { camposDigitados: { planoEnergia: true } }],
    ['"Nada mudou" marcado', { mudancas: { nadaMudou: true, itens: [] } }],
    ['uma mudança com o tipo', { mudancas: umaMudanca({ tipo: 'limpeza' }) }],
    ['uma mudança só com a peça', { mudancas: umaMudanca({ pecas: ['gpu'] }) }],
    ['uma mudança só com os detalhes', { mudancas: umaMudanca({ detalhes: 'MX-6' }) }],
    ['o nome da rodada', { nome: 'Rodada 5 · BIOS nova' }],
    ['o início da bateria marcado', { marcas: { inicio: '2026-12-12T13:00:00.000Z' } }],
    ['o Blender digitado', { blender: { estado: 'digitado' } }],
    ['o Blender rodado', { blender: { estado: 'rodado' } }],
    ['um aviso do Blender (cancelada, a bateria deixa o item pendente)', { mensagensBlender: ['Cancelado.'] }],
    ['o download ou a bateria do Blender rodando', { blenderRodando: true }],
    ['o FurMark rodando pelo app', { furmarkRodando: true }],
  ])('tem algo: %s', (_, mudanca) => {
    expect(rascunhoTemAlgo({ ...vazio(), ...mudanca })).toBe(true);
  });

  it.each<[string, Partial<RascunhoDaRodada>]>([
    ['um item do checklist só desmarcado', { conferidos: { gabinete: false } }],
    [
      'um item marcado sozinho, desmarcado e marcado de novo',
      { conferidos: { energia: true }, conferidosPadrao: { energia: true } },
    ],
    ['um teste pendente só com o erro de um arquivo achado que sumiu', { estados: { ...PENDENTES, cpuz: SO_ERRO } }],
    ['um jogo só com a resolução e o preset trocados', { jogos: { cs2: SO_PRESET } }],
    ['a lista de arquivos vazia', { arquivos: { hwinfo: [] } }],
    ['a versão apagada (vazia ou só espaço)', { versoes: { cpuz: '', furmark2: '   ' } }],
    ['o campo digitado e depois lido de novo', { camposDigitados: {} }],
    [
      'mudanças em branco ("Adicionar" à toa)',
      { mudancas: { nadaMudou: false, itens: [mudancaEmBranco(), mudancaEmBranco()] } },
    ],
    ['uma mudança só com espaço nos detalhes', { mudancas: umaMudanca({ detalhes: '  ' }) }],
    ['o nome só com espaço', { nome: '   ' }],
    ['uma marca sem hora', { marcas: { inicio: undefined } }],
  ])('não conta: %s', (_, mudanca) => {
    expect(rascunhoTemAlgo({ ...vazio(), ...mudanca })).toBe(false);
  });

  it('a confirmação e o aviso com os textos do spec', () => {
    expect(CONFIRMAR_RECOMECAR).toEqual({
      titulo: 'Recomeçar a rodada?',
      texto:
        'O que você já fez nesta rodada (condições, arquivos e números) é descartado e você volta pro passo 1. Se algum teste estiver rodando, ele para. As rodadas salvas não mudam.',
      continuar: 'Continuar a rodada',
      acao: 'Recomeçar',
    });
    expect(AVISO_RECOMECADA).toBe('Rodada recomeçada: você voltou pro passo 1.');
  });
});

describe('Recomeçar rodada: o Blender rodando (v0.12.1, item 7)', () => {
  it('o download e a bateria em andamento contam', () => {
    expect(blenderEmAndamento({ tipo: 'baixando', cancelando: false })).toBe(true);
    expect(blenderEmAndamento({ tipo: 'rodando', cancelando: false })).toBe(true);
  });

  it('nada rodando, ou já cancelando (pelo "Cancelar" ou por um recomeço), não conta', () => {
    expect(blenderEmAndamento({ tipo: 'livre' })).toBe(false);
    expect(blenderEmAndamento({ tipo: 'baixando', cancelando: true })).toBe(false);
    expect(blenderEmAndamento({ tipo: 'rodando', cancelando: true })).toBe(false);
  });
});

/** As regras simples de um CSS (o seletor e o corpo), sem os comentários. */
function regrasDoCss(arquivo: string): { seletor: string; corpo: string }[] {
  const css = readFileSync(path.resolve(import.meta.dirname, arquivo), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ seletor: (m[1] ?? '').trim(), corpo: m[2] ?? '' }));
}

function zIndex(corpo: string): number | null {
  const m = /(?:^|;)\s*z-index:\s*(-?\d+)/.exec(corpo);
  return m ? Number(m[1]) : null;
}

describe('Recomeçar rodada: na frente das artes dos temas (v0.12.1, item 7)', () => {
  it('o lado do cabeçalho (o botão e o seletor do exemplo) fica acima da garota do Mangá, do carro, da árvore e da vinha', () => {
    const lado = regrasDoCss('NovaRodada.css').find((r) => r.seletor === '.nova-cab-lado');
    expect(lado?.corpo).toMatch(/(?:^|;)\s*position:\s*relative/);
    // As artes da Nova rodada: o ::before da lista de passos (temas.css e decoracoes.css).
    const artes = [...regrasDoCss('../../styles/temas.css'), ...regrasDoCss('../../styles/decoracoes.css')]
      .filter((r) => r.seletor.includes("[data-aba='nova-rodada']") && /::(?:before|after)/.test(r.seletor))
      .map((r) => zIndex(r.corpo))
      .filter((z): z is number => z !== null);
    expect(artes.length).toBeGreaterThanOrEqual(2);
    expect(zIndex(lado?.corpo ?? '')).toBeGreaterThan(Math.max(...artes));
  });
});
