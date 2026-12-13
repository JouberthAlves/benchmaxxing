import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bytesDasCenas,
  bytesDoDownload,
  faltaPelasListas,
  LEITURA_DOWNLOAD_VAZIA,
  LEITURA_FASES_VAZIA,
  lerLista,
  lerPedacoDownload,
  lerPedacoFases,
  lerSaidaBlender,
  normalizarNomeDispositivo,
  prontoPelasListas,
  type LeituraCena,
  type LeituraDownload,
  type LeituraFases,
} from './saidaLauncher';
import { CENAS_BLENDER, type CenaBlender, type TipoDispositivo } from './tipos';

/**
 * v0.12.1: fixtures REAIS, byte a byte: as saídas do `benchmark-launcher-cli` 3.3.0 gravadas na
 * conferência de 2026-12-12 no PC de casa (`scripts/conferir-launcher-blender.mjs`, Ryzen 7 5700X e
 * RX 9060 XT em HIP). Nenhuma tem nome de usuário nem pasta (o `system_info` só tem as peças):
 * - saida-cpu-monster.txt e saida-cpu-monster.stderr.txt: `benchmark monster … --device-type CPU --json`;
 * - saida-gpu-hip-junkshop.txt: `benchmark junkshop … --device-type HIP --device-name "AMD Radeon RX 9060 XT"`;
 * - lista-blender.txt e lista-cenas.txt: `blender list` e `scenes --blender-version 4.5.0 list`, com tudo
 *   já baixado (o 4.5.0 e as 3 cenas com 0);
 * - baixar-blender.stderr.txt e baixar-cenas.stderr.txt: os dois downloads com tudo já no PC;
 * - dispositivos.txt e erro-*.stderr.txt: o `devices` e os erros (lidos nos testes do electron/blender.ts).
 * O que a conferência não produz (dois dispositivos, outra versão, texto em volta do array, o nome com
 * " (Display)", um download de verdade) é montado aqui a partir das saídas reais, no mesmo formato.
 */
function fixture(nome: string): string {
  return fs.readFileSync(path.join(import.meta.dirname, 'fixtures', nome), 'utf8');
}

/** A saída real com uma troca feita aqui (um caso que a conferência não produz), em texto de novo. */
function realCom(nome: string, mudar: (item: Record<string, unknown>) => void): string {
  const dados = JSON.parse(fixture(nome)) as Record<string, unknown>[];
  const item = dados[0];
  if (!item) throw new Error('a fixture real devia ter um item');
  mudar(item);
  return `${JSON.stringify(dados, null, 2)}\n`;
}

const infoDe = (item: Record<string, unknown>) => item.device_info as Record<string, unknown>;
const dispositivosDe = (item: Record<string, unknown>) => infoDe(item).compute_devices as Record<string, unknown>[];

/** Um elemento do array do `--json`, com o que o leitor usa; `mudar` troca o que o teste quer. */
function elemento(mudar: (e: Record<string, unknown>) => void = () => {}): Record<string, unknown> {
  const e: Record<string, unknown> = {
    timestamp: '2026-12-10T12:00:00',
    blender_version: { label: '4.5.0' },
    scene: { label: 'monster' },
    device_info: {
      device_type: 'CPU',
      compute_devices: [{ type: 'CPU', name: 'AMD Ryzen 7 5700X 8-Core Processor' }],
      num_cpu_threads: 16,
    },
    stats: { samples_per_minute: 112.43 },
  };
  mudar(e);
  return e;
}

const saida = (...itens: unknown[]) => JSON.stringify(itens, null, 2);
const cpu = (cena: CenaBlender = 'monster') => ({ cena, tipoDispositivo: 'CPU' as TipoDispositivo });

function erroDe(l: LeituraCena): string {
  if (l.ok) throw new Error('era pra dar erro');
  return l.erro;
}

function cenaDe(l: LeituraCena) {
  if (!l.ok) throw new Error(`era pra dar certo: ${l.erro}`);
  return l;
}

describe('normalizarNomeDispositivo', () => {
  it('tira o " (Display)", junta espaços e apara as pontas', () => {
    expect(normalizarNomeDispositivo('AMD Radeon RX 9060 XT (Display)')).toBe('AMD Radeon RX 9060 XT');
    expect(normalizarNomeDispositivo('  NVIDIA   GeForce\tRTX 3060  ')).toBe('NVIDIA GeForce RTX 3060');
    expect(normalizarNomeDispositivo(' AMD  Radeon RX 9060 XT  (Display) ')).toBe('AMD Radeon RX 9060 XT');
  });

  it('só tira o (Display) do fim', () => {
    expect(normalizarNomeDispositivo('Placa (Display) X')).toBe('Placa (Display) X');
  });
});

