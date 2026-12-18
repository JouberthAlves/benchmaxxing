import { describe, expect, it } from 'vitest';
import { linhasPlacar, notasDasRodadas, placarDaBateria, posicaoSeuPc } from '../data/derivados';
import { perfilExemplo, rodadasExemplo, specsExemplo } from '../data/exemplo';
import { BASE } from './base';
import { BASE_BLENDER } from './blender/baseBlenderDados';
import { notaDaRodada } from './nota';
import { MAX_BYTES_MD } from '../platform/ponte';
import {
  dataLocalIso,
  DESCRICAO_DA_BATERIA,
  historicoMisturado,
  linhaGerado,
  montarRelatorio,
  nomeDoArquivo,
  pedidoDoRelatorio,
  relatorioEmMarkdown,
  semDadosPessoais,
  textoDoPlacar,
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

  it('v1.1.0: chipset da outra marca diz que não combina com o processador (como o Meu PC)', () => {
    const intelComB550: SpecsPerfil = {
      ...specsExemplo,
      cpu: { tipo: 'cpu', nome: 'Intel(R) Core(TM) i7-14700K', detalhes: {} },
      placa: { tipo: 'placa', nome: 'MSI B550M-A PRO', detalhes: {} },
    };
    const rel = relatorioDe('r2', rodadasExemplo.map((r) => ({ ...r, pecas: intelComB550 })));
    const placa = rel.pecas.find((p) => p.tipo === 'placa');
    expect(placa?.nota).toBeNull();
    expect(placa?.medido).toBe('chipset B550, de placa AMD: não combina com o processador Intel');
    // Com a marca certa, o texto de sempre.
    const daMarca = relatorioDe('r2').pecas.find((p) => p.tipo === 'placa');
    expect(daMarca?.medido).toMatch(/^chipset [A-Z0-9]+$/);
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

/* ------------------------------------------------------------------ */
/* v0.12.0: bateria Blender                                            */
/* ------------------------------------------------------------------ */

describe('relatório da bateria Blender (v0.12.0)', () => {
  const [r1, r2] = rodadasExemplo as [Rodada, Rodada];

  /** Uma rodada Blender SINTÉTICA (perto das médias da base Blender), com o Blender rodado pelo app. */
  function rodadaBlender(id: string, data: string, nome: string, cpu = 190.3, gpu = 1615.15): Rodada {
    return {
      ...r2,
      id,
      data,
      nome,
      bateria: 'blender',
      mudancas: { tipo: 'nada' },
      resultados: [
        { bench: 'hwinfo', origem: 'importado', valores: { tempMaxCpu: 78, tempMaxGpu: 70, pptMaxCpu: 90, potMaxGpu: 150 } },
        {
          bench: 'blender-cpu',
          origem: 'importado',
          valores: { pontos: cpu },
          blender: { dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor', backend: 'CPU', versao: '4.5.0' },
        },
        {
          bench: 'blender-gpu',
          origem: 'importado',
          valores: { pontos: gpu },
          blender: { dispositivo: 'AMD Radeon RX 9060 XT', backend: 'HIP', versao: '4.5.0' },
        },
        {
          bench: 'crystaldiskmark',
          origem: 'importado',
          valores: { leituraSeq: 6040, escritaSeq: 5280, leitura4k: 77, escrita4k: 244 },
        },
      ],
    };
  }

  const b1 = rodadaBlender('b1', '2026-12-10', 'Rodada 4 · Blender', 170, 1500);
  const b2 = rodadaBlender('b2', '2026-12-12', 'Rodada 5 · Blender de novo');
  const misturadas = [r1, r2, b1, b2];

  it('a nota é a do Blender, a posição é no placar Blender e o rodapé cita a base Blender', () => {
    const rel = relatorioDe('b2', misturadas);
    const nota = notasDasRodadas(misturadas, specsExemplo).get('b2');
    expect(rel.bateria).toBe('blender');
    expect(rel.geral.nota).toBe(nota?.geral);
    expect(nota?.pecas.find((p) => p.tipo === 'cpu')?.explicacao).toMatch(/^Blender 4\.5\.0 desta rodada/);
    const linhas = linhasPlacar(placarDaBateria('blender').builds, rel.geral.nota);
    expect(rel.geral.posicao).toBe(posicaoSeuPc(linhas));
    expect(rel.geral.total).toBe(17);
    expect(rel.versaoBaseBlender).toBe(BASE_BLENDER.versao);
    expect(linhaGerado(rel)).toBe(
      `Gerado pelo Benchmaxxing v0.10.0 com a base de peças de ${BASE.versao} e a base Blender (Open Data de ${BASE_BLENDER.versao})`,
    );
  });

  it('o medido de CPU e GPU é o Blender (com o backend da placa, quando o app rodou)', () => {
    const rel = relatorioDe('b2', misturadas);
    expect(rel.pecas.find((p) => p.tipo === 'cpu')?.medido).toBe('Blender 190,3 amostras/min');
    expect(rel.pecas.find((p) => p.tipo === 'gpu')?.medido).toBe('Blender 1.615,2 amostras/min (HIP)');
    // Digitado (sem o `blender` do app): sem o backend; sem o Blender: "não medido".
    const digitada: Rodada = {
      ...b2,
      resultados: b2.resultados.flatMap((x) => {
        if (x.bench === 'blender-cpu') return [];
        if (x.bench !== 'blender-gpu') return [x];
        const semInfo = { ...x };
        delete semInfo.blender;
        return [semInfo];
      }),
    };
    const relDigitada = relatorioDe('b2', [r1, r2, b1, digitada]);
    expect(relDigitada.pecas.find((p) => p.tipo === 'gpu')?.medido).toBe('Blender 1.615,2 amostras/min');
    expect(relDigitada.pecas.find((p) => p.tipo === 'cpu')?.medido).toBe('não medido nesta rodada');
  });

  it('a variação é sobre a primeira rodada da mesma bateria (a Clássica não entra na conta)', () => {
    const notas = notasDasRodadas(misturadas, specsExemplo);
    const geral = (id: string) => notas.get(id)?.geral ?? 0;
    const rel = relatorioDe('b2', misturadas);
    expect(rel.geral.variacao).toBeCloseTo(((geral('b2') - geral('b1')) / geral('b1')) * 100);
    expect(rel.resumo).toMatch(/Desde a primeira rodada da bateria Blender \(Rodada 4\), a nota subiu/);
    expect(rel.resumo).not.toMatch(/Rodada 1/);

    // A primeira rodada Blender: sem variação, e o resumo diz que as da Clássica não se comparam.
    const primeira = relatorioDe('b1', misturadas);
    expect(primeira.geral.variacao).toBeNull();
    expect(primeira.resumo).toContain('É a primeira rodada da bateria Blender: as rodadas da outra bateria não se comparam com ela.');

    // Uma rodada da Clássica no mesmo histórico: a variação continua sobre a primeira da Clássica.
    const classica = relatorioDe('r2', misturadas);
    expect(classica.bateria).toBe('classica');
    expect(classica.geral.variacao).toBeCloseTo(((geral('r2') - geral('r1')) / geral('r1')) * 100);
    expect(classica.resumo).toMatch(/Desde a primeira rodada da bateria Clássica \(Rodada 1\)/);
    expect(classica.versaoBaseBlender).toBeNull();
  });

  it('o histórico lista todas as rodadas, cada uma com a sua bateria', () => {
    const rel = relatorioDe('b2', misturadas);
    expect(rel.historico.map((h) => [h.id, h.bateria])).toEqual([
      ['r1', 'classica'],
      ['r2', 'classica'],
      ['b1', 'blender'],
      ['b2', 'blender'],
    ]);
    expect(historicoMisturado(rel)).toBe(true);
    expect(historicoMisturado(relatorioDe('r2'))).toBe(false);
  });

  it('.md: a bateria no cabeçalho, o placar Blender e a bateria de cada rodada no histórico misturado', () => {
    const md = relatorioEmMarkdown(relatorioDe('b2', misturadas));
    const linhas = md.split('\n');
    expect(linhas[0]).toBe('# Benchmaxxing · relatório (09/12/2026) · EXEMPLO');
    expect(md).toContain(`Bateria: Blender (${DESCRICAO_DA_BATERIA.blender})`);
    expect(DESCRICAO_DA_BATERIA.blender).toBe(
      'Blender 4.5.0 no processador e na placa de vídeo, CrystalDiskMark e log do HWiNFO',
    );
    expect(md).toMatch(/Nota geral: [\d.]+ de 10\.000 \(posição \d+ de 17 no placar Blender\)/);
    expect(md).toContain('| CPU | ');
    expect(md).toContain('Blender 190,3 amostras/min');
    expect(md).toContain('Rodadas de baterias diferentes (Clássica e Blender): CPU, GPU e a nota geral não se comparam.');
    expect(md).toMatch(/^1\. 16\/11\/2026 · Rodada 1 · antes da pasta térmica · bateria Clássica · [\d.]+ · Linha de base$/m);
    expect(md).toMatch(/^4\. 12\/12\/2026 · Rodada 5 · Blender de novo · bateria Blender · [\d.]+ · Nada mudou ← esta$/m);
    expect(linhas.filter((x) => x !== '').at(-1)).toContain('e a base Blender (Open Data de');
  });

  it('.md da Clássica: a linha da bateria e o placar como antes (sem marcar as rodadas, que são todas dela)', () => {
    const md = relatorioEmMarkdown(relatorioDe('r2'));
    expect(md).toContain(`Bateria: Clássica (${DESCRICAO_DA_BATERIA.classica})`);
    expect(DESCRICAO_DA_BATERIA.classica).toBe('CPU-Z, FurMark 2, CrystalDiskMark e log do HWiNFO');
    expect(md).toMatch(/\(posição \d+ de 17 no placar\)/);
    expect(md).not.toContain('bateria Clássica ·');
    expect(md).not.toContain('não se comparam');
    expect(textoDoPlacar('classica')).toBe('no placar');
    expect(textoDoPlacar('blender')).toBe('no placar Blender');
  });

  it('as builds dadas (opção) ainda valem no lugar do placar da bateria', () => {
    const notas = notasDasRodadas(misturadas, specsExemplo);
    const nota = notas.get('b2');
    if (!nota) throw new Error('sem a nota b2');
    const builds = placarDaBateria('classica').builds.slice(0, 3);
    const rel = montarRelatorio(b2, nota, misturadas, notas, nota.specs, BASE, { ...OPCOES, builds });
    expect(rel.geral.total).toBe(4);
  });
});
