import { describe, expect, it } from 'vitest';
import { notasDasRodadas, rankingDaBateria } from '../../data/derivados';
import { perfilExemplo, rodadasExemplo, specsExemplo } from '../../data/exemplo';
import { AVISO_BATERIAS_DIFERENTES } from '../blender/resultado';
import { candidatosDeUpgrade } from '../ia/candidatos';
import perfilJson from '../fixtures/formatos-1.0/perfil.json';
import rodadaBlender from '../fixtures/formatos-1.0/rodada-blender.json';
import rodadaClassica from '../fixtures/formatos-1.0/rodada-classica.json';
import rodadaMinima from '../fixtures/formatos-1.0/rodada-minima.json';
import { notaDaRodadaPelaBateria } from '../notaRodada';
import type { Perfil, Rodada } from '../tipos';
import {
  compararRodadas,
  detalhesDaRodada,
  ERRO_IDS_PELA_METADE,
  ERRO_LIMITE,
  ERRO_MESMA_RODADA,
  ERRO_POUCAS_RODADAS,
  ERRO_RODADA_NAO_EXISTE,
  ERRO_SEM_PECAS,
  ERRO_SEM_RODADAS,
  ERRO_TIPO_PECA,
  listarRodadas,
  pecasCompativeis,
  pecasDoResumo,
  resumoDoPc,
} from './ferramentas';
import { montarResumoMcp, type ResumoMcp } from './resumo';

const perfil = perfilJson as unknown as Perfil;
const classica = rodadaClassica as unknown as Rodada;
const blender = rodadaBlender as unknown as Rodada;
const minima = rodadaMinima as unknown as Rodada;
const AGORA = new Date('2026-12-19T12:00:00.000Z');

/** O resumo como o app grava (as fixtures da 1.0 passam pelo `montarResumoMcp`). */
function resumoDe(p: Perfil | null, rodadas: Rodada[]): ResumoMcp {
  return montarResumoMcp(p, rodadas, '1.4.0', AGORA);
}

/** Os dados de exemplo (ids curtos, que o `ehRodada` recusaria): direto, sem passar pela conferência. */
const exemplo: ResumoMcp = { versao: 1, app: '1.4.0', geradoEm: AGORA.toISOString(), perfil: perfilExemplo, rodadas: rodadasExemplo };

function dados<T>(fim: { ok: true; dados: T } | { ok: false; erro: string }): T {
  if (!fim.ok) throw new Error(`esperava ok, veio: ${fim.erro}`);
  return fim.dados;
}

