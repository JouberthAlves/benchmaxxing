import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Perfil, Rodada } from '../domain/tipos';
import {
  conferirCondicoes,
  conferirFimExportar,
  conferirFimFurmark,
  conferirStatusFurmark,
  criarPlataformaElectron,
  ERRO_EXPORTAR,
} from './electron';
import { ERRO_FURMARK, type PonteBenchmaxxing } from './ponte';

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
    furmarkStatus: async () => ({ instalado: false, caminho: null }),
    rodarFurmark: async () => ({ ok: false, cancelado: true }),
    cancelarFurmark: async () => undefined,
    lerCondicoes: async () => ({ planoEnergia: null, driverGpu: null }),
    exportarPdf: async () => ({ ok: false, cancelado: true }),
    exportarMd: async () => ({ ok: false, cancelado: true }),
    relatorioPronto: async () => undefined,
    abrirFonteFps: async () => undefined,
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

describe('FurMark 2 rodando pelo app (v0.9.1)', () => {
  const scores = {
    caminho: 'C:\\Program Files\\Geeks3D\\FurMark2_x64\\_scores.csv',
    nome: '_scores.csv',
    modificadoEm: '2026-12-08T20:00:00.000Z',
    tamanho: 300,
  };

  it('status: só "instalado" de verdade passa', () => {
    const exe = 'C:\\Program Files\\Geeks3D\\FurMark2_x64\\furmark.exe';
    expect(conferirStatusFurmark({ instalado: true, caminho: exe })).toEqual({ instalado: true, caminho: exe });
    expect(conferirStatusFurmark({ instalado: 'sim' })).toEqual({ instalado: false, caminho: null });
    expect(conferirStatusFurmark(null)).toEqual({ instalado: false, caminho: null });
  });

  it('fim: concluído com o _scores.csv; cancelado sem mensagem; o resto vira a mensagem simples', () => {
    expect(conferirFimFurmark({ ok: true, arquivo: scores })).toEqual({ ok: true, arquivo: scores });
    expect(conferirFimFurmark({ ok: true, arquivo: { ...scores, tamanho: -1 } })).toEqual({ ok: false, erro: ERRO_FURMARK });
    expect(conferirFimFurmark({ ok: false, cancelado: true })).toEqual({ ok: false, cancelado: true });
    expect(conferirFimFurmark({ ok: false })).toEqual({ ok: false, erro: ERRO_FURMARK });
    expect(conferirFimFurmark('x')).toEqual({ ok: false, erro: ERRO_FURMARK });
    expect(ERRO_FURMARK).toBe('O FurMark fechou sem gravar a pontuação. Rode de novo ou solte o arquivo.');
  });

  it('a plataforma repassa o comando e não estoura se a ponte falhar', async () => {
    let cancelou = false;
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        furmarkStatus: async () => {
          throw new Error('ipc');
        },
        rodarFurmark: async () => ({ ok: true, arquivo: scores }),
        cancelarFurmark: async () => {
          cancelou = true;
        },
      }),
    );
    expect(await plataforma.furmarkStatus?.()).toEqual({ instalado: false, caminho: null });
    expect(await plataforma.rodarFurmark?.()).toEqual({ ok: true, arquivo: scores });
    await plataforma.cancelarFurmark?.();
    expect(cancelou).toBe(true);

    // O cancelar recusado pelo processo principal não vira rejeição sem tratamento no renderer.
    const recusa = criarPlataformaElectron(
      ponteFalsa({
        cancelarFurmark: async () => {
          throw new Error('ipc');
        },
      }),
    );
    await expect(recusa.cancelarFurmark?.()).resolves.toBeUndefined();
  });
});

describe('condições lidas do Windows (v0.9.1)', () => {
  it('confere: texto curto passa, o resto vira null', () => {
    expect(conferirCondicoes({ planoEnergia: 'Desempenho Máximo', driverGpu: 'AMD Software 26.11.2' })).toEqual({
      planoEnergia: 'Desempenho Máximo',
      driverGpu: 'AMD Software 26.11.2',
    });
    expect(conferirCondicoes({ planoEnergia: '  ', driverGpu: 'x'.repeat(101) })).toEqual({ planoEnergia: null, driverGpu: null });
    expect(conferirCondicoes({ planoEnergia: 3, driverGpu: null })).toEqual({ planoEnergia: null, driverGpu: null });
    expect(conferirCondicoes('x')).toEqual({ planoEnergia: null, driverGpu: null });
  });

  it('lê de novo a cada chamada e não estoura se a ponte falhar', async () => {
    let chamadas = 0;
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        lerCondicoes: async () => {
          chamadas++;
          return { planoEnergia: 'Equilibrado', driverGpu: 'NVIDIA 566.14' };
        },
      }),
    );
    expect(await plataforma.lerCondicoesDoPc?.()).toEqual({ planoEnergia: 'Equilibrado', driverGpu: 'NVIDIA 566.14' });
    await plataforma.lerCondicoesDoPc?.();
    expect(chamadas).toBe(2);

    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const falha = criarPlataformaElectron(
      ponteFalsa({
        lerCondicoes: async () => {
          throw new Error('ipc');
        },
      }),
    );
    expect(await falha.lerCondicoesDoPc?.()).toEqual({ planoEnergia: null, driverGpu: null });
    aviso.mockRestore();
  });
});

