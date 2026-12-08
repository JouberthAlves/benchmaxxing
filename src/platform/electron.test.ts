import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Perfil, Rodada } from '../domain/tipos';
import { conferirFimBench, conferirProgresso, criarPlataformaElectron } from './electron';
import type { PonteBenchmaxxing } from './ponte';

function perfilValido(): Perfil {
  return {
    versao: 1,
    iniciais: 'JBA',
    boasVindasConcluida: true,
    jogos: [],
    specs: {
      cpu: { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: {} },
      gpu: { tipo: 'gpu', nome: 'Radeon RX 9060 XT 16 GB', detalhes: {} },
      placa: null,
      fonte: null,
      ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
      armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000 }],
    },
  };
}

function rodadaValida(): Rodada {
  return {
    id: '0f8e2c1a-1111-4222-8333-944455556666',
    data: '2026-11-22T21:30:05-03:00',
    nome: 'Rodada 1',
    condicoes: {
      gabineteFechado: true,
      planoEnergia: 'Alto desempenho',
      versaoDriverGpu: '',
      perfilBios: '',
      programasFechados: true,
    },
    resultados: [{ bench: 'cpuz', origem: 'digitado', valores: { multi: 6040, single: 641 } }],
    completa: false,
    jogos: [],
  };
}

function ponteFalsa(mudar: Partial<PonteBenchmaxxing> = {}): PonteBenchmaxxing {
  return {
    lerPerfil: async () => null,
    salvarPerfil: async () => undefined,
    listarRodadas: async () => [],
    salvarRodada: async () => undefined,
    excluirRodada: async () => undefined,
    abrirPastaRodada: async () => undefined,
    lerSpecsDoPc: async () => ({ specs: null, windows: null }),
    abrirSiteOficial: async () => undefined,
    escolherPasta: async () => null,
    procurarArquivos: async () => [],
    lerArquivoAchado: async () => new Uint8Array(),
    abrirPastaDoPrograma: async () => undefined,
    estadoBenchs: async () => ({ blender: false, furmark: false, rodando: false }),
    baixarBlender: async () => ({ ok: true }),
    executarBench: async () => ({ ok: false, erro: 'teste' }),
    cancelarBench: async () => undefined,
    aoProgressoBench: () => () => undefined,
    ...mudar,
  };
}

