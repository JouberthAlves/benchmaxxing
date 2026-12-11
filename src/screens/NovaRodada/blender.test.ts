import { describe, expect, it } from 'vitest';
import { specsExemplo } from '../../data/exemplo';
import { BASE_BLENDER } from '../../domain/blender/baseBlenderDados';
import { ESPACO_LIVRE_BYTES, TAMANHOS_APROX } from '../../domain/blender/preparo';
import { TEXTO_DRIVER_ANTIGO, TEXTO_NAO_LISTADA, TEXTO_PLACA_DESCONHECIDA } from '../../domain/blender/suporte';
import {
  TEXTO_IGPU_FORA_DA_BASE,
  TEXTO_POLARIS_SEM_SUPORTE,
  type BaseBlender,
  type CenaMedida,
} from '../../domain/blender/tipos';
import { conferirRodada, montarRodada, type EstadoBlender } from '../../domain/rodada';
import type { SpecsPerfil } from '../../domain/tipos';
import type { DispositivosBlender, FimBlender, StatusBlender } from '../../platform/plataforma';
import {
  anuncioDoAndamento,
  anuncioDoBaixar,
  aplicarProgresso,
  avisoEspaco,
  cartaoMedia,
  cartaoProcessador,
  cenaDaVez,
  digitadoDoEstado,
  digitadoLimpo,
  dispositivoDaCena,
  duracaoPrevista,
  estadoDoFim,
  estimativaDoStatus,
  faltaDoStatus,
  faltasDoBlender,
  filaDoPlano,
  fracaoDaCena,
  fracaoDoAndamento,
  fracaoDoBaixar,
  linhaDoAndamento,
  linhasDoPlano,
  marcasDoBlender,
  marcasDoDigitado,
  MENSAGEM_CANCELADO,
  MS_POR_CENA,
  notaDoDigitar,
  planoDaTela,
  pontosDoBlender,
  previaDoPlano,
  problemaDoDigitado,
  processadorDoPerfil,
  suporteBlenderDoPerfil,
  rastreador,
  relogio,
  restanteMs,
  resumoBlender,
  rotuloEstadoBlender,
  rotuloRodar,
  textoDaCena,
  textoDoBaixar,
  textoFaltam,
  textoTempoDoPlano,
  threadsDoProcessador,
  type CenaNaFila,
} from './blender';
import { ITEM_BLENDER } from './bateria';

/** Números SINTÉTICOS (perto do Ryzen 7 5700X e da RX 9060 XT do PC de exemplo; nada rodou de verdade). */
function medida(cena: CenaMedida['cena'], amostras: number, gpu = false): CenaMedida {
  return gpu
    ? { cena, amostrasPorMinuto: amostras, versaoBlender: '4.5.0', tipoDispositivo: 'HIP', dispositivo: 'AMD Radeon RX 9060 XT' }
    : {
        cena,
        amostrasPorMinuto: amostras,
        versaoBlender: '4.5.0',
        tipoDispositivo: 'CPU',
        dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
        threadsCpu: 16,
      };
}