describe('v1.4.0: resumo_do_pc', () => {
  it('sem rodada: as peças, sem nota (a bateria do perfil não tem rodada) e o placar sem o PC', () => {
    const d = dados(resumoDoPc(resumoDe(perfil, [])));
    expect(d.pecas.processador).toBe('Ryzen 7 5700X');
    expect(d.pecas.discos).toHaveLength(2);
    expect(d.bateria).toBe('Clássica');
    expect(d.notaAtual).toBeNull();
    expect(d.semNotaPorque).toContain('Clássica');
    expect(d.placar.posicao).toBeNull();
    expect(d.rodadas).toBe(0);
    expect(d.ultimaRodadaEm).toBeNull();
    expect(d.resumoGeradoEm).toBe(AGORA.toISOString());
  });

  it('sem perfil e sem rodada: a frase de preencher o Meu PC', () => {
    expect(resumoDoPc(resumoDe(null, []))).toEqual({ ok: false, erro: ERRO_SEM_PECAS });
  });

  it('uma rodada: a nota é a dela, com cada item, peso e selo, e a posição no placar', () => {
    const d = dados(resumoDoPc(resumoDe(perfil, [classica])));
    const esperada = notaDaRodadaPelaBateria(classica, perfil.specs);
    expect(d.notaAtual?.geral).toBe(esperada.geral);
    expect(d.notaAtual?.rodada?.id).toBe(classica.id);
    expect(d.notaAtual?.porItem.map((p) => p.item)).toEqual(['CPU', 'GPU', 'Armazenamento', 'RAM', 'Fonte', 'Placa-mãe', 'Temperatura']);
    expect(d.notaAtual?.porItem.reduce((s, p) => s + p.peso, 0)).toBe(100);
    expect(d.placar.posicao).toBeGreaterThanOrEqual(1);
    expect(d.placar.de).toBeGreaterThan(d.placar.posicao ?? 0);
    expect(d.rodadas).toBe(1);
    expect(d.ultimaRodadaEm).toBe(classica.data);
  });

  it('placa-mãe "Não sei" (sem dado): nota null e fora da geral, como no comparar_rodadas', () => {
    const semPlaca = (r: Rodada): Rodada => ({ ...r, pecas: r.pecas ? { ...r.pecas, placa: null } : r.pecas });
    const p: Perfil = { ...perfil, specs: { ...perfil.specs, placa: null } };
    const d = dados(resumoDoPc(resumoDe(p, [semPlaca(classica)])));
    const placa = d.notaAtual?.porItem.find((x) => x.item === 'Placa-mãe');
    expect(placa?.nota).toBeNull();
    expect(placa?.contaNaGeral).toBe(false);
    expect(placa?.selo).toBe('sem dado');
    expect(placa?.peso).toBeGreaterThan(0);
    for (const x of d.notaAtual?.porItem.filter((i) => i.item !== 'Placa-mãe') ?? []) {
      expect(typeof x.nota).toBe('number');
      expect(x.contaNaGeral).toBe(true);
    }
  });

  it('com os dados de exemplo: a mesma nota e a mesma posição do Ranking (a última rodada da bateria)', () => {
    const d = dados(resumoDoPc(exemplo));
    const ranking = rankingDaBateria('classica', rodadasExemplo, notasDasRodadas(rodadasExemplo, specsExemplo), specsExemplo);
    expect(d.notaAtual?.geral).toBe(ranking.seuPc?.geral);
    expect(d.placar).toEqual({ posicao: ranking.posicao, de: ranking.linhas.length });
    expect(d.notaAtual?.rodada?.id).toBe('r3');
    expect(d.rodadasDestaBateria).toBe(3);
  });

  it('Clássica + Blender com o perfil na Clássica: só as rodadas da Clássica contam pra nota', () => {
    const d = dados(resumoDoPc(resumoDe(perfil, [classica, blender])));
    expect(d.notaAtual?.rodada?.id).toBe(classica.id);
    expect(d.rodadas).toBe(2);
    expect(d.rodadasDestaBateria).toBe(1);
    expect(d.ultimaRodadaEm).toBe(blender.data);
  });

  it('nunca as iniciais nem caminhos de pasta', () => {
    const texto = JSON.stringify(dados(resumoDoPc(resumoDe(perfil, [classica, blender]))));
    expect(texto).not.toContain('JBA');
    expect(texto).not.toContain('Users');
  });
});

describe('v1.4.0: listar_rodadas', () => {
  const r = resumoDe(perfil, [minima, classica, blender]);

  it('da mais nova pra mais velha, com bateria, completa, nota e o que mudou', () => {
    const d = dados(listarRodadas(r));
    expect(d.total).toBe(3);
    expect(d.rodadas.map((x) => x.id)).toEqual([blender.id, classica.id, minima.id]);
    expect(d.rodadas.map((x) => x.bateria)).toEqual(['Blender', 'Clássica', 'Clássica']);
    expect(d.rodadas[0]?.completa).toBe(true);
    expect(d.rodadas[2]?.completa).toBe(false);
    for (const x of d.rodadas) expect(typeof x.notaGeral).toBe('number');
  });

  it('sem rodada: lista vazia', () => {
    expect(dados(listarRodadas(resumoDe(perfil, [])))).toEqual({ total: 0, mostrando: 0, rodadas: [] });
  });

  it('o limite corta as mais velhas; fora de 1 a 50 (ou fracionado) é recusado', () => {
    const d = dados(listarRodadas(r, 1));
    expect(d.mostrando).toBe(1);
    expect(d.rodadas[0]?.id).toBe(blender.id);
    for (const ruim of [0, 51, -3, 2.5, Number.NaN]) {
      expect(listarRodadas(r, ruim)).toEqual({ ok: false, erro: ERRO_LIMITE });
    }
    expect(dados(listarRodadas(r, 50)).mostrando).toBe(3);
  });

  it('o "o que você mudou" vai com o texto livre, sem caminhos de pasta', () => {
    const d = dados(listarRodadas(exemplo));
    const r2 = d.rodadas.find((x) => x.id === 'r2');
    expect(r2?.oQueMudou).toContain('Arctic MX-6');
    const comCaminho: Rodada = {
      ...classica,
      mudancas: { tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['cpu'], detalhes: 'log em C:\\Users\\Maria Silva\\Desktop\\hw.csv' }] },
    };
    const lista = dados(listarRodadas(resumoDe(perfil, [comCaminho])));
    expect(lista.rodadas[0]?.oQueMudou).toContain('[caminho]');
    expect(lista.rodadas[0]?.oQueMudou).not.toContain('Maria');
  });
});