describe('lerSaidaBlender: saídas reais da conferência (v0.12.1)', () => {
  const HIP_JUNKSHOP = { cena: 'junkshop', tipoDispositivo: 'HIP' } as const;

  it('CPU no monster: todos os campos', () => {
    const l = cenaDe(lerSaidaBlender(fixture('saida-cpu-monster.txt'), cpu()));
    expect(l.cena).toEqual({
      cena: 'monster',
      amostrasPorMinuto: 91.2516230916888,
      versaoBlender: '4.5.0',
      tipoDispositivo: 'CPU',
      dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
      threadsCpu: 16,
      momento: '2026-12-12T15:40:30.261928+00:00',
    });
    expect(l.avisos).toEqual([]);
  });

  it('GPU no HIP, junkshop: o dispositivo é o do `device_info` (o `system_info` lista a CPU e a placa)', () => {
    const texto = fixture('saida-gpu-hip-junkshop.txt');
    const sistema = (JSON.parse(texto) as { system_info: { devices: unknown[] } }[])[0]?.system_info.devices;
    expect(sistema).toHaveLength(2);
    const l = cenaDe(lerSaidaBlender(texto, HIP_JUNKSHOP));
    expect(l.cena).toEqual({
      cena: 'junkshop',
      amostrasPorMinuto: 407.2984572163601,
      versaoBlender: '4.5.0',
      tipoDispositivo: 'HIP',
      dispositivo: 'AMD Radeon RX 9060 XT',
      threadsCpu: 16,
      momento: '2026-12-12T15:43:40.155939+00:00',
    });
    expect(l.avisos).toEqual([]);
  });

  it('a saída real só vale pra cena e pro dispositivo dela', () => {
    expect(erroDe(lerSaidaBlender(fixture('saida-cpu-monster.txt'), cpu('junkshop')))).toBe('O resultado não é da cena junkshop.');
    expect(erroDe(lerSaidaBlender(fixture('saida-cpu-monster.txt'), { cena: 'monster', tipoDispositivo: 'HIP' }))).toBe(
      'O teste rodou em CPU, e não em HIP.',
    );
    expect(erroDe(lerSaidaBlender(fixture('saida-gpu-hip-junkshop.txt'), { cena: 'junkshop', tipoDispositivo: 'OPTIX' }))).toBe(
      'O teste rodou em HIP, e não em OPTIX.',
    );
  });

  it('o nome com " (Display)" e espaço duplo (montado da saída real): sai normalizado', () => {
    const texto = realCom('saida-gpu-hip-junkshop.txt', (item) => {
      const [placa] = dispositivosDe(item);
      if (placa) placa.name = 'AMD Radeon RX 9060 XT  (Display)';
    });
    expect(texto).toContain('RX 9060 XT  (Display)');
    expect(cenaDe(lerSaidaBlender(texto, HIP_JUNKSHOP)).cena.dispositivo).toBe('AMD Radeon RX 9060 XT');
  });

  it('dois dispositivos (montado da saída real): o resultado não vale', () => {
    const texto = realCom('saida-gpu-hip-junkshop.txt', (item) => {
      const lista = dispositivosDe(item);
      lista.push({ ...lista[0], is_display: true });
    });
    expect(erroDe(lerSaidaBlender(texto, HIP_JUNKSHOP))).toBe('O teste usou mais de um dispositivo ao mesmo tempo: o resultado não vale.');
  });

  it('outra versão do Blender (montado da saída real)', () => {
    const texto = realCom('saida-cpu-monster.txt', (item) => {
      (item.blender_version as Record<string, unknown>).label = '4.2.0';
    });
    expect(erroDe(lerSaidaBlender(texto, cpu()))).toBe('O teste rodou no Blender 4.2.0; a bateria usa o 4.5.0.');
  });

  it('texto antes e depois do array, com CRLF (montado da saída real)', () => {
    const texto = `Warming up monster\r\nBenchmarking monster\r\n${fixture('saida-cpu-monster.txt').replace(/\n/g, '\r\n')}Benchmark finished.\r\n`;
    expect(texto).toContain('\r\n');
    expect(texto).not.toMatch(/[^\r]\n/);
    const l = cenaDe(lerSaidaBlender(texto, cpu()));
    expect(l.cena.amostrasPorMinuto).toBe(91.2516230916888);
    expect(l.cena.dispositivo).toBe('AMD Ryzen 7 5700X 8-Core Processor');
  });
});

describe('lerSaidaBlender: passo 1 (achar o array)', () => {
  const SEM = 'A saída do Blender não tem o resultado.';

  it('sem array, vazio ou JSON quebrado', () => {
    expect(erroDe(lerSaidaBlender('', cpu()))).toBe(SEM);
    expect(erroDe(lerSaidaBlender('Blender morreu', cpu()))).toBe(SEM);
    expect(erroDe(lerSaidaBlender('[ { "scene": ', cpu()))).toBe(SEM);
    expect(erroDe(lerSaidaBlender('] antes [', cpu()))).toBe(SEM);
    expect(erroDe(lerSaidaBlender('{"a": 1}', cpu()))).toBe(SEM);
  });

  it('do primeiro [ ao último ]: colchete no texto de antes estraga a leitura', () => {
    const texto = saida(elemento());
    expect(cenaDe(lerSaidaBlender(`antes\n${texto}\ndepois`, cpu())).cena.amostrasPorMinuto).toBe(112.43);
    expect(erroDe(lerSaidaBlender(`[progresso\n${texto}`, cpu()))).toBe(SEM);
  });

  it('array vazio', () => {
    expect(erroDe(lerSaidaBlender('[]', cpu()))).toBe(SEM);
  });
});

