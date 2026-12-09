/**
 * v0.9.1: o `lerCondicoesDoPc` com o `execFile` de mentira (sem PowerShell de verdade): erro, tempo
 * esgotado, JSON ruim, BOM no começo e as opções que chegam ao processo.
 */
import type { ExecFileOptions } from 'node:child_process';
import { execFile } from 'node:child_process';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lerCondicoesDoPc, SCRIPT_CONDICOES, TEMPO_LIMITE_CONDICOES_MS } from './condicoes';

vi.mock('node:child_process', () => ({ execFile: vi.fn() }));

type Retorno = (erro: Error | null, saida: string) => void;

const execFileFalso = vi.mocked(execFile) as unknown as ReturnType<
  typeof vi.fn<(arquivo: string, args: string[], opcoes: ExecFileOptions, retorno: Retorno) => void>
>;

/** O que o SCRIPT_CONDICOES devolveu neste PC (pt-BR, RX 9060 XT), em uma linha de JSON. */
const PC_DE_CASA = {
  plano: 'GUID do Esquema de Energia: 4631738d-b7ca-4b81-8d77-188441ca4b11  (Desempenho Máximo)\r\n',
  programas: [
    { DisplayName: 'AMD Software', DisplayVersion: '26.11.2' },
    { DisplayName: 'AMD Chipset Software', DisplayVersion: '8.11.26.148' },
  ],
  videos: { Name: 'AMD Radeon RX 9060 XT', DriverVersion: '32.0.32029.2010' },
};

const GPU = 'AMD Radeon RX 9060 XT 16 GB';
const NADA = { planoEnergia: null, driverGpu: null };
/** O BOM que o PowerShell pode pôr no começo da saída em UTF-8. */
const BOM = String.fromCharCode(0xfeff);

/** O PowerShell "responde" com este erro e esta saída. */
function responder(erro: Error | null, saida: string) {
  execFileFalso.mockImplementation((_arquivo, _args, _opcoes, retorno) => {
    retorno(erro, saida);
  });
}

describe('lerCondicoesDoPc', () => {
  beforeEach(() => {
    execFileFalso.mockReset();
  });

  it('tempo esgotado (processo morto) ou erro: os dois null', async () => {
    responder(Object.assign(new Error('x'), { killed: true }), '');
    await expect(lerCondicoesDoPc(GPU)).resolves.toEqual(NADA);
    responder(new Error('powershell bloqueado'), JSON.stringify(PC_DE_CASA));
    await expect(lerCondicoesDoPc(GPU)).resolves.toEqual(NADA);
  });

  it('saída que não é JSON: os dois null', async () => {
    responder(null, 'lixo');
    await expect(lerCondicoesDoPc(GPU)).resolves.toEqual(NADA);
    responder(null, '');
    await expect(lerCondicoesDoPc(GPU)).resolves.toEqual(NADA);
  });

  it('o execFile lançando na hora: os dois null (nunca lança)', async () => {
    execFileFalso.mockImplementation(() => {
      throw new Error('spawn EPERM');
    });
    await expect(lerCondicoesDoPc(GPU)).resolves.toEqual(NADA);
  });

  it('com o BOM no começo e a quebra de linha no fim: o plano com acento e o pacote do driver', async () => {
    responder(null, `${BOM}${JSON.stringify(PC_DE_CASA)}\r\n`);
    await expect(lerCondicoesDoPc(GPU)).resolves.toEqual({
      planoEnergia: 'Desempenho Máximo',
      driverGpu: 'AMD Software 26.11.2',
    });
  });

  it('PowerShell sem shell, não interativo, com o script fixo e o tempo limite de 10 s', async () => {
    responder(null, JSON.stringify(PC_DE_CASA));
    await lerCondicoesDoPc(GPU);
    expect(execFileFalso).toHaveBeenCalledTimes(1);
    const [arquivo, args, opcoes] = execFileFalso.mock.calls[0];
    expect(arquivo).toMatch(/\\System32\\WindowsPowerShell\\v1\.0\\powershell\.exe$/i);
    expect(args).toContain('-NoProfile');
    expect(args).toContain('-NonInteractive');
    expect(args[args.length - 1]).toBe(SCRIPT_CONDICOES);
    // O nome da GPU não vai pro PowerShell (só é usado no JS).
    expect(args.join(' ')).not.toContain('Radeon');
    expect(opcoes.timeout).toBe(TEMPO_LIMITE_CONDICOES_MS);
    expect(opcoes.timeout).toBe(10_000);
    expect(opcoes).not.toHaveProperty('shell');
    expect(opcoes.windowsHide).toBe(true);
  });
});
