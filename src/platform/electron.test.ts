import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DispositivoListado } from '../domain/blender/suporte';
import type { CenaBlender, CenaMedida } from '../domain/blender/tipos';
import type { ContextoIa } from '../domain/ia/pedido';
import { PROVEDORES_IA } from '../domain/ia/provedor';
import { ERRO_FORMATO_IA } from '../domain/ia/resposta';
import { MODELO_DICAS } from '../domain/ia/sistema';
import type { Perfil, Rodada } from '../domain/tipos';
import {
  conferirCondicoes,
  conferirDispositivosBlender,
  conferirFimBaixarBlender,
  conferirFimBlender,
  conferirFimDicasIa,
  conferirFimExportar,
  conferirFimFurmark,
  conferirFimSalvarChaveIa,
  conferirFimTesteChaveIa,
  conferirProgressoBaixar,
  conferirProgressoBlender,
  conferirStatusBlender,
  conferirStatusFurmark,
  conferirStatusIa,
  conferirStatusIaPorProvedor,
  criarPlataformaElectron,
  ERRO_BAIXAR_BLENDER,
  ERRO_DISPOSITIVOS_BLENDER,
  ERRO_EXPORTAR,
  ERRO_IA,
  ERRO_REMOVER_CHAVE_IA,
  ERRO_RODAR_BLENDER,
  ERRO_SALVAR_CHAVE_IA,
  conferirFimAbrirExtensao,
  conferirInfoMcp,
  ERRO_ABRIR_EXTENSAO,
} from './electron';
import type { FimBlender, ProgressoBaixarBlender, ProgressoBlender } from './plataforma';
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
    atualizarRodada: async () => undefined,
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
    blenderStatus: async () => ({ launcher: false, versaoLauncher: null, prontoParaRodar: null, espacoLivreBytes: null }),
    blenderBaixar: async () => ({ ok: false, cancelado: true }),
    blenderDispositivos: async () => ({ ok: false, erro: 'x' }),
    blenderRodar: async () => ({ cenas: [], cancelado: true, falhaGeral: null, erroGeral: null, execucoes: [] }),
    blenderCancelar: async () => undefined,
    aoProgressoBlender: () => () => undefined,
    iaStatus: async () => ({}),
    iaSalvarChave: async () => ({ ok: false, erro: 'x' }),
    iaRemoverChave: async () => undefined,
    iaTestarChave: async () => ({ ok: false, erro: 'x' }),
    iaPedirDicas: async () => ({ ok: false, erro: 'x' }),
    iaCancelar: async () => undefined,
    infoMcp: async () => ({ extensao: false, servidor: false, comando: null, comandoPowerShell: null }),
    abrirExtensaoClaude: async () => ({ ok: false, erro: 'x' }),
    aoFurmarkDoClaude: () => () => undefined,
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

  it('atualizarRodada (v0.14.0) vai pela ponte e o erro dela chega a quem chamou', async () => {
    const atualizarRodada = vi.fn(async () => undefined);
    const plataforma = criarPlataformaElectron(ponteFalsa({ atualizarRodada }));
    const r = { ...rodadaValida(), ressalvas: ['sem-hwinfo'] };
    await plataforma.atualizarRodada?.(r);
    expect(atualizarRodada).toHaveBeenCalledWith(r);
    const falha = criarPlataformaElectron(
      ponteFalsa({
        atualizarRodada: async () => {
          throw new Error('Não deu pra gravar a mudança na rodada.');
        },
      }),
    );
    await expect(falha.atualizarRodada?.(r)).rejects.toThrow(/gravar a mudança/);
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

/*
 * v0.12.0: a bateria Blender pelo app. As respostas aqui são sintéticas, na forma que os canais do
 * processo principal (electron/blender.ts) devolvem.
 */

const LISTA_BLENDER: DispositivoListado[] = [
  { nome: 'AMD Ryzen 7 5700X 8-Core Processor', tipo: 'CPU', nomeLauncher: 'AMD Ryzen 7 5700X 8-Core Processor' },
  { nome: 'AMD Radeon RX 9060 XT', tipo: 'HIP', nomeLauncher: 'AMD Radeon RX 9060 XT (Display)' },
];

function medida(cena: CenaBlender): CenaMedida {
  return {
    cena,
    amostrasPorMinuto: 112.43,
    versaoBlender: '4.5.0',
    tipoDispositivo: 'CPU',
    dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
    threadsCpu: 16,
    momento: '2026-12-10T12:00:00',
  };
}

const FIM_VALIDO: FimBlender = {
  cenas: [
    { alvo: 'cpu', cena: 'monster', ok: true, medida: medida('monster') },
    {
      alvo: 'cpu',
      cena: 'junkshop',
      ok: false,
      falha: 'cena-falhou',
      erro: 'O Blender fechou antes de terminar a cena. Costuma ser falta de memória de vídeo ou driver antigo.',
    },
    { alvo: 'gpu', cena: 'classroom', ok: false, falha: null, erro: 'O teste rodou em CPU, e não em HIP.' },
  ],
  cancelado: false,
  falhaGeral: null,
  erroGeral: null,
  execucoes: [{ alvo: 'cpu', inicio: '2026-12-10T15:00:00.000Z', fim: '2026-12-10T15:03:00.000Z' }],
};

const STATUS_NAO_SEI = { launcher: false, versaoLauncher: null, prontoParaRodar: null, falta: null, espacoLivreBytes: null };

/** O evento de progresso falso: guarda quem ouve e entrega o aviso a todos. */
function progressoFalso() {
  const ouvintes = new Set<(p: unknown) => void>();
  return {
    aoProgressoBlender: (ouvinte: (p: unknown) => void) => {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
    emitir: (p: unknown) => {
      for (const o of [...ouvintes]) o(p);
    },
    ouvindo: () => ouvintes.size,
  };
}

describe('bateria Blender: conferências (v0.12.0)', () => {
  it('status: só o que tem a forma certa passa; o resto vira "não sei"', () => {
    const pronto = { launcher: true, versaoLauncher: '3.3.0', prontoParaRodar: null, falta: null, espacoLivreBytes: 123_456_789_012 };
    expect(conferirStatusBlender(pronto)).toEqual(pronto);
    expect(conferirStatusBlender({ ...pronto, prontoParaRodar: true, espacoLivreBytes: 0 })).toEqual({
      ...pronto,
      prontoParaRodar: true,
      espacoLivreBytes: 0,
    });
    // v0.12.1: as listas do launcher dizem que falta baixar: false passa como false (não vira "não sei").
    expect(conferirStatusBlender({ ...pronto, prontoParaRodar: false })).toEqual({ ...pronto, prontoParaRodar: false });
    expect(conferirStatusBlender({ ...pronto, prontoParaRodar: 0 }).prontoParaRodar).toBeNull();
    expect(
      conferirStatusBlender({ launcher: true, versaoLauncher: 'version 3.3.0 & calc', prontoParaRodar: 'sim', espacoLivreBytes: -1 }),
    ).toEqual({ launcher: true, versaoLauncher: null, prontoParaRodar: null, falta: null, espacoLivreBytes: null });
    // Sem o launcher, não há versão; espaço fracionário ou em texto não vale.
    expect(conferirStatusBlender({ launcher: 'sim', versaoLauncher: '3.3.0', espacoLivreBytes: 1.5 })).toEqual(STATUS_NAO_SEI);
    expect(conferirStatusBlender({ ...pronto, espacoLivreBytes: '10 GB' }).espacoLivreBytes).toBeNull();
    expect(conferirStatusBlender(null)).toEqual(STATUS_NAO_SEI);
    expect(conferirStatusBlender([pronto])).toEqual(STATUS_NAO_SEI);
  });

  it('v0.12.1: status: o que falta só passa com o launcher, o "pronto" false e algo faltando', () => {
    const parou = { launcher: true, versaoLauncher: '3.3.0', prontoParaRodar: false, espacoLivreBytes: 1 };
    // O download que parou no meio: o Blender baixou e as cenas não.
    const soCenas = { blender: false, cenas: true };
    expect(conferirStatusBlender({ ...parou, falta: soCenas })).toEqual({ ...parou, falta: soCenas });
    expect(conferirStatusBlender({ ...parou, falta: { blender: true, cenas: true } }).falta).toEqual({ blender: true, cenas: true });
    // Campos a mais ficam de fora.
    expect(conferirStatusBlender({ ...parou, falta: { blender: true, cenas: false, caminho: 'C:\\x' } }).falta).toEqual({
      blender: true,
      cenas: false,
    });
    // Nada faltando, campo que não é booleano ou sem o objeto: null (a tela conta os dois como faltando).
    const invalidos: unknown[] = [{ blender: false, cenas: false }, { blender: 'sim', cenas: true }, { cenas: true }, [true], 'cenas'];
    for (const falta of [...invalidos, undefined]) {
      expect(conferirStatusBlender({ ...parou, falta }).falta, String(JSON.stringify(falta))).toBeNull();
    }
    // Com o "pronto" true ou null, ou sem o launcher, o que falta não vale.
    expect(conferirStatusBlender({ ...parou, prontoParaRodar: true, falta: soCenas }).falta).toBeNull();
    expect(conferirStatusBlender({ ...parou, prontoParaRodar: null, falta: soCenas }).falta).toBeNull();
    expect(conferirStatusBlender({ ...parou, launcher: false, falta: soCenas }).falta).toBeNull();
  });

  it('progresso do download e da bateria: cada um só com a forma dele', () => {
    const daBateria = { alvo: 'gpu', cena: 'classroom', indice: 6, total: 6, estado: 'terminou' };
    expect(conferirProgressoBaixar({ etapa: 'launcher', bytes: 6, total: 10 })).toEqual({ etapa: 'launcher', bytes: 6, total: 10 });
    expect(conferirProgressoBaixar({ etapa: 'cenas' })).toEqual({ etapa: 'cenas' });
    // Bytes negativos, total zero e campos a mais ficam de fora; o aviso segue com a etapa.
    expect(conferirProgressoBaixar({ etapa: 'blender', bytes: -1, total: 0, caminho: 'C:\\x' })).toEqual({ etapa: 'blender' });
    expect(conferirProgressoBaixar({ etapa: 'tudo' })).toBeNull();
    expect(conferirProgressoBaixar(daBateria)).toBeNull();
    expect(conferirProgressoBaixar('launcher')).toBeNull();

    expect(conferirProgressoBlender(daBateria)).toEqual(daBateria);
    expect(conferirProgressoBlender({ ...daBateria, alvo: 'cpu', cena: 'monster', indice: 1, total: 3, estado: 'comecou' })).toEqual({
      alvo: 'cpu',
      cena: 'monster',
      indice: 1,
      total: 3,
      estado: 'comecou',
    });
    for (const errado of [
      { ...daBateria, indice: 0 },
      { ...daBateria, indice: 7 },
      { ...daBateria, indice: 7, total: 7 },
      { ...daBateria, indice: 1.5 },
      { ...daBateria, total: '6' },
      { ...daBateria, cena: 'bmw27' },
      { ...daBateria, alvo: 'npu' },
      { ...daBateria, estado: 'pausou' },
      { etapa: 'cenas' },
      'x',
      null,
    ]) {
      expect(conferirProgressoBlender(errado), JSON.stringify(errado)).toBeNull();
    }
  });

  it('v0.12.1: os bytes do Blender e das cenas passam como os do launcher', () => {
    expect(conferirProgressoBaixar({ etapa: 'blender', bytes: 1_048_576, total: 399_946_398 })).toEqual({
      etapa: 'blender',
      bytes: 1_048_576,
      total: 399_946_398,
    });
    expect(conferirProgressoBaixar({ etapa: 'cenas', bytes: 68_394_083, total: 420_882_124 })).toEqual({
      etapa: 'cenas',
      bytes: 68_394_083,
      total: 420_882_124,
    });
    // Bytes fracionários ou em texto ficam de fora; o aviso segue com a etapa (a barra sem medida).
    expect(conferirProgressoBaixar({ etapa: 'cenas', bytes: 1.5, total: '420882124' })).toEqual({ etapa: 'cenas' });
  });

  it('v0.12.1: a fase da cena só no "comecou" e só aquecendo ou renderizando; o resto fica de fora e o aviso segue', () => {
    const comecou = { alvo: 'cpu', cena: 'monster', indice: 1, total: 6, estado: 'comecou' };
    expect(conferirProgressoBlender({ ...comecou, fase: 'aquecendo' })).toEqual({ ...comecou, fase: 'aquecendo' });
    expect(conferirProgressoBlender({ ...comecou, fase: 'renderizando' })).toEqual({ ...comecou, fase: 'renderizando' });
    // O "comecou" sem fase (o de antes de o launcher abrir) continua valendo.
    expect(conferirProgressoBlender(comecou)).toEqual(comecou);
    for (const fase of ['AQUECENDO', 'renderizou', 'Warming up monster', '', 1, true, null, { fase: 'aquecendo' }, ['aquecendo']]) {
      const lido = conferirProgressoBlender({ ...comecou, fase });
      expect(lido, JSON.stringify(fase)).toEqual(comecou);
      expect(lido, JSON.stringify(fase)).not.toHaveProperty('fase');
    }
    // No fim da cena, a fase não vale.
    for (const estado of ['terminou', 'falhou']) {
      const lido = conferirProgressoBlender({ ...comecou, estado, fase: 'renderizando' });
      expect(lido, estado).toEqual({ ...comecou, estado });
      expect(lido, estado).not.toHaveProperty('fase');
    }
  });

  it('progresso da bateria: a cena medida no fim da cena passa pela conferência do fim (a da própria cena)', () => {
    const terminou = { alvo: 'gpu', cena: 'classroom', indice: 6, total: 6, estado: 'terminou' };
    const certa = { ...medida('classroom'), tipoDispositivo: 'HIP', dispositivo: 'AMD Radeon RX 9060 XT' };
    expect(conferirProgressoBlender({ ...terminou, medida: certa })).toEqual({ ...terminou, medida: certa });
    // Campos a mais da medida (o stdout, se viesse) ficam de fora.
    expect(conferirProgressoBlender({ ...terminou, medida: { ...certa, stdout: '[{"scene":…}]' } })).toEqual({
      ...terminou,
      medida: certa,
    });
    // Medida de outra cena, com a forma errada ou fora do fim da cena: o aviso segue, sem ela.
    for (const errada of [
      medida('monster'),
      { ...certa, amostrasPorMinuto: 0 },
      { ...certa, amostrasPorMinuto: Number.NaN },
      { ...certa, tipoDispositivo: 'VULKAN' },
      { ...certa, dispositivo: 'x'.repeat(261) },
      { ...certa, versaoBlender: '' },
      'classroom',
      null,
    ]) {
      expect(conferirProgressoBlender({ ...terminou, medida: errada }), JSON.stringify(errada)).toEqual(terminou);
    }
    const comecou = { ...terminou, estado: 'comecou' };
    expect(conferirProgressoBlender({ ...comecou, medida: certa })).toEqual(comecou);
    const falhou = { ...terminou, estado: 'falhou' };
    expect(conferirProgressoBlender({ ...falhou, medida: certa })).toEqual(falhou);
  });

  it('fim do download: ok, cancelado sem mensagem, frase curta; o resto vira a padrão', () => {
    expect(conferirFimBaixarBlender({ ok: true, exe: 'C:\\x.exe' })).toEqual({ ok: true });
    expect(conferirFimBaixarBlender({ ok: false, cancelado: true })).toEqual({ ok: false, cancelado: true });
    expect(conferirFimBaixarBlender({ ok: false, erro: 'x'.repeat(400) })).toEqual({ ok: false, erro: 'x'.repeat(300) });
    expect(conferirFimBaixarBlender({ ok: false, erro: '  ' })).toEqual({ ok: false, erro: ERRO_BAIXAR_BLENDER });
    expect(conferirFimBaixarBlender({ ok: 'sim' })).toEqual({ ok: false, erro: ERRO_BAIXAR_BLENDER });
    expect(conferirFimBaixarBlender(undefined)).toEqual({ ok: false, erro: ERRO_BAIXAR_BLENDER });
  });

  it('dispositivos: a lista conferida, e a placa escolhida tem de ser um item dela', () => {
    const [, placa] = LISTA_BLENDER;
    const certo = { ok: true, lista: LISTA_BLENDER, escolha: { ok: true, dispositivo: placa } };
    expect(conferirDispositivosBlender(certo)).toEqual(certo);
    // Item com tipo fora da lista do launcher, nome vazio ou comprido demais fica de fora.
    const ambigua = { ok: false, motivo: 'ambigua', texto: 'Achei mais de uma placa de vídeo e não sei qual é a RX 9060 XT.' };
    expect(
      conferirDispositivosBlender({
        ok: true,
        lista: [
          ...LISTA_BLENDER,
          { nome: 'x', tipo: 'VULKAN', nomeLauncher: 'x' },
          { nome: '', tipo: 'HIP', nomeLauncher: 'y' },
          { nome: 'y'.repeat(201), tipo: 'HIP', nomeLauncher: 'y' },
        ],
        escolha: ambigua,
      }),
    ).toEqual({ ok: true, lista: LISTA_BLENDER, escolha: ambigua });
    // A escolha que não é da lista, ou com motivo desconhecido, derruba a resposta.
    const fora = { nome: 'NVIDIA GeForce RTX 5090', tipo: 'OPTIX', nomeLauncher: 'NVIDIA GeForce RTX 5090' };
    for (const escolha of [{ ok: true, dispositivo: fora }, { ok: false, motivo: 'outro', texto: 'x' }, { ok: false, motivo: 'ambigua' }, null]) {
      expect(conferirDispositivosBlender({ ok: true, lista: LISTA_BLENDER, escolha })).toEqual({ ok: false, erro: ERRO_DISPOSITIVOS_BLENDER });
    }
    expect(conferirDispositivosBlender({ ok: true, lista: 'tudo', escolha: certo.escolha })).toEqual({
      ok: false,
      erro: ERRO_DISPOSITIVOS_BLENDER,
    });
    expect(conferirDispositivosBlender({ ok: false, erro: 'O launcher do Blender ainda não foi baixado.' })).toEqual({
      ok: false,
      erro: 'O launcher do Blender ainda não foi baixado.',
    });
    expect(conferirDispositivosBlender(null)).toEqual({ ok: false, erro: ERRO_DISPOSITIVOS_BLENDER });
  });

  it('fim da bateria: cenas conferidas, a frase geral só com a falha geral, marcas com data', () => {
    expect(conferirFimBlender(FIM_VALIDO)).toEqual(FIM_VALIDO);
    const sujo = {
      cenas: [
        ...FIM_VALIDO.cenas,
        // A medida de outra cena e a de amostras zeradas não valem.
        { alvo: 'cpu', cena: 'junkshop', ok: true, medida: medida('monster') },
        { alvo: 'cpu', cena: 'classroom', ok: true, medida: { ...medida('classroom'), amostrasPorMinuto: 0 } },
        // Falha desconhecida vira null e o erro vazio vira a frase padrão.
        { alvo: 'gpu', cena: 'monster', ok: false, falha: 'explodiu', erro: '' },
        // Passou das 6 cenas: fica de fora.
        { alvo: 'gpu', cena: 'junkshop', ok: false, falha: null, erro: 'x' },
      ],
      cancelado: 'sim',
      falhaGeral: 'quebrou',
      erroGeral: 'sem a falha geral, não vale',
      execucoes: [{ alvo: 'cpu', inicio: 'ontem', fim: '2026-12-10T15:03:00.000Z' }, ...FIM_VALIDO.execucoes],
    };
    expect(conferirFimBlender(sujo)).toEqual({
      ...FIM_VALIDO,
      cenas: [...FIM_VALIDO.cenas, { alvo: 'gpu', cena: 'monster', ok: false, falha: null, erro: ERRO_RODAR_BLENDER }],
    });
    // Campos estranhos da medida (threads fracionárias, momento que não é texto) ficam de fora.
    const semExtras = conferirFimBlender({
      ...FIM_VALIDO,
      cenas: [{ alvo: 'cpu', cena: 'monster', ok: true, medida: { ...medida('monster'), threadsCpu: 1.5, momento: 42, stdout: '[...]' } }],
    });
    const { threadsCpu, momento, ...base } = medida('monster');
    expect([threadsCpu, momento]).toEqual([16, '2026-12-10T12:00:00']);
    expect(semExtras.cenas).toEqual([{ alvo: 'cpu', cena: 'monster', ok: true, medida: base }]);

    // v0.12.1: a placa que o Blender não achou é uma falha conhecida (passa com a frase).
    const semPlaca = {
      alvo: 'gpu',
      cena: 'monster',
      ok: false,
      falha: 'placa-nao-encontrada',
      erro: 'O Blender não encontrou a placa de vídeo escolhida. Confira se o driver da placa está atualizado e rode de novo.',
    };
    expect(conferirFimBlender({ ...FIM_VALIDO, cenas: [semPlaca] }).cenas).toEqual([semPlaca]);

    const geral = { ...FIM_VALIDO, falhaGeral: 'sem-internet', erroGeral: 'Confira a internet.' };
    expect(conferirFimBlender(geral)).toEqual(geral);
    expect(conferirFimBlender({ ...geral, erroGeral: 42 }).erroGeral).toBe(ERRO_RODAR_BLENDER);
    expect(conferirFimBlender({ ...FIM_VALIDO, cancelado: true }).cancelado).toBe(true);
    const falhou = { cenas: [], cancelado: false, falhaGeral: 'desconhecida', erroGeral: ERRO_RODAR_BLENDER, execucoes: [] };
    expect(conferirFimBlender('x')).toEqual(falhou);
    expect(conferirFimBlender({ ...FIM_VALIDO, cenas: 'todas' })).toEqual(falhou);
  });
});

describe('bateria Blender: a plataforma (v0.12.0)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('status e dispositivos repassam o que a ponte deu, conferido', async () => {
    const nomes: unknown[] = [];
    // v0.12.1: com o que falta das listas (o download que parou nas cenas).
    const status = {
      launcher: true,
      versaoLauncher: '3.3.0',
      prontoParaRodar: false,
      falta: { blender: false, cenas: true },
      espacoLivreBytes: 5_000_000_000,
    };
    const dispositivos = { ok: true, lista: LISTA_BLENDER, escolha: { ok: true, dispositivo: LISTA_BLENDER[1] } };
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        blenderStatus: async () => status,
        blenderDispositivos: async (nome) => {
          nomes.push(nome);
          return dispositivos;
        },
      }),
    );
    expect(await plataforma.blenderStatus?.()).toEqual(status);
    expect(await plataforma.blenderDispositivos?.('Radeon RX 9060 XT 16 GB')).toEqual(dispositivos);
    expect(nomes).toEqual(['Radeon RX 9060 XT 16 GB']);
  });

  it('baixar: ouve o progresso só durante a chamada, e só o do download', async () => {
    const ev = progressoFalso();
    let ouvindoNaHora = -1;
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        aoProgressoBlender: ev.aoProgressoBlender,
        blenderBaixar: async () => {
          ouvindoNaHora = ev.ouvindo();
          ev.emitir({ etapa: 'launcher', bytes: 6, total: 10 });
          ev.emitir({ alvo: 'cpu', cena: 'monster', indice: 1, total: 3, estado: 'comecou' });
          ev.emitir('lixo');
          ev.emitir({ etapa: 'blender' });
          return { ok: true };
        },
      }),
    );
    const recebidos: ProgressoBaixarBlender[] = [];
    expect(await plataforma.blenderBaixar?.((p) => recebidos.push(p))).toEqual({ ok: true });
    expect(ouvindoNaHora).toBe(1);
    expect(ev.ouvindo()).toBe(0);
    expect(recebidos).toEqual([{ etapa: 'launcher', bytes: 6, total: 10 }, { etapa: 'blender' }]);
    // Aviso que chega depois do fim não vai pra tela.
    ev.emitir({ etapa: 'cenas' });
    expect(recebidos).toHaveLength(2);
  });

  it('rodar: manda só o plano, passa só o progresso da bateria, e a tela que lança não derruba', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const ev = progressoFalso();
    const pedidos: unknown[] = [];
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        aoProgressoBlender: ev.aoProgressoBlender,
        blenderRodar: async (plano) => {
          pedidos.push(plano);
          ev.emitir({ etapa: 'cenas' });
          ev.emitir({ alvo: 'cpu', cena: 'monster', indice: 1, total: 6, estado: 'comecou' });
          ev.emitir({ alvo: 'cpu', cena: 'monster', indice: 1, total: 6, estado: 'terminou' });
          return FIM_VALIDO;
        },
      }),
    );
    const avisos: ProgressoBlender[] = [];
    const planoComSobra = {
      cpu: true,
      gpu: { tipo: 'HIP' as const, nome: 'AMD Radeon RX 9060 XT (Display)', caminho: 'C:\\outro.exe' },
      args: ['--submit'],
    };
    const fim = await plataforma.blenderRodar?.(planoComSobra, (p) => {
      avisos.push(p);
      if (avisos.length === 1) throw new Error('tela fechou');
    });
    expect(fim).toEqual(FIM_VALIDO);
    expect(pedidos).toEqual([{ cpu: true, gpu: { tipo: 'HIP', nome: 'AMD Radeon RX 9060 XT (Display)' } }]);
    expect(avisos).toEqual([
      { alvo: 'cpu', cena: 'monster', indice: 1, total: 6, estado: 'comecou' },
      { alvo: 'cpu', cena: 'monster', indice: 1, total: 6, estado: 'terminou' },
    ]);
    expect(ev.ouvindo()).toBe(0);

    // Só o processador: a placa vai null.
    await plataforma.blenderRodar?.({ cpu: true, gpu: null }, () => undefined);
    expect(pedidos.at(-1)).toEqual({ cpu: true, gpu: null });
  });

  it('erro da ponte vira a resposta padrão (sem a mensagem crua do IPC) e para de ouvir', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const ev = progressoFalso();
    const falha = async (): Promise<never> => {
      throw new Error("Error invoking remote method 'benchmaxxing:blender:rodar': C:/Users/fulano");
    };
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        aoProgressoBlender: ev.aoProgressoBlender,
        blenderStatus: falha,
        blenderBaixar: falha,
        blenderDispositivos: falha,
        blenderRodar: falha,
        blenderCancelar: falha,
      }),
    );
    expect(await plataforma.blenderStatus?.()).toEqual(STATUS_NAO_SEI);
    expect(await plataforma.blenderBaixar?.(() => undefined)).toEqual({ ok: false, erro: ERRO_BAIXAR_BLENDER });
    expect(await plataforma.blenderDispositivos?.('Radeon RX 9060 XT')).toEqual({ ok: false, erro: ERRO_DISPOSITIVOS_BLENDER });
    expect(await plataforma.blenderRodar?.({ cpu: true, gpu: null }, () => undefined)).toEqual({
      cenas: [],
      cancelado: false,
      falhaGeral: 'desconhecida',
      erroGeral: ERRO_RODAR_BLENDER,
      execucoes: [],
    });
    // O cancelar recusado pelo processo principal não vira rejeição sem tratamento no renderer.
    await expect(plataforma.blenderCancelar?.()).resolves.toBeUndefined();
    expect(ev.ouvindo()).toBe(0);
  });

  it('ponte que não deixa ouvir o progresso: a chamada segue sem os avisos', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let cancelou = false;
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        aoProgressoBlender: () => {
          throw new Error('ponte velha');
        },
        blenderBaixar: async () => ({ ok: true }),
        blenderCancelar: async () => {
          cancelou = true;
        },
      }),
    );
    expect(await plataforma.blenderBaixar?.(() => undefined)).toEqual({ ok: true });
    await plataforma.blenderCancelar?.();
    expect(cancelou).toBe(true);
  });
});