describe('lerSaidaBlender: passo 2 (a cena)', () => {
  it('nenhum elemento da cena esperada', () => {
    expect(erroDe(lerSaidaBlender(saida(elemento()), cpu('junkshop')))).toBe('O resultado não é da cena junkshop.');
    expect(erroDe(lerSaidaBlender(saida(1, 'x', null), cpu('classroom')))).toBe('O resultado não é da cena classroom.');
  });

  it('acha a cena entre outras', () => {
    const outra = elemento((e) => {
      e.scene = { label: 'junkshop' };
      e.stats = { samples_per_minute: 50 };
    });
    const l = cenaDe(lerSaidaBlender(saida(outra, elemento()), cpu('monster')));
    expect(l.cena.amostrasPorMinuto).toBe(112.43);
    expect(l.avisos).toEqual([]);
  });

  it('cena repetida no array: vale a última, sem aviso (a spec não define texto pra isso)', () => {
    const primeira = elemento((e) => (e.stats = { samples_per_minute: 90 }));
    const l = cenaDe(lerSaidaBlender(saida(primeira, elemento()), cpu()));
    expect(l.cena.amostrasPorMinuto).toBe(112.43);
    expect(l.avisos).toEqual([]);
    // A última vale mesmo quando é ela que está errada.
    const errada = elemento((e) => (e.blender_version = { label: '5.2.0' }));
    expect(erroDe(lerSaidaBlender(saida(elemento(), errada), cpu()))).toBe(
      'O teste rodou no Blender 5.2.0; a bateria usa o 4.5.0.',
    );
  });
});

describe('lerSaidaBlender: passos 3 a 6 (os erros, na ordem)', () => {
  it('versão: a do resultado e a da bateria', () => {
    const e = elemento((x) => (x.blender_version = { label: '5.2.0' }));
    expect(erroDe(lerSaidaBlender(saida(e), cpu()))).toBe('O teste rodou no Blender 5.2.0; a bateria usa o 4.5.0.');
  });

  it('versão vem antes do tipo de dispositivo', () => {
    const e = elemento((x) => {
      x.blender_version = { label: '4.2.0' };
      x.device_info = { device_type: 'HIP', compute_devices: [] };
    });
    expect(erroDe(lerSaidaBlender(saida(e), cpu()))).toMatch(/^O teste rodou no Blender 4\.2\.0;/);
  });

  it('tipo de dispositivo diferente', () => {
    expect(erroDe(lerSaidaBlender(saida(elemento()), { cena: 'monster', tipoDispositivo: 'OPTIX' }))).toBe(
      'O teste rodou em CPU, e não em OPTIX.',
    );
    const cuda = elemento((x) => ((x.device_info as Record<string, unknown>).device_type = 'CUDA'));
    expect(erroDe(lerSaidaBlender(saida(cuda), { cena: 'monster', tipoDispositivo: 'OPTIX' }))).toBe(
      'O teste rodou em CUDA, e não em OPTIX.',
    );
  });

  it('versão ou tipo ausentes: texto legível', () => {
    const semVersao = elemento((x) => delete x.blender_version);
    expect(erroDe(lerSaidaBlender(saida(semVersao), cpu()))).toBe('O teste rodou no Blender (sem versão); a bateria usa o 4.5.0.');
    const versaoNumero = elemento((x) => (x.blender_version = { label: 45 }));
    expect(erroDe(lerSaidaBlender(saida(versaoNumero), cpu()))).toBe('O teste rodou no Blender (sem versão); a bateria usa o 4.5.0.');
    const semTipo = elemento((x) => delete (x.device_info as Record<string, unknown>).device_type);
    expect(erroDe(lerSaidaBlender(saida(semTipo), cpu()))).toBe('O teste rodou em (sem tipo), e não em CPU.');
    const tipoVazio = elemento((x) => ((x.device_info as Record<string, unknown>).device_type = '  '));
    expect(erroDe(lerSaidaBlender(saida(tipoVazio), cpu()))).toBe('O teste rodou em (sem tipo), e não em CPU.');
  });

  it('tipo vem antes dos dispositivos', () => {
    const e = elemento((x) => (x.device_info = { device_type: 'HIP', compute_devices: [{}, {}] }));
    expect(erroDe(lerSaidaBlender(saida(e), cpu()))).toBe('O teste rodou em HIP, e não em CPU.');
  });

  it('dispositivos: 0, sem nome, mais de um', () => {
    const com = (lista: unknown) =>
      saida(elemento((x) => ((x.device_info as Record<string, unknown>).compute_devices = lista)));
    expect(erroDe(lerSaidaBlender(com([]), cpu()))).toBe('O resultado não diz em que dispositivo rodou.');
    expect(erroDe(lerSaidaBlender(com(undefined), cpu()))).toBe('O resultado não diz em que dispositivo rodou.');
    // Leitura do passo 5 (a letra da spec só fala de 0 itens): mais de 1 item → "mais de um
    // dispositivo"; 0 itens, ou o único item sem `name` texto que sobre depois de normalizar → "não diz".
    expect(erroDe(lerSaidaBlender(com([{ type: 'CPU' }]), cpu()))).toBe('O resultado não diz em que dispositivo rodou.');
    expect(erroDe(lerSaidaBlender(com([{ name: 7 }]), cpu()))).toBe('O resultado não diz em que dispositivo rodou.');
    expect(erroDe(lerSaidaBlender(com([{ name: '   ' }]), cpu()))).toBe('O resultado não diz em que dispositivo rodou.');
    expect(erroDe(lerSaidaBlender(com([{ name: ' (Display)' }]), cpu()))).toBe('O resultado não diz em que dispositivo rodou.');
    expect(erroDe(lerSaidaBlender(com([{ name: 'A' }, {}]), cpu()))).toBe(
      'O teste usou mais de um dispositivo ao mesmo tempo: o resultado não vale.',
    );
    expect(erroDe(lerSaidaBlender(com([{ name: 'A' }, { name: 'B' }]), cpu()))).toBe(
      'O teste usou mais de um dispositivo ao mesmo tempo: o resultado não vale.',
    );
  });

  it('dispositivos vêm antes das amostras', () => {
    const e = elemento((x) => {
      (x.device_info as Record<string, unknown>).compute_devices = [];
      x.stats = {};
    });
    expect(erroDe(lerSaidaBlender(saida(e), cpu()))).toBe('O resultado não diz em que dispositivo rodou.');
  });

  it('amostras por minuto: número finito > 0', () => {
    for (const v of [0, -5, '112', null, undefined]) {
      const e = elemento((x) => (x.stats = { samples_per_minute: v }));
      expect(erroDe(lerSaidaBlender(saida(e), cpu()))).toBe('O resultado não tem as amostras por minuto.');
    }
    const semStats = elemento((x) => delete x.stats);
    expect(erroDe(lerSaidaBlender(saida(semStats), cpu()))).toBe('O resultado não tem as amostras por minuto.');
    // JSON não tem Infinity: 1e999 vira Infinity no parse.
    const texto = saida(elemento()).replace('112.43', '1e999');
    expect(erroDe(lerSaidaBlender(texto, cpu()))).toBe('O resultado não tem as amostras por minuto.');
  });
});

