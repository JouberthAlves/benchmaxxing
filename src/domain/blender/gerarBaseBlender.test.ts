/**
 * Testes do gerador da base Blender (scripts/gerar-base-blender.mjs).
 *
 * `fixtures/opendata-mini.jsonl` é SINTÉTICO: montado a partir do spec (_spec/v0.12.0-blender.md, 7.1),
 * sem nada baixado do Open Data (os ids são `sintetico-NNN`; nomes e números são inventados). A mini base
 * de peças daqui também é sintética. Trocar pelo snapshot real só no PC de casa (spec, seção 13).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  agregar,
  backendDoFabricante,
  chaveCpu,
  chaveCpuDaBase,
  chaveGpu,
  chaveGpuSemMemoria,
  dataDoSnapshot,
  execucaoDoRegistro,
  gerarBaseBlender,
  IDS_POLARIS,
  lerApelidos,
  lerArgumentos,
  mediana,
  montarBaseBlender,
  MOTIVOS_PULO,
  normalizarNome,
  sistemaDe,
  TEXTO_IGPU_SEM_SUPORTE as IGPU_DO_SCRIPT,
  TEXTO_POLARIS_SEM_SUPORTE as POLARIS_DO_SCRIPT,
  textoDaBaseBlender,
  VERSAO_BLENDER as VERSAO_DO_SCRIPT,
  type AgregadoOpenData,
  type BaseParaBlender,
  type ExecucaoOpenData,
  type TipoUsado,
} from '../../../scripts/gerar-base-blender.mjs';
import baseVersionada from '../../data/base/base.json';
import { validarBaseBlender } from './baseBlender';
import { CENAS_BLENDER, TEXTO_IGPU_SEM_SUPORTE, TEXTO_POLARIS_SEM_SUPORTE, VERSAO_BLENDER } from './tipos';

const MINI = path.join(import.meta.dirname, 'fixtures', 'opendata-mini.jsonl');

/** Mini base de peças sintética (só os campos que o gerador usa). */
const BASE_MINI: BaseParaBlender = {
  cpus: [
    { id: 'amd-ryzen-7-5700x', nome: 'Ryzen 7 5700X' },
    { id: 'topo-amd-ryzen-9-9950x3d', nome: 'Ryzen 9 9950X3D' },
    { id: 'amd-ryzen-threadripper-7980x', nome: 'Ryzen Threadripper 7980X', threadripper: true },
    { id: 'amd-ryzen-9-5950x', nome: 'Ryzen 9 5950X' },
    { id: 'amd-ryzen-5-5600g', nome: 'Ryzen 5 5600G' },
    { id: 'amd-ryzen-3-1200', nome: 'Ryzen 3 1200' },
  ],
  gpus: [
    { id: 'geforce-rtx-5090', nome: 'GeForce RTX 5090', fabricante: 'NVIDIA' },
    { id: 'geforce-rtx-3060-12gb', nome: 'GeForce RTX 3060 12 GB', fabricante: 'NVIDIA' },
    { id: 'geforce-rtx-3060-8gb', nome: 'GeForce RTX 3060 8 GB', fabricante: 'NVIDIA' },
    { id: 'geforce-gtx-1060-6gb', nome: 'GeForce GTX 1060 6 GB', fabricante: 'NVIDIA' },
    { id: 'geforce-gtx-1060-3gb', nome: 'GeForce GTX 1060 3 GB', fabricante: 'NVIDIA' },
    { id: 'amd-radeon-rx-9060-xt-8gb', nome: 'Radeon RX 9060 XT 8 GB', fabricante: 'AMD' },
    { id: 'amd-radeon-rx-9060-xt-16gb', nome: 'Radeon RX 9060 XT 16 GB', fabricante: 'AMD' },
    { id: 'intel-arc-a770', nome: 'Intel Arc A770', fabricante: 'Intel' },
    { id: 'amd-radeon-rx-580', nome: 'Radeon RX 580', fabricante: 'AMD' },
  ],
  igpus: [{ id: 'radeon-vega-7-ryzen-5-5600g' }],
};

const OPCOES = { data: '2026-12-10', base: BASE_MINI, apelidos: {}, escrever: false } as const;

const pastas: string[] = [];
afterEach(() => {
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});
function pastaTemporaria(): string {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing blender-'));
  pastas.push(p);
  return p;
}

/* ------------------------------------------------------------------ */
/* Registros sintéticos                                                */
/* ------------------------------------------------------------------ */

interface OpcoesItem {
  versao?: string;
  tipo?: string;
  nome?: string;
  spm?: unknown;
  sistema?: string;
  dispositivos?: unknown;
}

function item(cena: string, o: OpcoesItem = {}): Record<string, unknown> {
  return {
    blender_version: { label: o.versao ?? '4.5.0' },
    scene: { label: cena },
    device_info: {
      device_type: o.tipo ?? 'CPU',
      compute_devices: o.dispositivos ?? [{ type: o.tipo ?? 'CPU', name: o.nome ?? 'AMD Ryzen 7 5700X 8-Core Processor' }],
    },
    system_info: { system: o.sistema ?? 'Windows' },
    stats: { samples_per_minute: 'spm' in o ? o.spm : 100 },
  };
}

function registro(id: string, itens: Record<string, unknown>[], schema = 'v4'): Record<string, unknown> {
  return { id, schema_version: schema, data: itens };
}

function completo(id: string, o: OpcoesItem = {}): Record<string, unknown> {
  return registro(
    id,
    CENAS_BLENDER.map((c) => item(c, o)),
  );
}

function pulado(r: unknown, vistos?: Set<string>): string | null {
  const e = execucaoDoRegistro(r, vistos);
  return 'pulado' in e ? e.pulado : null;
}

function exec(r: unknown, vistos?: Set<string>): ExecucaoOpenData {
  const e = execucaoDoRegistro(r, vistos);
  if ('pulado' in e) throw new Error(`pulado: ${e.pulado}`);
  return e;
}

function agregado(tipo: TipoUsado, nome: string, windows: number[], linux: number[] = []): AgregadoOpenData {
  return { chave: `${tipo}|${nome}`, tipo, nome, windows, linux };
}

/** Agregados mínimos pras âncoras existirem (9950X3D e 5090, 5 no Windows cada). */
const ANCORAS: AgregadoOpenData[] = [
  agregado('CPU', 'AMD Ryzen 9 9950X3D 16-Core Processor', [1000, 1010, 1020, 1030, 1040]),
  agregado('OPTIX', 'NVIDIA GeForce RTX 5090', [20000, 20100, 20200, 20300, 20400]),
];

function montar(agregados: AgregadoOpenData[], base: BaseParaBlender = BASE_MINI, apelidos = {}) {
  return montarBaseBlender(agregados, { base, apelidos, versao: '2026-12-10', snapshot: { arquivo: 'x.zip', sha256: 'abc' } });
}

/* ------------------------------------------------------------------ */

describe('constantes repetidas de tipos.ts', () => {
  it('as duas frases de sem suporte e a versão do Blender são iguais às de tipos.ts', () => {
    expect(IGPU_DO_SCRIPT).toBe(TEXTO_IGPU_SEM_SUPORTE);
    expect(POLARIS_DO_SCRIPT).toBe(TEXTO_POLARIS_SEM_SUPORTE);
    expect(VERSAO_DO_SCRIPT).toBe(VERSAO_BLENDER);
  });

  it('as 4 RX 500 da base são as do spec', () => {
    expect([...IDS_POLARIS]).toEqual(['amd-radeon-rx-570', 'amd-radeon-rx-580', 'amd-radeon-rx-580-2048sp', 'amd-radeon-rx-590']);
  });
});

