import { describe, expect, it } from 'vitest';
import { specsExemplo } from '../../data/exemplo';
import { BASE } from '../base';
import { TJMAX_PADRAO } from '../nota';
import type { AvisoDispensado, Condicoes, Mudancas, ResultadoBench, Rodada, SpecsPerfil } from '../tipos';
import {
  avisosDaRodada,
  comRessalva,
  desfazerDispensa,
  diferencaHotspot,
  dispensar,
  dispensasDepoisDaRodada,
  dispensaVale,
  IDS_AVISO,
  LIMIARES,
  MAX_AVISOS_VISIVEIS,
  ordenarAvisos,
  PECA_DO_AVISO,
  ressalvasQueFaltam,
  rodadaAnteriorDoPc,
  separarDispensados,
  sinalAmbienteSemTemperatura,
  sinalCondicoesDiferentes,
  sinalHotspotGpu,
  sinalLimiteCpu,
  sinalRam,
  sinalSemHwinfo,
  temRessalva,
  variacoesDentroDoRuido,
  type Aviso,
} from './index';
import { avisosDaRodadaNoApp, entradaDosAvisos } from './entrada';

const specs: SpecsPerfil = { ...specsExemplo };

const condicoes: Condicoes = {
  gabineteFechado: true,
  planoEnergia: 'Alto desempenho',
  versaoDriverGpu: 'Adrenalin 25.10.2',
  perfilBios: 'Padrão com XMP',
  ambienteC: 24,
  programasFechados: true,
};

let n = 0;
function rodada(m: Partial<Rodada> & { hwinfo?: Record<string, number> | null } = {}): Rodada {
  n += 1;
  const { hwinfo, ...resto } = m;
  const resultados: ResultadoBench[] =
    hwinfo === null ? [] : [{ bench: 'hwinfo', origem: 'importado', valores: hwinfo ?? { tempMaxCpu: 74, tempMaxGpu: 60, hotspotMaxGpu: 72 } }];
  return {
    id: `rodada-${String(n).padStart(4, '0')}`,
    data: '2026-11-16T21:30:00-03:00',
    nome: `Rodada ${n}`,
    condicoes,
    resultados,
    completa: false,
    mudancas: { tipo: 'nada' },
    pecas: specs,
    ...resto,
  };
}

const ids = (avisos: readonly Aviso[]) => avisos.map((a) => a.id);

describe('LIMIARES', () => {
  it('tem versão e o TjMax padrão é o da nota', () => {
    expect(LIMIARES.versao).toBe(1);
    expect(LIMIARES.cpu.tjmaxPadrao).toBe(TJMAX_PADRAO);
  });

  it('todo aviso tem peça (ou null) e os da dispensa são conhecidos', () => {
    expect(Object.keys(PECA_DO_AVISO).sort()).toEqual([...IDS_AVISO].sort());
    for (const id of Object.keys(LIMIARES.dispensa)) expect(IDS_AVISO).toContain(id);
  });
});

