import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { Rodada } from '../src/domain/tipos';
import { abrirBanco, migrar } from './banco';
import {
  apagarSemSeguirLinks,
  atualizarRodada,
  conferirArquivos,
  descreverErroFs,
  ErroDaRodada,
  excluirRodada,
  listarRodadas,
  MAX_ARQUIVOS,
  nomeDaPasta,
  nomeLivre,
  pastaDaRodada,
  pastaDentro,
  salvarRodada,
} from './rodadas';

const abertos: DatabaseSync[] = [];
const pastas: string[] = [];

/** Pasta temporária (com espaço e acento, como um userData de verdade pode ter). */
function pastaTemporaria(): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing rodadas á-'));
  pastas.push(pasta);
  return pasta;
}

function banco(): DatabaseSync {
  const db = abrirBanco(':memory:');
  abertos.push(db);
  migrar(db);
  return db;
}

function rodada(mudar: Partial<Rodada> = {}): Rodada {
  return {
    id: '0f8e2c1a-1111-4222-8333-944455556666',
    data: '2026-11-22T21:30:05-03:00',
    nome: 'Rodada 1',
    condicoes: {
      gabineteFechado: true,
      planoEnergia: 'Alto desempenho',
      versaoDriverGpu: 'Adrenalin 25.11.1',
      perfilBios: 'Padrão com XMP',
      programasFechados: true,
      windows: 'Windows 11 Pro (10.0.26300)',
    },
    resultados: [
      { bench: 'hwinfo', origem: 'digitado', valores: { tempMaxCpu: 74, tempMaxGpu: 71 }, arquivo: 'sensores.csv' },
      { bench: 'cpuz', origem: 'importado', valores: {}, arquivo: 'cpuz.txt' },
    ],
    completa: false,
    jogos: [],
    ...mudar,
  };
}

/** Arquivo comum numa pasta "de fora" (o lugar de onde a pessoa soltou o arquivo). */
function arquivo(pasta: string, nome: string, conteudo = 'dados'): string {
  const caminho = path.join(pasta, nome);
  fs.mkdirSync(path.dirname(caminho), { recursive: true });
  fs.writeFileSync(caminho, conteudo);
  return caminho;
}

afterEach(() => {
  for (const db of abertos.splice(0)) if (db.isOpen) db.close();
  for (const pasta of pastas.splice(0)) fs.rmSync(pasta, { recursive: true, force: true });
});

describe('nomes', () => {
  it('pasta da rodada: data e hora local e os 8 primeiros do id', () => {
    expect(nomeDaPasta(rodada())).toBe('2026-11-22_21-30_0f8e2c1a');
    expect(nomeDaPasta(rodada({ data: '2026-11-22' }))).toBe('2026-11-22_00-00_0f8e2c1a');
  });

  it('arquivo copiado: nome original; repetido ganha sufixo; caractere proibido vira _', () => {
    const usados = new Set<string>();
    expect(nomeLivre('C:\\x\\sensores.csv', usados)).toBe('sensores.csv');
    expect(nomeLivre('D:\\y\\Sensores.csv', usados)).toBe('Sensores (2).csv');
    expect(nomeLivre('/z/sensores.csv', usados)).toBe('sensores (3).csv');
    expect(nomeLivre('C:\\x\\a?b|c.txt', new Set())).toBe('a_b_c.txt');
  });
});