/** Mini base Blender SINTÉTICA: a âncora de CPU da base real (9950X3D, 638,4) e o 5700X com 218 execuções. */
const BASE: BaseBlender = {
  versao: '2026-12-10',
  versaoBlender: '4.5.0',
  snapshot: { arquivo: 'sintetico.jsonl', sha256: 'abc' },
  ancoras: { cpu: { id: 'topo', valor: 638.4 }, gpu: { id: 'rtx', valor: 14883.76 } },
  cpus: {
    topo: { valor: 638.4, amostra: 851, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 9 9950X3D' },
    'amd-ryzen-7-5700x': {
      valor: 190.29,
      amostra: 218,
      selo: 'fonte-unica',
      sistema: 'windows',
      nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor',
    },
    raro: { valor: 100, amostra: 1, selo: 'estimativa', sistema: 'linux', nomeOpenData: 'Raro' },
  },
  gpus: {
    rtx: { valor: 14883.76, amostra: 1333, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'RTX 5090', tipoDispositivo: 'OPTIX' },
  },
  semSuporteGpu: {},
};

const CPU_5700X = { modelo: 'Ryzen 7 5700X', id: 'amd-ryzen-7-5700x', nomeBase: 'Ryzen 7 5700X' };

describe('o PC do perfil na bateria Blender', () => {
  const comGpu = (nome: string, baseId?: string): SpecsPerfil => ({
    ...specsExemplo,
    gpu: { tipo: 'gpu', nome, detalhes: {}, ...(baseId ? { baseId } : {}) },
  });

  it('a placa do perfil: a RX 9060 XT do exemplo roda (HIP); RX 580, vídeo integrado e placa desconhecida não', () => {
    expect(suporteBlenderDoPerfil(specsExemplo, BASE_BLENDER)).toEqual({ suportada: true, tipo: 'HIP' });
    expect(suporteBlenderDoPerfil(comGpu('Radeon RX 580', 'amd-radeon-rx-580'), BASE_BLENDER)).toEqual({
      suportada: false,
      motivo: TEXTO_POLARIS_SEM_SUPORTE,
    });
    expect(suporteBlenderDoPerfil(comGpu('NVIDIA GeForce RTX 3060'), BASE_BLENDER)).toEqual({ suportada: true, tipo: 'OPTIX' });
    // Vídeo integrado fora da base (Intel UHD): sem nota de placa de vídeo na Blender.
    expect(suporteBlenderDoPerfil(comGpu('Intel(R) UHD Graphics 770'), BASE_BLENDER)).toEqual({
      suportada: false,
      motivo: TEXTO_IGPU_FORA_DA_BASE,
    });
    const vega: SpecsPerfil = {
      ...comGpu('AMD Radeon(TM) Graphics'),
      cpu: { tipo: 'cpu', nome: 'Ryzen 5 5600G', detalhes: {}, baseId: 'amd-ryzen-5-5600g' },
    };
    expect(suporteBlenderDoPerfil(vega, BASE_BLENDER)).toMatchObject({ suportada: false });
    expect(suporteBlenderDoPerfil(comGpu('Placa Misteriosa 9000'), BASE_BLENDER)).toEqual({
      suportada: false,
      motivo: TEXTO_PLACA_DESCONHECIDA,
    });
  });

  it('o processador do perfil: o id e o nome da base e as threads', () => {
    expect(processadorDoPerfil(specsExemplo)).toEqual({
      modelo: 'Ryzen 7 5700X',
      id: 'amd-ryzen-7-5700x',
      nomeBase: 'Ryzen 7 5700X',
      threads: 16,
    });
    expect(processadorDoPerfil({ ...specsExemplo, cpu: { tipo: 'cpu', nome: 'CPU Misteriosa', detalhes: {} } })).toEqual({
      modelo: 'CPU Misteriosa',
    });
  });
});

describe('Digitar resultado do Blender', () => {
  it('cada alvo com as 3 cenas ou nenhuma; pelo menos um inteiro', () => {
    expect(problemaDoDigitado({})).toBe('Digite as 3 cenas do processador, as da placa de vídeo ou as dos dois.');
    expect(problemaDoDigitado({ cpu: { monster: ' ', junkshop: '' } })).toBe(
      'Digite as 3 cenas do processador, as da placa de vídeo ou as dos dois.',
    );
    expect(problemaDoDigitado({ cpu: { monster: '84,6', junkshop: '57,9', classroom: '47,8' } })).toBeNull();
    expect(
      problemaDoDigitado({ cpu: { monster: '84,6', junkshop: '57,9', classroom: '47,8' }, gpu: { monster: '700' } }),
    ).toBe('Faltam cenas na placa de vídeo: digite as 3 ou deixe as 3 em branco.');
    expect(problemaDoDigitado({ gpu: { monster: '700', junkshop: '500', classroom: '415' } })).toBeNull();
  });

  it('texto que não é número e zero não passam', () => {
    expect(problemaDoDigitado({ cpu: { monster: ',', junkshop: '1', classroom: '1' } })).toBe(
      'Confira monster no processador: não é um número.',
    );
    expect(problemaDoDigitado({ gpu: { monster: '1', junkshop: '0', classroom: '1' } })).toBe(
      'Confira junkshop na placa de vídeo: as amostras por minuto têm de ser maiores que 0.',
    );
  });

  it('por que digitar: o navegador, os dados de exemplo ou o desktop sem os canais do Blender', () => {
    expect(notaDoDigitar({ navegador: true, exemplo: true })).toBe(
      'Rodar o Blender é só no app de desktop; aqui você digita os resultados.',
    );
    expect(notaDoDigitar({ navegador: false, exemplo: true })).toBe('Com os dados de exemplo nada roda: digite os resultados.');
    expect(notaDoDigitar({ navegador: false, exemplo: false })).toBe('Este app ainda não roda o Blender sozinho: digite os resultados.');
    // O que o item mede aparece nos dois modos: não promete que o app roda (isso o item diz só no desktop).
    expect(ITEM_BLENDER.mede).not.toMatch(/sozinho|o app roda/i);
  });

  it('o digitado limpo fica sem espaços e sem os campos vazios', () => {
    expect(digitadoLimpo({ cpu: { monster: ' 84,6 ', junkshop: '' }, gpu: { classroom: '  ' } })).toEqual({ cpu: { monster: '84,6' } });
  });

  it('o digitado vira os resultados blender-cpu e blender-gpu da rodada (soma das 3 cenas)', () => {
    const estado: EstadoBlender = {
      estado: 'digitado',
      valores: { cpu: { monster: '84,6', junkshop: '57,9', classroom: '47,8' } },
    };
    expect(pontosDoBlender(estado)).toEqual({ cpu: 190.3, gpu: null });
    const rodada = montarRodada({
      id: '0f8e2c1a-1111-4222-8333-944455556666',
      agora: new Date(2026, 11, 10, 21, 0, 0),
      nome: '',
      quantasSalvas: 0,
      bateria: {},
      jogos: [],
      condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
      mudancas: { tipo: 'linhaDeBase' },
      tipoBateria: 'blender',
      blender: estado,
    });
    expect(rodada.bateria).toBe('blender');
    expect(rodada.resultados).toEqual([
      { bench: 'blender-cpu', origem: 'digitado', valores: { monster: 84.6, junkshop: 57.9, classroom: 47.8, pontos: 190.3 } },
    ]);
    expect(conferirRodada(JSON.parse(JSON.stringify(rodada)))).not.toBeNull();
    expect(digitadoDoEstado(estado)).toEqual(estado.valores);
    expect(digitadoDoEstado({ estado: 'pendente' })).toEqual({});
  });
});

describe('o item Blender feito', () => {
  const rodado = estadoDoFim({
    cenas: [
      { alvo: 'cpu', cena: 'monster', ok: true, medida: medida('monster', 84.6) },
      { alvo: 'cpu', cena: 'junkshop', ok: true, medida: medida('junkshop', 57.9) },
      { alvo: 'cpu', cena: 'classroom', ok: true, medida: medida('classroom', 47.8) },
      { alvo: 'gpu', cena: 'monster', ok: true, medida: medida('monster', 700.5, true) },
      { alvo: 'gpu', cena: 'junkshop', ok: true, medida: medida('junkshop', 500.2, true) },
      { alvo: 'gpu', cena: 'classroom', ok: true, medida: medida('classroom', 414.43, true) },
    ],
    cancelado: false,
    falhaGeral: null,
    erroGeral: null,
    execucoes: [
      { alvo: 'cpu', inicio: '2026-12-10T21:00:00.000Z', fim: '2026-12-10T21:03:20.000Z' },
      { alvo: 'gpu', inicio: '2026-12-10T21:03:21.000Z', fim: '2026-12-10T21:06:00.000Z' },
    ],
  }).estado as EstadoBlender;

  it('o resumo de uma linha: as duas pontuações; um alvo só; sem pontuação', () => {
    expect(resumoBlender(rodado)).toBe('CPU 190,3 · GPU 1.615,1 amostras/min');
    expect(resumoBlender({ estado: 'digitado', valores: { cpu: { monster: '84,6', junkshop: '57,9', classroom: '47,8' } } })).toBe(
      'CPU 190,3 amostras/min · sem a placa de vídeo',
    );
    const semGpu = rodado.estado === 'rodado' ? { ...rodado, gpu: { ...rodado.gpu!, pontuacao: null } } : rodado;
    expect(resumoBlender(semGpu)).toBe('CPU 190,3 amostras/min · GPU sem pontuação');
    expect(resumoBlender({ estado: 'pendente' })).toBe('');
    expect(resumoBlender(undefined)).toBe('');
  });

  it('o estado no passo 4 e o que falta pra nota', () => {
    expect(rotuloEstadoBlender(rodado)).toBe('rodado pelo app');
    expect(rotuloEstadoBlender({ estado: 'digitado', valores: {} })).toBe('digitado');
    expect(rotuloEstadoBlender({ estado: 'pendente' })).toBe('pendente');
    expect(faltasDoBlender({ estado: 'pendente' })).toEqual(['Blender']);
    expect(faltasDoBlender(rodado)).toEqual([]);
    expect(faltasDoBlender({ estado: 'digitado', valores: { cpu: { monster: '1', junkshop: '2', classroom: '3' } } })).toEqual([
      'Blender na placa de vídeo',
    ]);
  });

  it('o rodado pelo app vira a rodada com o dispositivo, o backend e a versão', () => {
    const rodada = montarRodada({
      id: '0f8e2c1a-1111-4222-8333-944455556666',
      agora: new Date(2026, 11, 10, 21, 0, 0),
      nome: '',
      quantasSalvas: 0,
      bateria: {},
      jogos: [],
      condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
      mudancas: { tipo: 'linhaDeBase' },
      tipoBateria: 'blender',
      blender: rodado,
    });
    expect(rodada.resultados.map((r) => [r.bench, r.valores.pontos, r.blender?.backend])).toEqual([
      ['blender-cpu', 190.3, 'CPU'],
      ['blender-gpu', 1615.13, 'HIP'],
    ]);
    expect(conferirRodada(JSON.parse(JSON.stringify(rodada)))).not.toBeNull();
  });

  it('as threads do processador: da base, senão do Meu PC', () => {
    expect(threadsDoProcessador({ threads: 16 }, {})).toBe(16);
    expect(threadsDoProcessador(null, { núcleos: '8 núcleos, 16 threads' })).toBe(16);
    expect(threadsDoProcessador(null, { núcleos: '8 núcleos' })).toBeUndefined();
  });

  it('as marcas do HWiNFO: o fim de cada alvo rodado; no digitado, a hora em que foi salvo', () => {
    expect(
      marcasDoBlender([
        { alvo: 'cpu', inicio: '2026-12-10T21:00:00.000Z', fim: '2026-12-10T21:01:00.000Z' },
        { alvo: 'cpu', inicio: '2026-12-10T21:02:00.000Z', fim: '2026-12-10T21:03:00.000Z' },
        { alvo: 'gpu', inicio: '2026-12-10T21:04:00.000Z', fim: 'quebrado' },
      ]),
    ).toEqual({ 'blender-cpu': '2026-12-10T21:03:00.000Z' });
    expect(marcasDoDigitado({ gpu: { monster: '1', junkshop: '2', classroom: '3' }, cpu: { monster: '1' } }, 'agora')).toEqual({
      'blender-gpu': 'agora',
    });
  });
});

describe('preparo do Blender', () => {
  const status = (s: Partial<StatusBlender>): StatusBlender => ({
    launcher: false,
    versaoLauncher: null,
    prontoParaRodar: null,
    espacoLivreBytes: null,
    ...s,
  });

  it('o que falta pelo status (desconhecido conta como faltando; baixado agora: nada)', () => {
    expect(faltaDoStatus(status({}), false)).toEqual({ faltaLauncher: true, faltaBlender: true, faltaCenas: true });
    expect(faltaDoStatus(status({ launcher: true }), false)).toEqual({ faltaLauncher: false, faltaBlender: true, faltaCenas: true });
    expect(faltaDoStatus(status({ launcher: true, prontoParaRodar: true }), false)).toEqual({
      faltaLauncher: false,
      faltaBlender: false,
      faltaCenas: false,
    });
    expect(faltaDoStatus(status({}), true)).toEqual({ faltaLauncher: false, faltaBlender: false, faltaCenas: false });
  });

  it('a estimativa: tudo (0,9 GB), sem o launcher, e nada faltando', () => {
    const tudo = estimativaDoStatus(status({}), false, 'NVMe');
    expect(tudo?.bytes).toBe(TAMANHOS_APROX.launcher + TAMANHOS_APROX.blender + TAMANHOS_APROX.cenas);
    expect(tudo?.texto).toBe(
      'Vamos baixar cerca de 0,9 GB (launcher, Blender 4.5.0 e as 3 cenas) e precisamos de 3 GB livres. Download: uns 13 min a 10 Mbps, 3 min a 50 Mbps, menos de 1 min a 200 Mbps. Preparo no seu SSD NVMe: menos de 1 min.',
    );
    expect(estimativaDoStatus(status({ launcher: true }), false, null)?.bytes).toBe(TAMANHOS_APROX.blender + TAMANHOS_APROX.cenas);
    expect(estimativaDoStatus(status({ launcher: true, prontoParaRodar: true }), false, 'HD')).toBeNull();
  });

  it('o espaço livre: menos que 3 GB trava o download; sem saber, não', () => {
    expect(avisoEspaco(null)).toBeNull();
    expect(avisoEspaco(ESPACO_LIVRE_BYTES)).toBeNull();
    expect(avisoEspaco(1.25 * 1024 ** 3)).toBe(
      'O disco do app tem 1,3 GB livres e o Blender precisa de 3 GB. Libere espaço e confira de novo.',
    );
  });

  it('o progresso do download: a etapa e os bytes (MB de 10⁶)', () => {
    expect(textoDoBaixar(null)).toBe('Começando o download…');
    expect(textoDoBaixar({ etapa: 'blender', bytes: 123_400_000, total: 399_946_398 })).toBe('Baixando o Blender 4.5.0: 123 de 400 MB');
    expect(textoDoBaixar({ etapa: 'cenas', bytes: 5_000_000 })).toBe('Baixando as 3 cenas: 5 MB');
    expect(textoDoBaixar({ etapa: 'launcher' })).toBe('Baixando o launcher…');
    expect(fracaoDoBaixar({ etapa: 'blender', bytes: 100, total: 400 })).toBe(0.25);
    expect(fracaoDoBaixar({ etapa: 'blender', bytes: 500, total: 400 })).toBe(1);
    expect(fracaoDoBaixar({ etapa: 'blender', bytes: 100 })).toBeNull();
    expect(fracaoDoBaixar(null)).toBeNull();
    // O Blender e as cenas chegam sem os bytes (o launcher ainda não diz quanto baixou): a barra fica
    // sem medida (um trecho correndo, no item), e não some.
    expect(fracaoDoBaixar({ etapa: 'blender' })).toBeNull();
    expect(fracaoDoBaixar({ etapa: 'cenas' })).toBeNull();
    // A região viva só muda na troca de etapa.
    expect(anuncioDoBaixar(null)).toBe('Começando o download.');
    expect(anuncioDoBaixar({ etapa: 'cenas', bytes: 1, total: 2 })).toBe('Baixando as 3 cenas.');
  });
});

describe('plano do Blender', () => {
  const hip = { suportada: true as const, tipo: 'HIP' as const };
  const lista = [
    { nome: 'AMD Ryzen 7 5700X 8-Core Processor', tipo: 'CPU' as const, nomeLauncher: 'AMD Ryzen 7 5700X 8-Core Processor' },
    { nome: 'AMD Radeon RX 9060 XT', tipo: 'HIP' as const, nomeLauncher: 'AMD Radeon RX 9060 XT (Display)' },
  ];
  const achou: DispositivosBlender = { ok: true, lista, escolha: { ok: true, dispositivo: lista[1]! } };

  it('placa achada: o processador e a placa, com o nome que o launcher imprimiu', () => {
    const p = planoDaTela(achou, hip, 'Ryzen 7 5700X');
    expect(p).toEqual({
      plano: { cpu: true, gpu: { tipo: 'HIP', nome: 'AMD Radeon RX 9060 XT (Display)' } },
      cpu: 'Ryzen 7 5700X',
      gpu: { nome: 'AMD Radeon RX 9060 XT', backend: 'HIP' },
      semGpu: null,
    });
    if ('erro' in p) throw new Error(p.erro);
    expect(linhasDoPlano(p)).toEqual([
      { titulo: 'Processador', detalhe: 'Ryzen 7 5700X · monster, junkshop e classroom', fora: false },
      { titulo: 'Placa de vídeo (HIP)', detalhe: 'AMD Radeon RX 9060 XT · as mesmas 3 cenas', fora: false },
    ]);
    expect(rotuloRodar(p)).toBe('Rodar o Blender');
    expect(textoTempoDoPlano(true)).toBe('Uns 7 min, com o PC em 100%. Deixe o HWiNFO gravando.');
  });

  it('placa sem suporte, não achada ou com driver antigo: só o processador, com o texto', () => {
    const polaris = planoDaTela(achou, { suportada: false, motivo: TEXTO_POLARIS_SEM_SUPORTE }, 'Ryzen 5 3600');
    expect(polaris).toMatchObject({ plano: { cpu: true, gpu: null }, gpu: null, semGpu: TEXTO_POLARIS_SEM_SUPORTE });
    const antigo = planoDaTela(
      { ok: true, lista, escolha: { ok: false, motivo: 'driver-antigo', texto: TEXTO_DRIVER_ANTIGO } },
      { suportada: true, tipo: 'OPTIX' },
      'Ryzen 5 3600',
    );
    expect(antigo).toMatchObject({ plano: { cpu: true, gpu: null }, semGpu: TEXTO_DRIVER_ANTIGO });
    if ('erro' in antigo) throw new Error(antigo.erro);
    expect(rotuloRodar(antigo)).toBe('Rodar só o processador');
    expect(linhasDoPlano(antigo)[1]).toEqual({ titulo: 'Placa de vídeo', detalhe: TEXTO_DRIVER_ANTIGO, fora: true });
    expect(textoTempoDoPlano(false)).toBe('Uns 4 min, com o PC em 100%. Deixe o HWiNFO gravando.');
    // Um item que não é placa de vídeo (não devia vir assim): fica de fora.
    const cpuComoGpu = planoDaTela({ ok: true, lista, escolha: { ok: true, dispositivo: lista[0]! } }, hip, 'x');
    expect(cpuComoGpu).toMatchObject({ plano: { gpu: null }, semGpu: TEXTO_NAO_LISTADA });
  });

  it('a lista não veio: o erro do processo principal', () => {
    expect(planoDaTela({ ok: false, erro: 'Sem internet.' }, hip, 'x')).toEqual({ erro: 'Sem internet.' });
  });

  it('a prévia antes de baixar: pelo perfil', () => {
    expect(previaDoPlano(hip, 'Ryzen 7 5700X', 'Radeon RX 9060 XT 16 GB')).toEqual({
      cpu: 'Ryzen 7 5700X',
      gpu: { nome: 'Radeon RX 9060 XT 16 GB', backend: 'HIP' },
      semGpu: null,
    });
    expect(previaDoPlano({ suportada: false, motivo: 'Sem suporte.' }, 'a', 'b')).toEqual({ cpu: 'a', gpu: null, semGpu: 'Sem suporte.' });
  });
});

describe('tela cheia: o andamento das cenas', () => {
  const plano = { cpu: true, gpu: { tipo: 'HIP' as const, nome: 'AMD Radeon RX 9060 XT' } };
  const rotulos = { cpu: 'Ryzen 7 5700X', gpu: { nome: 'Radeon RX 9060 XT', backend: 'HIP' as const } };

  /** O processador pronto (3 cenas de 65 s, com a medida) e o monster rodando na placa há 20 s. */
  function noMeio(): CenaNaFila[] {
    let fila = filaDoPlano(plano);
    let t = 0;
    for (const [cena, amostras] of [
      ['monster', 84.6],
      ['junkshop', 57.9],
      ['classroom', 47.8],
    ] as const) {
      fila = aplicarProgresso(fila, { alvo: 'cpu', cena, indice: 1, total: 6, estado: 'comecou' }, t);
      t += 65_000;
      const terminou = { alvo: 'cpu' as const, cena, indice: 1, total: 6, estado: 'terminou' as const, medida: medida(cena, amostras) };
      fila = aplicarProgresso(fila, terminou, t);
    }
    return aplicarProgresso(fila, { alvo: 'gpu', cena: 'monster', indice: 4, total: 6, estado: 'comecou' }, t);
  }
  const agora = 3 * 65_000 + 20_000;

  it('a fila do plano: as 3 do processador e, com a placa, as 3 dela', () => {
    expect(filaDoPlano(plano).map((c) => `${c.alvo}:${c.cena}:${c.estado}`)).toEqual([
      'cpu:monster:fila',
      'cpu:junkshop:fila',
      'cpu:classroom:fila',
      'gpu:monster:fila',
      'gpu:junkshop:fila',
      'gpu:classroom:fila',
    ]);
    expect(filaDoPlano({ cpu: true, gpu: null })).toHaveLength(3);
  });

  it('o progresso: começou, terminou (com a medida, quando vem) e falhou', () => {
    const fila = noMeio();
    expect(fila[0]).toEqual({ alvo: 'cpu', cena: 'monster', estado: 'feita', inicio: 0, fim: 65_000, amostras: 84.6 });
    expect(fila[3]).toEqual({ alvo: 'gpu', cena: 'monster', estado: 'rodando', inicio: 195_000 });
    // A placa com a medida no aviso (o processo principal manda a cena lida): as amostras na hora.
    const com = aplicarProgresso(
      fila,
      { alvo: 'gpu', cena: 'monster', indice: 4, total: 6, estado: 'terminou', medida: medida('monster', 700.5, true) },
      agora,
    );
    expect(com[3]).toEqual({ alvo: 'gpu', cena: 'monster', estado: 'feita', inicio: 195_000, fim: agora, amostras: 700.5 });
    // Sem a medida (a plataforma tirou a que não passou na conferência): feita, sem as amostras.
    const sem = aplicarProgresso(fila, { alvo: 'gpu', cena: 'monster', indice: 4, total: 6, estado: 'terminou' }, agora);
    expect(sem[3]).toEqual({ alvo: 'gpu', cena: 'monster', estado: 'feita', inicio: 195_000, fim: agora });
    const falhou = aplicarProgresso(fila, { alvo: 'gpu', cena: 'monster', indice: 4, total: 6, estado: 'falhou' }, agora);
    expect(falhou[3]?.estado).toBe('falhou');
    // Medida de outra cena não vale.
    const outra = aplicarProgresso(
      fila,
      { alvo: 'gpu', cena: 'monster', indice: 4, total: 6, estado: 'terminou', medida: medida('junkshop', 1, true) },
      agora,
    );
    expect(outra[3]).not.toHaveProperty('amostras');
  });

  it('cena da vez, "cena 4 de 6 · faltam uns 3 min" e o anúncio', () => {
    const fila = noMeio();
    expect(cenaDaVez(fila)?.indice).toBe(3);
    // A placa ainda não terminou nenhuma: vale a média das do processador (65 s).
    expect(duracaoPrevista(fila, 'gpu')).toBe(65_000);
    expect(restanteMs(fila, agora)).toBe(45_000 + 65_000 + 65_000);
    expect(linhaDoAndamento(fila, agora)).toBe('Cena 4 de 6 · faltam uns 3 min');
    expect(anuncioDoAndamento(fila)).toBe('Cena 4 de 6: monster na placa de vídeo.');
    expect(dispositivoDaCena('gpu', rotulos)).toBe('Placa de vídeo · Radeon RX 9060 XT (HIP)');
    expect(dispositivoDaCena('cpu', rotulos)).toBe('Processador · Ryzen 7 5700X');
    expect(textoDaCena(fila[3] ?? null, agora)).toBe('Rodando há 0:20 · um aquecimento e até 30 s de render');
  });

  it('antes do primeiro aviso e depois do último', () => {
    const inicio = filaDoPlano({ cpu: true, gpu: null });
    expect(cenaDaVez(inicio)?.indice).toBe(0);
    expect(restanteMs(inicio, 0)).toBe(3 * MS_POR_CENA);
    expect(linhaDoAndamento(inicio, 0)).toBe('Cena 1 de 3 · faltam uns 4 min');
    expect(textoDaCena(inicio[0] ?? null, 0)).toBe('Abrindo o Blender…');
    const fim = inicio.map((c) => ({ ...c, estado: 'feita' as const, inicio: 0, fim: 1 }));
    expect(cenaDaVez(fim)).toBeNull();
    expect(linhaDoAndamento(fim, 10)).toBe('Cena 3 de 3 · terminando');
    expect(anuncioDoAndamento(fim)).toBe('As cenas acabaram. Lendo os resultados.');
    expect(textoDaCena(null, 0)).toBe('Lendo os resultados…');
  });

  it('a cena que passa do tempo previsto nunca chega a "terminando"', () => {
    const fila = aplicarProgresso(filaDoPlano({ cpu: true, gpu: null }), { alvo: 'cpu', cena: 'monster', indice: 1, total: 3, estado: 'comecou' }, 0);
    expect(restanteMs(fila, 10 * 60_000)).toBe(5_000 + 2 * MS_POR_CENA);
    expect(fracaoDaCena(fila[0]!, fila, 10 * 60_000)).toBe(0.95);
  });

  it('"faltam uns X min"', () => {
    expect(textoFaltam(0)).toBe('terminando');
    expect(textoFaltam(59_000)).toBe('falta menos de 1 min');
    expect(textoFaltam(80_000)).toBe('falta cerca de 1 min');
    expect(textoFaltam(150_000)).toBe('faltam uns 3 min');
  });

  it('as frações das barras e o relógio', () => {
    const fila = noMeio();
    expect(fracaoDaCena(fila[0]!, fila, agora)).toBe(1);
    expect(fracaoDaCena(fila[3]!, fila, agora)).toBeCloseTo(20 / 65);
    expect(fracaoDaCena(fila[4]!, fila, agora)).toBe(0);
    expect(fracaoDoAndamento(fila, agora)).toBeCloseTo((3 + 20 / 65) / 6);
    expect(fracaoDoAndamento([], 0)).toBe(0);
    expect(relogio(0)).toBe('0:00');
    expect(relogio(65_400)).toBe('1:05');
    expect(relogio(12 * 60_000 + 3_000)).toBe('12:03');
    expect(relogio(-5)).toBe('0:00');
  });

  it('o rastreador: as amostras das prontas, "rodando" e a fila', () => {
    const grupos = rastreador(noMeio(), rotulos, agora);
    expect(grupos.map((g) => [g.titulo, g.peca])).toEqual([
      ['Processador', 'Ryzen 7 5700X'],
      ['Placa de vídeo', 'Radeon RX 9060 XT'],
    ]);
    expect(grupos[0]?.cenas.map((c) => c.valor)).toEqual(['84,6', '57,9', '47,8']);
    expect(grupos[1]?.cenas.map((c) => c.valor)).toEqual(['rodando', '', '']);
    expect(rastreador(filaDoPlano({ cpu: true, gpu: null }), { cpu: 'x', gpu: null }, 0)).toHaveLength(1);
  });

  it('os cartões: o processador pronto com a nota e a média do Open Data', () => {
    const fila = noMeio();
    expect(cartaoProcessador(fila, BASE, CPU_5700X)).toEqual({
      rotulo: 'Processador (pronto)',
      valor: '190,3',
      detalhe: 'amostras por minuto · nota 5.460',
    });
    expect(cartaoMedia(fila, BASE, CPU_5700X)).toEqual({
      rotulo: 'Média do Ryzen 7 5700X no Open Data',
      valor: '190,3',
      detalhe: '218 execuções no Windows · você está na média',
    });
    // Rodando: a cena do processador; sem a média ainda.
    const inicio = filaDoPlano(plano);
    expect(cartaoProcessador(inicio, BASE, CPU_5700X)).toEqual({ rotulo: 'Processador', valor: 'rodando', detalhe: 'cena 1 de 3' });
    expect(cartaoMedia(inicio, BASE, CPU_5700X).detalhe).toBe('218 execuções no Windows');
  });

  it('os cartões sem a medida nos avisos, com cena que falhou e fora do Open Data', () => {
    const semMedida = noMeio().map((c) => (c.alvo === 'cpu' ? { alvo: c.alvo, cena: c.cena, estado: c.estado, inicio: c.inicio, fim: c.fim } : c));
    expect(cartaoProcessador(semMedida, BASE, CPU_5700X)).toEqual({
      rotulo: 'Processador (pronto)',
      valor: 'pronto',
      detalhe: 'as amostras por minuto aparecem no fim',
    });
    const falhou = noMeio().map((c, i) => (i === 1 ? { ...c, estado: 'falhou' as const } : c));
    expect(cartaoProcessador(falhou, BASE, CPU_5700X)).toEqual({
      rotulo: 'Processador',
      valor: 'sem pontuação',
      detalhe: 'a cena junkshop não terminou',
    });
    expect(cartaoMedia(noMeio(), BASE, { modelo: 'Core i5-12400F' })).toEqual({
      rotulo: 'Média do Core i5-12400F no Open Data',
      valor: '—',
      detalhe: 'O Open Data não tem resultados do Blender 4.5.0 deste processador.',
    });
    expect(cartaoMedia([], BASE, { modelo: 'Raro', id: 'raro' }).detalhe).toBe('1 execução no Linux');
  });
});

describe('o fim da bateria Blender', () => {
  const ok = (alvo: 'cpu' | 'gpu', cena: CenaMedida['cena'], n: number) =>
    ({ alvo, cena, ok: true, medida: medida(cena, n, alvo === 'gpu') }) as const;
  const falhou = (alvo: 'cpu' | 'gpu', cena: CenaMedida['cena'], erro: string) =>
    ({ alvo, cena, ok: false, falha: 'cena-falhou', erro }) as const;
  const base = (f: Partial<FimBlender>): FimBlender => ({
    cenas: [],
    cancelado: false,
    falhaGeral: null,
    erroGeral: null,
    execucoes: [],
    ...f,
  });
  const execucoes = [
    { alvo: 'cpu' as const, inicio: '2026-12-10T21:00:00.000Z', fim: '2026-12-10T21:03:00.000Z' },
    { alvo: 'gpu' as const, inicio: '2026-12-10T21:03:01.000Z', fim: '2026-12-10T21:04:00.000Z' },
  ];

  it('cancelado: nada do Blender vale', () => {
    expect(estadoDoFim(base({ cancelado: true, cenas: [ok('cpu', 'monster', 84.6)], execucoes }))).toEqual({
      estado: null,
      mensagens: [MENSAGEM_CANCELADO],
      cancelado: true,
    });
  });

  it('a placa falhou: o processador vale; as falhas numa frase por texto, com o aviso do montarResultado', () => {
    const erro = 'O Blender fechou antes de terminar a cena. Costuma ser falta de memória de vídeo ou driver antigo.';
    const r = estadoDoFim(
      base({
        cenas: [
          ok('cpu', 'monster', 84.6),
          ok('cpu', 'junkshop', 57.9),
          ok('cpu', 'classroom', 47.8),
          falhou('gpu', 'monster', erro),
          falhou('gpu', 'junkshop', erro),
          falhou('gpu', 'classroom', erro),
        ],
        execucoes,
      }),
      { threadsWindows: 16 },
    );
    expect(r.cancelado).toBe(false);
    expect(r.estado?.cpu?.pontuacao).toBe(190.3);
    expect(r.estado?.gpu).toBeNull();
    // A execução da placa (sem nenhuma cena) não vira trecho do HWiNFO.
    expect(r.estado?.execucoes).toEqual([execucoes[0]]);
    expect(r.mensagens).toEqual([`monster, junkshop e classroom na placa de vídeo: ${erro}`]);
  });

  it('uma cena faltando: o aviso do montarResultado com o alvo; a falha geral vem primeiro', () => {
    const r = estadoDoFim(
      base({
        cenas: [ok('cpu', 'monster', 84.6), ok('cpu', 'junkshop', 57.9), falhou('cpu', 'classroom', 'Passou do tempo.')],
        erroGeral: 'Sem internet.',
        execucoes: [execucoes[0]!],
      }),
    );
    expect(r.estado?.cpu?.pontuacao).toBeNull();
    expect(r.mensagens).toEqual(['Sem internet.', 'classroom no processador: Passou do tempo.', 'Processador: faltou a cena classroom']);
  });

  it('nenhuma cena deu certo: o item fica como estava, com o porquê', () => {
    expect(estadoDoFim(base({ falhaGeral: 'sem-internet', erroGeral: 'Sem internet.' }))).toEqual({
      estado: null,
      mensagens: ['Sem internet.'],
      cancelado: false,
    });
    expect(estadoDoFim(base({})).mensagens).toEqual(['O Blender terminou sem nenhuma cena. Tente de novo.']);
  });

  it('o aviso das threads do Windows sai com o alvo', () => {
    const r = estadoDoFim(
      base({ cenas: [ok('cpu', 'monster', 84.6), ok('cpu', 'junkshop', 57.9), ok('cpu', 'classroom', 47.8)], execucoes }),
      { threadsWindows: 128 },
    );
    expect(r.mensagens).toEqual([
      'Processador: o Blender usou 16 de 128 threads do processador (no Windows 10, só 64 por programa): a pontuação pode sair menor.',
    ]);
  });
});
