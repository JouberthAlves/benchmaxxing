import { describe, expect, it } from 'vitest';
import rodadaClassica from '../fixtures/formatos-1.0/rodada-classica.json';
import { COMO_PEGAR, PREPARAR } from '../../tutoriais/passos';
import type { Rodada } from '../tipos';
import { TESTES_GUIADOS } from './bateria';
import { guiaDoTeste } from './guias';

/** O texto do tutorial sem a marcação: o que o guia tem que trazer, igual. */
function semMarcas(t: string): string {
  return t.replace(/\*\*/g, '').replace(/`/g, '');
}

describe('v1.5.0: guia_do_teste', () => {
  it('um guia pra cada teste guiado, com os mesmos textos dos tutoriais do app (sem a marcação)', () => {
    for (const teste of TESTES_GUIADOS) {
      const g = guiaDoTeste(teste);
      const preparar = PREPARAR.find((c) => c.id === teste);
      expect(preparar).toBeDefined();
      expect(g.nome).toBe(preparar?.nome);
      expect(g.oQueMede).toBe(semMarcas(preparar?.mede ?? ''));
      expect(g.antesDaPrimeiraVez).toHaveLength(preparar?.passos.length ?? -1);
      expect(g.naBateria.titulo).toBe(COMO_PEGAR[teste].titulo);
      expect(g.naBateria.passos).toHaveLength(COMO_PEGAR[teste].passos.length);
      // Cada passo começa com o texto do tutorial (o caminho, quando tem, vem depois).
      COMO_PEGAR[teste].passos.forEach((p, i) => {
        expect(g.naBateria.passos[i]?.startsWith(semMarcas(p.texto).split('{pastaLog}')[0] ?? '')).toBe(true);
      });
      const tudo = JSON.stringify(g);
      expect(tudo).not.toContain('**');
      expect(tudo).not.toContain('{pastaLog}');
      expect(g.quemRoda).toContain('A pessoa');
    }
  });

  it('CPU-Z: a versão do benchmark que precisa ser a mesma, e os números de This Processor', () => {
    const g = guiaDoTeste('cpuz');
    expect(g.oQueMede).toContain('mesma versão do benchmark');
    expect(g.naBateria.passos.join(' ')).toContain('This Processor');
    expect(g.naBateria.passos.join(' ')).toContain('CPUID Benchmark Version');
  });

  it('CrystalDiskMark: as opções fixas (3 passadas, 1GiB, C:, MB/s) e onde salvar, sem o caminho da conta', () => {
    const g = guiaDoTeste('crystaldiskmark');
    expect(g.antesDaPrimeiraVez.join(' ')).toContain('3 (passadas), 1GiB e C:');
    expect(g.naBateria.passos.join(' ')).toContain('Documentos\\logs');
    expect(g.observacao).toBeDefined();
  });

  it('HWiNFO: o log do começo ao fim, na pasta do log (a padrão por extenso)', () => {
    const g = guiaDoTeste('hwinfo');
    expect(g.naBateria.passos[0]).toContain('a pasta do log escolhida no app (padrão: Documentos\\logs)');
    expect(g.observacao).toContain('do começo ao fim');
  });

  it('nenhum passo termina em dois-pontos solto; o da pasta do log diz qual é e onde trocar no app', () => {
    for (const teste of TESTES_GUIADOS) {
      const g = guiaDoTeste(teste);
      for (const passo of [...g.antesDaPrimeiraVez, ...g.naBateria.passos]) expect(passo.trimEnd().endsWith(':')).toBe(false);
    }
    const pasta = guiaDoTeste('hwinfo').antesDaPrimeiraVez[2] ?? '';
    expect(pasta).toMatch(/^Escolha uma vez a pasta do log: /);
    expect(pasta).toContain('Documentos\\logs');
    expect(pasta).toContain('Preparar a bateria');
    expect(pasta).toContain('Escolher outra pasta');
  });

  it('a versão da última rodada salva, quando há; sem rodada, null', () => {
    expect(guiaDoTeste('cpuz').versaoNaUltimaRodada).toBeNull();
    const rodada = rodadaClassica as unknown as Rodada;
    const comVersao: Rodada = { ...rodada, condicoes: { ...rodada.condicoes, versoesProgramas: { cpuz: '17.01.64' } } };
    expect(guiaDoTeste('cpuz', [comVersao]).versaoNaUltimaRodada).toBe('17.01.64');
    expect(guiaDoTeste('crystaldiskmark', [comVersao]).versaoNaUltimaRodada).toBeNull();
  });
});
