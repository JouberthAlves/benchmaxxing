/**
 * v1.0.0: os formatos gravados que o renderer lê de volta ficam congelados: o perfil (JSON versionado,
 * `versao: 1`), a rodada (JSON, no banco do desktop, no resumo.json e no navegador) e as chaves do
 * localStorage do navegador (`benchmaxxing:rodadas`, `benchmaxxing.perfil.v1`, `benchmaxxing.tema`).
 * Cada fixture em `src/domain/fixtures/formatos-1.0` é um documento da 1.0 que o leitor de hoje tem de
 * aceitar sem mudar nada. Teste falhando aqui: conserte o leitor, não a fixture. Além das fixtures
 * completas, as formas mínimas (placa e fonte null, linha de base, dicas sem provedor e sem gargalo nem
 * upgrade): o navegador apaga o perfil que recusa, e a rodada recusada some da lista sem aviso.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada } from '../domain/rodada';
import type { Perfil, Rodada } from '../domain/tipos';
import { temaGuardado } from '../tema';
import { criarPlataformaNavegador } from './navegador';

const PASTA = path.join(import.meta.dirname, '..', 'domain', 'fixtures', 'formatos-1.0');

function lerJson<T>(nome: string): T {
  return JSON.parse(fs.readFileSync(path.join(PASTA, nome), 'utf8')) as T;
}

const perfil10 = lerJson<Perfil>('perfil.json');
const classica10 = lerJson<Rodada>('rodada-classica.json');
const blender10 = lerJson<Rodada>('rodada-blender.json');
const perfilMinimo10 = lerJson<Perfil>('perfil-minimo.json');
const minima10 = lerJson<Rodada>('rodada-minima.json');
/** O localStorage do navegador na 1.0: chave → o texto gravado (JSON, menos o tema). */
const armazenado10 = lerJson<Record<string, string>>('localStorage.json');
/** O localStorage de quem respondeu "não sei" na placa e na fonte, salvou só a primeira rodada e nunca trocou o tema. */
const armazenadoMinimo10 = lerJson<Record<string, string>>('localStorage-minimo.json');

const AVISO =
  'Um documento da 1.0 não é mais lido igual. Depois da 1.0 um formato só muda com um leitor (ou migração) que ' +
  'ainda aceita os dados da 1.0 como estão: conserte o leitor, não a fixture.';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('v1.0.0: perfil congelado', () => {
  it('o perfil da 1.0 (todos os campos opcionais) passa no migrarPerfil sem mudar', () => {
    expect(perfil10.versao).toBe(1);
    expect(VERSAO_PERFIL, 'Versão nova do perfil: o migrarPerfil tem de continuar lendo a versão 1.').toBe(1);
    expect(migrarPerfil(perfil10), AVISO).toEqual(perfil10);
  });

  it('o perfil mínimo da 1.0 (placa e fonte "não sei", sem campos opcionais) passa sem mudar', () => {
    expect(perfilMinimo10.specs.placa).toBeNull();
    expect(perfilMinimo10.specs.fonte).toBeNull();
    expect(migrarPerfil(perfilMinimo10), AVISO).toEqual(perfilMinimo10);
  });
});

describe('v1.0.0: rodada congelada', () => {
  it('a rodada Clássica da 1.0 (série, trechos, jogos, mudanças, peças, ressalvas, dicas) passa sem mudar', () => {
    expect(conferirRodada(classica10), AVISO).toEqual(classica10);
  });

  it('a rodada Blender da 1.0 passa sem mudar', () => {
    expect(conferirRodada(blender10), AVISO).toEqual(blender10);
  });

  it('a primeira rodada da 1.0 (linha de base, placa e fonte null, dicas da 0.14.0) passa sem mudar', () => {
    expect(minima10.mudancas).toEqual({ tipo: 'linhaDeBase' });
    expect(minima10.pecas?.placa).toBeNull();
    expect(minima10.pecas?.fonte).toBeNull();
    expect(minima10.dicasIa?.provedor).toBeUndefined();
    expect(minima10.dicasIa?.resposta.gargalo).toBeNull();
    expect(minima10.dicasIa?.resposta.upgrade).toBeNull();
    expect(conferirRodada(minima10), AVISO).toEqual(minima10);
  });
});

describe('v1.0.0: localStorage do navegador congelado', () => {
  /** Um localStorage em memória com o conteúdo da 1.0, e o window de mentira que a plataforma usa. */
  function abrirCom(dados: Map<string, string>) {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => dados.get(k) ?? null,
        setItem: (k: string, v: string) => void dados.set(k, v),
        removeItem: (k: string) => void dados.delete(k),
      },
      addEventListener: () => undefined,
    });
    return criarPlataformaNavegador();
  }

  it('as chaves da 1.0 são as três de sempre', () => {
    expect(Object.keys(armazenado10).sort()).toEqual(['benchmaxxing.perfil.v1', 'benchmaxxing.tema', 'benchmaxxing:rodadas']);
    // A fixture guarda os mesmos documentos das outras fixtures.
    expect(JSON.parse(armazenado10['benchmaxxing.perfil.v1'] ?? 'null')).toEqual(perfil10);
    expect(JSON.parse(armazenado10['benchmaxxing:rodadas'] ?? 'null')).toEqual([minima10, classica10, blender10]);
  });

  it('o navegador lê o perfil, as rodadas e o tema da 1.0 sem mudar nada e sem regravar', async () => {
    const dados = new Map(Object.entries(armazenado10));
    const plataforma = abrirCom(dados);
    expect(await plataforma.lerPerfil(), AVISO).toEqual(perfil10);
    expect(await plataforma.listarRodadas(), AVISO).toEqual([minima10, classica10, blender10]);
    expect(temaGuardado(), AVISO).toBe('garagem');
    // Ler não regrava nada: o que está no localStorage continua byte a byte o da 1.0.
    expect(Object.fromEntries(dados), AVISO).toEqual(armazenado10);
  });

  it('o navegador lê o perfil mínimo e a linha de base da 1.0 sem apagar nem regravar', async () => {
    expect(JSON.parse(armazenadoMinimo10['benchmaxxing.perfil.v1'] ?? 'null')).toEqual(perfilMinimo10);
    expect(JSON.parse(armazenadoMinimo10['benchmaxxing:rodadas'] ?? 'null')).toEqual([minima10]);
    const dados = new Map(Object.entries(armazenadoMinimo10));
    const plataforma = abrirCom(dados);
    // Perfil recusado aqui seria apagado do localStorage (lerPerfilSalvo): a pessoa voltaria pra boas-vindas.
    expect(await plataforma.lerPerfil(), AVISO).toEqual(perfilMinimo10);
    expect(await plataforma.listarRodadas(), AVISO).toEqual([minima10]);
    expect(temaGuardado()).toBeNull();
    expect(Object.fromEntries(dados), AVISO).toEqual(armazenadoMinimo10);
  });
});
