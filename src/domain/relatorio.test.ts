import { describe, expect, it } from 'vitest';
import { notasDasRodadas } from '../data/derivados';
import { perfilExemplo, rodadasExemplo, specsExemplo } from '../data/exemplo';
import { BASE } from './base';
import { notaDaRodada } from './nota';
import { MAX_BYTES_MD } from '../platform/ponte';
import {
  dataLocalIso,
  linhaGerado,
  montarRelatorio,
  nomeDoArquivo,
  pedidoDoRelatorio,
  relatorioEmMarkdown,
  semDadosPessoais,
  type OpcoesRelatorio,
} from './relatorio';
import type { Rodada, SpecsPerfil } from './tipos';

const OPCOES: OpcoesRelatorio = { hoje: '2026-12-09', versaoApp: '0.10.0', exemplo: true, iniciais: 'JBA' };

function relatorioDe(id: string, rodadas: readonly Rodada[] = rodadasExemplo, opcoes: OpcoesRelatorio = OPCOES) {
  const notas = notasDasRodadas(rodadas, specsExemplo);
  const rodada = rodadas.find((r) => r.id === id);
  if (!rodada) throw new Error(`sem a rodada ${id}`);
  const nota = notas.get(id);
  if (!nota) throw new Error(`sem a nota ${id}`);
  return montarRelatorio(rodada, nota, rodadas, notas, nota.specs, BASE, opcoes);
}

describe('semDadosPessoais', () => {
  it('troca caminhos de pasta (com o nome do usuário) por [pasta]', () => {
    // O caminho vai até o fim da frase (o espaço não o encerra): apaga a mais, nunca de menos.
    expect(semDadosPessoais('log em C:\\Users\\fulano\\Documents\\logs\\x.csv ok')).toBe('log em [pasta]');
    expect(semDadosPessoais('D:/jogos/fulano/cfg')).toBe('[pasta]');
    expect(semDadosPessoais('\\\\servidor\\fulano\\a')).toBe('[pasta]');
    expect(semDadosPessoais('%USERPROFILE%\\Desktop\\a.txt')).toBe('[pasta]');
    expect(semDadosPessoais('/home/fulano/a e ~/b')).toBe('[pasta]');
    expect(semDadosPessoais('~/b')).toBe('[pasta]');
  });

  it('não deixa sair o sobrenome de usuário com espaço nem o caminho sem o disco', () => {
    expect(semDadosPessoais('log em C:\\Users\\Maria Souza\\Documents\\x.csv')).toBe('log em [pasta]');
    expect(semDadosPessoais('pasta C:\\Users\\Maria Souza; depois medi de novo')).toBe('pasta [pasta]; depois medi de novo');
    expect(semDadosPessoais('Usuário (C:\\Users\\fulano) ok')).toBe('Usuário ([pasta]) ok');
    expect(semDadosPessoais('em \\Users\\fulano\\Desktop')).toBe('em [pasta]');
    expect(semDadosPessoais('Rodada 2 · log em C:\\Users\\Maria Souza\\logs · teste')).toBe(
      'Rodada 2 · log em [pasta] · teste',
    );
  });

  it('mantém o texto comum e tira quebras de linha', () => {
    expect(semDadosPessoais('Adrenalin 25.10.2 → 25.11.1')).toBe('Adrenalin 25.10.2 → 25.11.1');
    expect(semDadosPessoais('MX-6\nna CPU')).toBe('MX-6 na CPU');
    expect(semDadosPessoais('R1: 6.040 MB/s')).toBe('R1: 6.040 MB/s');
  });
});

describe('dataLocalIso', () => {
  it('escreve a data local com dois dígitos', () => {
    expect(dataLocalIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dataLocalIso(new Date(2026, 11, 31))).toBe('2026-12-31');
  });
});