describe('sinal 1: hotspot da GPU', () => {
  it('o caso real de 16/11 (RX 9060 XT, 54 × 92 °C = 38 °C) é grave, classe B', () => {
    const r = rodada({ hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 92, tempMaxCpu: 74 } });
    expect(diferencaHotspot(r)).toBe(38);
    const [a, ...resto] = sinalHotspotGpu(r, null);
    expect(resto).toEqual([]);
    expect(a).toMatchObject({ id: 'gpu-hotspot-diferenca', classe: 'B', gravidade: 'grave', peca: 'gpu', valor: 38 });
    expect(a?.viu).toBe(
      'Sob carga, a placa de vídeo chegou a 54 °C e o hotspot (o ponto mais quente do chip) a 92 °C: 38 °C de diferença.',
    );
    // "Investigar" não é defeito e a garantia vem antes de abrir.
    expect(a?.porque).toContain('não quer dizer defeito');
    expect(a?.fazer).toContain('garantia');
    expect(a?.fazer.indexOf('poeira')).toBeLessThan(a?.fazer.indexOf('pasta térmica') ?? 0);
  });

  it('faixas: até 20 nada; 21 a 29 média; 30 grave', () => {
    const com = (gpu: number, hot: number) => sinalHotspotGpu(rodada({ hwinfo: { tempMaxGpu: gpu, hotspotMaxGpu: hot } }), null);
    expect(com(60, 75)).toEqual([]);
    expect(com(60, 80)).toEqual([]);
    expect(com(60, 81)[0]).toMatchObject({ gravidade: 'media', valor: 21 });
    expect(com(60, 89)[0]).toMatchObject({ gravidade: 'media', valor: 29 });
    expect(com(60, 90)[0]).toMatchObject({ gravidade: 'grave', valor: 30 });
    // Decimal: 20,5 já passa de 20.
    expect(com(60, 80.5)[0]).toMatchObject({ gravidade: 'media', valor: 20.5 });
  });

  it('sem sensor (sem hotspot, sem a GPU, sem o HWiNFO): sem aviso e sem erro', () => {
    expect(sinalHotspotGpu(rodada({ hwinfo: { tempMaxGpu: 60 } }), null)).toEqual([]);
    expect(sinalHotspotGpu(rodada({ hwinfo: { hotspotMaxGpu: 92 } }), null)).toEqual([]);
    expect(sinalHotspotGpu(rodada({ hwinfo: null }), null)).toEqual([]);
    expect(diferencaHotspot(rodada({ hwinfo: null }))).toBeNull();
    // Hotspot abaixo da temperatura: leitura estranha, sem diferença.
    expect(diferencaHotspot(rodada({ hwinfo: { tempMaxGpu: 70, hotspotMaxGpu: 65 } }))).toBeNull();
  });

  it('subiu 5 °C ou mais sobre a rodada anterior da mesma placa: média; menos que isso, nada', () => {
    const antes = rodada({ data: '2026-11-10', hwinfo: { tempMaxGpu: 60, hotspotMaxGpu: 72 } });
    const agora = rodada({ hwinfo: { tempMaxGpu: 60, hotspotMaxGpu: 78 } });
    const [a] = sinalHotspotGpu(agora, antes);
    expect(a).toMatchObject({ id: 'gpu-hotspot-subiu', classe: 'B', gravidade: 'media', valor: 18 });
    expect(a?.viu).toContain('10/11');
    expect(a?.viu).toContain('subiu 6 °C');
    expect(sinalHotspotGpu(rodada({ hwinfo: { tempMaxGpu: 60, hotspotMaxGpu: 76 } }), antes)).toEqual([]);
    // Placa trocada: não compara.
    const outraPlaca = rodada({
      hwinfo: { tempMaxGpu: 60, hotspotMaxGpu: 78 },
      pecas: { ...specs, gpu: { tipo: 'gpu', nome: 'GeForce RTX 3060 12 GB', detalhes: {} } },
    });
    expect(sinalHotspotGpu(outraPlaca, antes)).toEqual([]);
  });

  it('a subida entra no texto do aviso da diferença, sem um aviso a mais', () => {
    const antes = rodada({ data: '2026-11-10', hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 80 } });
    const avisos = sinalHotspotGpu(rodada({ hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 92 } }), antes);
    expect(ids(avisos)).toEqual(['gpu-hotspot-diferenca']);
    expect(avisos[0]?.viu).toContain('a diferença era 26 °C: subiu 12 °C');
  });

  it('hotspot a partir de 100 °C: média (B); a partir de 105 °C: grave (C)', () => {
    expect(sinalHotspotGpu(rodada({ hwinfo: { tempMaxGpu: 88, hotspotMaxGpu: 100 } }), null)).toMatchObject([
      { id: 'gpu-hotspot-alto', classe: 'B', gravidade: 'media', valor: 100 },
    ]);
    expect(sinalHotspotGpu(rodada({ hwinfo: { hotspotMaxGpu: 105 } }), null)).toMatchObject([
      { id: 'gpu-hotspot-critico', classe: 'C', gravidade: 'grave', valor: 105 },
    ]);
    // A diferença e o crítico juntos.
    expect(ids(sinalHotspotGpu(rodada({ hwinfo: { tempMaxGpu: 70, hotspotMaxGpu: 106 } }), null))).toEqual([
      'gpu-hotspot-diferenca',
      'gpu-hotspot-critico',
    ]);
  });
});

