import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lerSaidaBlender, normalizarNomeDispositivo, type LeituraCena } from './saidaLauncher';
import type { CenaBlender, TipoDispositivo } from './tipos';

/**
 * Fixtures SINTÉTICAS (montadas a partir da seção 2 da spec, sem rodar o launcher de verdade; viram
 * reais na conferência no PC de casa, seção 13):
 * - saida-cpu-monster.txt: uma cena na CPU, com os campos que o leitor ignora;
 * - saida-gpu-hip-junkshop.txt: GPU no HIP, com `is_display` e " (Display)" (e espaço duplo) no nome;
 * - saida-dois-dispositivos.txt: duas placas na mesma cena;
 * - saida-versao-errada.txt: Blender 4.2.0;
 * - saida-progresso-e-json.txt: texto antes e depois do array (CRLF).
 */
function fixture(nome: string): string {
  return fs.readFileSync(path.join(import.meta.dirname, 'fixtures', nome), 'utf8');
}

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

describe('lerSaidaBlender: fixtures sintéticas', () => {
  it('CPU no monster: todos os campos', () => {
    const l = cenaDe(lerSaidaBlender(fixture('saida-cpu-monster.txt'), cpu()));
    expect(l.cena).toEqual({
      cena: 'monster',
      amostrasPorMinuto: 112.43,
      versaoBlender: '4.5.0',
      tipoDispositivo: 'CPU',
      dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
      threadsCpu: 16,
      momento: '2026-12-10T12:00:00',
    });
    expect(l.avisos).toEqual([]);
  });

  it('GPU HIP no junkshop: nome sem " (Display)" e sem espaço duplo', () => {
    const l = cenaDe(lerSaidaBlender(fixture('saida-gpu-hip-junkshop.txt'), { cena: 'junkshop', tipoDispositivo: 'HIP' }));
    expect(l.cena.dispositivo).toBe('AMD Radeon RX 9060 XT');
    expect(l.cena.tipoDispositivo).toBe('HIP');
    expect(l.cena.amostrasPorMinuto).toBe(1667.75);
    expect(l.cena.cena).toBe('junkshop');
  });

  it('dois dispositivos: o resultado não vale', () => {
    expect(
      erroDe(lerSaidaBlender(fixture('saida-dois-dispositivos.txt'), { cena: 'classroom', tipoDispositivo: 'OPTIX' })),
    ).toBe('O teste usou mais de um dispositivo ao mesmo tempo: o resultado não vale.');
  });

  it('versão errada', () => {
    expect(erroDe(lerSaidaBlender(fixture('saida-versao-errada.txt'), cpu()))).toBe(
      'O teste rodou no Blender 4.2.0; a bateria usa o 4.5.0.',
    );
  });

  it('texto antes e depois do array (CRLF)', () => {
    const texto = fixture('saida-progresso-e-json.txt');
    expect(texto).toContain('\r\n');
    expect(texto).not.toMatch(/[^\r]\n/);
    const l = cenaDe(lerSaidaBlender(texto, { cena: 'classroom', tipoDispositivo: 'OPTIX' }));
    expect(l.cena.amostrasPorMinuto).toBe(987.65);
    expect(l.cena.dispositivo).toBe('NVIDIA GeForce RTX 3060');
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