describe('criarPlataformaElectron', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('perfil válido vindo da ponte passa', async () => {
    const plataforma = criarPlataformaElectron(ponteFalsa({ lerPerfil: async () => perfilValido() }));
    expect(await plataforma.lerPerfil()).toMatchObject({ versao: 1, iniciais: 'JBA' });
  });

  it('perfil inválido vindo da ponte vira null', async () => {
    const plataforma = criarPlataformaElectron(
      ponteFalsa({ lerPerfil: async () => ({ ...perfilValido(), iniciais: 'J1' }) }),
    );
    expect(await plataforma.lerPerfil()).toBeNull();
    expect(await criarPlataformaElectron(ponteFalsa({ lerPerfil: async () => 'perfil' })).lerPerfil()).toBeNull();
  });

  it('erro da ponte ao salvar não derruba e o perfil fica em memória', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        lerPerfil: async () => {
          throw new Error('sem banco');
        },
        salvarPerfil: async () => {
          throw new Error('sem banco');
        },
      }),
    );
    await expect(plataforma.salvarPerfil(perfilValido())).resolves.toBeUndefined();
    expect(await plataforma.lerPerfil()).toMatchObject({ iniciais: 'JBA' });
  });

  it('salvar manda o perfil com a versão do formato', async () => {
    const salvarPerfil = vi.fn(async () => undefined);
    const plataforma = criarPlataformaElectron(ponteFalsa({ salvarPerfil }));
    const semVersao = perfilValido();
    delete semVersao.versao;
    await plataforma.salvarPerfil(semVersao);
    expect(salvarPerfil).toHaveBeenCalledWith(expect.objectContaining({ versao: 1 }));
  });

  it('é o desktop: dados reais por padrão e arquivo guardado de verdade', async () => {
    const plataforma = criarPlataformaElectron(ponteFalsa());
    expect(plataforma.tipo).toBe('desktop');
    expect(typeof plataforma.abrirPastaRodada).toBe('function');
    const lido = await plataforma.lerArquivo(new File(['x'], 'sensores.csv'));
    expect(lido).toEqual({ nome: 'sensores.csv', tamanhoBytes: 1, bytes: new Uint8Array([120]), exemplo: false });
  });

  it('listarRodadas descarta o que não é rodada (o renderer não confia na ponte)', async () => {
    const plataforma = criarPlataformaElectron(
      ponteFalsa({ listarRodadas: async () => [rodadaValida(), { ...rodadaValida(), id: '../fora' }, 'x'] }),
    );
    expect((await plataforma.listarRodadas()).map((r) => r.nome)).toEqual(['Rodada 1']);
    expect(await criarPlataformaElectron(ponteFalsa({ listarRodadas: async () => null })).listarRodadas()).toEqual([]);
  });

  it('peças lidas do PC: confere, casa com a base e lê uma vez só', async () => {
    const lerSpecsDoPc = vi.fn(async () => ({
      specs: {
        ...perfilValido().specs,
        cpu: { tipo: 'cpu' as const, nome: 'AMD Ryzen 7 5700X 8-Core Processor', detalhes: {} },
      },
      windows: 'Windows 11 Pro (10.0.26300)',
    }));
    const plataforma = criarPlataformaElectron(ponteFalsa({ lerSpecsDoPc }));
    expect((await plataforma.lerSpecsDoPc())?.cpu.nome).toBe('Ryzen 7 5700X');
    expect(await plataforma.versaoDoWindows()).toBe('Windows 11 Pro (10.0.26300)');
    expect(lerSpecsDoPc).toHaveBeenCalledTimes(1);
  });

  it('peças em formato estranho ou leitura que falha viram null', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const estranho = criarPlataformaElectron(ponteFalsa({ lerSpecsDoPc: async () => ({ specs: { cpu: 1 }, windows: null }) }));
    expect(await estranho.lerSpecsDoPc()).toBeNull();
    const falha = criarPlataformaElectron(
      ponteFalsa({
        lerSpecsDoPc: async () => {
          throw new Error('sem PowerShell');
        },
      }),
    );
    expect(await falha.lerSpecsDoPc()).toBeNull();
    expect(await falha.versaoDoWindows()).toBeNull();
  });

  it('leitura que voltou sem peças não fica guardada (a próxima tenta de novo); a versão do Windows fica', async () => {
    const lerSpecsDoPc = vi
      .fn<() => Promise<{ specs: unknown; windows: string | null }>>()
      .mockResolvedValueOnce({ specs: null, windows: 'Windows 11 Pro (10.0.26300)' })
      .mockResolvedValueOnce({ specs: perfilValido().specs, windows: 'Windows 11 Pro (10.0.26300)' });
    const plataforma = criarPlataformaElectron(ponteFalsa({ lerSpecsDoPc }));
    expect(await plataforma.lerSpecsDoPc()).toBeNull();
    // A versão do Windows já veio na leitura que falhou: não roda o PowerShell de novo por ela.
    expect(await plataforma.versaoDoWindows()).toBe('Windows 11 Pro (10.0.26300)');
    expect(lerSpecsDoPc).toHaveBeenCalledTimes(1);
    expect(await plataforma.lerSpecsDoPc()).not.toBeNull();
    expect(lerSpecsDoPc).toHaveBeenCalledTimes(2);
    await plataforma.lerSpecsDoPc();
    expect(lerSpecsDoPc).toHaveBeenCalledTimes(2);
  });
});