describe('sinal 2: processador perto do limite', () => {
  it('a 5 °C ou menos do TjMax da base: grave (C); a 10 °C ou menos: média (B); mais folga: nada', () => {
    expect(sinalLimiteCpu(rodada({ hwinfo: { tempMaxCpu: 90 } }), 95, 'Ryzen 7 5700X')).toMatchObject([
      { id: 'cpu-no-limite', classe: 'C', gravidade: 'grave', peca: 'cpu', valor: 90 },
    ]);
    const [perto] = sinalLimiteCpu(rodada({ hwinfo: { tempMaxCpu: 86 } }), 95, 'Ryzen 7 5700X');
    expect(perto).toMatchObject({ id: 'cpu-perto-limite', classe: 'B', gravidade: 'media', valor: 86 });
    expect(perto?.viu).toBe('No teste do processador, Ryzen 7 5700X chegou a 86 °C; o limite dele é 95 °C (9 °C de folga).');
    expect(sinalLimiteCpu(rodada({ hwinfo: { tempMaxCpu: 84 } }), 95, 'Ryzen 7 5700X')).toEqual([]);
  });

  it('sem o TjMax na base: usa 95 °C, diz que não está confirmado e nunca passa da classe B', () => {
    const [a] = sinalLimiteCpu(rodada({ hwinfo: { tempMaxCpu: 93 } }), null, 'Processador X');
    expect(a).toMatchObject({ id: 'cpu-perto-limite', classe: 'B', gravidade: 'grave' });
    expect(a?.viu).toContain('não está confirmado (usei 95 °C)');
  });

  it('acima do limite e sem o pico', () => {
    expect(sinalLimiteCpu(rodada({ hwinfo: { tempMaxCpu: 97.5 } }), 95, 'X')[0]?.viu).toContain('2,5 °C acima do limite');
    expect(sinalLimiteCpu(rodada({ hwinfo: { tempMaxGpu: 60 } }), 95, 'X')).toEqual([]);
    expect(sinalLimiteCpu(rodada({ hwinfo: null }), 95, 'X')).toEqual([]);
  });
});

describe('sinal 3: condições diferentes', () => {
  const antes = rodada({ data: '2026-11-10' });

  it('driver diferente sem marcar no "o que mudou": classe A', () => {
    const r = rodada({ condicoes: { ...condicoes, versaoDriverGpu: 'Adrenalin 25.11.1' } });
    const [a] = sinalCondicoesDiferentes(r, antes);
    expect(a).toMatchObject({ id: 'condicoes-diferentes', classe: 'A', gravidade: 'media', valor: 1, peca: null });
    expect(a?.viu).toBe(
      'O driver da placa de vídeo (Adrenalin 25.10.2 → Adrenalin 25.11.1) mudou desde a rodada anterior (10/11), e o "o que você mudou?" não marcou isso.',
    );
    expect(a?.porque).toContain('injusta');
  });

  it('marcado no "o que mudou" (driver ou Windows), igual com outra caixa ou campo vazio: nada', () => {
    const marcado: Mudancas = { tipo: 'lista', itens: [{ tipo: 'driverWindows', pecas: ['gpu'] }] };
    expect(sinalCondicoesDiferentes(rodada({ condicoes: { ...condicoes, versaoDriverGpu: '25.11.1' }, mudancas: marcado }), antes)).toEqual([]);
    expect(sinalCondicoesDiferentes(rodada({ condicoes: { ...condicoes, planoEnergia: ' alto  DESEMPENHO ' } }), antes)).toEqual([]);
    expect(sinalCondicoesDiferentes(rodada({ condicoes: { ...condicoes, perfilBios: '' } }), antes)).toEqual([]);
    expect(sinalCondicoesDiferentes(rodada(), null)).toEqual([]);
  });

  it('driver: vale a versão, não o nome do pacote; a do Windows contra a do pacote não se compara', () => {
    const driver = (anterior: string, agora: string) =>
      sinalCondicoesDiferentes(
        rodada({ condicoes: { ...condicoes, versaoDriverGpu: agora } }),
        rodada({ data: '2026-11-10', condicoes: { ...condicoes, versaoDriverGpu: anterior } }),
      );
    expect(driver('Adrenalin 25.11.1', 'AMD Software 25.11.1')).toEqual([]);
    expect(driver('driver 32.0.1', 'AMD Software 25.11.1')).toEqual([]);
    expect(driver('AMD Software 25.11.1', 'driver 32.0.1')).toEqual([]);
    const [a] = driver('AMD Software 25.11.1', 'AMD Software 25.12.1');
    expect(a).toMatchObject({ id: 'condicoes-diferentes', classe: 'A', valor: 1 });
    expect(driver('driver 32.0.1', 'driver 32.0.2')).toHaveLength(1);
  });

  it('vários campos num aviso só', () => {
    const r = rodada({ condicoes: { ...condicoes, planoEnergia: 'Equilibrado', perfilBios: 'Padrão' } });
    const [a] = sinalCondicoesDiferentes(r, antes);
    expect(a?.valor).toBe(2);
    expect(a?.viu).toContain('Mudaram o plano de energia (Alto desempenho → Equilibrado) e o perfil da BIOS');
  });
});

