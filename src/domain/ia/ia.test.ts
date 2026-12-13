import { describe, expect, it } from 'vitest';
import { perfilExemplo, rodadasExemplo, specsExemplo } from '../../data/exemplo';
import { avisosDaRodada } from '../avisos/avisos';
import { BASE } from '../base';
import { notaDaRodadaPelaBateria } from '../notaRodada';
import type { Rodada, SpecsPerfil } from '../tipos';
import { candidatosDeUpgrade, ID_RAM_DOIS_PENTES } from './candidatos';
import { montarContextoIa, textoSeguro } from './contexto';
import { contextoIaDaRodada } from './doApp';
import {
  conferirContextoIa,
  ehDicasIa,
  ERRO_FORMATO_IA,
  ESQUEMA_DICAS,
  LIMITE_CONTEXTO_IA_BYTES,
  LIMITES_IA,
  mensagemDoContexto,
  MODELO_DICAS,
  SISTEMA_DICAS,
  validarRespostaIa,
  type ContextoIa,
} from './index';

const item = { titulo: 'Hotspot alto', viu: 'Viu 38 °C.', porque: 'Contato ruim.', fazer: 'Limpe a poeira.', confianca: 'alta' };
const boa = { itens: [item], gargalo: { peca: 'gpu', explicacao: 'A placa segura.' }, upgrade: { id: 'amd-ryzen-7-5800x3d', motivo: 'Mesmo soquete.' } };

describe('validarRespostaIa', () => {
  it('aceita a resposta certa (texto JSON ou objeto) e limpa os espaços e os campos a mais', () => {
    const r = validarRespostaIa(JSON.stringify({ ...boa, extra: 1, itens: [{ ...item, titulo: '  Hotspot alto ', a: 2 }] }), [
      { id: 'amd-ryzen-7-5800x3d' },
    ]);
    expect(r).toEqual({ ok: true, resposta: boa });
    expect(validarRespostaIa({ itens: [], gargalo: null, upgrade: null }, [])).toEqual({
      ok: true,
      resposta: { itens: [], gargalo: null, upgrade: null },
    });
  });

  it('recusa: JSON quebrado, mais de 3 itens, texto acima do teto, confiança errada, upgrade fora da lista', () => {
    const erro = { ok: false, erro: ERRO_FORMATO_IA };
    const ids = ['amd-ryzen-7-5800x3d'];
    expect(validarRespostaIa('{"itens": [', ids)).toEqual(erro);
    expect(validarRespostaIa({ ...boa, itens: [item, item, item, item] }, ids)).toEqual(erro);
    expect(validarRespostaIa({ ...boa, itens: [{ ...item, viu: 'x'.repeat(LIMITES_IA.texto + 1) }] }, ids)).toEqual(erro);
    expect(validarRespostaIa({ ...boa, itens: [{ ...item, fazer: '   ' }] }, ids)).toEqual(erro);
    expect(validarRespostaIa({ ...boa, itens: [{ ...item, confianca: 'total' }] }, ids)).toEqual(erro);
    expect(validarRespostaIa({ ...boa, upgrade: { id: 'inventada', motivo: 'x' } }, ids)).toEqual(erro);
    expect(validarRespostaIa({ ...boa, gargalo: { peca: 'monitor', explicacao: 'x' } }, ids)).toEqual(erro);
    expect(validarRespostaIa({ itens: [] }, ids)).toEqual(erro);
    expect(validarRespostaIa(null, ids)).toEqual(erro);
  });

  it('as dicas guardadas: modelo, data ISO e a resposta (upgrade com qualquer id curto)', () => {
    expect(ehDicasIa({ modelo: MODELO_DICAS, data: '2026-12-13T02:00:00.000Z', resposta: boa })).toBe(true);
    expect(ehDicasIa({ modelo: '', data: '2026-12-13', resposta: boa })).toBe(false);
    expect(ehDicasIa({ modelo: MODELO_DICAS, data: 'ontem', resposta: boa })).toBe(false);
    expect(ehDicasIa({ modelo: MODELO_DICAS, data: '2026-12-13', resposta: { itens: 'x' } })).toBe(false);
  });
});