describe('v1.4.0: comparar_rodadas', () => {
  it('sem ids: a primeira e a última da bateria do perfil, com a variação em % de cada teste', () => {
    const d = dados(compararRodadas(resumoDe(perfil, [classica, blender, minima])));
    expect(d.antes.id).toBe(minima.id);
    expect(d.depois.id).toBe(classica.id);
    expect(d.aviso).toBeNull();
    const multi = d.testes.find((t) => t.teste === 'CPU-Z multi');
    expect(multi?.antes).not.toBeNull();
    expect(multi?.depois).not.toBeNull();
    // 6020 → 6105: +1,4% (a conta é (depois − antes) / antes).
    expect(multi?.variacaoPct).toBe(1.4);
    expect(d.notasPorItem.map((n) => n.item)).toContain('CPU');
    expect(d.notaGeral).not.toBeNull();
  });

  it('com os dados de exemplo: a rodada 1 contra a 3, e a geral com a variação', () => {
    const d = dados(compararRodadas(exemplo));
    expect([d.antes.id, d.depois.id]).toEqual(['r1', 'r3']);
    const geral = d.notaGeral;
    expect(geral?.antes).toBe(notaDaRodadaPelaBateria(rodadasExemplo[0]!, specsExemplo).geral);
    expect(geral?.variacaoPct).toBe(14);
    expect(d.testes.find((t) => t.teste === 'CPU-Z multi')?.variacaoPct).toBe(4.1);
    const temp = d.testes.find((t) => t.teste === 'Temperatura máx. CPU');
    expect(temp?.menorEMelhor).toBe(true);
    // 86 → 75 °C: −12,8% (menor é melhor, mas a variação vai com o sinal da conta).
    expect(temp?.variacaoPct).toBe(-12.8);
  });

  it('Clássica e Blender: o aviso do app e só o que dá pra comparar (sem CPU, GPU e a geral)', () => {
    const d = dados(compararRodadas(resumoDe(perfil, [classica, blender]), classica.id, blender.id));
    expect(d.aviso).toBe(AVISO_BATERIAS_DIFERENTES);
    expect(d.aviso).toContain('Clássica e Blender');
    expect(d.notaGeral).toBeNull();
    expect(d.notasPorItem.map((n) => n.item)).not.toContain('CPU');
    expect(d.notasPorItem.map((n) => n.item)).not.toContain('GPU');
    const nomes = d.testes.map((t) => t.teste);
    expect(nomes.some((n) => n.includes('CrystalDiskMark'))).toBe(true);
    // Disco e temperatura continuam com a variação em %.
    expect(d.testes.find((t) => t.teste === 'CrystalDiskMark leitura seq.')?.variacaoPct).toBe(-1.5);
    for (const t of d.testes) expect(typeof t.variacaoPct).toBe('number');
    expect(nomes).not.toContain('CPU');
    expect(nomes).not.toContain('GPU');
  });

  it('uma rodada só, ou cada bateria com uma: não tem o que comparar', () => {
    expect(compararRodadas(resumoDe(perfil, [classica]))).toEqual({ ok: false, erro: ERRO_POUCAS_RODADAS });
    expect(compararRodadas(resumoDe(perfil, [classica, blender]))).toEqual({ ok: false, erro: ERRO_POUCAS_RODADAS });
    expect(compararRodadas(resumoDe(perfil, []))).toEqual({ ok: false, erro: ERRO_SEM_RODADAS });
  });

  it('id que não existe, um id só ou o mesmo id duas vezes: a frase de cada caso', () => {
    const r = resumoDe(perfil, [classica, minima]);
    expect(compararRodadas(r, classica.id, 'nao-existe')).toEqual({ ok: false, erro: ERRO_RODADA_NAO_EXISTE });
    expect(compararRodadas(r, classica.id)).toEqual({ ok: false, erro: ERRO_IDS_PELA_METADE });
    expect(compararRodadas(r, undefined, classica.id)).toEqual({ ok: false, erro: ERRO_IDS_PELA_METADE });
    expect(compararRodadas(r, classica.id, classica.id)).toEqual({ ok: false, erro: ERRO_MESMA_RODADA });
  });
});

