import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Perfil } from '../src/domain/tipos';
import {
  achadosConferidos,
  caminhoDentro,
  chaveDoCaminho,
  comPastaLogConferida,
  conferirCaminhoAchado,
  desdeDoPedido,
  escolherAchados,
  filtrarArquivos,
  formaDeCaminho,
  JANELA_PADRAO_MS,
  lerAchado,
  MAX_BYTES_ACHADO,
  pastaLegivel,
  procurarAchados,
  resolverPastaLog,
  type EntradaPasta,
  type Listagens,
} from './arquivos';

const AGORA = Date.parse('2026-11-26T22:30:00.000Z');
const HORA = 60 * 60 * 1000;
const DESDE = AGORA - 2 * HORA;

const DOCS = path.resolve('/u/Documents');
const LOG = path.join(DOCS, 'logs');
const FURMARK = path.resolve('/Program Files/Geeks3D/FurMark2_x64');
const CYBER = path.join(DOCS, 'CD Projekt Red', 'Cyberpunk 2077', 'benchmarkResults');

function arquivo(pasta: string, nome: string, horasAtras: number, tamanho = 1000): EntradaPasta {
  return { nome, caminho: path.join(pasta, nome), modificadoMs: AGORA - horasAtras * HORA, tamanho, tipo: 'arquivo' };
}

function pasta(pai: string, nome: string, horasAtras: number): EntradaPasta {
  return { nome, caminho: path.join(pai, nome), modificadoMs: AGORA - horasAtras * HORA, tamanho: 0, tipo: 'pasta' };
}

describe('desdeDoPedido', () => {
  it('a marca do início vale quando é do passado e de até 7 dias', () => {
    expect(desdeDoPedido(new Date(AGORA - HORA).toISOString(), AGORA)).toBe(AGORA - HORA);
  });

  it('sem marca, marca no futuro, velha demais ou estranha: as últimas 12 h', () => {
    const padrao = AGORA - JANELA_PADRAO_MS;
    expect(desdeDoPedido(undefined, AGORA)).toBe(padrao);
    expect(desdeDoPedido(new Date(AGORA + HORA).toISOString(), AGORA)).toBe(padrao);
    expect(desdeDoPedido(new Date(AGORA - 10 * 24 * HORA).toISOString(), AGORA)).toBe(padrao);
    expect(desdeDoPedido('ontem', AGORA)).toBe(padrao);
    expect(desdeDoPedido(42, AGORA)).toBe(padrao);
  });
});

describe('filtrarArquivos (sem disco)', () => {
  it('só arquivo comum, com o nome no padrão, de hoje, do mais novo pro mais velho', () => {
    const entradas: EntradaPasta[] = [
      arquivo(LOG, 'log_velho.CSV', 30),
      arquivo(LOG, 'log_a.CSV', 1.5),
      arquivo(LOG, 'log_b.csv', 0.5),
      arquivo(LOG, 'notas.txt', 0.2),
      { ...pasta(LOG, 'pasta.csv', 0.1) },
      { ...arquivo(LOG, 'atalho.csv', 0.1), tipo: 'outro' },
    ];
    expect(filtrarArquivos(entradas, /\.csv$/i, DESDE).map((e) => e.nome)).toEqual(['log_b.csv', 'log_a.CSV']);
  });
});