/* v0.14.0: as dicas com IA */

function contextoIa(): ContextoIa {
  const condicoes = {
    gabineteFechado: true,
    programasFechados: true,
    planoEnergia: 'Alto desempenho',
    versaoDriverGpu: '25.11.1',
    perfilBios: 'padrão',
    ambienteC: 24,
    windows: 'Windows 11 Pro (10.0.26300)',
  };
  return {
    versao: 1,
    rodada: { data: '2026-11-16', bateria: 'classica', completa: true, condicoes, resultados: [], jogos: [] },
    anterior: null,
    diferencas: [],
    mudancas: { tipo: 'linhaDeBase', itens: [] },
    pecas: {
      processador: 'Ryzen 7 5700X',
      placaDeVideo: 'Radeon RX 9060 XT 16 GB',
      placaMae: null,
      chipset: null,
      ram: { gb: 32, mts: 3200, pentes: 2, tipo: 'DDR4' },
      fonte: null,
      discos: [],
    },
    notas: { geral: 7, pecas: [] },
    avisos: [],
    dispensados: [],
    ressalvas: [],
    candidatos: [{ id: 'amd-ryzen-7-5800x3d', tipo: 'cpu', nome: 'Ryzen 7 5800X3D', motivo: 'Mesmo soquete (AM4).' }],
  };
}