describe('lerSaidaBlender: passo 7 (threads e momento)', () => {
  it('threads só quando inteiro > 0; momento só quando texto', () => {
    for (const t of [0, -2, 16.5, '16', null]) {
      const e = elemento((x) => {
        (x.device_info as Record<string, unknown>).num_cpu_threads = t;
        x.timestamp = 123;
      });
      const l = cenaDe(lerSaidaBlender(saida(e), cpu()));
      expect(l.cena).not.toHaveProperty('threadsCpu');
      expect(l.cena).not.toHaveProperty('momento');
    }
    const e = elemento((x) => ((x.device_info as Record<string, unknown>).num_cpu_threads = 128));
    expect(cenaDe(lerSaidaBlender(saida(e), cpu())).cena.threadsCpu).toBe(128);
  });

  it('campos desconhecidos são ignorados e nada lança', () => {
    const e = elemento((x) => {
      x.extra = { qualquer: [1, 2, 3] };
      (x.stats as Record<string, unknown>).outra = 'coisa';
    });
    expect(lerSaidaBlender(saida(e), cpu()).ok).toBe(true);
    for (const lixo of ['[null]', '[[1]]', '["x"]', '[{"scene": "monster"}]', '[{"scene": {"label": "monster"}}]']) {
      expect(() => lerSaidaBlender(lixo, cpu())).not.toThrow();
      expect(lerSaidaBlender(lixo, cpu()).ok).toBe(false);
    }
  });
});

/* ------------------------------------------------------------------ */
/* v0.12.1: as listas, a barra dos downloads e as fases de uma cena    */
/* ------------------------------------------------------------------ */

/**
 * Uma barra no formato que o launcher desenha no stderr (linha de 100 colunas, sem quebra de linha:
 * `N / TOTAL [--->____] P% V p/s`), pros downloads que a conferência não pegou (tudo já estava baixado).
 */
function barra(feitos: number, total: number, velocidade = '?'): string {
  const inicio = `${feitos} / ${total} [`;
  const fim = `] ${((feitos / total) * 100).toFixed(2)}% ${velocidade} p/s`;
  const largura = Math.max(0, 100 - inicio.length - fim.length);
  const cheio = Math.min(largura, Math.floor((largura * Math.min(feitos, total)) / total));
  const traco = cheio > 0 ? `${'-'.repeat(cheio - 1)}>` : '';
  return `${inicio}${traco}${'_'.repeat(largura - cheio)}${fim}`;
}

/** O texto lido de uma vez e aos pedaços do tamanho pedido (o pipe entrega pedaços de qualquer tamanho). */
function emPedacos(texto: string, tamanho: number): string[] {
  const pedacos: string[] = [];
  for (let i = 0; i < texto.length; i += tamanho) pedacos.push(texto.slice(i, i + tamanho));
  return pedacos;
}

function lerDownload(pedacos: readonly string[], antes: LeituraDownload = LEITURA_DOWNLOAD_VAZIA): LeituraDownload {
  return pedacos.reduce(lerPedacoDownload, antes);
}