describe('escolherAchados (sem disco)', () => {
  const listagens = (mudar: Partial<Listagens> = {}): Listagens => ({
    log: {
      pasta: LOG,
      legivel: 'Documentos\\logs',
      entradas: [
        arquivo(LOG, 'log_ontem.CSV', 26),
        arquivo(LOG, 'log_bateria.CSV', 0.3, 4_000_000),
        arquivo(LOG, 'log_antes.CSV', 1.8),
        arquivo(LOG, 'CrystalDiskMark_20261126221500.txt', 0.4),
        arquivo(LOG, 'CrystalDiskMark_20261120101010.txt', 140),
      ],
    },
    furmark: [{ pasta: FURMARK, legivel: FURMARK, entradas: [arquivo(FURMARK, '_scores.csv', 0.6), arquivo(FURMARK, 'conf.xml', 0.6)] }],
    cyberpunk: {
      pasta: CYBER,
      legivel: 'Documentos\\CD Projekt Red\\Cyberpunk 2077\\benchmarkResults',
      benchmarks: [
        // Pasta de benchmark vazia (a mais nova): ignorada.
        { pasta: pasta(CYBER, 'benchmark_2026-11-26_22-20-00', 0.1), entradas: [] },
        {
          pasta: pasta(CYBER, 'benchmark_2026-11-26_21-52-24', 0.6),
          entradas: [
            arquivo(path.join(CYBER, 'benchmark_2026-11-26_21-52-24'), 'summary.json', 0.6),
            arquivo(path.join(CYBER, 'benchmark_2026-11-26_21-52-24'), 'frames.csv', 0.6),
          ],
        },
        {
          pasta: pasta(CYBER, 'benchmark_2026-11-26_21-44-09', 0.8),
          entradas: [arquivo(path.join(CYBER, 'benchmark_2026-11-26_21-44-09'), 'summary.json', 0.8)],
        },
      ],
    },
    ...mudar,
  });

  it('um grupo por teste, com o mais recente de hoje de cada um', () => {
    const grupos = escolherAchados(listagens(), DESDE);
    expect(grupos.map((g) => g.teste)).toEqual(['hwinfo', 'furmark2', 'crystaldiskmark', 'cyberpunk']);
    expect(grupos[0]).toMatchObject({ pasta: 'Documentos\\logs', arquivos: [{ nome: 'log_bateria.CSV', tamanho: 4_000_000 }] });
    expect(grupos[1]?.arquivos.map((a) => a.nome)).toEqual(['_scores.csv']);
    expect(grupos[2]?.arquivos.map((a) => a.nome)).toEqual(['CrystalDiskMark_20261126221500.txt']);
    // A pasta de benchmark vazia fica de fora; a mais recente com summary.json vem com o frames.csv.
    expect(grupos[3]?.arquivos.map((a) => a.nome)).toEqual(['summary.json', 'frames.csv']);
    expect(grupos[3]?.arquivos[0]?.caminho).toContain('benchmark_2026-11-26_21-52-24');
    expect(grupos[0]?.arquivos[0]?.modificadoEm).toBe(new Date(AGORA - 0.3 * HORA).toISOString());
  });

  it('nada de hoje: nenhum grupo (o cartão não aparece)', () => {
    expect(escolherAchados(listagens(), AGORA + HORA)).toEqual([]);
    expect(escolherAchados({ log: null, furmark: [], cyberpunk: null }, DESDE)).toEqual([]);
  });

  it('FurMark 2: o _scores.csv mais recente entre as pastas de instalação', () => {
    const outra = path.resolve('/u/AppData/Local/Geeks3D/FurMark2_x64');
    const grupos = escolherAchados(
      listagens({
        furmark: [
          { pasta: FURMARK, legivel: FURMARK, entradas: [arquivo(FURMARK, '_scores.csv', 1.5)] },
          { pasta: outra, legivel: outra, entradas: [arquivo(outra, '_scores.csv', 0.2)] },
        ],
      }),
      DESDE,
    );
    expect(grupos.find((g) => g.teste === 'furmark2')).toMatchObject({ pasta: outra });
  });

  it('Cyberpunk só com o summary.json: vem sozinho; sem summary: nada', () => {
    const b = path.join(CYBER, 'benchmark_x');
    const so = escolherAchados(
      listagens({ cyberpunk: { pasta: CYBER, legivel: 'x', benchmarks: [{ pasta: pasta(CYBER, 'benchmark_x', 0.2), entradas: [arquivo(b, 'summary.json', 0.2)] }] } }),
      DESDE,
    );
    expect(so.find((g) => g.teste === 'cyberpunk')?.arquivos.map((a) => a.nome)).toEqual(['summary.json']);
    const sem = escolherAchados(
      listagens({ cyberpunk: { pasta: CYBER, legivel: 'x', benchmarks: [{ pasta: pasta(CYBER, 'benchmark_x', 0.2), entradas: [arquivo(b, 'frames.csv', 0.2)] }] } }),
      DESDE,
    );
    expect(sem.some((g) => g.teste === 'cyberpunk')).toBe(false);
  });
});