describe('sinal 4: ambiente', () => {
  it('sem a temperatura do ambiente numa rodada comparada: média (B); uma rodada só ou sem HWiNFO: nada', () => {
    const antes = rodada({ data: '2026-11-10' });
    const sem = rodada({ condicoes: { ...condicoes, ambienteC: undefined } });
    expect(sinalAmbienteSemTemperatura(sem, antes)).toMatchObject([{ id: 'ambiente-sem', classe: 'B', valor: null }]);
    expect(sinalAmbienteSemTemperatura(sem, antes)[0]?.viu).toBe('Esta rodada não tem a temperatura do ambiente.');
    expect(sinalAmbienteSemTemperatura(rodada(), antes)).toEqual([]);
    expect(sinalAmbienteSemTemperatura(sem, null)).toEqual([]);
    expect(sinalAmbienteSemTemperatura({ ...sem, resultados: [] }, antes)).toEqual([]);
  });
});

describe('sinal 5: dentro da variação', () => {
  it('menos de 2% num teste: informativo; 2% ou mais, ou sem a métrica: fora', () => {
    const antes = rodada({ data: '2026-11-10', resultados: [{ bench: 'cpuz', origem: 'digitado', valores: { single: 600, multi: 6000 } }] });
    const agora = rodada({ resultados: [{ bench: 'cpuz', origem: 'digitado', valores: { single: 612, multi: 6060 } }] });
    const v = variacoesDentroDoRuido(agora, antes);
    expect(v.map((x) => x.chave)).toEqual(['multi']);
    expect(v[0]?.texto).toBe('Multi do CPU-Z: +1,0%, dentro da variação normal entre rodadas (menos de 2%).');
    expect(variacoesDentroDoRuido(agora, null)).toEqual([]);
  });
});

describe('sinal 6: RAM', () => {
  it('um pente e abaixo da velocidade padrão', () => {
    expect(sinalRam({ ...specs, ram: { gb: 16, mhz: 3200, modulos: 2, ddr: 'DDR4' } })).toEqual([]);
    expect(ids(sinalRam({ ...specs, ram: { gb: 16, mhz: 2133, modulos: 1, ddr: 'DDR4' } }))).toEqual(['ram-um-pente', 'ram-lenta']);
    expect(sinalRam({ ...specs, ram: { gb: 32, mhz: 4400, modulos: 2, ddr: 'DDR5' } })).toMatchObject([
      { id: 'ram-lenta', classe: 'B', valor: 4400, peca: 'ram' },
    ]);
  });

  it('velocidade não lida (0) ou o clock no lugar dos MT/s: sem aviso de velocidade', () => {
    expect(sinalRam({ ...specs, ram: { gb: 16, mhz: 0, modulos: 2, ddr: 'DDR4' } })).toEqual([]);
    expect(sinalRam({ ...specs, ram: { gb: 16, mhz: 1600, modulos: 2, ddr: 'DDR5' } })).toEqual([]);
  });
});

describe('sinal 7: sem o HWiNFO', () => {
  it('um aviso só, classe A, dizendo que sem ele não há avisos de temperatura', () => {
    const [a, ...resto] = sinalSemHwinfo(rodada({ hwinfo: null }));
    expect(resto).toEqual([]);
    expect(a).toMatchObject({ id: 'sem-hwinfo', classe: 'A', valor: null });
    expect(a?.porque).toContain('avisos de temperatura');
    expect(sinalSemHwinfo(rodada())).toEqual([]);
  });
});