/** O que importa da leitura (o `resto` muda com o corte dos pedaços). */
const semResto = ({ barras, ultima, locais }: LeituraDownload) => ({ barras, ultima, locais });

describe('lerLista (v0.12.1)', () => {
  it('blender list real: uma linha por versão, nome<TAB>bytes; o 4.5.0 já baixado vem com 0', () => {
    const itens = lerLista(fixture('lista-blender.txt'));
    expect(itens).toHaveLength(12);
    expect(itens[0]).toEqual({ nome: '5.3.0', bytes: 425_299_259 });
    expect(itens.find((i) => i.nome === '4.5.0')).toEqual({ nome: '4.5.0', bytes: 0 });
    expect(itens.at(-1)).toEqual({ nome: '3.6.0', bytes: 382_747_006 });
    expect(itens.filter((i) => i.bytes === 0).map((i) => i.nome)).toEqual(['4.5.0']);
  });

  it('scenes list real: as 3 cenas, todas já baixadas', () => {
    expect(lerLista(fixture('lista-cenas.txt'))).toEqual([
      { nome: 'monster', bytes: 0 },
      { nome: 'junkshop', bytes: 0 },
      { nome: 'classroom', bytes: 0 },
    ]);
  });

  it('CRLF, espaços nas pontas; fica de fora a linha sem TAB, sem nome ou sem bytes inteiros', () => {
    const texto = [
      'Fetching metadata...',
      ' monster \t 0 ',
      '\t5',
      'junkshop\t-1',
      'junkshop\t1.5',
      'junkshop\t12 MB',
      'junkshop\t',
      'junkshop\t99999999999999999999',
      'classroom\t352488041',
      '',
    ].join('\r\n');
    expect(lerLista(texto)).toEqual([
      { nome: 'monster', bytes: 0 },
      { nome: 'classroom', bytes: 352_488_041 },
    ]);
    expect(lerLista('')).toEqual([]);
  });
});

describe('bytesDasCenas, faltaPelasListas e prontoPelasListas (v0.12.1)', () => {
  /** As listas reais com o que falta baixar (bytes inventados: a conferência tinha tudo baixado). */
  const blenderFaltando = fixture('lista-blender.txt').replace('4.5.0\t0', '4.5.0\t399946398');
  const cenasFaltando = 'monster\t68394083\njunkshop\t0\nclassroom\t352488041\n';

  it('as listas reais: tudo baixado → pronto, nada faltando', () => {
    expect(bytesDasCenas(fixture('lista-cenas.txt'))).toEqual({ monster: 0, junkshop: 0, classroom: 0 });
    expect(faltaPelasListas(fixture('lista-blender.txt'), fixture('lista-cenas.txt'))).toEqual({ blender: false, cenas: false });
    expect(prontoPelasListas(fixture('lista-blender.txt'), fixture('lista-cenas.txt'))).toBe(true);
  });

  it('o que falta: o Blender, as cenas ou os dois; o download que parou nas cenas → só as cenas', () => {
    expect(faltaPelasListas(blenderFaltando, fixture('lista-cenas.txt'))).toEqual({ blender: true, cenas: false });
    expect(faltaPelasListas(fixture('lista-blender.txt'), cenasFaltando)).toEqual({ blender: false, cenas: true });
    expect(faltaPelasListas(blenderFaltando, cenasFaltando)).toEqual({ blender: true, cenas: true });
    // O Blender 4.5.0 baixou (o `blender list` real, com 0) e o download das cenas parou (cancelado ou sem
    // internet): faltam o junkshop e o classroom, com os tamanhos das barras reais do `scenes … download`.
    expect(fixture('baixar-cenas.stderr.txt')).toContain('0 / 76502876 [');
    expect(fixture('baixar-cenas.stderr.txt')).toContain('0 / 352488041 [');
    const parouNasCenas = 'monster\t0\njunkshop\t76502876\nclassroom\t352488041\n';
    expect(faltaPelasListas(fixture('lista-blender.txt'), parouNasCenas)).toEqual({ blender: false, cenas: true });
    expect(prontoPelasListas(fixture('lista-blender.txt'), parouNasCenas)).toBe(false);
  });

  it('falta o Blender, ou falta uma cena → false', () => {
    expect(blenderFaltando).toContain('4.5.0\t399946398');
    expect(prontoPelasListas(blenderFaltando, fixture('lista-cenas.txt'))).toBe(false);
    expect(bytesDasCenas(cenasFaltando)).toEqual({ monster: 68_394_083, junkshop: 0, classroom: 352_488_041 });
    expect(prontoPelasListas(fixture('lista-blender.txt'), cenasFaltando)).toBe(false);
    for (const cena of CENAS_BLENDER) {
      const umaFaltando = fixture('lista-cenas.txt').replace(`${cena}\t0`, `${cena}\t1`);
      expect(prontoPelasListas(fixture('lista-blender.txt'), umaFaltando), cena).toBe(false);
    }
  });

  it('saída que não dá pra ler, sem o 4.5.0 ou sem uma das cenas → null (não sei)', () => {
    const semVersao = fixture('lista-blender.txt').replace('4.5.0\t0\n', '');
    expect(faltaPelasListas(semVersao, fixture('lista-cenas.txt'))).toBeNull();
    expect(prontoPelasListas(semVersao, fixture('lista-cenas.txt'))).toBeNull();
    expect(prontoPelasListas('', fixture('lista-cenas.txt'))).toBeNull();
    expect(prontoPelasListas('ERROR: could not fetch metadata', fixture('lista-cenas.txt'))).toBeNull();
    for (const cena of CENAS_BLENDER) {
      const semCena = fixture('lista-cenas.txt').replace(`${cena}\t0\n`, '');
      expect(bytesDasCenas(semCena), cena).toBeNull();
      expect(faltaPelasListas(fixture('lista-blender.txt'), semCena), cena).toBeNull();
      expect(prontoPelasListas(fixture('lista-blender.txt'), semCena), cena).toBeNull();
    }
    // Faltar um item vale mais que o resto da lista dizer que algo falta: a saída não é a esperada.
    expect(faltaPelasListas(blenderFaltando, 'monster\t5\njunkshop\t0\n')).toBeNull();
    expect(prontoPelasListas(blenderFaltando, 'monster\t5\njunkshop\t0\n')).toBeNull();
  });

  it('nome repetido: vale a última linha; outra versão com 0 não conta', () => {
    expect(prontoPelasListas('4.5.0\t399946398\n4.5.0\t0\n', fixture('lista-cenas.txt'))).toBe(true);
    expect(prontoPelasListas('4.5.0\t0\n4.5.0\t399946398\n', fixture('lista-cenas.txt'))).toBe(false);
    expect(prontoPelasListas('5.2.0\t0\n4.5.0\t399946398\n', fixture('lista-cenas.txt'))).toBe(false);
  });
});