describe('salvar, listar e excluir', () => {
  it('dois arquivos com a mesma chave (summary.json e frames.csv do Cyberpunk 2077): os dois no resumo', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const fora = pastaTemporaria();
    const summary = arquivo(fora, 'summary.json', '{}');
    const frames = arquivo(fora, 'frames.csv', 'Frame index, Frame time (ms)\n');
    const { pasta, arquivos } = salvarRodada(
      db,
      raiz,
      rodada(),
      [
        { chave: 'jogo:cyberpunk-2077', caminho: summary },
        { chave: 'jogo:cyberpunk-2077', caminho: frames },
      ],
      '0.8.0',
    );
    const destino = path.join(raiz, pasta);
    expect(fs.readdirSync(path.join(destino, 'originais')).sort()).toEqual(['frames.csv', 'summary.json']);
    expect(arquivos).toEqual({ 'jogo:cyberpunk-2077': ['summary.json', 'frames.csv'] });
    const resumo = JSON.parse(fs.readFileSync(path.join(destino, 'resumo.json'), 'utf8')) as Record<string, unknown>;
    expect(resumo.arquivos).toEqual({ 'jogo:cyberpunk-2077': ['summary.json', 'frames.csv'] });
  });

  it('salva a pasta (originais + resumo.json) e a linha; lista e exclui', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const fora = pastaTemporaria();
    const a = arquivo(fora, 'sensores.csv', 'a,b\n1,2\n');
    const b = arquivo(path.join(fora, 'outra'), 'sensores.csv', 'outro');

    const { pasta } = salvarRodada(
      db,
      raiz,
      rodada(),
      [
        { chave: 'hwinfo', caminho: a },
        { chave: 'jogo:cyberpunk-2077', caminho: b },
      ],
      '0.7.0',
    );
    const destino = path.join(raiz, pasta);
    expect(fs.readdirSync(path.join(destino, 'originais')).sort()).toEqual(['sensores (2).csv', 'sensores.csv']);
    expect(fs.readFileSync(path.join(destino, 'originais', 'sensores.csv'), 'utf8')).toBe('a,b\n1,2\n');
    const resumo = JSON.parse(fs.readFileSync(path.join(destino, 'resumo.json'), 'utf8')) as Record<string, unknown>;
    expect(resumo).toMatchObject({ id: rodada().id, nome: 'Rodada 1', versaoApp: '0.7.0' });
    // Qual cópia é de qual teste ou jogo (os dois se chamavam sensores.csv).
    expect(resumo.arquivos).toEqual({ hwinfo: ['sensores.csv'], 'jogo:cyberpunk-2077': ['sensores (2).csv'] });
    expect(fs.readFileSync(path.join(destino, 'originais', 'sensores (2).csv'), 'utf8')).toBe('outro');

    expect(listarRodadas(db)).toEqual([rodada()]);
    expect(db.prepare('SELECT pasta, completa FROM rodadas').get()).toEqual({ pasta, completa: 0 });

    excluirRodada(db, raiz, rodada().id);
    expect(fs.existsSync(destino)).toBe(false);
    expect(listarRodadas(db)).toEqual([]);
    // O original, fora da pasta da rodada, continua lá.
    expect(fs.existsSync(a)).toBe(true);
  });

  it('"O que você mudou?" (v0.8.0, Parte 3): vai no resumo.json e volta no listarRodadas', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const comMudancas = rodada({
      mudancas: {
        tipo: 'lista',
        itens: [
          { tipo: 'pastaTermica', pecas: ['cpu', 'gpu'], detalhes: 'Arctic MX-6' },
          { tipo: 'driverWindows', pecas: ['gpu'] },
        ],
      },
    });
    const { pasta } = salvarRodada(db, raiz, comMudancas, [], '0.8.0');
    const resumo = JSON.parse(fs.readFileSync(path.join(raiz, pasta, 'resumo.json'), 'utf8')) as Record<string, unknown>;
    expect(resumo.mudancas).toEqual(comMudancas.mudancas);
    expect(listarRodadas(db)[0]?.mudancas).toEqual(comMudancas.mudancas);
  });

  it('preset e ray tracing do arquivo do Cyberpunk (v0.11.0): o banco guarda e devolve; a medição antiga segue sem', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const medicao = {
      jogoId: 'cyberpunk-2077',
      nome: 'Cyberpunk 2077',
      origem: 'importado' as const,
      resolucao: '1080p' as const,
      preset: 'Alto',
      fpsMedio: 44.32,
      low1: 35.5,
      low01: 33.96,
      minimo: 33.61,
      arquivo: 'summary.json + frames.csv',
    };
    const nova = rodada({ jogos: [{ ...medicao, presetDoArquivo: 'Custom', rayTracing: true }] });
    const { pasta } = salvarRodada(db, raiz, nova, [], '0.11.0');
    const resumo = JSON.parse(fs.readFileSync(path.join(raiz, pasta, 'resumo.json'), 'utf8')) as Rodada;
    expect(resumo.jogos?.[0]).toMatchObject({ presetDoArquivo: 'Custom', rayTracing: true });
    expect(listarRodadas(db)[0]?.jogos).toEqual(nova.jogos);

    const antiga = rodada({ id: 'aaaaaaaa-1', data: '2026-11-21T10:00:00-03:00', jogos: [medicao] });
    salvarRodada(db, raiz, antiga, [], '0.10.0');
    const [primeira] = listarRodadas(db);
    expect(primeira?.jogos).toEqual([medicao]);
    expect(primeira?.jogos?.[0]).not.toHaveProperty('rayTracing');
  });

  it('lista em ordem de data e deixa de fora linha que não passa na conferência', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    salvarRodada(db, raiz, rodada({ id: 'bbbbbbbb-2', data: '2026-11-23T10:00:00-03:00', nome: 'Rodada 2' }), [], '0.7.0');
    salvarRodada(db, raiz, rodada({ id: 'aaaaaaaa-1', nome: 'Rodada 1' }), [], '0.7.0');
    db.prepare("INSERT INTO rodadas VALUES ('x', '2026-01-01', 'quebrada', 'x', 0, '{nao e json', '2026-01-01')").run();
    expect(listarRodadas(db).map((r) => r.nome)).toEqual(['Rodada 1', 'Rodada 2']);
  });

  it('se a cópia falha no meio, apaga a pasta criada e não grava a linha', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const fora = pastaTemporaria();
    const bom = arquivo(fora, 'bom.txt');
    expect(() =>
      salvarRodada(db, raiz, rodada(), [
        { chave: 'cpuz', caminho: bom },
        { chave: 'hwinfo', caminho: path.join(fora, 'sumiu.csv') },
      ], '0.7.0'),
    ).toThrow(expect.objectContaining({ etapa: 'copia', code: 'ENOENT' }) as Error);
    expect(fs.readdirSync(raiz)).toEqual([]);
    expect(listarRodadas(db)).toEqual([]);
  });

  it('se a linha não entra no banco (id repetido), a pasta nova também some', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    salvarRodada(db, raiz, rodada(), [], '0.7.0');
    // Mesmo id em outro minuto: pasta diferente, mas a linha bate na chave primária.
    expect(() => salvarRodada(db, raiz, rodada({ data: '2026-11-22T22:00:00-03:00' }), [], '0.7.0')).toThrow();
    expect(fs.readdirSync(raiz)).toEqual([nomeDaPasta(rodada())]);
    expect(listarRodadas(db)).toHaveLength(1);
  });

  it('rodada cuja pasta já não existe: excluir apaga só a linha', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const { pasta } = salvarRodada(db, raiz, rodada(), [], '0.7.0');
    fs.rmSync(path.join(raiz, pasta), { recursive: true });
    excluirRodada(db, raiz, rodada().id);
    expect(listarRodadas(db)).toEqual([]);
  });
});