describe('normalizarNome, chaveCpu, chaveGpu', () => {
  it('normalizarNome tira (R), (TM), ®, ™ e " (Display)", junta e apara os espaços', () => {
    expect(normalizarNome('Intel(R) Arc(TM) A770 Graphics')).toBe('Intel Arc A770 Graphics');
    expect(normalizarNome('Intel(r) Core(tm) i5')).toBe('Intel Core i5');
    expect(normalizarNome('AMD Ryzen™ 7 5700X®')).toBe('AMD Ryzen 7 5700X');
    expect(normalizarNome('NVIDIA GeForce RTX 3060 (Display)')).toBe('NVIDIA GeForce RTX 3060');
    expect(normalizarNome('  AMD   Radeon  RX 9060 XT  ')).toBe('AMD Radeon RX 9060 XT');
  });

  it('chaveCpu: minúsculas, sem "amd " no começo e sem os finais do sistema', () => {
    expect(chaveCpu('AMD Ryzen 7 5700X 8-Core Processor')).toBe('ryzen 7 5700x');
    expect(chaveCpu('AMD Ryzen 5 1600 Six-Core Processor')).toBe('ryzen 5 1600');
    expect(chaveCpu('AMD Ryzen 7 1700 Eight-Core Processor')).toBe('ryzen 7 1700');
    expect(chaveCpu('AMD Ryzen 3 1200 Quad-Core Processor')).toBe('ryzen 3 1200');
    expect(chaveCpu('AMD Ryzen 9 3900X 12-Core Processor')).toBe('ryzen 9 3900x');
    expect(chaveCpu('AMD Ryzen 9 3900X Twelve-Core Processor')).toBe('ryzen 9 3900x');
    expect(chaveCpu('AMD Ryzen 9 5950X Sixteen-Core Processor')).toBe('ryzen 9 5950x');
    expect(chaveCpu('AMD Ryzen Threadripper PRO 7995WX 96-Cores')).toBe('ryzen threadripper pro 7995wx');
    expect(chaveCpu('AMD Ryzen 5 5600G with Radeon Graphics')).toBe('ryzen 5 5600g');
    expect(chaveCpu('AMD Ryzen 5 2400G w/ Radeon Vega Graphics')).toBe('ryzen 5 2400g');
    expect(chaveCpu('AMD Ryzen 5 3600 Processor')).toBe('ryzen 5 3600');
    expect(chaveCpu('AMD Ryzen(TM) 7 5700X')).toBe('ryzen 7 5700x');
    // "amd" só sai do começo.
    expect(chaveCpu('Ryzen 5 AMD 3600')).toBe('ryzen 5 amd 3600');
  });

  it('v1.0.0, Intel: chaveCpu tira "12th Gen", "Intel", "CPU" e o "@ x GHz"; chaveCpuDaBase tira o "Intel" do nome', () => {
    expect(chaveCpu('12th Gen Intel(R) Core(TM) i5-12400F')).toBe('core i5-12400f');
    expect(chaveCpu('Intel Core i7-8700K CPU @ 3.70GHz')).toBe('core i7-8700k');
    expect(chaveCpu('11th Gen Intel Core i9-11900K @ 3.50GHz')).toBe('core i9-11900k');
    expect(chaveCpu('Intel Pentium CPU G4560 @ 3.50GHz')).toBe('pentium g4560');
    expect(chaveCpu('Intel Core Ultra 9 285K')).toBe('core ultra 9 285k');
    expect(chaveCpuDaBase('Core i5-12400F')).toBe('core i5-12400f');
    expect(chaveCpuDaBase('Intel Processor 300')).toBe('processor 300');
  });

  it('chaveCpuDaBase: minúsculas e sem " (AF)"', () => {
    expect(chaveCpuDaBase('Ryzen 5 1600 (AF)')).toBe('ryzen 5 1600');
    expect(chaveCpuDaBase('Ryzen 7 5700X')).toBe('ryzen 7 5700x');
  });

  it('chaveGpu: minúsculas, sem fabricante no começo, sem " graphics" no fim, "N GB" vira "Ngb"', () => {
    expect(chaveGpu('NVIDIA GeForce RTX 3060')).toBe('geforce rtx 3060');
    expect(chaveGpu('GeForce RTX 3060 12 GB')).toBe('geforce rtx 3060 12gb');
    expect(chaveGpu('NVIDIA GeForce GTX 1060 6GB')).toBe('geforce gtx 1060 6gb');
    expect(chaveGpu('AMD Radeon RX 9060 XT')).toBe('radeon rx 9060 xt');
    expect(chaveGpu('Intel(R) Arc(TM) A770 Graphics')).toBe('arc a770');
    expect(chaveGpu('Intel Arc A770')).toBe('arc a770');
    // "graphics" só sai do fim.
    expect(chaveGpu('AMD Radeon Graphics Pro')).toBe('radeon graphics pro');
  });

  it('chaveGpuSemMemoria tira só o sufixo de memória do fim', () => {
    expect(chaveGpuSemMemoria('geforce rtx 3060 12gb')).toBe('geforce rtx 3060');
    expect(chaveGpuSemMemoria('geforce rtx 3060')).toBeNull();
  });

  it('backendDoFabricante: NVIDIA → OPTIX, AMD → HIP, Intel → ONEAPI, sem diferença de maiúsculas', () => {
    expect(backendDoFabricante('NVIDIA')).toBe('OPTIX');
    expect(backendDoFabricante('nvidia')).toBe('OPTIX');
    expect(backendDoFabricante('AMD')).toBe('HIP');
    expect(backendDoFabricante('Intel')).toBe('ONEAPI');
    expect(backendDoFabricante('INTEL')).toBe('ONEAPI');
    expect(backendDoFabricante('Matrox')).toBeNull();
  });
});

describe('mediana', () => {
  it('ímpar = o do meio da lista ordenada; par = média dos dois do meio; 2 casas', () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([40, 10, 30, 20])).toBe(25);
    expect(mediana([1, 2.335])).toBe(1.67);
    expect(mediana([1.234567])).toBe(1.23);
    expect(mediana([])).toBeNull();
  });

  it('não mexe na lista de entrada', () => {
    const lista = [3, 1, 2];
    mediana(lista);
    expect(lista).toEqual([3, 1, 2]);
  });
});