const RESPOSTA_IA = {
  itens: [{ titulo: 'Hotspot alto', viu: '38 °C de diferença.', porque: 'Pasta seca.', fazer: 'Limpe a poeira.', confianca: 'alta' }],
  gargalo: null,
  upgrade: { id: 'amd-ryzen-7-5800x3d', motivo: 'Mesmo soquete.' },
};

describe('conferência das respostas da IA (v0.14.0)', () => {
  it('status: só com chave salva e final curto', () => {
    expect(conferirStatusIa({ chaveSalva: true, final: 'abcd' })).toEqual({ chaveSalva: true, final: 'abcd' });
    expect(conferirStatusIa({ chaveSalva: true, final: 'sk-ant-api03-inteira' })).toEqual({ chaveSalva: true, final: null });
    expect(conferirStatusIa({ chaveSalva: 'sim', final: 'abcd' })).toEqual({ chaveSalva: false, final: null });
    expect(conferirStatusIa(null)).toEqual({ chaveSalva: false, final: null });
  });

  it('status de todos os provedores (v0.15.0): cada um conferido, o que falta vira sem chave', () => {
    const sem = { chaveSalva: false, final: null };
    expect(
      conferirStatusIaPorProvedor({
        anthropic: { chaveSalva: true, final: 'abcd' },
        openai: { chaveSalva: true, final: 'sk-proj-inteira' },
        google: 'x',
        outro: { chaveSalva: true, final: 'zzzz' },
      }),
    ).toEqual({ anthropic: { chaveSalva: true, final: 'abcd' }, openai: { chaveSalva: true, final: null }, google: sem });
    expect(conferirStatusIaPorProvedor(null)).toEqual({ anthropic: sem, openai: sem, google: sem });
    // O formato da 0.14.0 (uma chave só, sem provedor) não vale como status de ninguém.
    expect(conferirStatusIaPorProvedor({ chaveSalva: true, final: 'abcd' })).toEqual({ anthropic: sem, openai: sem, google: sem });
  });

  it('salvar a chave: o status novo de todos (com a do provedor salva) ou a frase', () => {
    const sem = { chaveSalva: false, final: null };
    const status = { anthropic: sem, openai: { chaveSalva: true, final: 'wxyz' }, google: sem };
    expect(conferirFimSalvarChaveIa({ ok: true, status }, 'openai')).toEqual({ ok: true, status });
    // Deu ok, mas a chave do provedor pedido não aparece salva: não deu.
    expect(conferirFimSalvarChaveIa({ ok: true, status }, 'google')).toEqual({ ok: false, erro: ERRO_SALVAR_CHAVE_IA });
    expect(conferirFimSalvarChaveIa({ ok: false, erro: 'Sem cifra.' }, 'anthropic')).toEqual({ ok: false, erro: 'Sem cifra.' });
    expect(conferirFimSalvarChaveIa('x', 'anthropic')).toEqual({ ok: false, erro: ERRO_SALVAR_CHAVE_IA });
  });

  it('testar a chave: ok ou a frase curta', () => {
    expect(conferirFimTesteChaveIa({ ok: true })).toEqual({ ok: true });
    expect(conferirFimTesteChaveIa({ ok: false, erro: 'Chave inválida.' })).toEqual({ ok: false, erro: 'Chave inválida.' });
    expect(conferirFimTesteChaveIa({ ok: false, erro: 'x'.repeat(1000) })).toEqual({ ok: false, erro: 'x'.repeat(300) });
    expect(conferirFimTesteChaveIa(undefined)).toEqual({ ok: false, erro: ERRO_IA });
  });

  it('dicas: a resposta passa de novo pelo validador, com os candidatos enviados', () => {
    const { candidatos } = contextoIa();
    const fim = { ok: true, resposta: RESPOSTA_IA, modelo: 'claude-opus-4-8', provedor: 'anthropic' };
    expect(conferirFimDicasIa(fim, candidatos, 'anthropic')).toMatchObject({
      ok: true,
      modelo: 'claude-opus-4-8',
      provedor: 'anthropic',
      resposta: { upgrade: { id: 'amd-ryzen-7-5800x3d' } },
    });
    // Modelo estranho: fica o das dicas do provedor do pedido.
    expect(conferirFimDicasIa({ ok: true, resposta: RESPOSTA_IA, modelo: 42 }, candidatos, 'anthropic')).toMatchObject({
      ok: true,
      modelo: MODELO_DICAS,
    });
    expect(conferirFimDicasIa({ ok: true, resposta: RESPOSTA_IA, modelo: 42 }, candidatos, 'google')).toMatchObject({
      ok: true,
      modelo: PROVEDORES_IA.google.modelo,
      provedor: 'google',
    });
    // v0.15.0: o provedor é o do pedido, não o que a ponte disser.
    expect(conferirFimDicasIa({ ...fim, provedor: 'google' }, candidatos, 'openai')).toMatchObject({ ok: true, provedor: 'openai' });
    // Upgrade com id fora da lista: fora do formato.
    const fora = { ...RESPOSTA_IA, upgrade: { id: 'intel-core-i9-14900k', motivo: 'x' } };
    expect(conferirFimDicasIa({ ok: true, resposta: fora, modelo: MODELO_DICAS }, candidatos, 'anthropic')).toEqual({
      ok: false,
      erro: ERRO_FORMATO_IA,
    });
    expect(conferirFimDicasIa({ ok: false, erro: 'Pedido cancelado.', cancelado: true }, candidatos, 'anthropic')).toEqual({
      ok: false,
      erro: 'Pedido cancelado.',
      cancelado: true,
    });
    expect(conferirFimDicasIa({ ok: false }, candidatos, 'anthropic')).toEqual({ ok: false, erro: ERRO_IA });
    expect(conferirFimDicasIa([], candidatos, 'anthropic')).toEqual({ ok: false, erro: ERRO_IA });
  });
});