describe('lerPedacoDownload e bytesDoDownload: os downloads reais, com tudo já no PC (v0.12.1)', () => {
  it('Blender já baixado: a barra parada em 0 não conta e a etapa não tem bytes', () => {
    const texto = fixture('baixar-blender.stderr.txt');
    expect(texto).toContain('Blender version already available locally: 4.5.0\n0 / 399946398 [');
    const l = lerDownload([texto]);
    expect(semResto(l)).toEqual({ barras: [], ultima: null, locais: ['4.5.0'] });
    expect(bytesDoDownload(l, ['4.5.0'])).toBeNull();
    // Aos pedaços (até de 1 caractere), a leitura é a mesma, e nenhum pedaço dá bytes.
    for (const tamanho of [1, 2, 5, 17, 64]) {
      let parcial = LEITURA_DOWNLOAD_VAZIA;
      for (const pedaco of emPedacos(texto, tamanho)) {
        parcial = lerPedacoDownload(parcial, pedaco);
        expect(bytesDoDownload(parcial, ['4.5.0'])).toBeNull();
      }
      expect(semResto(parcial), String(tamanho)).toEqual(semResto(l));
    }
  });

  it('cenas já baixadas: as 3 linhas "already available locally" e as barras paradas em 0', () => {
    const texto = fixture('baixar-cenas.stderr.txt');
    // A linha da classroom vem colada no fim da barra (sem quebra de linha antes).
    expect(texto).toContain('0.00% ? p/sScene already available locally: classroom\n');
    const l = lerDownload([texto]);
    expect(semResto(l)).toEqual({ barras: [], ultima: null, locais: ['monster', 'junkshop', 'classroom'] });
    expect(bytesDoDownload(l, CENAS_BLENDER)).toBeNull();
    expect(bytesDoDownload(l, CENAS_BLENDER, { monster: 0, junkshop: 0, classroom: 0 })).toBeNull();
    for (const tamanho of [1, 3, 10, 41]) {
      expect(semResto(lerDownload(emPedacos(texto, tamanho))), String(tamanho)).toEqual(semResto(l));
    }
  });
});