describe('execucaoDoRegistro', () => {
  it('registro completo vira execução com tipo, nome normalizado, Windows e total (2 casas)', () => {
    const r = registro('a', [
      item('monster', { spm: 10.111, nome: 'AMD Ryzen(TM) 7  5700X' }),
      item('junkshop', { spm: 20.222, nome: 'AMD Ryzen(TM) 7  5700X' }),
      item('classroom', { spm: 30.333, nome: 'AMD Ryzen(TM) 7  5700X' }),
    ]);
    expect(execucaoDoRegistro(r)).toEqual({ id: 'a', tipo: 'CPU', nome: 'AMD Ryzen 7 5700X', sistema: 'windows', total: 60.67 });
  });

  it('aceita a linha do .jsonl como texto; linha que não é JSON → json', () => {
    expect(exec(JSON.stringify(completo('a'))).total).toBe(300);
    expect(pulado('{"id": "x", "data": [')).toBe('json');
  });

  it('sistema pelo system_info.system do 1º item: Windows ou Linux', () => {
    expect(exec(completo('a', { sistema: 'Linux' })).sistema).toBe('linux');
    expect(exec(completo('a', { sistema: 'windows 11' })).sistema).toBe('windows');
    expect(exec(completo('a', { sistema: 'Windows' })).sistema).toBe('windows');
    // Vale o 1º item do registro (ordem de data), não o da cena monster.
    const misto = (primeiro: string, resto: string) =>
      registro('a', [item('classroom', { sistema: primeiro }), item('junkshop', { sistema: resto }), item('monster', { sistema: resto })]);
    expect(exec(misto('Windows', 'Linux')).sistema).toBe('windows');
    expect(exec(misto('Linux', 'Windows')).sistema).toBe('linux');
    expect(pulado(misto('Darwin', 'Windows'))).toBe('sistema');
    // Item de outra versão antes dos do 4.5.0 não conta: o 1º é o 1º do 4.5.0.
    const outraVersaoAntes = registro('a', [item('monster', { versao: '4.4.0', sistema: 'Linux' }), ...CENAS_BLENDER.map((c) => item(c))]);
    expect(exec(outraVersaoAntes).sistema).toBe('windows');
  });

  it('sistema: Mac (Darwin), outro sistema ou sem o campo → pulado (Mac nunca entra)', () => {
    expect(pulado(completo('a', { sistema: 'Darwin' }))).toBe('sistema');
    expect(pulado(completo('a', { sistema: 'FreeBSD' }))).toBe('sistema');
    expect(pulado(completo('a', { sistema: '' }))).toBe('sistema');
    const semSistema = registro('a', CENAS_BLENDER.map((c) => ({ ...item(c), system_info: {} })));
    expect(pulado(semSistema)).toBe('sistema');
    const semSystemInfo = registro('a', CENAS_BLENDER.map((c) => ({ ...item(c), system_info: undefined })));
    expect(pulado(semSystemInfo)).toBe('sistema');
  });

  it('sistemaDe: /windows/i → windows; /linux/i → linux; resto null', () => {
    expect(sistemaDe('Windows')).toBe('windows');
    expect(sistemaDe('WINDOWS 10')).toBe('windows');
    expect(sistemaDe('Linux')).toBe('linux');
    expect(sistemaDe('linux-6.8')).toBe('linux');
    expect(sistemaDe('Darwin')).toBeNull();
    expect(sistemaDe('macOS')).toBeNull();
    expect(sistemaDe('')).toBeNull();
    expect(sistemaDe(null)).toBeNull();
    expect(sistemaDe(7)).toBeNull();
  });

  it('schema: schema_version diferente de v4 ou data que não é lista', () => {
    expect(pulado(registro('a', CENAS_BLENDER.map((c) => item(c)), 'v3'))).toBe('schema');
    expect(pulado({ id: 'a', schema_version: 'v4', data: {} })).toBe('schema');
    expect(pulado(null)).toBe('schema');
  });

  it('versao: nenhum item do 4.5.0', () => {
    expect(pulado(completo('a', { versao: '5.1.1' }))).toBe('versao');
  });

  it('itens de outra versão no mesmo registro são ignorados', () => {
    const r = registro('a', [...CENAS_BLENDER.map((c) => item(c)), item('monster', { versao: '4.4.0', spm: 9999 })]);
    expect(exec(r).total).toBe(300);
  });

  it('cenas: faltando, repetida ou desconhecida', () => {
    expect(pulado(registro('a', [item('monster'), item('junkshop')]))).toBe('cenas');
    expect(pulado(registro('a', [item('monster'), item('junkshop'), item('classroom'), item('monster')]))).toBe('cenas');
    expect(pulado(registro('a', [item('monster'), item('junkshop'), item('bmw27')]))).toBe('cenas');
    // As 3 cenas mais uma desconhecida: não são exatamente as 3.
    expect(pulado(registro('a', [item('monster'), item('junkshop'), item('classroom'), item('bmw27')]))).toBe('cenas');
  });

  it('tipo: CUDA, METAL ou tipos diferentes entre as cenas', () => {
    expect(pulado(completo('a', { tipo: 'CUDA' }))).toBe('tipo');
    expect(pulado(completo('a', { tipo: 'METAL' }))).toBe('tipo');
    expect(pulado(registro('a', [item('monster'), item('junkshop'), item('classroom', { tipo: 'OPTIX' })]))).toBe('tipo');
    for (const t of ['CPU', 'OPTIX', 'HIP', 'ONEAPI']) expect(exec(completo('a', { tipo: t })).tipo).toBe(t);
  });

  it('multiplos: dois dispositivos, nenhum, sem nome ou nomes diferentes entre as cenas', () => {
    const dois = [
      { type: 'OPTIX', name: 'NVIDIA GeForce RTX 3060' },
      { type: 'OPTIX', name: 'NVIDIA GeForce RTX 3060' },
    ];
    expect(pulado(completo('a', { tipo: 'OPTIX', dispositivos: dois }))).toBe('multiplos');
    expect(pulado(completo('a', { dispositivos: [] }))).toBe('multiplos');
    expect(pulado(completo('a', { dispositivos: [{ type: 'CPU' }] }))).toBe('multiplos');
    expect(pulado(registro('a', [item('monster'), item('junkshop'), item('classroom', { nome: 'Outro' })]))).toBe('multiplos');
    // Diferença só de normalização não conta como nome diferente.
    const r = registro('a', [item('monster'), item('junkshop'), item('classroom', { nome: 'AMD Ryzen 7 5700X 8-Core Processor (Display)' })]);
    expect(exec(r).nome).toBe('AMD Ryzen 7 5700X 8-Core Processor');
  });

  it('amostras: samples_per_minute zero, negativo, infinito ou não número', () => {
    for (const spm of [0, -1, '100', null]) {
      expect(pulado(registro('a', [item('monster'), item('junkshop'), item('classroom', { spm })]))).toBe('amostras');
    }
    // Infinity não existe em JSON, mas o registro pode vir já lido.
    expect(pulado(registro('a', [item('monster'), item('junkshop', { spm: Infinity }), item('classroom')]))).toBe('amostras');
  });

  it('duplicado: id já aceito; o id só entra nos vistos quando a execução vale', () => {
    const vistos = new Set<string>();
    expect(pulado(completo('a', { tipo: 'CUDA' }), vistos)).toBe('tipo');
    expect(vistos.size).toBe(0);
    expect(exec(completo('a'), vistos).id).toBe('a');
    // duplicado é o último motivo: id repetido com conteúdo inválido conta pelo motivo do conteúdo.
    expect(pulado(completo('a', { tipo: 'CUDA' }), vistos)).toBe('tipo');
    expect(pulado(registro('a', [item('monster'), item('junkshop')]), vistos)).toBe('cenas');
    expect(pulado(completo('a', { spm: 0 }), vistos)).toBe('amostras');
    expect(pulado(completo('a', { sistema: 'Darwin' }), vistos)).toBe('sistema');
    expect(pulado(completo('a'), vistos)).toBe('duplicado');
    // Execução do Mac não entra nos vistos: o mesmo id no Windows depois vale.
    expect(pulado(completo('mac', { sistema: 'Darwin' }), vistos)).toBe('sistema');
    expect(exec(completo('mac'), vistos).id).toBe('mac');
    expect(exec(completo('b'), vistos).id).toBe('b');
  });

  it('a ordem dos motivos é a da 7.1, com `sistema` (decisão 4 da 13b) entre `amostras` e `duplicado`', () => {
    expect([...MOTIVOS_PULO]).toEqual(['json', 'schema', 'versao', 'cenas', 'tipo', 'multiplos', 'amostras', 'sistema', 'duplicado']);
    // Um registro com dois problemas fica no primeiro motivo.
    expect(pulado(registro('a', [item('monster', { tipo: 'CUDA' }), item('junkshop', { tipo: 'CUDA' })]))).toBe('cenas');
    // Mac com amostras zeradas: amostras vem antes de sistema.
    expect(pulado(completo('a', { sistema: 'Darwin', spm: 0 }))).toBe('amostras');
  });
});

describe('agregar', () => {
  it('junta por tipo|nome, com a lista do Windows e a do Linux, em ordem de chave', () => {
    const ag = agregar([
      { id: '1', tipo: 'OPTIX', nome: 'B', sistema: 'windows', total: 10 },
      { id: '2', tipo: 'CPU', nome: 'A', sistema: 'linux', total: 5 },
      { id: '3', tipo: 'OPTIX', nome: 'B', sistema: 'linux', total: 20 },
      { id: '4', tipo: 'HIP', nome: 'B', sistema: 'windows', total: 7 },
      { id: '5', tipo: 'OPTIX', nome: 'B', sistema: 'windows', total: 30 },
    ]);
    expect(ag).toEqual([
      { chave: 'CPU|A', tipo: 'CPU', nome: 'A', windows: [], linux: [5] },
      { chave: 'HIP|B', tipo: 'HIP', nome: 'B', windows: [7], linux: [] },
      { chave: 'OPTIX|B', tipo: 'OPTIX', nome: 'B', windows: [10, 30], linux: [20] },
    ]);
  });

  it('execução de outro sistema (chamada direta) não entra nem cria agregado', () => {
    const mac = { id: '1', tipo: 'CPU', nome: 'A', sistema: 'mac', total: 5 } as unknown as ExecucaoOpenData;
    expect(agregar([mac])).toEqual([]);
  });
});