describe('criarPlataformaElectron: dicas com IA (v0.14.0)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('salvar a chave manda o provedor e a chave e devolve o status de todos; a frase do erro vira exceção', async () => {
    let recebido: unknown[] = [];
    const sem = { chaveSalva: false, final: null };
    const status = { anthropic: { chaveSalva: true, final: 'abcd' }, openai: sem, google: sem };
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        iaSalvarChave: async (provedor, chave) => {
          recebido = [provedor, chave];
          return { ok: true, status };
        },
      }),
    );
    expect(await plataforma.iaSalvarChave?.('anthropic', 'sk-ant-api03-xxxxxxxxxxxxabcd')).toEqual(status);
    expect(recebido).toEqual(['anthropic', 'sk-ant-api03-xxxxxxxxxxxxabcd']);

    const recusa = criarPlataformaElectron(ponteFalsa({ iaSalvarChave: async () => ({ ok: false, erro: 'Sem cifra no PC.' }) }));
    await expect(recusa.iaSalvarChave?.('openai', 'sk-proj-xxxxxxxxxxxxabcd')).rejects.toThrow('Sem cifra no PC.');
  });

  it('o IPC que cai: nada da chave no console, frases padrão', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const chave = 'sk-ant-api03-segredosegredoabcd';
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        iaStatus: async () => {
          throw new Error('caiu');
        },
        iaSalvarChave: async (_provedor, c) => {
          throw new Error(`Error invoking remote method 'benchmaxxing:ia:salvarChave': ${c}`);
        },
        iaRemoverChave: async () => {
          throw new Error('caiu');
        },
        iaTestarChave: async () => {
          throw new Error('caiu');
        },
        iaPedirDicas: async () => {
          throw new Error('caiu');
        },
        iaCancelar: async () => {
          throw new Error('caiu');
        },
      }),
    );
    const sem = { chaveSalva: false, final: null };
    expect(await plataforma.iaStatus?.()).toEqual({ anthropic: sem, openai: sem, google: sem });
    await expect(plataforma.iaSalvarChave?.('anthropic', chave)).rejects.toThrow(ERRO_SALVAR_CHAVE_IA);
    await expect(plataforma.iaRemoverChave?.('anthropic')).rejects.toThrow(ERRO_REMOVER_CHAVE_IA);
    expect(await plataforma.iaTestarChave?.('anthropic')).toEqual({ ok: false, erro: ERRO_IA });
    expect(await plataforma.iaPedirDicas?.('anthropic', contextoIa())).toEqual({ ok: false, erro: ERRO_IA });
    await expect(plataforma.iaCancelar?.()).resolves.toBeUndefined();
    expect(JSON.stringify(aviso.mock.calls.map((c) => c.map(String)))).not.toContain('segredo');
  });

  it('pedir as dicas manda o provedor e o contexto e confere a resposta com os candidatos dele', async () => {
    let enviado: unknown[] = [];
    let testado: unknown = null;
    const sem = { chaveSalva: false, final: null };
    const status = { anthropic: sem, openai: { chaveSalva: true, final: 'abcd' }, google: sem };
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        iaPedirDicas: async (provedor, ctx) => {
          enviado = [provedor, ctx];
          return { ok: true, resposta: RESPOSTA_IA, modelo: PROVEDORES_IA.openai.modelo, provedor };
        },
        iaStatus: async () => status,
        iaTestarChave: async (provedor) => {
          testado = provedor;
          return { ok: true };
        },
      }),
    );
    const ctx = contextoIa();
    const fim = await plataforma.iaPedirDicas?.('openai', ctx);
    expect(enviado).toEqual(['openai', ctx]);
    expect(enviado[1]).toBe(ctx);
    expect(fim).toMatchObject({
      ok: true,
      modelo: PROVEDORES_IA.openai.modelo,
      provedor: 'openai',
      resposta: { itens: [{ titulo: 'Hotspot alto' }] },
    });
    expect(await plataforma.iaStatus?.()).toEqual(status);
    expect(await plataforma.iaTestarChave?.('openai')).toEqual({ ok: true });
    expect(testado).toBe('openai');
    // Sem o candidato na lista, o mesmo upgrade não passa.
    const semCandidatos = { ...ctx, candidatos: [] };
    expect(await plataforma.iaPedirDicas?.('openai', semCandidatos)).toEqual({ ok: false, erro: ERRO_FORMATO_IA });
  });
});