describe('escolherAchados: nome e tamanho', () => {
  it('um .txt qualquer na pasta do log não passa por texto do CrystalDiskMark', () => {
    const grupos = escolherAchados(
      { log: { pasta: LOG, legivel: 'Documentos\\logs', entradas: [arquivo(LOG, 'notas.txt', 0.1)] }, furmark: [], cyberpunk: null },
      DESDE,
    );
    expect(grupos).toEqual([]);
  });

  it('o mais recente com mais de 100 MB fica de fora (sem trocar por um mais velho); até 100 MB entra', () => {
    const bench = path.join(CYBER, 'benchmark_x');
    const l = (tamanho: number): Listagens => ({
      log: {
        pasta: LOG,
        legivel: 'Documentos\\logs',
        entradas: [arquivo(LOG, 'log_longo.CSV', 0.2, tamanho), arquivo(LOG, 'log_antes.CSV', 1, 1000)],
      },
      furmark: [{ pasta: FURMARK, legivel: FURMARK, entradas: [arquivo(FURMARK, '_scores.csv', 0.5, tamanho)] }],
      cyberpunk: {
        pasta: CYBER,
        legivel: 'x',
        benchmarks: [
          {
            pasta: pasta(CYBER, 'benchmark_x', 0.2),
            entradas: [arquivo(bench, 'summary.json', 0.2), arquivo(bench, 'frames.csv', 0.2, tamanho)],
          },
        ],
      },
    });
    expect(escolherAchados(l(MAX_BYTES_ACHADO + 1), DESDE)).toEqual([]);
    const cabem = escolherAchados(l(MAX_BYTES_ACHADO), DESDE);
    expect(cabem.map((g) => g.teste)).toEqual(['hwinfo', 'furmark2', 'cyberpunk']);
    expect(cabem[0]?.arquivos[0]?.nome).toBe('log_longo.CSV');
  });
});

describe('formaDeCaminho (sem disco)', () => {
  it('só caminho absoluto, local, sem caractere nulo e até 1024 caracteres', () => {
    expect(formaDeCaminho(path.join(LOG, 'a.csv'))).toBe(true);
    expect(formaDeCaminho('\\\\servidor\\logs\\a.csv')).toBe(false);
    expect(formaDeCaminho('//servidor/logs/a.csv')).toBe(false);
    expect(formaDeCaminho('\\\\?\\C:\\logs\\a.csv')).toBe(false);
    expect(formaDeCaminho(`${path.join(LOG, 'a.csv')}\0`)).toBe(false);
    expect(formaDeCaminho('logs\\a.csv')).toBe(false);
    expect(formaDeCaminho('')).toBe(false);
    expect(formaDeCaminho(path.join(LOG, 'a'.repeat(1100)))).toBe(false);
    expect(formaDeCaminho(42)).toBe(false);
  });

  it('o arquivos:ler recusa rede e caractere nulo mesmo quando estão na lista da procura', () => {
    const rede = '\\\\servidor\\logs\\log.CSV';
    expect(conferirCaminhoAchado(rede, new Set([chaveDoCaminho(rede)]), ['\\\\servidor\\logs'])).toBeNull();
    const nulo = `${path.join(LOG, 'log.CSV')}\0`;
    expect(conferirCaminhoAchado(nulo, new Set([chaveDoCaminho(nulo)]), [LOG])).toBeNull();
  });
});