describe('montarBaseBlender', () => {
  it('referência: pelo menos 1 no Windows → só o Windows (o Linux não entra, nem sendo maioria)', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('CPU', 'AMD Ryzen 7 5700X 8-Core Processor', [1, 2, 3, 4, 5], [90, 91]),
      agregado('CPU', 'AMD Ryzen 9 5950X 16-Core Processor', [10, 20, 30, 40], [50, 60, 70, 80, 90]),
      // 1 no Windows e 10 no Linux: vale o Windows, estimativa.
      agregado('CPU', 'AMD Ryzen 5 5600G with Radeon Graphics', [7], [100, 110, 120, 130, 140, 150, 160, 170, 180, 190]),
    ]);
    expect(baseBlender.cpus['amd-ryzen-7-5700x']).toEqual({
      valor: 3,
      amostra: 5,
      selo: 'fonte-unica',
      sistema: 'windows',
      nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor',
    });
    // 4 no Windows: estimativa do Windows (a regra antiga juntava os 9 de todos os sistemas).
    expect(baseBlender.cpus['amd-ryzen-9-5950x']).toMatchObject({ valor: 25, amostra: 4, sistema: 'windows', selo: 'estimativa' });
    expect(baseBlender.cpus['amd-ryzen-5-5600g']).toMatchObject({ valor: 7, amostra: 1, sistema: 'windows', selo: 'estimativa' });
  });

  it('referência: sem nenhuma no Windows → mediana do Linux, selo pela amostra do Linux', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('CPU', 'AMD Ryzen 9 5950X 16-Core Processor', [], [10, 20, 30, 40, 50, 60]),
      agregado('CPU', 'AMD Ryzen 5 5600G with Radeon Graphics', [], [1, 2, 3, 4]),
    ]);
    expect(baseBlender.cpus['amd-ryzen-9-5950x']).toEqual({
      valor: 35,
      amostra: 6,
      selo: 'fonte-unica',
      sistema: 'linux',
      nomeOpenData: 'AMD Ryzen 9 5950X 16-Core Processor',
    });
    expect(baseBlender.cpus['amd-ryzen-5-5600g']).toMatchObject({ valor: 2.5, amostra: 4, selo: 'estimativa', sistema: 'linux' });
  });

  it('selo: 1 a 4 execuções = estimativa; peça sem execução (ou com agregado vazio) fica sem referência', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('CPU', 'AMD Ryzen 5 5600G with Radeon Graphics', [1, 2, 3, 4]),
      agregado('CPU', 'AMD Ryzen 3 1200 Quad-Core Processor', [], []),
    ]);
    expect(baseBlender.cpus['amd-ryzen-5-5600g']).toMatchObject({ amostra: 4, selo: 'estimativa', sistema: 'windows' });
    expect(baseBlender.cpus['amd-ryzen-3-1200']).toBeUndefined();
  });

  it('nomeOpenData: o nome com mais execuções no sistema usado (não no total)', () => {
    const { baseBlender, cobertura } = montar([
      ...ANCORAS,
      agregado('CPU', 'AMD Ryzen 7 5700X 8-Core Processor', [300]),
      agregado('CPU', 'AMD Ryzen 7 5700X', [], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    ]);
    expect(baseBlender.cpus['amd-ryzen-7-5700x']).toMatchObject({ valor: 300, amostra: 1, sistema: 'windows', nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor' });
    expect(cobertura.cpus.find((l) => l.id === 'amd-ryzen-7-5700x')).toMatchObject({ nWindows: 1, nLinux: 10 });
  });

  it('nomeOpenData: empate no sistema usado → o de mais execuções no total', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('CPU', 'AMD Ryzen 7 5700X', [300]),
      agregado('CPU', 'AMD Ryzen 7 5700X 8-Core Processor', [310], [1, 2]),
    ]);
    // Sem o desempate pelo total, a ordem alfabética escolheria 'AMD Ryzen 7 5700X'.
    expect(baseBlender.cpus['amd-ryzen-7-5700x']?.nomeOpenData).toBe('AMD Ryzen 7 5700X 8-Core Processor');
  });

  it('cobertura: não casados somam Windows + Linux em n, guardam nLinux e ordenam por n', () => {
    const { cobertura } = montar([
      ...ANCORAS,
      agregado('HIP', 'AMD Radeon Sintetica A', [1, 1], []),
      agregado('HIP', 'AMD Radeon Sintetica B', [1], [1, 1, 1]),
    ]);
    expect(cobertura.naoCasados.HIP).toEqual([
      { nome: 'AMD Radeon Sintetica B', n: 4, nWindows: 1, nLinux: 3 },
      { nome: 'AMD Radeon Sintetica A', n: 2, nWindows: 2, nLinux: 0 },
    ]);
  });

  it('vários nomes da mesma peça: junta as listas antes da mediana (nunca média de medianas)', () => {
    const { baseBlender } = montar([
      agregado('CPU', 'AMD Ryzen 9 9950X3D 16-Core Processor', [1000, 1010, 1020, 1030, 1040]),
      agregado('OPTIX', 'NVIDIA GeForce RTX 5090', [100, 200, 300]),
      agregado('OPTIX', 'GeForce RTX 5090', [1000, 2000]),
    ]);
    // Juntas: [100, 200, 300, 1000, 2000] → 300 (média das medianas daria 850).
    expect(baseBlender.gpus['geforce-rtx-5090']).toMatchObject({ valor: 300, amostra: 5, sistema: 'windows' });
    // O nome usado é o de mais execuções.
    expect(baseBlender.gpus['geforce-rtx-5090']?.nomeOpenData).toBe('NVIDIA GeForce RTX 5090');
    expect(baseBlender.gpus['geforce-rtx-5090']?.compartilhadaCom).toBeUndefined();
  });

  it('GPU casa só com o backend do fabricante (NVIDIA só OPTIX, AMD só HIP, Intel só ONEAPI)', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('HIP', 'NVIDIA GeForce GTX 1060 6GB', [1]),
      agregado('OPTIX', 'AMD Radeon RX 9060 XT', [2]),
      agregado('HIP', 'Intel Arc A770 Graphics', [3]),
      agregado('CPU', 'Intel Arc A770 Graphics', [3]),
    ]);
    expect(baseBlender.gpus['geforce-gtx-1060-6gb']).toBeUndefined();
    expect(baseBlender.gpus['amd-radeon-rx-9060-xt-8gb']).toBeUndefined();
    expect(baseBlender.gpus['intel-arc-a770']).toBeUndefined();
    expect(baseBlender.gpus['geforce-rtx-5090']?.tipoDispositivo).toBe('OPTIX');
  });

  it('CPU casa só com execuções do tipo CPU, também pelo apelido', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('HIP', 'AMD Ryzen 3 1200 Quad-Core Processor', [5]),
      agregado('OPTIX', 'AMD Ryzen 3 1200 Quad-Core Processor', [5]),
    ]);
    expect(baseBlender.cpus['amd-ryzen-3-1200']).toBeUndefined();
    const comApelido = montar([...ANCORAS, agregado('HIP', 'AMD Ryzen 3 1200 X', [5])], BASE_MINI, { 'amd-ryzen-3-1200': ['AMD Ryzen 3 1200 X'] });
    expect(comApelido.baseBlender.cpus['amd-ryzen-3-1200']).toBeUndefined();
  });

  it('GPU: chave igual primeiro; sem igual, a chave da base sem o sufixo de memória', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('OPTIX', 'NVIDIA GeForce GTX 1060 6GB', [600]),
      agregado('OPTIX', 'NVIDIA GeForce GTX 1060', [999]),
      agregado('OPTIX', 'NVIDIA GeForce RTX 3060', [300]),
    ]);
    // A 6 GB tem igual: não junta o "GTX 1060" genérico.
    expect(baseBlender.gpus['geforce-gtx-1060-6gb']).toMatchObject({ valor: 600, amostra: 1, nomeOpenData: 'NVIDIA GeForce GTX 1060 6GB' });
    // A 3 GB não tem igual: cai no "GTX 1060" sem memória.
    expect(baseBlender.gpus['geforce-gtx-1060-3gb']).toMatchObject({ valor: 999, nomeOpenData: 'NVIDIA GeForce GTX 1060' });
    expect(baseBlender.gpus['geforce-rtx-3060-12gb']).toMatchObject({ valor: 300, compartilhadaCom: ['geforce-rtx-3060-8gb'] });
    expect(baseBlender.gpus['geforce-rtx-3060-8gb']).toMatchObject({ valor: 300, compartilhadaCom: ['geforce-rtx-3060-12gb'] });
  });

  it('CPU: 1600 e 1600 (AF) casam com o mesmo nome e ficam compartilhadas', () => {
    const base: BaseParaBlender = {
      ...BASE_MINI,
      cpus: [
        ...BASE_MINI.cpus,
        { id: 'amd-ryzen-5-1600', nome: 'Ryzen 5 1600' },
        { id: 'amd-ryzen-5-1600-af', nome: 'Ryzen 5 1600 (AF)' },
      ],
    };
    const { baseBlender } = montar([...ANCORAS, agregado('CPU', 'AMD Ryzen 5 1600 Six-Core Processor', [50])], base);
    expect(baseBlender.cpus['amd-ryzen-5-1600']).toMatchObject({ valor: 50, compartilhadaCom: ['amd-ryzen-5-1600-af'] });
    expect(baseBlender.cpus['amd-ryzen-5-1600-af']).toMatchObject({ valor: 50, compartilhadaCom: ['amd-ryzen-5-1600'] });
  });

  it('compartilhadaCom só quando o conjunto de nomes é o mesmo (parte em comum não basta)', () => {
    const apelidos = { 'amd-ryzen-3-1200': ['AMD Ryzen 5 5600G with Radeon Graphics', 'AMD Ryzen 3 1200 Quad-Core Processor'] };
    const { baseBlender } = montar(
      [...ANCORAS, agregado('CPU', 'AMD Ryzen 5 5600G with Radeon Graphics', [10]), agregado('CPU', 'AMD Ryzen 3 1200 Quad-Core Processor', [20])],
      BASE_MINI,
      apelidos,
    );
    expect(baseBlender.cpus['amd-ryzen-5-5600g']?.compartilhadaCom).toBeUndefined();
    expect(baseBlender.cpus['amd-ryzen-3-1200']?.compartilhadaCom).toBeUndefined();
    expect(baseBlender.cpus['amd-ryzen-3-1200']).toMatchObject({ valor: 15, amostra: 2 });
  });

  it('apelidos vencem o casamento automático (sem diferença de (TM) nem maiúsculas), no tipo certo', () => {
    const apelidos = {
      'amd-ryzen-7-5700x': ['amd ryzen(tm) 7 5700x octa'],
      'intel-arc-a770': ['Intel Arc A770 LE'],
    };
    const { baseBlender, cobertura } = montar(
      [
        ...ANCORAS,
        agregado('CPU', 'AMD Ryzen 7 5700X 8-Core Processor', [100]),
        agregado('CPU', 'AMD Ryzen 7 5700X Octa', [7]),
        agregado('HIP', 'Intel Arc A770 LE', [8]),
      ],
      BASE_MINI,
      { ...apelidos, 'peca-que-nao-existe': ['x'] },
    );
    expect(baseBlender.cpus['amd-ryzen-7-5700x']).toMatchObject({ valor: 7, nomeOpenData: 'AMD Ryzen 7 5700X Octa' });
    // Apelido de placa só casa com o backend do fabricante (Intel → ONEAPI).
    expect(baseBlender.gpus['intel-arc-a770']).toBeUndefined();
    expect(cobertura.apelidosSemPeca).toEqual(['peca-que-nao-existe']);
  });

  it('semSuporteGpu: todas as iGPUs da base e as 4 RX 500, com as frases de tipos.ts; sem referência mesmo com dados', () => {
    const { baseBlender } = montar([...ANCORAS, agregado('HIP', 'AMD Radeon RX 580', [100, 100, 100, 100, 100])]);
    expect(baseBlender.semSuporteGpu).toEqual({
      'radeon-vega-7-ryzen-5-5600g': TEXTO_IGPU_SEM_SUPORTE,
      'amd-radeon-rx-570': TEXTO_POLARIS_SEM_SUPORTE,
      'amd-radeon-rx-580': TEXTO_POLARIS_SEM_SUPORTE,
      'amd-radeon-rx-580-2048sp': TEXTO_POLARIS_SEM_SUPORTE,
      'amd-radeon-rx-590': TEXTO_POLARIS_SEM_SUPORTE,
    });
    expect(baseBlender.gpus['amd-radeon-rx-580']).toBeUndefined();
  });

  it('âncora CPU: maior valor fora do Threadripper, só com selo fonte única', () => {
    const { baseBlender } = montar([
      ...ANCORAS,
      agregado('CPU', 'AMD Ryzen Threadripper 7980X 64-Cores', [5000, 5000, 5000, 5000, 5000]),
      agregado('CPU', 'AMD Ryzen 9 5950X 16-Core Processor', [9000, 9000, 9000, 9000]),
      agregado('CPU', 'AMD Ryzen 7 5700X 8-Core Processor', [300, 300, 300, 300, 300]),
    ]);
    expect(baseBlender.ancoras.cpu).toEqual({ id: 'topo-amd-ryzen-9-9950x3d', valor: 1020 });
  });

  it('v1.0.0: âncora CPU só entre os Ryzen; o Intel acima dela ganha referência, mas não vira âncora', () => {
    const base = { ...BASE_MINI, cpus: [...BASE_MINI.cpus, { id: 'intel-core-ultra-9-285k', nome: 'Core Ultra 9 285K' }] };
    const { baseBlender } = montarBaseBlender(
      [...ANCORAS, agregado('CPU', 'Intel Core Ultra 9 285K', [2000, 2000, 2000, 2000, 2000])],
      { base, apelidos: {}, versao: '2026-12-10', snapshot: { arquivo: 'x.zip', sha256: 'abc' } },
    );
    expect(baseBlender.cpus['intel-core-ultra-9-285k']).toMatchObject({ valor: 2000, selo: 'fonte-unica' });
    expect(baseBlender.ancoras.cpu).toEqual({ id: 'topo-amd-ryzen-9-9950x3d', valor: 1020 });
  });

  it('âncora GPU: a RTX 5090 com fonte única, mesmo não sendo a maior', () => {
    const { baseBlender } = montar([...ANCORAS, agregado('HIP', 'AMD Radeon RX 9060 XT', [90000, 90000, 90000, 90000, 90000])]);
    expect(baseBlender.ancoras.gpu).toEqual({ id: 'geforce-rtx-5090', valor: 20200 });
  });

  it('âncora GPU sem a RTX 5090 com fonte única: a GPU de maior valor com fonte única', () => {
    const { baseBlender } = montar([
      ANCORAS[0],
      agregado('OPTIX', 'NVIDIA GeForce RTX 5090', [99999, 99999, 99999, 99999]),
      agregado('HIP', 'AMD Radeon RX 9060 XT', [5000, 5000, 5000, 5000, 5000]),
      agregado('OPTIX', 'NVIDIA GeForce RTX 3060', [6000, 6000, 6000, 6000, 6000]),
      agregado('ONEAPI', 'Intel Arc A770 Graphics', [7000, 7000, 7000, 7000, 7000]),
      // Maior de todas, mas estimativa (1 execução): não serve.
      agregado('OPTIX', 'NVIDIA GeForce GTX 1060 6GB', [70000]),
    ]);
    expect(baseBlender.ancoras.gpu).toEqual({ id: 'intel-arc-a770', valor: 7000 });
  });

  it('a saída não depende da ordem da base de peças (empates resolvidos pelo id)', () => {
    const inv: BaseParaBlender = { ...BASE_MINI, cpus: [...BASE_MINI.cpus].reverse(), gpus: [...BASE_MINI.gpus].reverse() };
    // Empates de propósito: 5700X com os mesmos números do 9950X3D; RTX 3060 (12 e 8 GB) sem a 5090 fonte única.
    const ags = [
      ANCORAS[0],
      agregado('CPU', 'AMD Ryzen 7 5700X 8-Core Processor', [1000, 1010, 1020, 1030, 1040]),
      agregado('OPTIX', 'NVIDIA GeForce RTX 3060', [6000, 6000, 6000, 6000, 6000]),
    ];
    const normal = montar(ags);
    const invertida = montar(ags, inv);
    expect(normal.baseBlender.ancoras).toEqual({
      cpu: { id: 'amd-ryzen-7-5700x', valor: 1020 },
      gpu: { id: 'geforce-rtx-3060-12gb', valor: 6000 },
    });
    expect(textoDaBaseBlender(invertida.baseBlender)).toBe(textoDaBaseBlender(normal.baseBlender));
    expect(invertida.cobertura.cpus.map((l) => l.id)).toEqual(normal.cobertura.cpus.map((l) => l.id));
    expect(invertida.cobertura.gpus.map((l) => l.id)).toEqual(normal.cobertura.gpus.map((l) => l.id));
  });

  it('sem âncora: erro', () => {
    expect(() => montar([ANCORAS[1]])).toThrow('Âncora CPU não existe');
    expect(() => montar([ANCORAS[0], agregado('OPTIX', 'NVIDIA GeForce RTX 5090', [1, 2, 3, 4])])).toThrow('Âncora GPU não existe');
    // Só Threadripper com fonte única não serve de âncora.
    expect(() => montar([ANCORAS[1], agregado('CPU', 'AMD Ryzen Threadripper 7980X 64-Cores', [1, 2, 3, 4, 5])])).toThrow(
      'Âncora CPU não existe',
    );
  });

  it('versao, versaoBlender e snapshot vêm das opções', () => {
    const { baseBlender } = montar(ANCORAS);
    expect(baseBlender.versao).toBe('2026-12-10');
    expect(baseBlender.versaoBlender).toBe('4.5.0');
    expect(baseBlender.snapshot).toEqual({ arquivo: 'x.zip', sha256: 'abc' });
  });

  it('a base de peças versionada: toda iGPU AMD Vega e as 4 RX 500 viram sem suporte; as Intel (v1.0.0) e as AMD RDNA (v1.1.0) ficam fora do mapa', () => {
    const { baseBlender } = montar(ANCORAS, baseVersionada);
    const ids = Object.keys(baseBlender.semSuporteGpu);
    const amd = baseVersionada.igpus.filter((i) => !i.id.startsWith('intel-') && !i.rdna);
    const intel = baseVersionada.igpus.filter((i) => i.id.startsWith('intel-') || i.rdna);
    expect(intel.length).toBeGreaterThan(0);
    expect(baseVersionada.igpus.filter((i) => i.rdna)).toHaveLength(41);
    expect(ids).toHaveLength(amd.length + 4);
    for (const i of amd) expect(baseBlender.semSuporteGpu[i.id]).toBe(TEXTO_IGPU_SEM_SUPORTE);
    for (const i of intel) expect(baseBlender.semSuporteGpu[i.id]).toBeUndefined();
    for (const id of IDS_POLARIS) {
      expect(baseVersionada.gpus.some((g) => g.id === id)).toBe(true);
      expect(baseBlender.semSuporteGpu[id]).toBe(TEXTO_POLARIS_SEM_SUPORTE);
    }
  });
});