describe('lerPedacoDownload e bytesDoDownload: baixando de verdade (montado no formato real, v0.12.1)', () => {
  const BLENDER = 399_946_398;
  const download = [0, 1_048_576, 52_428_800, 200_000_000, 399_000_000, BLENDER].map((n, i) => barra(n, BLENDER, i === 0 ? '?' : '5242880')).join('');

  it('Blender: os bytes e o total da barra mais recente', () => {
    let l = LEITURA_DOWNLOAD_VAZIA;
    const vistos: ({ bytes: number; total: number } | null)[] = [];
    for (const n of [0, 1_048_576, 52_428_800, BLENDER]) {
      l = lerPedacoDownload(l, barra(n, BLENDER, '5242880'));
      vistos.push(bytesDoDownload(l, ['4.5.0']));
    }
    expect(vistos).toEqual([
      null,
      { bytes: 1_048_576, total: BLENDER },
      { bytes: 52_428_800, total: BLENDER },
      { bytes: BLENDER, total: BLENDER },
    ]);
  });

  it('uma barra partida em qualquer ponto entre dois pedaços é lida no pedaço seguinte', () => {
    const inteiro = lerDownload([download]);
    expect(bytesDoDownload(inteiro, ['4.5.0'])).toEqual({ bytes: BLENDER, total: BLENDER });
    for (let corte = 1; corte < download.length; corte++) {
      const l = lerDownload([download.slice(0, corte), download.slice(corte)]);
      expect(semResto(l), `corte em ${corte}`).toEqual(semResto(inteiro));
    }
    // Um caractere por vez: os bytes nunca voltam e terminam no total.
    let l = LEITURA_DOWNLOAD_VAZIA;
    let antes = 0;
    for (const c of download) {
      l = lerPedacoDownload(l, c);
      const p = bytesDoDownload(l, ['4.5.0']);
      if (p) {
        expect(p.bytes).toBeGreaterThanOrEqual(antes);
        antes = p.bytes;
      }
    }
    expect(antes).toBe(BLENDER);
  });

  it('o pedaço que termina no meio do número: nada de barra pela metade', () => {
    // "52428800 / 399946398 [" partido em "5242" + "8800 / 3999" + "46398 [": só a barra inteira conta.
    let l = lerPedacoDownload(LEITURA_DOWNLOAD_VAZIA, `${barra(1_048_576, BLENDER)}5242`);
    expect(bytesDoDownload(l, ['4.5.0'])).toEqual({ bytes: 1_048_576, total: BLENDER });
    l = lerPedacoDownload(l, '8800 / 3999');
    expect(bytesDoDownload(l, ['4.5.0'])).toEqual({ bytes: 1_048_576, total: BLENDER });
    l = lerPedacoDownload(l, '46398 [___] 13.11% 5242880 p/s');
    expect(bytesDoDownload(l, ['4.5.0'])).toEqual({ bytes: 52_428_800, total: BLENDER });
  });

  it('o resto guardado entre pedaços tem teto, e um número cortado no começo dele não faz a barra voltar', () => {
    const l = lerPedacoDownload(lerPedacoDownload(LEITURA_DOWNLOAD_VAZIA, barra(52_428_800, BLENDER)), 'x'.repeat(10_000));
    expect(l.resto.length).toBeLessThanOrEqual(256);
    expect(lerPedacoDownload(l, '428800 / 399946398 [').barras).toEqual([{ total: BLENDER, feitos: 52_428_800 }]);
  });

  it('a barra que passa do total (como a do render, "112 / 100") fica no total', () => {
    const l = lerDownload([barra(50, 100), barra(112, 100)]);
    expect(bytesDoDownload(l, ['x'])).toEqual({ bytes: 100, total: 100 });
  });

  it('"already available locally" partido entre dois pedaços conta quando a linha fecha', () => {
    let l = lerPedacoDownload(LEITURA_DOWNLOAD_VAZIA, 'Blender version already available loc');
    expect(l.locais).toEqual([]);
    l = lerPedacoDownload(l, 'ally: 4.5');
    expect(l.locais).toEqual([]);
    l = lerPedacoDownload(l, '.0\r\n');
    expect(l.locais).toEqual(['4.5.0']);
    // O item já estava no PC: nem uma barra que andasse vira bytes.
    expect(bytesDoDownload(lerPedacoDownload(l, barra(10, BLENDER)), ['4.5.0'])).toBeNull();
  });
});