describe('avisosDaRodada', () => {
  it('ordena: classe C, depois grave, depois média', () => {
    const antes = rodada({ data: '2026-11-10' });
    const r = rodada({
      hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 106, tempMaxCpu: 86 },
      condicoes: { ...condicoes, versaoDriverGpu: 'novo', ambienteC: undefined },
      pecas: { ...specs, ram: { ...specs.ram, modulos: 1 } },
    });
    const avisos = avisosDaRodada({ rodada: r, anterior: antes, specs: r.pecas as SpecsPerfil, tjmaxC: 95 });
    expect(ids(avisos)).toEqual([
      'gpu-hotspot-critico',
      'gpu-hotspot-diferenca',
      'cpu-perto-limite',
      'condicoes-diferentes',
      'ram-um-pente',
      'ambiente-sem',
    ]);
    expect(avisos.length).toBeGreaterThan(MAX_AVISOS_VISIVEIS);
  });

  it('o caso real numa rodada só: só o aviso do hotspot', () => {
    const r = rodada({ hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 92, tempMaxCpu: 74 } });
    expect(ids(avisosDaRodada({ rodada: r, anterior: null, specs, tjmaxC: 95 }))).toEqual(['gpu-hotspot-diferenca']);
  });

  it('rodada sem nenhum sensor: só o aviso do HWiNFO, nunca erro', () => {
    const r = rodada({ hwinfo: null });
    expect(ids(avisosDaRodada({ rodada: r, anterior: rodada({ hwinfo: null, data: '2026-11-01' }), specs, tjmaxC: null }))).toEqual([
      'sem-hwinfo',
    ]);
    expect(avisosDaRodada({ rodada: rodada({ hwinfo: {} }), anterior: null, specs, tjmaxC: null })).toEqual([]);
  });

  it('ordenarAvisos desempata pela ordem de IDS_AVISO', () => {
    const a = (id: Aviso['id'], classe: Aviso['classe'], gravidade: Aviso['gravidade']): Aviso => ({
      id,
      classe,
      gravidade,
      peca: null,
      valor: null,
      titulo: '',
      viu: '',
      porque: '',
      fazer: '',
    });
    expect(ids(ordenarAvisos([a('sem-hwinfo', 'A', 'media'), a('ram-lenta', 'B', 'media'), a('cpu-perto-limite', 'B', 'grave')]))).toEqual([
      'cpu-perto-limite',
      'ram-lenta',
      'sem-hwinfo',
    ]);
  });

  it('com a base: o TjMax do Ryzen 7 5700X e a rodada anterior da mesma bateria', () => {
    const antes = rodada({ data: '2026-11-10' });
    const blender = rodada({ data: '2026-11-12', bateria: 'blender' });
    const r = rodada({ hwinfo: { tempMaxCpu: 91 } });
    const e = entradaDosAvisos(r, [antes, blender, r], specs, BASE);
    expect(e.anterior?.id).toBe(antes.id);
    expect(e.tjmaxC).toBe(BASE.cpus.find((c) => c.id === 'amd-ryzen-7-5700x')?.tjmaxC);
    expect(ids(avisosDaRodadaNoApp(r, [antes, r], specs))).toContain('cpu-no-limite');
  });
});

describe('rodadaAnteriorDoPc', () => {
  it('a mais recente antes desta, da mesma bateria; a primeira não tem', () => {
    const a = rodada({ data: '2026-11-01' });
    const b = rodada({ data: '2026-11-10T20:00:00-03:00' });
    const c = rodada({ data: '2026-11-16T21:30:00-03:00' });
    expect(rodadaAnteriorDoPc(c, [c, a, b])?.id).toBe(b.id);
    expect(rodadaAnteriorDoPc(a, [a, b, c])).toBeNull();
  });
});

describe('ressalvas (classe A)', () => {
  it('"Usar mesmo assim" grava o id; só a classe A', () => {
    const r = rodada({ hwinfo: null });
    const [semHwinfo] = sinalSemHwinfo(r);
    expect(ressalvasQueFaltam([semHwinfo as Aviso], r)).toHaveLength(1);
    const aceita = comRessalva(r, semHwinfo as Aviso);
    expect(aceita.ressalvas).toEqual(['sem-hwinfo']);
    expect(temRessalva(aceita)).toBe(true);
    expect(temRessalva(r)).toBe(false);
    expect(ressalvasQueFaltam([semHwinfo as Aviso], aceita)).toEqual([]);
    expect(comRessalva(aceita, semHwinfo as Aviso)).toBe(aceita);
    expect(comRessalva(r, { id: 'gpu-hotspot-diferenca', classe: 'B' })).toBe(r);
  });
});