describe('criarPlataformaElectron · arquivos achados (v0.8.0)', () => {
  const achado = {
    caminho: 'C:\\Users\\x\\Documents\\logs\\log_bateria.CSV',
    nome: 'log_bateria.CSV',
    modificadoEm: '2026-11-26T22:01:00.000Z',
    tamanho: 10,
  };

  it('o arquivo achado vira File com os bytes, e ao salvar vai pelo caminho (não pelo File)', async () => {
    const salvar = vi.fn(async () => undefined);
    const plataforma = criarPlataformaElectron(
      ponteFalsa({ lerArquivoAchado: async () => new TextEncoder().encode('Date,Time\n'), salvarRodada: salvar }),
    );
    const arquivo = await plataforma.lerArquivoAchado?.(achado);
    if (!arquivo) throw new Error('sem arquivo');
    expect(arquivo.name).toBe('log_bateria.CSV');
    expect(new TextDecoder().decode(new Uint8Array(await arquivo.arrayBuffer()))).toBe('Date,Time\n');
    const solto = new File(['x'], 'solto.txt');
    await plataforma.salvarRodada(rodadaValida(), [
      { chave: 'hwinfo', arquivo },
      { chave: 'crystaldiskmark', arquivo: solto },
    ]);
    expect(salvar).toHaveBeenCalledWith(rodadaValida(), [
      { chave: 'hwinfo', caminhoAchado: achado.caminho },
      { chave: 'crystaldiskmark', arquivo: solto },
    ]);
  });

  it('leitura do achado que não devolve bytes é erro', async () => {
    const plataforma = criarPlataformaElectron(ponteFalsa({ lerArquivoAchado: async () => 'texto' }));
    await expect(plataforma.lerArquivoAchado?.(achado)).rejects.toThrow();
  });

  it('a procura passa pela conferência (o renderer não confia na ponte)', async () => {
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        procurarArquivos: async () => [
          { teste: 'hwinfo', pasta: 'Documentos\\logs', arquivos: [achado] },
          { teste: 'hwinfo', pasta: 'repetido', arquivos: [achado] },
          { teste: 'cinebench2024', pasta: 'x', arquivos: [achado] },
          { teste: 'furmark2', pasta: 'x', arquivos: [{ ...achado, tamanho: -1 }] },
          { teste: 'cyberpunk', pasta: 'x', arquivos: [achado, { ...achado, nome: 'frames.csv' }, { ...achado, nome: 'demais' }] },
          'lixo',
        ],
      }),
    );
    const grupos = await plataforma.procurarArquivos?.({ desde: '2026-11-26T20:00:00.000Z' });
    expect(grupos?.map((g) => g.teste)).toEqual(['hwinfo', 'cyberpunk']);
    expect(grupos?.[0]?.pasta).toBe('Documentos\\logs');
    expect(grupos?.[1]?.arquivos).toHaveLength(2);
    expect(await criarPlataformaElectron(ponteFalsa({ procurarArquivos: async () => 'x' })).procurarArquivos?.({ desde: '' })).toEqual([]);
  });

  it('pasta escolhida: só texto que não é vazio', async () => {
    expect(await criarPlataformaElectron(ponteFalsa({ escolherPasta: async () => 'D:\\logs' })).escolherPasta?.()).toBe('D:\\logs');
    expect(await criarPlataformaElectron(ponteFalsa({ escolherPasta: async () => 42 })).escolherPasta?.()).toBeNull();
    expect(await criarPlataformaElectron(ponteFalsa({ escolherPasta: async () => null })).escolherPasta?.()).toBeNull();
  });
});

describe('testes automáticos (v0.9.0)', () => {
  const resultado = {
    bench: 'blenderCpu',
    origem: 'executado',
    valores: { pontuacao: 210.23 },
    blender: { backend: 'CPU', versao: '4.5.0', dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor' },
  };

  it('aceita o resultado do Blender com a série junto', () => {
    const fim = conferirFimBench({ ok: true, resultado, serie: [] });
    expect(fim.ok).toBe(true);
    if (fim.ok) expect(fim.resultado?.blender?.backend).toBe('CPU');
  });

  it('recusa resultado sem a medição do Blender ou com origem errada', () => {
    expect(conferirFimBench({ ok: true, resultado: { ...resultado, blender: undefined } }).ok).toBe(false);
    expect(conferirFimBench({ ok: true, resultado: { ...resultado, origem: 'digitado' } }).ok).toBe(false);
  });

  it('erro vira mensagem curta; resposta estranha não estoura', () => {
    expect(conferirFimBench({ ok: false, erro: 'x'.repeat(500) })).toEqual({ ok: false, erro: 'x'.repeat(300) });
    expect(conferirFimBench(null)).toEqual({ ok: false, erro: 'O teste terminou sem resposta.' });
  });

  it('progresso: fração fora de 0 a 1 é ignorada', () => {
    expect(conferirProgresso({ id: 'blender', texto: 'Baixando', fracao: 2 })).toEqual({ id: 'blender', texto: 'Baixando' });
    expect(conferirProgresso({ id: 1 })).toBeNull();
  });
});