describe('guardas do processo principal (sem disco)', () => {
  const escolhida = path.join(DOCS, 'bateria', 'logs');
  const padrao = LOG;
  const conhecida = (p: string) => chaveDoCaminho(p) === chaveDoCaminho(escolhida);

  it('resolverPastaLog: a escolhida que existe; a padrão sem pasta ou com uma desconhecida', () => {
    expect(resolverPastaLog(escolhida, conhecida, () => true, padrao)).toEqual({ pasta: path.resolve(escolhida), tipo: 'escolhida' });
    expect(resolverPastaLog(undefined, conhecida, () => true, padrao)).toEqual({ pasta: padrao, tipo: 'padrao' });
    expect(resolverPastaLog(path.join(DOCS, 'outra'), conhecida, () => true, padrao)).toEqual({ pasta: padrao, tipo: 'padrao' });
    expect(resolverPastaLog('\\\\servidor\\logs', () => true, () => true, padrao)).toEqual({ pasta: padrao, tipo: 'padrao' });
  });

  it('resolverPastaLog: a escolhida que sumiu não cai na padrão', () => {
    expect(resolverPastaLog(escolhida, conhecida, () => false, padrao)).toEqual({ pasta: null, tipo: 'sumiu' });
  });

  it('comPastaLogConferida: pasta que não veio do diálogo volta pra anterior; o resto do perfil fica', () => {
    const perfil = {
      iniciais: 'JBA',
      preparacao: { feitos: ['hwinfo'], concluida: true, pastaLogHwinfo: path.resolve('/Windows') },
    } as unknown as Perfil;
    expect(comPastaLogConferida(perfil, escolhida, conhecida)).toEqual({
      iniciais: 'JBA',
      preparacao: { feitos: ['hwinfo'], concluida: true, pastaLogHwinfo: escolhida },
    });
    expect(comPastaLogConferida(perfil, undefined, conhecida).preparacao).toEqual({ feitos: ['hwinfo'], concluida: true });
    const ok = { ...perfil, preparacao: { feitos: [], concluida: false, pastaLogHwinfo: escolhida } } as Perfil;
    expect(comPastaLogConferida(ok, undefined, conhecida)).toBe(ok);
    const sem = { iniciais: 'JBA' } as unknown as Perfil;
    expect(comPastaLogConferida(sem, escolhida, conhecida)).toBe(sem);
  });

  it('achadosConferidos: item marcado achado só com caminho da procura; os outros passam', () => {
    const dentro = path.join(LOG, 'log.CSV');
    const permitidos = new Set([chaveDoCaminho(dentro)]);
    expect(achadosConferidos([{ achado: true, caminho: dentro }, { nome: 'solto.csv' }], permitidos, [LOG])).toBe(true);
    expect(achadosConferidos([{ achado: true, caminho: path.join(LOG, 'outro.csv') }], permitidos, [LOG])).toBe(false);
    expect(achadosConferidos([{ achado: true }], permitidos, [LOG])).toBe(false);
    expect(achadosConferidos('nada', permitidos, [LOG])).toBe(true);
  });
});

describe('conferência de caminho do arquivos:ler', () => {
  const dentro = path.join(LOG, 'log_bateria.CSV');
  const permitidos = new Set([chaveDoCaminho(dentro)]);

  it('aceita o caminho que a procura devolveu, dentro de uma pasta da procura', () => {
    expect(conferirCaminhoAchado(dentro, permitidos, [LOG, FURMARK])).toBe(path.resolve(dentro));
  });

  it('recusa o que está fora das pastas, mesmo se estiver na lista', () => {
    const fora = path.resolve('/Windows/System32/drivers/etc/hosts');
    expect(conferirCaminhoAchado(fora, new Set([chaveDoCaminho(fora)]), [LOG])).toBeNull();
  });

  it('recusa o que a procura não devolveu, com .., relativo, de rede ou que não é texto', () => {
    expect(conferirCaminhoAchado(path.join(LOG, 'outro.csv'), permitidos, [LOG])).toBeNull();
    expect(conferirCaminhoAchado(path.join(LOG, '..', 'segredo.csv'), permitidos, [LOG])).toBeNull();
    expect(conferirCaminhoAchado('logs\\log_bateria.CSV', permitidos, [LOG])).toBeNull();
    expect(conferirCaminhoAchado('\\\\servidor\\logs\\log_bateria.CSV', permitidos, [LOG])).toBeNull();
    expect(conferirCaminhoAchado(42, permitidos, [LOG])).toBeNull();
    expect(conferirCaminhoAchado(`${dentro}\0`, permitidos, [LOG])).toBeNull();
  });

  it('caminhoDentro: a própria pasta e o vizinho de nome parecido não contam', () => {
    expect(caminhoDentro(LOG, LOG)).toBe(false);
    expect(caminhoDentro(path.join(DOCS, 'logs2', 'a.csv'), LOG)).toBe(false);
    expect(caminhoDentro(path.join(LOG, 'sub', 'a.csv'), LOG)).toBe(true);
  });

  it('pastaLegivel: dentro de Documentos vira "Documentos\\…"', () => {
    expect(pastaLegivel(LOG, DOCS)).toBe(path.join('Documentos', 'logs'));
    expect(pastaLegivel(DOCS, DOCS)).toBe('Documentos');
    expect(pastaLegivel(FURMARK, DOCS)).toBe(FURMARK);
  });
});