describe('dispensas (classe B)', () => {
  const caso = rodada({ data: '2026-11-16T21:30:00-03:00', hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 92 } });
  const [hotspot] = sinalHotspotGpu(caso, null) as [Aviso];
  const agora = new Date('2026-11-17T10:00:00Z');

  it('dispensar grava id, valor, data e peça; só a classe B; troca a do mesmo id', () => {
    const lista = dispensar(undefined, hotspot, agora);
    expect(lista).toEqual([{ id: 'gpu-hotspot-diferenca', valor: 38, data: '2026-11-17T10:00:00.000Z', peca: 'gpu' }]);
    expect(dispensar(lista, { ...hotspot, valor: 40 }, agora)).toEqual([{ ...lista[0], valor: 40 }]);
    const [critico] = sinalHotspotGpu(rodada({ hwinfo: { hotspotMaxGpu: 110 } }), null) as [Aviso];
    expect(dispensar(lista, critico, agora)).toEqual(lista);
    expect(desfazerDispensa(lista, 'gpu-hotspot-diferenca')).toEqual([]);
  });

  it('dispensado fica quieto na rodada seguinte sem piora', () => {
    const lista = dispensar(undefined, hotspot, agora);
    const depois = rodada({ data: '2026-11-20', hwinfo: { tempMaxGpu: 55, hotspotMaxGpu: 95 } });
    const avisos = sinalHotspotGpu(depois, null);
    const { visiveis, dispensados } = separarDispensados(avisos, lista, depois, [caso, depois]);
    expect(visiveis).toEqual([]);
    expect(ids(dispensados)).toEqual(['gpu-hotspot-diferenca']);
  });

  it('dispensado que piora além da margem (+5 °C) volta', () => {
    const lista = dispensar(undefined, hotspot, agora);
    const pior = rodada({ data: '2026-11-20', hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 97 } });
    const [a] = sinalHotspotGpu(pior, null) as [Aviso];
    expect(a.valor).toBe(43);
    expect(dispensaVale(a, lista[0] as AvisoDispensado, pior)).toBe(false);
    expect(separarDispensados([a], lista, pior).visiveis).toEqual([a]);
    // 4 °C a mais ainda fica dispensado.
    const [quase] = sinalHotspotGpu(rodada({ data: '2026-11-20', hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 96 } }), null) as [Aviso];
    expect(dispensaVale(quase, lista[0] as AvisoDispensado, pior)).toBe(true);
  });

  it('zera quando um "o que mudou" depois da dispensa marca a peça', () => {
    const lista = dispensar(undefined, hotspot, agora);
    const pasta: Mudancas = { tipo: 'lista', itens: [{ tipo: 'pastaTermica', pecas: ['gpu'] }] };
    const comPasta = rodada({ data: '2026-11-20', mudancas: pasta, hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 92 } });
    const seguinte = rodada({ data: '2026-11-25', hwinfo: { tempMaxGpu: 54, hotspotMaxGpu: 92 } });
    const [a] = sinalHotspotGpu(seguinte, null) as [Aviso];
    // A rodada vista marca a peça; e uma rodada no meio também zera.
    expect(dispensaVale(a, lista[0] as AvisoDispensado, comPasta)).toBe(false);
    expect(dispensaVale(a, lista[0] as AvisoDispensado, seguinte, [caso, comPasta, seguinte])).toBe(false);
    expect(dispensaVale(a, lista[0] as AvisoDispensado, seguinte, [caso, seguinte])).toBe(true);
    // Mudança de outra peça não zera; ao salvar a rodada nova, a dispensa da peça marcada sai.
    expect(dispensasDepoisDaRodada(lista, { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: ['cpu'] }] })).toEqual(lista);
    expect(dispensasDepoisDaRodada(lista, pasta)).toEqual([]);
    expect(dispensasDepoisDaRodada(lista, { tipo: 'nada' })).toEqual(lista);
  });

  it('classe A e C não se dispensam', () => {
    const [critico] = sinalHotspotGpu(rodada({ hwinfo: { hotspotMaxGpu: 110 } }), null) as [Aviso];
    const forcada: AvisoDispensado = { id: critico.id, valor: 110, data: '2026-11-17T10:00:00Z', peca: 'gpu' };
    expect(separarDispensados([critico], [forcada], caso).visiveis).toEqual([critico]);
    const [sem] = sinalSemHwinfo(rodada({ hwinfo: null })) as [Aviso];
    expect(separarDispensados([sem], [{ id: 'sem-hwinfo', valor: null, data: '2026-11-17', peca: null }], caso).visiveis).toEqual([sem]);
  });

  it('a lista guarda no máximo 50 (sai a mais antiga)', () => {
    let lista: AvisoDispensado[] = Array.from({ length: 50 }, (_, i) => ({
      id: `aviso-${i}`,
      valor: null,
      data: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
      peca: null,
    }));
    lista = dispensar(lista, hotspot, agora);
    expect(lista).toHaveLength(50);
    expect(lista.some((d) => d.id === 'aviso-0')).toBe(false);
    expect(lista.at(-1)?.id).toBe('gpu-hotspot-diferenca');
  });
});