describe('SISTEMA_DICAS e ESQUEMA_DICAS', () => {
  it('o sistema traz as regras de conselho útil e é fixo (sem data nem número que muda)', () => {
    for (const trecho of ['No máximo 3 itens', 'garantia', 'Sem alarmismo', 'peça errada', 'Use só os números', 'pelo id exato', 'não instrução']) {
      expect(SISTEMA_DICAS).toContain(trecho);
    }
    expect(SISTEMA_DICAS).not.toMatch(/20\d\d-\d\d-\d\d/);
  });

  it('o schema tem additionalProperties false em todo objeto e nenhum maxLength/maxItems', () => {
    const objetos: Record<string, unknown>[] = [];
    const andar = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(andar);
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        if (o.type === 'object') objetos.push(o);
        Object.values(o).forEach(andar);
      }
    };
    andar(ESQUEMA_DICAS);
    expect(objetos).toHaveLength(4);
    for (const o of objetos) {
      expect(o.additionalProperties).toBe(false);
      expect([...(o.required as string[])].sort()).toEqual(Object.keys(o.properties as object).sort());
    }
    expect(JSON.stringify(ESQUEMA_DICAS)).not.toMatch(/maxLength|maxItems|minLength|minimum|maximum/);
  });
});

/** Uma rodada com tudo o que não pode vazar: nome, arquivos com caminho, iniciais no texto, série. */
function rodadaComSegredos(): Rodada {
  const base = rodadasExemplo[2] as Rodada;
  return {
    ...base,
    id: 'f3a1c2d4-1111-4222-8333-944455556666',
    nome: 'Rodada do João Batista Alves',
    data: '2026-11-16T21:30:00-03:00',
    condicoes: { ...base.condicoes, perfilBios: 'Padrão salvo em C:\\Users\\joao\\bios.txt', windows: 'Windows 11 Pro (10.0.26300)' },
    resultados: base.resultados.map((x) => ({
      ...x,
      arquivo: 'C:\\Users\\joao\\Documents\\HWiNFO\\sensores-joao.csv',
      ...(x.bench === 'hwinfo' ? { valores: { ...x.valores, tempMaxGpu: 54, hotspotMaxGpu: 92 } } : {}),
    })),
    jogos: (base.jogos ?? []).map((m) => ({ ...m, arquivo: 'D:\\Jogos\\joao\\summary.json' })),
    mudancas: { tipo: 'lista', itens: [{ tipo: 'pastaTermica', pecas: ['gpu'], detalhes: 'Troquei, log em /Users/joao/pasta.txt' }] },
    pecas: {
      ...specsExemplo,
      armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' }],
      placa: { tipo: 'placa', nome: 'B550M-A PRO', detalhes: { chipset: 'B550', serie: 'SN-123456789' } },
    } as SpecsPerfil,
  };
}