describe('atualizar uma rodada já salva (v0.14.0)', () => {
  it('troca a linha (UPDATE) e reescreve o resumo.json mantendo os arquivos; nunca cria outra', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const fora = pastaTemporaria();
    const a = arquivo(fora, 'sensores.csv', 'a,b\n1,2\n');
    const { pasta } = salvarRodada(db, raiz, rodada(), [{ chave: 'hwinfo', caminho: a }], '0.13.0');
    const nova = rodada({ nome: 'Rodada 1 (ok)', ressalvas: ['sem-hwinfo'] });

    atualizarRodada(db, raiz, nova, '0.14.0');

    expect(listarRodadas(db)).toEqual([nova]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM rodadas').get()).toEqual({ n: 1 });
    expect(db.prepare('SELECT nome, pasta, completa FROM rodadas').get()).toEqual({ nome: 'Rodada 1 (ok)', pasta, completa: 0 });
    const destino = path.join(raiz, pasta);
    const resumo = JSON.parse(fs.readFileSync(path.join(destino, 'resumo.json'), 'utf8')) as Record<string, unknown>;
    expect(resumo).toMatchObject({ id: nova.id, ressalvas: ['sem-hwinfo'], versaoApp: '0.14.0' });
    expect(resumo.arquivos).toEqual({ hwinfo: ['sensores.csv'] });
    // Sem o temporário pra trás e com o original intacto.
    expect(fs.readdirSync(destino).sort()).toEqual(['originais', 'resumo.json']);
    expect(fs.readFileSync(path.join(destino, 'originais', 'sensores.csv'), 'utf8')).toBe('a,b\n1,2\n');
  });

  it('rodada que não existe (ou de outra data) lança e não cria nada', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    expect(() => atualizarRodada(db, raiz, rodada(), '0.14.0')).toThrow(/não encontrada/);
    salvarRodada(db, raiz, rodada(), [], '0.13.0');
    expect(() => atualizarRodada(db, raiz, rodada({ data: '2026-11-23T10:00:00-03:00', nome: 'Outra' }), '0.14.0')).toThrow(
      /não encontrada/,
    );
    expect(listarRodadas(db)).toEqual([rodada()]);
    expect(fs.readdirSync(raiz)).toHaveLength(1);
  });

  it('pasta que sumiu: só o banco muda (nunca recria a pasta)', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const { pasta } = salvarRodada(db, raiz, rodada(), [], '0.13.0');
    fs.rmSync(path.join(raiz, pasta), { recursive: true });
    const nova = rodada({ ressalvas: ['condicoes-diferentes'] });
    atualizarRodada(db, raiz, nova, '0.14.0');
    expect(listarRodadas(db)[0]?.ressalvas).toEqual(['condicoes-diferentes']);
    expect(fs.existsSync(path.join(raiz, pasta))).toBe(false);
  });

  it('resumo.json quebrado: o novo sai sem a lista de arquivos', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const { pasta } = salvarRodada(db, raiz, rodada(), [], '0.13.0');
    fs.writeFileSync(path.join(raiz, pasta, 'resumo.json'), '{quebrado');
    atualizarRodada(db, raiz, rodada({ ressalvas: ['sem-hwinfo'] }), '0.14.0');
    const resumo = JSON.parse(fs.readFileSync(path.join(raiz, pasta, 'resumo.json'), 'utf8')) as Record<string, unknown>;
    expect(resumo).toMatchObject({ ressalvas: ['sem-hwinfo'], arquivos: {} });
  });
});