describe('v1.4.0: o MCP local pela ponte', () => {
  const COMANDO = 'claude mcp add --transport stdio benchmaxxing -- node "C:\\App\\resources\\server\\index.cjs"';

  it('conferirInfoMcp: só o comando com a forma do processo principal passa; o resto vira "não está"', () => {
    const nada = { comandoPowerShell: null };
    expect(conferirInfoMcp({ extensao: true, servidor: true, comando: COMANDO })).toEqual({ extensao: true, servidor: true, comando: COMANDO, ...nada });
    expect(conferirInfoMcp(null)).toEqual({ extensao: false, servidor: false, comando: null, ...nada });
    expect(conferirInfoMcp({ extensao: 'sim', servidor: true, comando: 'rm -rf /' })).toEqual({ extensao: false, servidor: false, comando: null, ...nada });
    expect(conferirInfoMcp({ extensao: true, servidor: false, comando: COMANDO })).toEqual({ extensao: true, servidor: false, comando: null, ...nada });
    expect(conferirInfoMcp({ servidor: true, comando: `${COMANDO}\nclaude mcp remove x` }).comando).toBeNull();
    const dev = `${COMANDO} --dados "C:\\Users\\x\\AppData\\Roaming\\Benchmaxxing-dev"`;
    expect(conferirInfoMcp({ servidor: true, comando: dev }).comando).toBe(dev);
  });

  it('conferirInfoMcp: a forma do PowerShell (aspas simples) só com a cara certa e junto do comando', () => {
    const comDolar = 'claude mcp add --transport stdio benchmaxxing -- node "C:\\Users\\Ana$Lima\\index.cjs"';
    const ps = "claude mcp add --transport stdio benchmaxxing -- node 'C:\\Users\\Ana$Lima\\O''Brien\\index.cjs' --dados 'C:\\d$'";
    expect(conferirInfoMcp({ servidor: true, comando: comDolar, comandoPowerShell: ps }).comandoPowerShell).toBe(ps);
    // Aspa simples sozinha (sem dobrar), outro comando, ou sem o comando de aspas duplas: fora.
    expect(conferirInfoMcp({ servidor: true, comando: comDolar, comandoPowerShell: ps.replace("O''Brien", "O'Brien") }).comandoPowerShell).toBeNull();
    expect(conferirInfoMcp({ servidor: true, comando: comDolar, comandoPowerShell: `${ps}; rm x` }).comandoPowerShell).toBeNull();
    expect(conferirInfoMcp({ servidor: true, comando: 'x', comandoPowerShell: ps }).comandoPowerShell).toBeNull();
  });

  it('conferirFimAbrirExtensao: ok, a frase do processo principal ou a padrão', () => {
    expect(conferirFimAbrirExtensao({ ok: true })).toEqual({ ok: true });
    expect(conferirFimAbrirExtensao({ ok: false, erro: 'Sem o Claude.' })).toEqual({ ok: false, erro: 'Sem o Claude.' });
    expect(conferirFimAbrirExtensao(undefined)).toEqual({ ok: false, erro: ERRO_ABRIR_EXTENSAO });
  });

  it('a plataforma confere o que vem da ponte e não derruba a tela quando a ponte falha', async () => {
    const plataforma = criarPlataformaElectron(
      ponteFalsa({
        infoMcp: async () => ({ extensao: true, servidor: true, comando: COMANDO }),
        abrirExtensaoClaude: async () => {
          throw new Error('ipc caiu');
        },
      }),
    );
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await plataforma.infoMcp?.()).toEqual({ extensao: true, servidor: true, comando: COMANDO, comandoPowerShell: null });
    expect(await plataforma.abrirExtensaoClaude?.()).toEqual({ ok: false, erro: ERRO_ABRIR_EXTENSAO });
  });
});