describe('v1.4.0: detalhes_da_rodada', () => {
  it('sem id: a mais nova, com o contexto das dicas com IA', () => {
    const d = dados(detalhesDaRodada(resumoDe(perfil, [minima, classica])));
    expect(d.rodada.id).toBe(classica.id);
    expect(d.detalhes.versao).toBe(1);
    expect(d.detalhes.rodada.bateria).toBe('classica');
    // A anterior do mesmo PC entra, com as diferenças.
    expect(d.detalhes.anterior?.data).toBe(minima.data.slice(0, 10));
    expect(d.detalhes.diferencas.length).toBeGreaterThan(0);
  });

  it('uma rodada: sem anterior; a Blender com os números dela', () => {
    const d = dados(detalhesDaRodada(resumoDe(perfil, [blender]), blender.id));
    expect(d.detalhes.anterior).toBeNull();
    expect(d.detalhes.rodada.resultados.map((x) => x.teste)).toContain('blender-cpu');
  });

  it('sem perfil: uma rodada antiga (sem as peças dela) usa as da rodada mais nova, como o listar_rodadas', () => {
    const antiga: Rodada = { ...minima };
    delete (antiga as { pecas?: unknown }).pecas;
    const r = resumoDe(null, [antiga, blender]);
    const naLista = dados(listarRodadas(r)).rodadas.find((x) => x.id === antiga.id);
    expect(typeof naLista?.notaGeral).toBe('number');
    const d = dados(detalhesDaRodada(r, antiga.id));
    expect(d.rodada.id).toBe(antiga.id);
  });

  it('sem rodada ou com um id que não existe: a frase de cada caso', () => {
    expect(detalhesDaRodada(resumoDe(perfil, []))).toEqual({ ok: false, erro: ERRO_SEM_RODADAS });
    expect(detalhesDaRodada(resumoDe(perfil, [classica]), 'nao-existe')).toEqual({ ok: false, erro: ERRO_RODADA_NAO_EXISTE });
  });

  it('sem nome de arquivo, iniciais ou caminho', () => {
    const texto = JSON.stringify(dados(detalhesDaRodada(resumoDe(perfil, [classica]))));
    expect(texto).not.toContain('sensores.csv');
    expect(texto).not.toContain('JBA');
    expect(texto).not.toContain('Users');
  });
});

describe('v1.4.0: pecas_compativeis', () => {
  it('os candidatos de upgrade da base pras peças do perfil, com nome, tipo e motivo', () => {
    const d = dados(pecasCompativeis(resumoDe(perfil, [])));
    const esperados = candidatosDeUpgrade({ specs: perfil.specs });
    expect(d.candidatos.map((c) => c.nome)).toEqual(esperados.map((c) => c.nome));
    for (const c of d.candidatos) {
      expect(c.motivo.length).toBeGreaterThan(0);
      expect(['Processador', 'Placa de vídeo', 'Memória RAM', 'Disco']).toContain(c.tipo);
    }
  });

  it('o tipo filtra; tipo desconhecido é recusado', () => {
    const d = dados(pecasCompativeis(exemplo, 'gpu'));
    expect(d.candidatos.length).toBeGreaterThan(0);
    expect(d.candidatos.map((c) => c.nome)).toEqual(
      candidatosDeUpgrade({ specs: perfilExemplo.specs }).filter((c) => c.tipo === 'gpu').map((c) => c.nome),
    );
    for (const c of d.candidatos) expect(c.tipo).toBe('Placa de vídeo');
    expect(pecasCompativeis(exemplo, 'fonte')).toEqual({ ok: false, erro: ERRO_TIPO_PECA });
  });

  it('sem candidato: a observação diz o motivo de cada tipo (disco já NVMe, RAM já em dois pentes)', () => {
    const r = resumoDe(perfil, []);
    const disco = dados(pecasCompativeis(r, 'disco'));
    expect(disco.candidatos).toEqual([]);
    expect(disco.observacao).toContain('já é NVMe');
    expect(disco.observacao).not.toContain('fonte');
    const ram = dados(pecasCompativeis(r, 'ram'));
    expect(ram.candidatos).toEqual([]);
    expect(ram.observacao).toContain('dois pentes');
    expect(ram.observacao).not.toContain('soquete');
    // Sem a fonte no Meu PC: nenhuma placa de vídeo, e a frase diz isso.
    const semFonte = resumoDe({ ...perfil, specs: { ...perfil.specs, fonte: null } }, []);
    const gpu = dados(pecasCompativeis(semFonte, 'gpu'));
    expect(gpu.candidatos).toEqual([]);
    expect(gpu.observacao).toContain('fonte não está no Meu PC');
    // Com candidato, sem observação.
    expect(dados(pecasCompativeis(r, 'cpu'))).not.toHaveProperty('observacao');
  });

  it('sem perfil: as peças da rodada mais nova; sem nada: a frase do Meu PC', () => {
    const r = resumoDe(null, [minima, classica]);
    expect(pecasDoResumo(r)).toEqual(classica.pecas);
    expect(pecasCompativeis(r).ok).toBe(true);
    expect(pecasCompativeis(resumoDe(null, []))).toEqual({ ok: false, erro: ERRO_SEM_PECAS });
  });
});