describe('montarRelatorio', () => {
  it('monta PC, nota geral, posição, peças e histórico da rodada escolhida', () => {
    const rel = relatorioDe('r2');
    const nota = notaDaRodada(rodadasExemplo[1] as Rodada, specsExemplo);
    expect(rel.exemplo).toBe(true);
    expect(rel.geradoEm).toBe('09/12/2026');
    expect(rel.dataArquivo).toBe('2026-12-09');
    expect(rel.versaoBase).toBe(BASE.versao);
    expect(rel.iniciais).toBe('JBA');
    expect(rel.rodada).toEqual({ id: 'r2', nome: 'Rodada 2 · depois da pasta térmica', data: '18/11/2026', completa: true });
    expect(rel.pc.slice(0, 3)).toEqual(['Ryzen 7 5700X', 'Radeon RX 9060 XT 16 GB', '32 GB DDR4-3200 (2 pentes)']);
    expect(rel.pc).toContain('600 W 80 Plus');
    expect(rel.geral.nota).toBe(nota.geral);
    expect(rel.geral.posicao).toBeGreaterThanOrEqual(1);
    expect(rel.geral.posicao).toBeLessThanOrEqual(rel.geral.total);
    expect(rel.pecas.map((p) => p.tipo)).toEqual(['cpu', 'gpu', 'armazenamento', 'ram', 'fonte', 'placa', 'temperatura']);
    const cpu = rel.pecas.find((p) => p.tipo === 'cpu');
    expect(cpu?.medido).toMatch(/^CPU-Z [\d.]+ \/ [\d.]+$/);
    expect(cpu?.media).toMatch(/Single: .*; Multi: /);
    expect(rel.historico.map((h) => h.numero)).toEqual([1, 2, 3]);
    expect(rel.historico.filter((h) => h.atual).map((h) => h.id)).toEqual(['r2']);
    expect(rel.historico[0]?.mudancas).toBe('Linha de base');
    expect(rel.condicoes).toContainEqual({ rotulo: 'Plano de energia', valor: 'Alto desempenho' });
  });

  it('a variação e o resumo comparam com a primeira rodada', () => {
    const rel = relatorioDe('r2');
    expect(rel.geral.variacao).not.toBeNull();
    expect(rel.resumo).toMatch(/^Mudou desde a rodada anterior: pasta térmica/);
    expect(rel.resumo).toMatch(/Desde a primeira rodada \(Rodada 1\), a nota (subiu|caiu)/);
    expect(rel.resumo).toMatch(/pico de temperatura da CPU (caiu|subiu) \d+ °C/);

    const primeira = relatorioDe('r1');
    expect(primeira.geral.variacao).toBeNull();
    expect(primeira.resumo).toBe('Linha de base: é a primeira rodada, a referência das outras.');
  });

  it('rodada incompleta: aviso, selo "pela base" e o que faltou no histórico', () => {
    const rel = relatorioDe('r3');
    expect(rel.rodada.completa).toBe(false);
    expect(rel.aviso).toMatch(/^Nota incompleta: faltou o FurMark 2/);
    const gpu = rel.pecas.find((p) => p.tipo === 'gpu');
    expect(gpu?.medido).toBe('não medido nesta rodada');
    expect(gpu?.selos).toContain('pela base');
    expect(gpu?.entreIguais).toBeNull();
    expect(rel.historico[2]?.faltou).toMatch(/^faltou o FurMark 2/);
    expect(rel.mudancas).toBe('Mudou: driver ou Windows (GPU): Adrenalin 25.10.2 → 25.11.1');
  });

  it('GPU medida traz o "entre iguais" sem o ponto final', () => {
    const gpu = relatorioDe('r2').pecas.find((p) => p.tipo === 'gpu');
    expect(gpu?.medido).toMatch(/^FurMark 2: /);
    if (gpu?.entreIguais) expect(gpu.entreIguais.endsWith('.')).toBe(false);
  });

  it('peça sem dado fica com nota null e o porquê', () => {
    const semFonte: SpecsPerfil = { ...specsExemplo, fonte: null };
    const rodadas = rodadasExemplo.map((r) => ({ ...r, pecas: semFonte }));
    const rel = relatorioDe('r2', rodadas);
    const fonte = rel.pecas.find((p) => p.tipo === 'fonte');
    expect(fonte?.nota).toBeNull();
    expect(fonte?.texto).toBe('—');
    expect(fonte?.fracao).toBe(0);
    expect(rel.pc.some((p) => p.includes(' W '))).toBe(false);
  });

  it('detalhe que termina em ponto não vira "..": nem no resumo nem antes do "; "', () => {
    const [r1, r2] = rodadasExemplo as [Rodada, Rodada];
    const comPonto: Rodada = {
      ...r2,
      mudancas: {
        tipo: 'lista',
        itens: [
          { tipo: 'outro', pecas: ['cpu'], detalhes: 'Limpei a poeira acumulada nas aletas.' },
          { tipo: 'outro', pecas: ['ram'], detalhes: 'Com o XMP ligado de novo.' },
        ],
      },
    };
    const rel = relatorioDe('r2', [r1, comPonto]);
    expect(rel.mudancas).not.toMatch(/\.;/);
    expect(rel.mudancas).toMatch(/aletas; /);
    expect(rel.resumo).not.toMatch(/\.\./);
    expect(rel.resumo).toMatch(/ligado de novo\. /);
    // A tabela do PDF usa o texto curto, sem os detalhes.
    const atual = rel.historico.find((h) => h.atual);
    expect(atual?.mudancasCurto).toMatch(/^Mudou: /);
    expect(atual?.mudancasCurto).not.toMatch(/aletas|XMP/);
  });

  it('iniciais fora do formato ficam de fora', () => {
    expect(relatorioDe('r1', rodadasExemplo, { ...OPCOES, iniciais: 'joão' }).iniciais).toBeNull();
    expect(relatorioDe('r1', rodadasExemplo, { ...OPCOES, iniciais: undefined }).iniciais).toBeNull();
  });
});