describe('apagar sem seguir link', () => {
  it('junção dentro da pasta da rodada: sai só o link, o destino lá fora fica intacto', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    const { pasta } = salvarRodada(db, raiz, rodada(), [], '0.7.0');
    const fora = pastaTemporaria();
    const precioso = arquivo(path.join(fora, 'd'), 'nao-apagar.txt');
    const originais = path.join(raiz, pasta, 'originais');
    fs.symlinkSync(fora, path.join(originais, 'link'), 'junction');
    arquivo(path.join(originais, 'sub'), 'x.txt');

    excluirRodada(db, raiz, rodada().id);
    expect(fs.existsSync(path.join(raiz, pasta))).toBe(false);
    expect(fs.existsSync(precioso)).toBe(true);
    expect(fs.readdirSync(path.join(fora, 'd'))).toEqual(['nao-apagar.txt']);
    expect(listarRodadas(db)).toEqual([]);
  });

  it('apaga pasta com subpastas e arquivos; caminho que não existe não é erro', () => {
    const base = pastaTemporaria();
    const alvo = path.join(base, 'alvo');
    arquivo(path.join(alvo, 'a', 'b'), 'c.txt');
    arquivo(alvo, 'd.txt');
    apagarSemSeguirLinks(alvo);
    expect(fs.existsSync(alvo)).toBe(false);
    expect(() => apagarSemSeguirLinks(path.join(base, 'sumiu'))).not.toThrow();
  });

  it('o próprio alvo sendo junção: tira o link, não o conteúdo', () => {
    const base = pastaTemporaria();
    const fora = pastaTemporaria();
    const precioso = arquivo(fora, 'precioso.txt');
    const link = path.join(base, 'link');
    fs.symlinkSync(fora, link, 'junction');
    apagarSemSeguirLinks(link);
    expect(fs.existsSync(link)).toBe(false);
    expect(fs.existsSync(precioso)).toBe(true);
  });
});

describe('erro pro log', () => {
  it('só etapa, code e syscall: nunca o nome do arquivo nem o caminho', () => {
    const cru = Object.assign(
      new Error(String.raw`EBUSY: resource busy or locked, copyfile 'D:\fora\Relatório da Maria.csv' -> 'C:\x\originais\Relatório da Maria.csv'`),
      { code: 'EBUSY', syscall: 'copyfile', path: String.raw`D:\fora\Relatório da Maria.csv` },
    );
    const texto = descreverErroFs(new ErroDaRodada('copia', cru));
    expect(texto).toBe('etapa copia EBUSY copyfile');
    expect(descreverErroFs(cru)).toBe('EBUSY copyfile');
    expect(descreverErroFs(new Error(String.raw`D:\fora\x.csv`))).toBe('Error');
    expect(descreverErroFs(null)).toBe('erro');
  });
});