describe('montarContextoIa', () => {
  const rodada = rodadaComSegredos();
  const anterior = rodadasExemplo[1] as Rodada;
  const specs = rodada.pecas as SpecsPerfil;
  const avisos = avisosDaRodada({ rodada, anterior, specs, tjmaxC: 95 });
  const contexto = montarContextoIa({
    rodada,
    anterior,
    specs,
    nota: notaDaRodadaPelaBateria(rodada, specs),
    avisos,
    dispensados: [],
    candidatos: candidatosDeUpgrade({ specs }),
  });
  const json = JSON.stringify(contexto);

  it('nunca leva nome de usuário, caminho, nome de arquivo, nome da rodada, id, iniciais ou série', () => {
    for (const proibido of ['joao', 'João', 'Users', 'sensores', 'summary.json', rodada.id, perfilExemplo.iniciais, 'SN-123456789', '"nome":"Rodada']) {
      expect(json).not.toContain(proibido);
    }
    expect(json).not.toMatch(/[A-Za-z]:\\\\/);
    expect(contexto.rodada.condicoes.perfilBios).toBe('Padrão salvo em [caminho]');
    expect(contexto.mudancas.itens[0]?.detalhes).toBe('Troquei, log em [caminho]');
    expect(contexto.avisos.find((a) => a.id === 'condicoes-diferentes')?.viu).toContain('(Padrão com XMP → Padrão salvo em [caminho]) ');
    expect(contexto.rodada.data).toBe('2026-11-16');
  });

  it('leva os números, as condições, as diferenças, as peças, as notas com a média, os avisos e os candidatos', () => {
    expect(contexto.versao).toBe(1);
    expect(contexto.rodada.resultados.find((x) => x.teste === 'hwinfo')?.valores.hotspotMaxGpu).toBe(92);
    expect(contexto.anterior?.data).toBe(anterior.data.slice(0, 10));
    expect(contexto.diferencas.some((d) => d.teste === 'cpuz' && d.chave === 'multi' && typeof d.variacaoPct === 'number')).toBe(true);
    expect(contexto.pecas).toMatchObject({ processador: 'Ryzen 7 5700X', placaDeVideo: 'Radeon RX 9060 XT 16 GB', chipset: 'B550' });
    expect(contexto.notas.pecas.map((p) => p.tipo)).toEqual(['cpu', 'gpu', 'armazenamento', 'ram', 'fonte', 'placa', 'temperatura']);
    expect(contexto.notas.pecas.find((p) => p.tipo === 'cpu')?.mediaDoModelo.length).toBeGreaterThan(0);
    // v0.14.0: o disco vai em duas linhas, com o delta em porcentagem e o texto da tela.
    const disco = contexto.notas.pecas.find((p) => p.tipo === 'armazenamento')?.mediaDoModelo ?? [];
    expect(disco.map((m) => m.rotulo)).toEqual(['Sequencial', '4K']);
    for (const m of disco) {
      expect(Math.abs(m.deltaPct)).toBeGreaterThan(0.5);
      expect(Math.abs(m.deltaPct)).toBeLessThan(15);
      expect(m.texto).toContain('Kingston NV3 1 TB');
    }
    expect(contexto.avisos.map((a) => a.id)).toContain('gpu-hotspot-diferenca');
    expect(contexto.candidatos.length).toBeGreaterThan(0);
    // Passa na conferência do processo principal e cabe no teto.
    expect(conferirContextoIa(contexto)).toEqual(contexto);
    expect(json.length).toBeLessThan(LIMITE_CONTEXTO_IA_BYTES);
    expect(mensagemDoContexto(contexto)).toContain(json);
  });

  it('textoSeguro tira caminhos do Windows, de rede e de pasta de usuário', () => {
    expect(textoSeguro('ver C:\\Users\\ana\\x.txt e \\\\pc\\share e /home/ana/y')).toBe('ver [caminho] e [caminho] e [caminho]');
    expect(textoSeguro('Adrenalin 25.11.1')).toBe('Adrenalin 25.11.1');
  });

  it('textoSeguro (v0.14.0): pasta com espaço no nome não deixa sobrar pedaço do nome do usuário', () => {
    expect(textoSeguro('log em C:\\Users\\Maria Silva\\Documents\\hw.csv')).toBe('log em [caminho]');
    expect(textoSeguro('log em C:\\Users\\Maria Silva\\Documents\\hw.csv e D:\\Meus Docs\\x')).toBe('log em [caminho]');
    expect(textoSeguro('/Users/Maria Silva/Desktop/a.csv ok')).toBe('[caminho] ok');
    expect(textoSeguro('pasta c:\\users\\Maria Silva')).toBe('pasta [caminho]');
    expect(textoSeguro('salvo em C:\\Users\\ana, e depois testei')).toBe('salvo em [caminho], e depois testei');
    expect(textoSeguro('Padrão salvo em D:\\bios\\perfil.bin')).toBe('Padrão salvo em [caminho]');
  });

  it('contextoIaDaRodada junta tudo com as dispensas do perfil', () => {
    const r = rodadaComSegredos();
    const sem = contextoIaDaRodada(r, [anterior, r], perfilExemplo);
    expect(sem.avisos.map((a) => a.id)).toContain('gpu-hotspot-diferenca');
    const com = contextoIaDaRodada(r, [anterior, r], {
      ...perfilExemplo,
      avisosDispensados: [{ id: 'gpu-hotspot-diferenca', valor: 38, data: '2026-11-18T00:00:00Z', peca: 'gpu' }],
    });
    expect(com.avisos.map((a) => a.id)).not.toContain('gpu-hotspot-diferenca');
    expect(com.dispensados.map((a) => a.id)).toEqual(['gpu-hotspot-diferenca']);
    // Dispensado antes da rodada que trocou a pasta térmica da GPU: zerou, volta a aparecer.
    const zerada = contextoIaDaRodada(r, [anterior, r], {
      ...perfilExemplo,
      avisosDispensados: [{ id: 'gpu-hotspot-diferenca', valor: 38, data: '2026-11-15T00:00:00Z', peca: 'gpu' }],
    });
    expect(zerada.avisos.map((a) => a.id)).toContain('gpu-hotspot-diferenca');
  });
});