describe('relatorioEmMarkdown', () => {
  it('segue o modelo: título com a data, PC, nota e posição, tabela, rodadas e a linha final', () => {
    const rel = relatorioDe('r3', rodadasExemplo, { ...OPCOES, exemplo: false });
    const md = relatorioEmMarkdown(rel);
    const linhas = md.split('\n');
    expect(linhas[0]).toBe('# Benchmaxxing · relatório (09/12/2026)');
    expect(md).toContain('PC: Ryzen 7 5700X · Radeon RX 9060 XT 16 GB · 32 GB DDR4-3200 (2 pentes)');
    expect(md).toMatch(new RegExp(`Nota geral: ${rel.geral.texto.replace('.', '\\.')} de 10\\.000 \\(posição ${rel.geral.posicao} de ${rel.geral.total} no placar\\)`));
    expect(md).toContain('| Peça | Nota | Medido | Média do modelo | Selos |');
    expect(md).toContain('|---|---|---|---|---|');
    expect(md).toContain('## Rodadas');
    expect(md).toMatch(/^1\. 16\/11\/2026 · Rodada 1 · antes da pasta térmica · [\d.]+ · Linha de base$/m);
    expect(md).toMatch(/^3\. 19\/11\/2026 · Rodada 3 · driver novo da GPU · .*\(incompleta: faltou o FurMark 2.*\) ← esta$/m);
    expect(linhas.filter((x) => x !== '').at(-1)).toBe(linhaGerado(rel));
    expect(linhaGerado(rel)).toBe(`Gerado pelo Benchmaxxing v0.10.0 com a base de peças de ${BASE.versao}`);
    expect(md).not.toContain('EXEMPLO');
  });

  it('rodada completa: sem aviso de incompleta na linha da rodada', () => {
    const md = relatorioEmMarkdown(relatorioDe('r2'));
    expect(md).toMatch(/^2\. 18\/11\/2026 · Rodada 2 · depois da pasta térmica · [\d.]+ · Mudou: pasta térmica \(CPU\): Arctic MX-6 [^(]* ← esta$/m);
    expect(md).not.toContain('Nota incompleta');
  });

  it('com dados de exemplo, a marca EXEMPLO no cabeçalho', () => {
    const md = relatorioEmMarkdown(relatorioDe('r1'));
    expect(md.split('\n')[0]).toBe('# Benchmaxxing · relatório (09/12/2026) · EXEMPLO');
    expect(md).toContain('> EXEMPLO: números de exemplo');
  });

  it('nunca leva nome de usuário do Windows, caminho de pasta, arquivo solto nem número de série', () => {
    const [r1, r2] = rodadasExemplo as [Rodada, Rodada];
    const pecas: SpecsPerfil = {
      ...specsExemplo,
      cpu: { ...specsExemplo.cpu, detalhes: { ...specsExemplo.cpu.detalhes, serial: 'SN-ABC123XYZ' } },
      armazenamento: [{ ...specsExemplo.armazenamento[0]!, nome: 'Kingston NV3 1 TB' }],
    };
    const suja: Rodada = {
      ...r2,
      nome: 'Rodada 2 · log em C:\\Users\\fulano\\Documents\\logs',
      pecas,
      condicoes: {
        ...r2.condicoes,
        perfilBios: 'perfil salvo em C:\\Users\\fulano\\bios.cmo',
        windows: 'Windows 11 Pro (10.0.26300)',
      },
      mudancas: { tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['cpu'], detalhes: 'script em %USERPROFILE%\\x.ps1' }] },
      resultados: r2.resultados.map((x) => ({ ...x, arquivo: 'C:\\Users\\fulano\\Desktop\\resultado-secreto.csv' })),
    };
    const md = relatorioEmMarkdown(relatorioDe('r2', [r1, suja], { ...OPCOES, iniciais: 'FUL' }));
    for (const proibido of ['fulano', 'C:\\', 'resultado-secreto', 'SN-ABC123XYZ', 'USERPROFILE', 'Users']) {
      expect(md, proibido).not.toContain(proibido);
    }
    expect(md).toContain('[pasta]');
    expect(md).toContain('Windows 11 Pro (10.0.26300)');
  });

  it('barra vertical num texto livre não quebra a tabela', () => {
    const [r1, r2] = rodadasExemplo as [Rodada, Rodada];
    const pecas: SpecsPerfil = { ...specsExemplo, cpu: { ...specsExemplo.cpu, nome: 'Ryzen | 7' } };
    const rel = relatorioDe('r2', [r1, { ...r2, pecas }]);
    const md = relatorioEmMarkdown(rel);
    expect(md).toContain('PC: Ryzen | 7');
    // A célula da tabela só tem texto que a gente monta (medido, média, selos): todas com 6 barras.
    for (const linha of md.split('\n').filter((x) => x.startsWith('| ') && !x.startsWith('| Peça'))) {
      expect(linha.replace(/\\\|/g, '').split('|').length, linha).toBe(7);
    }
  });

  it('cabe no teto do canal e o nome sugerido leva a data', () => {
    const rel = relatorioDe('r3');
    expect(new TextEncoder().encode(relatorioEmMarkdown(rel)).length).toBeLessThan(MAX_BYTES_MD);
    expect(nomeDoArquivo(rel, 'md')).toBe('benchmaxxing-2026-12-09.md');
    expect(nomeDoArquivo(rel, 'pdf')).toBe('benchmaxxing-2026-12-09.pdf');
  });

  it('usa as peças do perfil numa rodada de antes da 0.9.0 e avisa', () => {
    const antiga: Rodada = { ...(rodadasExemplo[0] as Rodada), pecas: undefined };
    const notas = notasDasRodadas([antiga], perfilExemplo.specs);
    const nota = notas.get(antiga.id)!;
    const rel = montarRelatorio(antiga, nota, [antiga], notas, nota.specs, BASE, OPCOES);
    expect(relatorioEmMarkdown(rel)).toContain('Peças do perfil atual');
  });
});

describe('pedidoDoRelatorio', () => {
  it('lê a rodada e a marca de exemplo da URL', () => {
    expect(pedidoDoRelatorio('?relatorio=r2&exemplo=1')).toEqual({ rodadaId: 'r2', exemplo: true });
    expect(pedidoDoRelatorio('?relatorio=0f8e2c1a-1111-4222-8333-944455556666')).toEqual({
      rodadaId: '0f8e2c1a-1111-4222-8333-944455556666',
      exemplo: false,
    });
  });

  it('fora do modo relatório: null; id estranho vira vazio (rodada que não existe)', () => {
    expect(pedidoDoRelatorio('')).toBeNull();
    expect(pedidoDoRelatorio('?boas-vindas')).toBeNull();
    expect(pedidoDoRelatorio('?relatorio=..%2Fx')).toEqual({ rodadaId: '', exemplo: false });
  });
});