describe('bytesDoDownload: a etapa das cenas inteira, com os tamanhos do scenes list (v0.12.1)', () => {
  // Tamanhos inventados (a conferência tinha as 3 cenas baixadas e a lista dizia 0 pra todas).
  const MONSTER = 68_394_083;
  const JUNKSHOP = 76_502_876;
  const CLASSROOM = 352_488_041;
  const TODAS = { monster: MONSTER, junkshop: JUNKSHOP, classroom: CLASSROOM };

  it('as terminadas mais a barra da vez, sobre a soma das que faltam', () => {
    let l = lerPedacoDownload(LEITURA_DOWNLOAD_VAZIA, barra(0, MONSTER) + barra(30_000_000, MONSTER));
    expect(bytesDoDownload(l, CENAS_BLENDER, TODAS)).toEqual({ bytes: 30_000_000, total: MONSTER + JUNKSHOP + CLASSROOM });
    l = lerPedacoDownload(l, barra(MONSTER, MONSTER) + barra(0, JUNKSHOP) + barra(1_000, JUNKSHOP));
    expect(bytesDoDownload(l, CENAS_BLENDER, TODAS)).toEqual({ bytes: MONSTER + 1_000, total: MONSTER + JUNKSHOP + CLASSROOM });
    l = lerPedacoDownload(l, barra(JUNKSHOP, JUNKSHOP) + barra(CLASSROOM, CLASSROOM));
    expect(bytesDoDownload(l, CENAS_BLENDER, TODAS)).toEqual({ bytes: MONSTER + JUNKSHOP + CLASSROOM, total: MONSTER + JUNKSHOP + CLASSROOM });
    // Sem os tamanhos, a barra da vez sozinha.
    expect(bytesDoDownload(l, CENAS_BLENDER)).toEqual({ bytes: CLASSROOM, total: CLASSROOM });
  });

  it('a cena que já estava no PC fica fora do total, e a barra dela (parada em 0) não conta', () => {
    const tamanhos = { monster: MONSTER, junkshop: 0, classroom: CLASSROOM };
    const texto = `Scene already available locally: junkshop\n${barra(0, JUNKSHOP)}${barra(MONSTER, MONSTER)}${barra(100_000, CLASSROOM)}`;
    expect(bytesDoDownload(lerDownload([texto]), CENAS_BLENDER, tamanhos)).toEqual({ bytes: MONSTER + 100_000, total: MONSTER + CLASSROOM });
  });

  it('a cena que a lista dava como faltando e o download diz que já estava no PC sai do total', () => {
    const texto = `Scene already available locally: monster\n${barra(100_000, CLASSROOM)}`;
    expect(bytesDoDownload(lerDownload([texto]), CENAS_BLENDER, TODAS)).toEqual({ bytes: 100_000, total: JUNKSHOP + CLASSROOM });
  });

  it('tamanhos que não servem (faltou uma cena, número estranho) ou barra que não casa: a barra da vez', () => {
    const l = lerDownload([barra(1_000, CLASSROOM)]);
    const daBarra = { bytes: 1_000, total: CLASSROOM };
    expect(bytesDoDownload(l, CENAS_BLENDER, { monster: MONSTER, junkshop: JUNKSHOP })).toEqual(daBarra);
    expect(bytesDoDownload(l, CENAS_BLENDER, { ...TODAS, monster: -1 })).toEqual(daBarra);
    expect(bytesDoDownload(l, CENAS_BLENDER, { ...TODAS, monster: 1.5 })).toEqual(daBarra);
    expect(bytesDoDownload(l, CENAS_BLENDER, null)).toEqual(daBarra);
    // A lista diz outros tamanhos (o launcher mudou): nenhuma barra casa, vale a barra da vez.
    expect(bytesDoDownload(l, CENAS_BLENDER, { monster: 1, junkshop: 2, classroom: 3 })).toEqual(daBarra);
    // A lista diz que nada falta, mas uma barra anda: vale a barra da vez.
    expect(bytesDoDownload(l, CENAS_BLENDER, { monster: 0, junkshop: 0, classroom: 0 })).toEqual(daBarra);
  });

  it('nenhuma barra andou: ainda sem bytes', () => {
    expect(bytesDoDownload(lerDownload([barra(0, MONSTER)]), CENAS_BLENDER, TODAS)).toBeNull();
    expect(bytesDoDownload(LEITURA_DOWNLOAD_VAZIA, CENAS_BLENDER, TODAS)).toBeNull();
  });
});

describe('lerPedacoFases (v0.12.1)', () => {
  const lerFases = (pedacos: readonly string[], cena: CenaBlender = 'monster'): LeituraFases =>
    pedacos.reduce((l, p) => lerPedacoFases(l, p, cena), LEITURA_FASES_VAZIA);
  const fases = ({ aquecendo, renderizando }: LeituraFases) => ({ aquecendo, renderizando });

  it('stderr real do monster na CPU: "Warming up monster" e depois "Benchmarking monster", antes da barra', () => {
    const texto = fixture('saida-cpu-monster.stderr.txt');
    expect(texto.startsWith('Warming up monster\nBenchmarking monster\n0 / 100 [')).toBe(true);
    expect(fases(lerFases([texto]))).toEqual({ aquecendo: true, renderizando: true });
    expect(fases(lerFases(['Warming up monster\n']))).toEqual({ aquecendo: true, renderizando: false });
    // Aos pedaços de qualquer tamanho, o mesmo; o resto guardado tem teto.
    for (const tamanho of [1, 2, 7, 19, 4096]) {
      const l = lerFases(emPedacos(texto, tamanho));
      expect(fases(l), String(tamanho)).toEqual({ aquecendo: true, renderizando: true });
      expect(l.resto.length).toBeLessThanOrEqual(64);
    }
  });

  it('erro real de placa que não existe: aqueceu e morreu antes de renderizar', () => {
    expect(fases(lerFases([fixture('erro-placa-inexistente.stderr.txt')]))).toEqual({ aquecendo: true, renderizando: false });
  });

  it('só contam as linhas da própria cena', () => {
    const texto = fixture('saida-cpu-monster.stderr.txt');
    expect(fases(lerFases([texto], 'junkshop'))).toEqual({ aquecendo: false, renderizando: false });
    expect(fases(lerFases(['Warming up monsterX\nBenchmarking monsters\n']))).toEqual({ aquecendo: false, renderizando: false });
  });

  it('o nome partido no fim do pedaço só conta quando chega o resto da linha', () => {
    let l = lerPedacoFases(LEITURA_FASES_VAZIA, 'Warming up mon', 'monster');
    expect(fases(l)).toEqual({ aquecendo: false, renderizando: false });
    l = lerPedacoFases(l, 'ster', 'monster');
    expect(fases(l)).toEqual({ aquecendo: false, renderizando: false });
    l = lerPedacoFases(l, '\r\nBench', 'monster');
    expect(fases(l)).toEqual({ aquecendo: true, renderizando: false });
    l = lerPedacoFases(l, 'marking monster\n0 / 100 [', 'monster');
    expect(fases(l)).toEqual({ aquecendo: true, renderizando: true });
  });
});