describe('exportar (v0.10.0)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('conferirFimExportar: ok, cancelado e erro curto; o resto vira o erro padrão', () => {
    expect(conferirFimExportar({ ok: true, caminho: 'C:/x.pdf' })).toEqual({ ok: true });
    expect(conferirFimExportar({ ok: false, cancelado: true })).toEqual({ ok: false, cancelado: true });
    expect(conferirFimExportar({ ok: false, erro: 'x'.repeat(400) })).toEqual({ ok: false, erro: 'x'.repeat(300) });
    expect(conferirFimExportar(null)).toEqual({ ok: false, erro: ERRO_EXPORTAR });
    expect(conferirFimExportar({ ok: 'sim' })).toEqual({ ok: false, erro: ERRO_EXPORTAR });
  });

  it('o PDF manda só a rodada e a marca de exemplo; o .md, só o texto', async () => {
    const pedidos: unknown[] = [];
    const textos: unknown[] = [];
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        exportarPdf: async (p) => {
          pedidos.push(p);
          return { ok: true };
        },
        exportarMd: async (t) => {
          textos.push(t);
          return { ok: true };
        },
      }),
    );
    const pedidoComSobra = { rodadaId: 'r2', exemplo: true, caminho: 'C:/Windows/x.pdf' };
    expect(await plataforma.exportarPdf(pedidoComSobra)).toEqual({ ok: true });
    expect(pedidos).toEqual([{ rodadaId: 'r2', exemplo: true }]);
    expect(await plataforma.exportarMarkdown('# oi', 'C:/Windows/x.md')).toEqual({ ok: true });
    expect(textos).toEqual(['# oi']);
  });

  it('erro da ponte vira o erro padrão (sem a mensagem crua do IPC)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        exportarPdf: async () => {
          throw new Error("Error invoking remote method 'benchmaxxing:exportar:pdf': C:/Users/fulano");
        },
        exportarMd: async () => {
          throw new Error('falhou');
        },
      }),
    );
    expect(await plataforma.exportarPdf({ rodadaId: 'r1', exemplo: false })).toEqual({ ok: false, erro: ERRO_EXPORTAR });
    expect(await plataforma.exportarMarkdown('x', 'a.md')).toEqual({ ok: false, erro: ERRO_EXPORTAR });
  });
});

describe('fontes do FPS estimado (v0.11.0)', () => {
  it('abre só https de um domínio da lista: o resto é recusado sem chegar na ponte', async () => {
    const abertos: string[] = [];
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        abrirFonteFps: async (url) => {
          abertos.push(url);
        },
      }),
    );
    const artigo = 'https://www.techspot.com/review/2996-amd-radeon-9060-xt/';
    await plataforma.abrirFonteFps?.(artigo);
    expect(abertos).toEqual([artigo]);
    for (const fora of [
      'http://www.techspot.com/review/2996-amd-radeon-9060-xt/',
      'https://example.com/',
      'https://www.techspot.com.example.com/',
      'https://usuario:senha@www.techspot.com/',
      'https://www.techspot.com:8443/',
      'file:///C:/Windows/system32/calc.exe',
      'javascript:alert(1)',
    ]) {
      await expect(plataforma.abrirFonteFps?.(fora)).rejects.toThrow(/fonte da lista/);
    }
    expect(abertos).toEqual([artigo]);
  });

  it('erro da ponte chega a quem chamou (a tela mostra "Não deu pra abrir o navegador.")', async () => {
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        abrirFonteFps: async () => {
          throw new Error('falhou');
        },
      }),
    );
    await expect(plataforma.abrirFonteFps?.('https://www.techpowerup.com/review/')).rejects.toThrow('falhou');
  });
});