describe('procurarAchados e lerAchado (pasta temporária)', () => {
  const criadas: string[] = [];
  afterEach(() => {
    for (const p of criadas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
  });

  it('acha o log de hoje na pasta e lê os bytes; pasta que não existe não derruba', async () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-procura-'));
    criadas.push(raiz);
    const log = path.join(raiz, 'logs');
    fs.mkdirSync(log);
    fs.writeFileSync(path.join(log, 'log_bateria.CSV'), 'Date,Time\n');
    fs.writeFileSync(path.join(log, 'CrystalDiskMark_20261126.txt'), '[Read]\n');
    const grupos = await procurarAchados(
      { log, furmark: [path.join(raiz, 'nao-existe')], cyberpunk: path.join(raiz, 'nao-existe-2'), documentos: raiz },
      Date.now() - HORA,
    );
    expect(grupos.map((g) => g.teste)).toEqual(['hwinfo', 'crystaldiskmark']);
    const caminho = grupos[0]?.arquivos[0]?.caminho as string;
    expect(new TextDecoder().decode(await lerAchado(caminho))).toBe('Date,Time\n');
    await expect(lerAchado(log)).rejects.toThrow();
  });

  it('lerAchado recusa pasta e arquivo de mais de 100 MB (sem ler os bytes)', async () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-ler-'));
    criadas.push(raiz);
    const grande = path.join(raiz, 'grande.CSV');
    fs.closeSync(fs.openSync(grande, 'w'));
    fs.truncateSync(grande, MAX_BYTES_ACHADO + 1);
    await expect(lerAchado(grande)).rejects.toThrow('arquivo inválido');
    const pequeno = path.join(raiz, 'pequeno.CSV');
    fs.writeFileSync(pequeno, 'a');
    expect((await lerAchado(pequeno)).length).toBe(1);
    await expect(lerAchado(raiz)).rejects.toThrow('arquivo inválido');
    // Link pra um arquivo: o readFile seguiria o link, o lstat recusa (no Windows, criar link pode pedir permissão).
    const link = path.join(raiz, 'link.CSV');
    let temLink = true;
    try {
      fs.symlinkSync(pequeno, link, 'file');
    } catch {
      temLink = false;
    }
    if (temLink) await expect(lerAchado(link)).rejects.toThrow('arquivo inválido');
  });

  it('Cyberpunk: só as pastas benchmark_* modificadas desde o início; sem a pasta do log, nada dela', async () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-cyber-'));
    criadas.push(raiz);
    const cyber = path.join(raiz, 'benchmarkResults');
    const velha = path.join(cyber, 'benchmark_velho');
    fs.mkdirSync(velha, { recursive: true });
    fs.writeFileSync(path.join(velha, 'summary.json'), '{}');
    // O summary.json é de agora, mas a pasta é de 2 dias atrás: fica de fora.
    const doisDias = new Date(Date.now() - 48 * HORA);
    fs.utimesSync(velha, doisDias, doisDias);
    const log = path.join(raiz, 'logs');
    fs.mkdirSync(log);
    fs.writeFileSync(path.join(log, 'log.CSV'), 'x');
    const locais = { log: null, furmark: [], cyberpunk: cyber, documentos: raiz };
    expect(await procurarAchados(locais, Date.now() - HORA)).toEqual([]);
    const nova = path.join(cyber, 'benchmark_novo');
    fs.mkdirSync(nova);
    fs.writeFileSync(path.join(nova, 'summary.json'), '{}');
    const depois = await procurarAchados(locais, Date.now() - HORA);
    expect(depois.map((g) => g.arquivos[0]?.caminho)).toEqual([path.join(nova, 'summary.json')]);
  });
});