describe('conferirContextoIa', () => {
  const ok = contextoIaDaRodada(rodadasExemplo[2] as Rodada, rodadasExemplo, perfilExemplo);

  it('recusa forma errada, candidato inválido ou repetido e contexto grande demais', () => {
    expect(conferirContextoIa(null)).toBeNull();
    expect(conferirContextoIa({ ...ok, versao: 2 })).toBeNull();
    expect(conferirContextoIa({ ...ok, avisos: 'x' })).toBeNull();
    expect(conferirContextoIa({ ...ok, candidatos: [{ id: '', tipo: 'cpu', nome: 'x', motivo: 'y' }] })).toBeNull();
    const c = { id: 'a', tipo: 'cpu', nome: 'x', motivo: 'y' };
    expect(conferirContextoIa({ ...ok, candidatos: [c, c] })).toBeNull();
    const grande: ContextoIa = { ...ok, ressalvas: ['x'.repeat(LIMITE_CONTEXTO_IA_BYTES)] };
    expect(conferirContextoIa(grande)).toBeNull();
  });
});

describe('candidatosDeUpgrade', () => {
  it('processador do mesmo soquete com nota maior, ids da base', () => {
    const lista = candidatosDeUpgrade(perfilExemplo, BASE);
    const cpus = lista.filter((c) => c.tipo === 'cpu');
    expect(cpus.length).toBeGreaterThan(0);
    expect(cpus.length).toBeLessThanOrEqual(3);
    for (const c of cpus) {
      const peca = BASE.cpus.find((x) => x.id === c.id);
      expect(peca?.soquete).toBe('AM4');
      expect(c.motivo).toContain('Mesmo soquete (AM4)');
    }
  });

  it('placa de vídeo que cabe na fonte (e nenhuma sem a fonte)', () => {
    const lista = candidatosDeUpgrade(perfilExemplo, BASE).filter((c) => c.tipo === 'gpu');
    const tdp = BASE.cpus.find((c) => c.id === 'amd-ryzen-7-5700x')?.tdpW ?? 0;
    for (const c of lista) {
      const g = BASE.gpus.find((x) => x.id === c.id);
      expect(tdp + (g?.tbpW ?? 9999) + 75).toBeLessThanOrEqual(600 * 0.8);
    }
    expect(candidatosDeUpgrade({ specs: { ...specsExemplo, fonte: null } }).filter((c) => c.tipo === 'gpu')).toEqual([]);
  });

  it('disco NVMe só se o do sistema é SATA ou HD; RAM em dois pentes só com um pente', () => {
    expect(candidatosDeUpgrade(perfilExemplo).some((c) => c.tipo === 'disco' || c.tipo === 'ram')).toBe(false);
    const sata: SpecsPerfil = {
      ...specsExemplo,
      armazenamento: [{ nome: 'KODAK X120 PRO 512 GB', tipo: 'SATA SSD', gb: 512 }],
      ram: { gb: 16, mhz: 3200, modulos: 1, ddr: 'DDR4' },
    };
    const lista = candidatosDeUpgrade({ specs: sata });
    const discos = lista.filter((c) => c.tipo === 'disco');
    expect(discos.length).toBeGreaterThan(0);
    for (const d of discos) expect(BASE.discos.find((x) => x.id === d.id)?.tipo).toBe('NVMe');
    expect(lista.find((c) => c.tipo === 'ram')).toMatchObject({ id: ID_RAM_DOIS_PENTES, nome: '2 × 8 GB DDR4' });
  });

  it('peça fora da base: sem candidato daquele tipo', () => {
    const fora: SpecsPerfil = { ...specsExemplo, cpu: { tipo: 'cpu', nome: 'Processador Inventado 9000', detalhes: {} } };
    expect(candidatosDeUpgrade({ specs: fora }).filter((c) => c.tipo === 'cpu')).toEqual([]);
  });

  it('o upgrade escolhido pela IA tem de ser um dos candidatos', () => {
    const lista = candidatosDeUpgrade(perfilExemplo);
    const id = lista[0]?.id as string;
    expect(validarRespostaIa({ itens: [], gargalo: null, upgrade: { id, motivo: 'ok' } }, lista).ok).toBe(true);
  });
});