describe('conferência de caminho no excluir e no abrir pasta', () => {
  it('pasta fora de rodadas, com .., com barra ou vazia é recusada', () => {
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    fs.mkdirSync(path.join(raiz, 'ok'), { recursive: true });
    expect(pastaDentro(raiz, 'ok')).toBe(path.join(raiz, 'ok'));
    for (const ruim of ['..', '.', '', '../fora', '..\\fora', 'a/b', 'C:\\Windows', path.resolve(raiz, '..')]) {
      expect(pastaDentro(raiz, ruim)).toBeNull();
    }
  });

  it('link (junção) no lugar da pasta da rodada é recusado e nada lá fora é apagado', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    fs.mkdirSync(raiz, { recursive: true });
    const fora = pastaTemporaria();
    const precioso = arquivo(fora, 'precioso.txt');
    fs.symlinkSync(fora, path.join(raiz, 'link'), 'junction');
    expect(pastaDentro(raiz, 'link')).toBeNull();

    db.prepare(
      "INSERT INTO rodadas VALUES ('0f8e2c1a-1', '2026-11-22', 'Rodada 1', 'link', 0, '{}', '2026-11-22')",
    ).run();
    expect(() => excluirRodada(db, raiz, '0f8e2c1a-1')).toThrow();
    expect(() => pastaDaRodada(db, raiz, '0f8e2c1a-1')).toThrow();
    expect(fs.existsSync(precioso)).toBe(true);
  });

  it('pasta gravada com .. no banco não sai de rodadas', () => {
    const db = banco();
    const raiz = path.join(pastaTemporaria(), 'rodadas');
    fs.mkdirSync(raiz, { recursive: true });
    db.prepare("INSERT INTO rodadas VALUES ('0f8e2c1a-2', '2026-11-22', 'R', '..', 0, '{}', '2026-11-22')").run();
    expect(() => excluirRodada(db, raiz, '0f8e2c1a-2')).toThrow();
    expect(fs.existsSync(raiz)).toBe(true);
    expect(() => pastaDaRodada(db, raiz, 'nao-existe')).toThrow();
  });
});

describe('conferência dos arquivos do salvar', () => {
  it('aceita arquivo comum, absoluto, com chave conhecida', () => {
    const fora = pastaTemporaria();
    const a = arquivo(fora, 'cdm.txt');
    expect(conferirArquivos([{ chave: 'crystaldiskmark', caminho: a }])).toEqual([{ chave: 'crystaldiskmark', caminho: a }]);
    expect(conferirArquivos([])).toEqual([]);
  });

  it('recusa caminho relativo, pasta, arquivo que não existe, link e chave desconhecida', () => {
    const fora = pastaTemporaria();
    const a = arquivo(fora, 'a.csv');
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: 'a.csv' }])).toBeNull();
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: fora }])).toBeNull();
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: path.join(fora, 'sumiu.csv') }])).toBeNull();
    expect(conferirArquivos([{ chave: 'cinebench2026', caminho: a }])).toBeNull();
    expect(conferirArquivos([{ chave: 'jogo:../x', caminho: a }])).toBeNull();
    expect(conferirArquivos([{ chave: 'hwinfo' }])).toBeNull();
    expect(conferirArquivos('a.csv')).toBeNull();
    // Caminho de rede (UNC) ou de dispositivo: recusado antes de qualquer acesso ao disco.
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: String.raw`\\host\share\x.csv` }])).toBeNull();
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: String.raw`\\?\C:\Windows\win.ini` }])).toBeNull();
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: String.raw`\\.\C:\Windows\win.ini` }])).toBeNull();
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: '//host/share/x.csv' }])).toBeNull();
    const pastaLink = path.join(fora, 'pasta-link');
    fs.symlinkSync(fora, pastaLink, 'junction');
    expect(conferirArquivos([{ chave: 'hwinfo', caminho: pastaLink }])).toBeNull();
  });

  it('no máximo 20 arquivos', () => {
    const fora = pastaTemporaria();
    const a = arquivo(fora, 'a.csv');
    const muitos = Array.from({ length: MAX_ARQUIVOS + 1 }, () => ({ chave: 'hwinfo', caminho: a }));
    expect(conferirArquivos(muitos)).toBeNull();
    expect(conferirArquivos(muitos.slice(0, MAX_ARQUIVOS))).toHaveLength(MAX_ARQUIVOS);
  });
});
