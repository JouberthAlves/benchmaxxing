import { describe, expect, it } from 'vitest';
import perfilJson from '../fixtures/formatos-1.0/perfil.json';
import rodadaBlender from '../fixtures/formatos-1.0/rodada-blender.json';
import rodadaClassica from '../fixtures/formatos-1.0/rodada-classica.json';
import type { Perfil, Rodada } from '../tipos';
import {
  ERRO_RESUMO_QUEBRADO,
  ERRO_RESUMO_VERSAO,
  lerResumoMcp,
  montarResumoMcp,
  VERSAO_RESUMO_MCP,
  type ResumoMcp,
} from './resumo';

const perfil = perfilJson as unknown as Perfil;
const classica = rodadaClassica as unknown as Rodada;
const blender = rodadaBlender as unknown as Rodada;
const AGORA = new Date('2026-12-19T12:00:00.000Z');

function resumo(): ResumoMcp {
  return montarResumoMcp(perfil, [classica, blender], '1.4.0', AGORA);
}

describe('v1.4.0: montarResumoMcp', () => {
  it('grava a versão, o app, a data e o perfil e as rodadas conferidos', () => {
    const r = resumo();
    expect(r.versao).toBe(VERSAO_RESUMO_MCP);
    expect(r.app).toBe('1.4.0');
    expect(r.geradoEm).toBe(AGORA.toISOString());
    expect(r.perfil?.specs.cpu.nome).toBe('Ryzen 7 5700X');
    expect(r.rodadas.map((x) => x.id)).toEqual([classica.id, blender.id]);
  });

  it('sem caminhos nem nomes de arquivo: tira a pasta do log, os arquivos, a série e os trechos', () => {
    const texto = JSON.stringify(resumo());
    expect(texto).not.toContain('pastaLogHwinfo');
    expect(texto).not.toContain('C:\\\\Users');
    expect(texto).not.toContain('"arquivo"');
    expect(texto).not.toContain('"serie"');
    expect(texto).not.toContain('"trechos"');
    expect(texto).not.toContain('"dicasIa"');
    // Os números continuam.
    expect(texto).toContain('"tempMaxCpu"');
  });

  it('rodada que não passa na conferência fica de fora; perfil inválido vira null', () => {
    const quebrada = { ...classica, id: '' } as Rodada;
    const r = montarResumoMcp({ ...perfil, iniciais: '12' }, [quebrada, blender], '1.4.0', AGORA);
    expect(r.perfil).toBeNull();
    expect(r.rodadas.map((x) => x.id)).toEqual([blender.id]);
  });
});

describe('v1.4.0: lerResumoMcp (o leitor do servidor)', () => {
  it('lê de volta o que o app grava', () => {
    const r = resumo();
    const lido = lerResumoMcp(JSON.stringify(r));
    expect(lido).toEqual({ ok: true, resumo: r });
  });

  it('JSON quebrado ou sem a forma de cima: a frase do resumo ilegível', () => {
    expect(lerResumoMcp('{"versao": 1,')).toEqual({ ok: false, erro: ERRO_RESUMO_QUEBRADO });
    expect(lerResumoMcp('')).toEqual({ ok: false, erro: ERRO_RESUMO_QUEBRADO });
    expect(lerResumoMcp('[]')).toEqual({ ok: false, erro: ERRO_RESUMO_QUEBRADO });
    expect(lerResumoMcp('{"versao":1,"rodadas":{}}')).toEqual({ ok: false, erro: ERRO_RESUMO_QUEBRADO });
  });

  it('versão desconhecida: a frase de atualizar o app e a extensão', () => {
    const r = { ...resumo(), versao: 2 };
    expect(lerResumoMcp(JSON.stringify(r))).toEqual({ ok: false, erro: ERRO_RESUMO_VERSAO });
    const semVersao: Record<string, unknown> = { ...resumo() };
    delete semVersao.versao;
    expect(lerResumoMcp(JSON.stringify(semVersao))).toEqual({ ok: false, erro: ERRO_RESUMO_VERSAO });
  });

  it('perfil inválido vira null e as rodadas seguem; rodada inválida fica de fora', () => {
    const r = { ...resumo(), perfil: { iniciais: 'JBA' }, rodadas: [classica, { id: 'x' }, blender] };
    const lido = lerResumoMcp(JSON.stringify(r));
    expect(lido.ok).toBe(true);
    if (!lido.ok) return;
    expect(lido.resumo.perfil).toBeNull();
    expect(lido.resumo.rodadas.map((x) => x.id)).toEqual([classica.id, blender.id]);
  });

  it('app e data que não são texto (ou data inválida) viram vazio', () => {
    const lido = lerResumoMcp(JSON.stringify({ ...resumo(), app: 5, geradoEm: 'ontem' }));
    expect(lido.ok && lido.resumo.app).toBe('');
    expect(lido.ok && lido.resumo.geradoEm).toBe('');
  });
});