describe('textoDaBaseBlender', () => {
  it('chaves em ordem em todos os níveis, 2 espaços e \\n no fim; listas na ordem', () => {
    expect(textoDaBaseBlender({ b: 1, a: { d: [3, 1], c: true } })).toBe(
      '{\n  "a": {\n    "c": true,\n    "d": [\n      3,\n      1\n    ]\n  },\n  "b": 1\n}\n',
    );
  });
});

describe('dataDoSnapshot e lerArgumentos', () => {
  it('data: --data, senão a do nome do .jsonl; sem as duas, erro', () => {
    expect(dataDoSnapshot('/x/opendata-2026-12-01.jsonl')).toBe('2026-12-01');
    expect(dataDoSnapshot('/x/opendata-2026-12-01.jsonl', '2026-11-30')).toBe('2026-11-30');
    expect(() => dataDoSnapshot('/x/opendata.jsonl')).toThrow('--data');
    // Data inválida no nome do .jsonl não vale.
    expect(() => dataDoSnapshot('/x/opendata-2026-13-45.jsonl')).toThrow('--data');
    expect(() => dataDoSnapshot('/x/opendata.jsonl', '10/12/2026')).toThrow('AAAA-MM-DD');
  });

  it('argumentos da linha de comando', () => {
    expect(lerArgumentos(['a.jsonl', '--zip', 'b.zip', '--data', '2026-12-10', '--saida', 's.json', '--pesquisa', 'p'])).toEqual({
      jsonl: 'a.jsonl',
      zip: 'b.zip',
      data: '2026-12-10',
      saida: 's.json',
      pesquisa: 'p',
    });
    expect(() => lerArgumentos([])).toThrow('Uso:');
    expect(() => lerArgumentos(['a.jsonl', '--zip'])).toThrow('--zip');
    expect(() => lerArgumentos(['a.jsonl', '--submit'])).toThrow('--submit');
    expect(() => lerArgumentos(['a.jsonl', 'b.jsonl'])).toThrow('b.jsonl');
  });

  it('lerApelidos: o formato { apelidos: { id: [nomes] } }; sem o arquivo, {}', () => {
    const pasta = pastaTemporaria();
    expect(lerApelidos(path.join(pasta, 'nao-existe.json'))).toEqual({});
    const bom = path.join(pasta, 'bom.json');
    fs.writeFileSync(bom, JSON.stringify({ apelidos: { x: ['A', 'B'] } }));
    expect(lerApelidos(bom)).toEqual({ x: ['A', 'B'] });
    const ruim = path.join(pasta, 'ruim.json');
    fs.writeFileSync(ruim, JSON.stringify({ x: ['A'] }));
    expect(() => lerApelidos(ruim)).toThrow('formato');
    fs.writeFileSync(ruim, JSON.stringify({ apelidos: { x: 'A' } }));
    expect(() => lerApelidos(ruim)).toThrow('x');
    // Editado à mão no Windows: UTF-8 com BOM e CRLF.
    const comBom = path.join(pasta, 'com-bom.json');
    fs.writeFileSync(comBom, `${String.fromCharCode(0xfeff)}{\r\n  "apelidos": { "x": ["A"] }\r\n}\r\n`);
    expect(lerApelidos(comBom)).toEqual({ x: ['A'] });
  });

  it('o apelidos.json versionado está no formato certo e só com ids da base de peças', () => {
    const apelidos = lerApelidos(path.resolve(import.meta.dirname, '..', '..', '..', 'docs', 'pesquisa-blender', 'apelidos.json'));
    const ids = new Set([...baseVersionada.cpus, ...baseVersionada.gpus].map((p) => p.id));
    for (const id of Object.keys(apelidos)) expect(ids.has(id)).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* O mini snapshot sintético inteiro                                   */
/* ------------------------------------------------------------------ */

describe('gerarBaseBlender sobre o mini snapshot sintético', async () => {
  const r = await gerarBaseBlender(MINI, OPCOES);
  const { base } = r;

  it('conta os registros, as execuções e um pulado de cada motivo (linha vazia não conta)', () => {
    expect(r.contagens).toEqual({
      registros: 55,
      execucoes: 46,
      pulados: { json: 1, schema: 1, versao: 1, cenas: 1, tipo: 1, multiplos: 1, amostras: 1, sistema: 1, duplicado: 1 },
    });
  });

  it('5700X: 5 no Windows e 2 no Linux → mediana só do Windows, fonte única (id repetido não entra)', () => {
    expect(base.cpus['amd-ryzen-7-5700x']).toEqual({
      valor: 320,
      amostra: 5,
      selo: 'fonte-unica',
      sistema: 'windows',
      nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor',
    });
    const linha = r.cobertura.cpus.find((l) => l.id === 'amd-ryzen-7-5700x');
    expect(linha).toMatchObject({ nWindows: 5, nLinux: 2 });
  });

  it('5950X: 1 no Windows e 10 no Linux → vale o Windows, estimativa', () => {
    expect(base.cpus['amd-ryzen-9-5950x']).toEqual({
      valor: 2000,
      amostra: 1,
      selo: 'estimativa',
      sistema: 'windows',
      nomeOpenData: 'AMD Ryzen 9 5950X 16-Core Processor',
    });
    expect(r.cobertura.cpus.find((l) => l.id === 'amd-ryzen-9-5950x')).toMatchObject({ nWindows: 1, nLinux: 10 });
  });

  it('5600G só no Linux → mediana do Linux, sistema linux', () => {
    expect(base.cpus['amd-ryzen-5-5600g']).toEqual({
      valor: 200,
      amostra: 1,
      selo: 'estimativa',
      sistema: 'linux',
      nomeOpenData: 'AMD Ryzen 5 5600G with Radeon Graphics',
    });
  });

  it('Ryzen 3 1200 só no Mac → pulado por sistema, sem referência e fora do relatório', () => {
    expect(base.cpus['amd-ryzen-3-1200']).toBeUndefined();
    expect(r.cobertura.cpus.find((l) => l.id === 'amd-ryzen-3-1200')).toMatchObject({ nWindows: 0, nLinux: 0, referencia: null });
    expect(r.relatorio.dispositivos.some((d) => d.nome.includes('1200'))).toBe(false);
  });

  it('âncoras: 9950X3D (não o Threadripper nem o 5950X estimativa) e RTX 5090', () => {
    expect(base.ancoras).toEqual({
      cpu: { id: 'topo-amd-ryzen-9-9950x3d', valor: 1020 },
      gpu: { id: 'geforce-rtx-5090', valor: 20400 },
    });
    expect(base.cpus['amd-ryzen-threadripper-7980x']?.valor).toBe(3020);
    // O 5950X tem 11 execuções (1 Windows + 10 Linux, mediana do Linux 2550): pela regra antiga de todos os
    // sistemas viraria fonte única e âncora; pela nova é estimativa do Windows.
    expect(base.cpus['amd-ryzen-9-5950x']).toMatchObject({ valor: 2000, amostra: 1, selo: 'estimativa', sistema: 'windows' });
  });

  it('9950X3D: o registro com um item de outra versão junto vale', () => {
    expect(base.cpus['topo-amd-ryzen-9-9950x3d']).toMatchObject({ valor: 1020, amostra: 5 });
  });

  it('RTX 5090: com e sem "NVIDIA" e " (Display)" juntos, só Windows (o Linux maior fica de fora)', () => {
    expect(base.gpus['geforce-rtx-5090']).toEqual({
      valor: 20400,
      amostra: 5,
      selo: 'fonte-unica',
      sistema: 'windows',
      nomeOpenData: 'NVIDIA GeForce RTX 5090',
      tipoDispositivo: 'OPTIX',
    });
    expect(r.cobertura.gpus.find((l) => l.id === 'geforce-rtx-5090')?.nomesOpenData).toEqual([
      'GeForce RTX 5090',
      'NVIDIA GeForce RTX 5090',
    ]);
  });

  it('RTX 3060: o 8 GB e o 12 GB casam com o mesmo nome (2 no Windows, o Linux fica de fora) e ficam compartilhadas', () => {
    const esperado = { valor: 6100, amostra: 2, selo: 'estimativa', sistema: 'windows', nomeOpenData: 'NVIDIA GeForce RTX 3060', tipoDispositivo: 'OPTIX' };
    expect(base.gpus['geforce-rtx-3060-12gb']).toEqual({ ...esperado, compartilhadaCom: ['geforce-rtx-3060-8gb'] });
    expect(base.gpus['geforce-rtx-3060-8gb']).toEqual({ ...esperado, compartilhadaCom: ['geforce-rtx-3060-12gb'] });
  });

  it('GTX 1060 6GB casa; a 3 GB fica sem referência', () => {
    expect(base.gpus['geforce-gtx-1060-6gb']).toMatchObject({ valor: 1500, amostra: 1, nomeOpenData: 'NVIDIA GeForce GTX 1060 6GB' });
    expect(base.gpus['geforce-gtx-1060-3gb']).toBeUndefined();
  });

  it('RX 9060 XT 8 e 16 GB juntas no HIP; Arc A770 no oneAPI', () => {
    expect(base.gpus['amd-radeon-rx-9060-xt-8gb']).toMatchObject({ valor: 5200, tipoDispositivo: 'HIP', compartilhadaCom: ['amd-radeon-rx-9060-xt-16gb'] });
    expect(base.gpus['amd-radeon-rx-9060-xt-16gb']).toMatchObject({ valor: 5200, tipoDispositivo: 'HIP', compartilhadaCom: ['amd-radeon-rx-9060-xt-8gb'] });
    expect(base.gpus['intel-arc-a770']).toMatchObject({ valor: 3000, tipoDispositivo: 'ONEAPI', nomeOpenData: 'Intel Arc A770 Graphics' });
  });

  it('5600G (with Radeon Graphics) casa; o 1200 fica sem referência; RX 580 e iGPU sem suporte', () => {
    expect(base.cpus['amd-ryzen-5-5600g']).toMatchObject({ valor: 200, amostra: 1, sistema: 'linux' });
    expect(base.cpus['amd-ryzen-3-1200']).toBeUndefined();
    expect(base.semSuporteGpu['amd-radeon-rx-580']).toBe(TEXTO_POLARIS_SEM_SUPORTE);
    expect(base.semSuporteGpu['radeon-vega-7-ryzen-5-5600g']).toBe(TEXTO_IGPU_SEM_SUPORTE);
  });

  it('proveniência: data das opções, arquivo e SHA-256 do .jsonl', () => {
    const sha = crypto.createHash('sha256').update(fs.readFileSync(MINI)).digest('hex');
    expect(base.versao).toBe('2026-12-10');
    expect(base.versaoBlender).toBe(VERSAO_BLENDER);
    expect(base.snapshot).toEqual({ arquivo: 'opendata-mini.jsonl', sha256: sha });
  });

  it('determinística: gerar de novo dá o mesmo texto; o texto é o da base', async () => {
    const outra = await gerarBaseBlender(MINI, OPCOES);
    expect(outra.texto).toBe(r.texto);
    expect(outra.textoRelatorio).toBe(r.textoRelatorio);
    expect(outra.textoCobertura).toBe(r.textoCobertura);
    expect(r.texto).toBe(textoDaBaseBlender(base));
    expect(JSON.parse(r.texto)).toEqual(base);
    expect(r.texto.endsWith('}\n')).toBe(true);
  });

  it('relatório do Open Data: proveniência, filtros, contagens e todos os dispositivos com mediana e n', () => {
    const sha = crypto.createHash('sha256').update(fs.readFileSync(MINI)).digest('hex');
    expect(r.relatorio.proveniencia).toMatchObject({
      arquivo: 'opendata-mini.jsonl',
      jsonl: 'opendata-mini.jsonl',
      sha256: sha,
      data: '2026-12-10',
      versaoBlender: '4.5.0',
    });
    expect(r.relatorio.proveniencia.fonte).toContain('Open Data');
    expect(r.relatorio.proveniencia.fonte).toContain('CC0');
    const filtros = r.relatorio.filtros.join(' ');
    for (const trecho of ['v4', '4.5.0', 'monster', 'junkshop', 'classroom', 'CPU', 'OPTIX', 'HIP', 'ONEAPI', 'CUDA', 'Windows', 'Linux', 'Darwin']) {
      expect(filtros).toContain(trecho);
    }
    expect(r.relatorio.contagens).toEqual(r.contagens);
    const d5700 = r.relatorio.dispositivos.find((d) => d.nome === 'AMD Ryzen 7 5700X 8-Core Processor');
    expect(d5700).toEqual({ tipo: 'CPU', nome: 'AMD Ryzen 7 5700X 8-Core Processor', windows: { n: 5, mediana: 320 }, linux: { n: 2, mediana: 405 } });
    const d4090 = r.relatorio.dispositivos.find((d) => d.nome === 'NVIDIA GeForce RTX 4090');
    expect(d4090).toEqual({ tipo: 'OPTIX', nome: 'NVIDIA GeForce RTX 4090', windows: { n: 1, mediana: 15000 }, linux: { n: 0, mediana: null } });
    const d5950 = r.relatorio.dispositivos.find((d) => d.nome === 'AMD Ryzen 9 5950X 16-Core Processor');
    expect(d5950).toEqual({ tipo: 'CPU', nome: 'AMD Ryzen 9 5950X 16-Core Processor', windows: { n: 1, mediana: 2000 }, linux: { n: 10, mediana: 2550 } });
    const d5600g = r.relatorio.dispositivos.find((d) => d.nome === 'AMD Ryzen 5 5600G with Radeon Graphics');
    expect(d5600g).toEqual({ tipo: 'CPU', nome: 'AMD Ryzen 5 5600G with Radeon Graphics', windows: { n: 0, mediana: null }, linux: { n: 1, mediana: 200 } });
    expect(r.relatorio.dispositivos).toHaveLength(12);
  });

  it('cobertura: tabela das peças, sem referência, sem suporte e os não casados por tipo', () => {
    const md = r.textoCobertura;
    expect(md).toContain('| id | nome | nome no Open Data | n Windows | n Linux | valor | selo | compartilhada com |');
    expect(md).toContain('| amd-ryzen-7-5700x | Ryzen 7 5700X | AMD Ryzen 7 5700X 8-Core Processor | 5 | 2 | 320 | fonte única |  |');
    expect(md).toContain('| amd-ryzen-9-5950x | Ryzen 9 5950X | AMD Ryzen 9 5950X 16-Core Processor | 1 | 10 | 2000 | estimativa |  |');
    expect(md).toContain('| amd-ryzen-5-5600g | Ryzen 5 5600G | AMD Ryzen 5 5600G with Radeon Graphics | 0 | 1 | 200 | estimativa (Linux) |  |');
    expect(md).toContain('| amd-ryzen-3-1200 | Ryzen 3 1200 |  | 0 | 0 |  |  |  |');
    expect(md).toContain('| geforce-rtx-3060-8gb | GeForce RTX 3060 8 GB | NVIDIA GeForce RTX 3060 | 2 | 1 | 6100 | estimativa | geforce-rtx-3060-12gb |');
    expect(md).toContain('sistema 1, duplicado 1.');
    expect(md).not.toContain('todos os sistemas');
    expect(md).toContain('## Sem referência\n\n- `amd-ryzen-3-1200` (Ryzen 3 1200)\n- `geforce-gtx-1060-3gb` (GeForce GTX 1060 3 GB)\n');
    expect(md).toContain(`- \`amd-radeon-rx-580\`: ${TEXTO_POLARIS_SEM_SUPORTE}`);
    expect(md).toContain(`- \`radeon-vega-7-ryzen-5-5600g\`: ${TEXTO_IGPU_SEM_SUPORTE}`);
    expect(md).toContain('### OPTIX\n\n| nome no Open Data | n Windows | n Linux |\n|---|---:|---:|\n| NVIDIA GeForce RTX 4090 | 1 | 0 |');
    expect(md).toContain('### CPU\n\nNenhum.');
    expect(r.cobertura.naoCasados.OPTIX).toEqual([{ nome: 'NVIDIA GeForce RTX 4090', n: 1, nWindows: 1, nLinux: 0 }]);
    expect(md.endsWith('\n')).toBe(true);
  });

  it('cobertura: no máximo 30 nomes não casados por tipo, os mais frequentes primeiro', () => {
    const extras = Array.from({ length: 35 }, (_, i) => agregado('HIP', `AMD Radeon Sintetica ${String(i).padStart(2, '0')}`, Array.from({ length: i + 1 }, () => 1)));
    const { cobertura } = montar([...ANCORAS, ...extras]);
    expect(cobertura.naoCasados.HIP).toHaveLength(30);
    expect(cobertura.naoCasados.HIP[0]).toEqual({ nome: 'AMD Radeon Sintetica 34', n: 35, nWindows: 35, nLinux: 0 });
    expect(cobertura.naoCasados.HIP[29]?.n).toBe(6);
  });

  it('a base gerada passa no validarBaseBlender', () => {
    expect(validarBaseBlender(JSON.parse(r.texto))).toEqual({ ok: true, base });
  });
});

describe('gerarBaseBlender: opções e arquivos', () => {
  it('--zip: o SHA-256 e o nome do arquivo saem do zip', async () => {
    const pasta = pastaTemporaria();
    const zip = path.join(pasta, 'opendata-latest.zip');
    fs.writeFileSync(zip, 'zip sintético');
    const r = await gerarBaseBlender(MINI, { ...OPCOES, zip });
    expect(r.base.snapshot).toEqual({
      arquivo: 'opendata-latest.zip',
      sha256: crypto.createHash('sha256').update('zip sintético').digest('hex'),
    });
    expect(r.relatorio.proveniencia).toMatchObject({ arquivo: 'opendata-latest.zip', jsonl: 'opendata-mini.jsonl', sha256: r.base.snapshot.sha256 });
  });

  it('data do nome do .jsonl quando não vem nas opções; sem as duas, erro', async () => {
    const pasta = pastaTemporaria();
    const comData = path.join(pasta, 'opendata-2026-11-30.jsonl');
    fs.copyFileSync(MINI, comData);
    const r = await gerarBaseBlender(comData, { base: BASE_MINI, apelidos: {}, escrever: false });
    expect(r.base.versao).toBe('2026-11-30');
    await expect(gerarBaseBlender(MINI, { base: BASE_MINI, apelidos: {}, escrever: false })).rejects.toThrow('--data');
  });

  it('apelidos injetados entram no casamento', async () => {
    const r = await gerarBaseBlender(MINI, { ...OPCOES, apelidos: { 'geforce-gtx-1060-3gb': ['NVIDIA GeForce RTX 4090'] } });
    expect(r.base.gpus['geforce-gtx-1060-3gb']).toMatchObject({ valor: 15000, nomeOpenData: 'NVIDIA GeForce RTX 4090' });
    expect(r.cobertura.naoCasados.OPTIX).toEqual([]);
  });

  it('linhas com CRLF e BOM no começo são lidas igual', async () => {
    const pasta = pastaTemporaria();
    const crlf = path.join(pasta, 'crlf.jsonl');
    fs.writeFileSync(crlf, `${String.fromCharCode(0xfeff)}${fs.readFileSync(MINI, 'utf8').replace(/\n/g, '\r\n')}`);
    const r = await gerarBaseBlender(crlf, OPCOES);
    const original = await gerarBaseBlender(MINI, OPCOES);
    expect(r.contagens).toEqual(original.contagens);
    expect(r.base.cpus).toEqual(original.base.cpus);
  });

  it('escrever: grava o blender.json e os dois relatórios nas pastas pedidas; escrever false não grava nada', async () => {
    const pasta = pastaTemporaria();
    const saida = path.join(pasta, 'src', 'blender.json');
    const pesquisa = path.join(pasta, 'pesquisa');
    const r = await gerarBaseBlender(MINI, { ...OPCOES, escrever: true, saida, pesquisa });
    expect(fs.readFileSync(saida, 'utf8')).toBe(r.texto);
    expect(fs.readFileSync(path.join(pesquisa, 'opendata-4.5.0.json'), 'utf8')).toBe(r.textoRelatorio);
    expect(fs.readFileSync(path.join(pesquisa, 'cobertura-4.5.0.md'), 'utf8')).toBe(r.textoCobertura);

    const vazia = pastaTemporaria();
    await gerarBaseBlender(MINI, { ...OPCOES, saida: path.join(vazia, 'b.json'), pesquisa: path.join(vazia, 'p') });
    expect(fs.readdirSync(vazia)).toEqual([]);
  });

  it('arquivo que não existe: erro', async () => {
    await expect(gerarBaseBlender(path.join(pastaTemporaria(), 'nada-2026-12-10.jsonl'), OPCOES)).rejects.toThrow('Não achei');
    await expect(gerarBaseBlender(MINI, { ...OPCOES, zip: path.join(pastaTemporaria(), 'nao-existe.zip') })).rejects.toThrow('Não achei');
  });
});
