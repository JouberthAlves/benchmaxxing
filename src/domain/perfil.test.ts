import { describe, expect, it } from 'vitest';
import {
  BATERIA_PADRAO,
  bateriaDe,
  ehPerfil,
  ehPreparacao,
  ehTipoBateria,
  IDS_PREPARACAO,
  LIMITES_PERFIL,
  migrarPerfil,
  NOME_BATERIA,
  perfilDaBoasVindas,
  perfilNosLimites,
  preparacaoAbreSozinha,
  TIPOS_BATERIA,
} from './perfil';
import { perfilExemplo } from '../data/exemplo';
import { LIMITES_RAM, WATTS_MAX, WATTS_MIN } from './pecas';
import { IDS_TEMAS, temaDoPerfil } from './temas';
import type { Perfil } from './tipos';

function perfilValido(): Record<string, unknown> {
  return {
    versao: 1,
    iniciais: 'JBA',
    boasVindasConcluida: true,
    jogos: [{ id: 'cyberpunk-2077', nome: 'Cyberpunk 2077', resolucao: '1080p', preset: 'Alto', trecho: 'benchmark do jogo' }],
    specs: {
      cpu: { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: { detalhe: '8 núcleos, 16 threads' } },
      gpu: { tipo: 'gpu', nome: 'Radeon RX 9060 XT 16 GB', detalhes: {} },
      placa: null,
      fonte: null,
      ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
      armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000 }],
    },
  };
}

describe('migrarPerfil', () => {
  it('aceita um perfil versão 1 válido', () => {
    expect(migrarPerfil(perfilValido())).toMatchObject({ versao: 1, iniciais: 'JBA' });
  });

  it('perfil sem versão (antes da v0.4.0 final) vira versão 1', () => {
    const semVersao = perfilValido();
    delete semVersao.versao;
    expect(migrarPerfil(semVersao)?.versao).toBe(1);
  });

  it('descarta versão desconhecida e o que não é objeto', () => {
    expect(migrarPerfil({ ...perfilValido(), versao: 2 })).toBeNull();
    expect(migrarPerfil(null)).toBeNull();
    expect(migrarPerfil('perfil')).toBeNull();
    expect(migrarPerfil([])).toBeNull();
  });

  it('com a boas-vindas concluída, exige as 3 letras; antes, aceita pela metade', () => {
    expect(migrarPerfil({ ...perfilValido(), iniciais: 'JB' })).toBeNull();
    expect(migrarPerfil({ ...perfilValido(), iniciais: 'JB', boasVindasConcluida: false })).not.toBeNull();
    expect(migrarPerfil({ ...perfilValido(), iniciais: 'jb', boasVindasConcluida: false })).toBeNull();
  });

  it('descarta campo errado sem derrubar (disco de tipo desconhecido, fonte com 0 W, jogo sem id)', () => {
    const p = perfilValido();
    const specs = p.specs as Record<string, unknown>;
    expect(migrarPerfil({ ...p, specs: { ...specs, armazenamento: [{ nome: 'X', tipo: 'Fita', gb: 1 }] } })).toBeNull();
    expect(migrarPerfil({ ...p, specs: { ...specs, fonte: { watts: 0, certificacao: '' } } })).toBeNull();
    expect(migrarPerfil({ ...p, jogos: [{ id: '', nome: 'X', resolucao: '1080p', preset: 'Alto', trecho: '' }] })).toBeNull();
  });

  // v0.7.0: PC com DDR5 é aceito (a tela avisa que a DDR5 ainda não tem nota); outra memória, não.
  it('aceita perfil com RAM DDR5 e descarta tipo de memória desconhecido', () => {
    const p = perfilValido();
    const specs = p.specs as Record<string, unknown>;
    const ddr5 = migrarPerfil({ ...p, specs: { ...specs, ram: { gb: 32, mhz: 6000, modulos: 2, ddr: 'DDR5' } } });
    expect(ddr5?.specs.ram.ddr).toBe('DDR5');
    expect(migrarPerfil({ ...p, specs: { ...specs, ram: { gb: 32, mhz: 6000, modulos: 2, ddr: 'DDR3' } } })).toBeNull();
  });

  it('v0.9.0: aceita e mantém o baseId das peças e dos discos; baseId vazio ou que não é texto é recusado', () => {
    const p = perfilValido();
    const specs = p.specs as Record<string, unknown>;
    const cpu = { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: {}, baseId: 'amd-ryzen-7-5700x' };
    const disco = { nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' };
    const lido = migrarPerfil({ ...p, specs: { ...specs, cpu, armazenamento: [disco] } });
    expect(lido?.specs.cpu.baseId).toBe('amd-ryzen-7-5700x');
    expect(lido?.specs.armazenamento[0]?.baseId).toBe('kingston-nv3-1tb');
    expect(migrarPerfil({ ...p, specs: { ...specs, cpu: { ...cpu, baseId: '' } } })).toBeNull();
    expect(migrarPerfil({ ...p, specs: { ...specs, armazenamento: [{ ...disco, baseId: 7 }] } })).toBeNull();
  });
});

describe('preparacao (v0.8.0)', () => {
  it('aceita a preparação válida e o perfil sem ela', () => {
    const preparacao = { feitos: ['hwinfo', 'cpuz', 'cyberpunk'], concluida: false, pastaLogHwinfo: 'C:\\Users\\x\\Documents\\logs' };
    expect(migrarPerfil({ ...perfilValido(), preparacao })?.preparacao).toEqual(preparacao);
    expect(migrarPerfil({ ...perfilValido(), preparacao: { feitos: [], concluida: true } })?.preparacao).toEqual({
      feitos: [],
      concluida: true,
    });
    expect(migrarPerfil(perfilValido())?.preparacao).toBeUndefined();
  });

  it('ehPreparacao recusa programa desconhecido, concluida que não é booleano e pasta vazia ou longa', () => {
    expect(ehPreparacao({ feitos: ['cinebench2024'], concluida: false })).toBe(false);
    expect(ehPreparacao({ feitos: ['hwinfo'], concluida: 'sim' })).toBe(false);
    expect(ehPreparacao({ feitos: 'hwinfo', concluida: false })).toBe(false);
    expect(ehPreparacao({ feitos: [], concluida: false, pastaLogHwinfo: '  ' })).toBe(false);
    expect(ehPreparacao({ feitos: [], concluida: false, pastaLogHwinfo: 'C:\\'.padEnd(2000, 'a') })).toBe(false);
    expect(ehPreparacao({ feitos: [], concluida: false, pastaLogHwinfo: 42 })).toBe(false);
    expect(ehPreparacao(null)).toBe(false);
    expect(ehPreparacao({ feitos: [...IDS_PREPARACAO], concluida: true })).toBe(true);
  });

  it('preparação errada sai sozinha, sem jogar fora o perfil (é opcional)', () => {
    const perfil = migrarPerfil({ ...perfilValido(), preparacao: { feitos: ['outro'], concluida: 1 } });
    expect(perfil).toMatchObject({ iniciais: 'JBA' });
    expect(perfil && 'preparacao' in perfil).toBe(false);
    // O ehPerfil (a conferência estrita) continua recusando a forma errada.
    expect(ehPerfil({ ...perfilValido(), preparacao: { feitos: ['outro'], concluida: 1 } })).toBe(false);
  });
});

describe('preparacao: boas-vindas e abertura sozinha (v0.8.0)', () => {
  const base = migrarPerfil(perfilValido()) as Perfil;
  const preparacao = { feitos: ['hwinfo' as const], concluida: false, pastaLogHwinfo: 'D:\\bateria\\logs' };

  it('refazer a boas-vindas não apaga a preparação salva', () => {
    const atual: Perfil = { ...base, preparacao };
    const novo: Perfil = { ...base, iniciais: 'XYZ' };
    expect(perfilDaBoasVindas(atual, novo)).toEqual({ ...novo, preparacao });
    expect(perfilDaBoasVindas(atual, novo).iniciais).toBe('XYZ');
    // Sem preparação salva: fica o que a boas-vindas devolveu.
    expect('preparacao' in perfilDaBoasVindas(base, novo)).toBe(false);
  });

  it('abre sozinha só na Nova rodada, sem rodada salva, sem concluir e sem ter pulado', () => {
    const pode = { naNovaRodada: true, carregando: false, rodadasSalvas: 0, preparacao: undefined, pulada: false };
    expect(preparacaoAbreSozinha(pode)).toBe(true);
    expect(preparacaoAbreSozinha({ ...pode, preparacao })).toBe(true);
    expect(preparacaoAbreSozinha({ ...pode, preparacao: { ...preparacao, concluida: true } })).toBe(false);
    expect(preparacaoAbreSozinha({ ...pode, naNovaRodada: false })).toBe(false);
    expect(preparacaoAbreSozinha({ ...pode, carregando: true })).toBe(false);
    expect(preparacaoAbreSozinha({ ...pode, rodadasSalvas: 1 })).toBe(false);
    expect(preparacaoAbreSozinha({ ...pode, pulada: true })).toBe(false);
  });

  it('ehPreparacao recusa uma lista de feitos longa demais', () => {
    expect(ehPreparacao({ feitos: Array(IDS_PREPARACAO.length * 2).fill('hwinfo'), concluida: false })).toBe(true);
    expect(ehPreparacao({ feitos: Array(IDS_PREPARACAO.length * 2 + 1).fill('hwinfo'), concluida: false })).toBe(false);
  });
});

describe('tema (v0.10.0)', () => {
  it('aceita cada tema conhecido e o perfil sem tema', () => {
    for (const tema of IDS_TEMAS) expect(migrarPerfil({ ...perfilValido(), tema })?.tema).toBe(tema);
    const semTema = migrarPerfil(perfilValido());
    expect(semTema && 'tema' in semTema).toBe(false);
  });

  it('tema errado sai sozinho, sem jogar fora o perfil (é opcional)', () => {
    for (const tema of ['vaporwave', '', 3, null, { id: 'claro' }]) {
      const perfil = migrarPerfil({ ...perfilValido(), tema });
      expect(perfil).toMatchObject({ iniciais: 'JBA' });
      expect(perfil && 'tema' in perfil).toBe(false);
    }
    // O ehPerfil (a conferência estrita) recusa; preparação e tema errados juntos saem os dois.
    expect(ehPerfil({ ...perfilValido(), tema: 'vaporwave' })).toBe(false);
    const doisErrados = migrarPerfil({ ...perfilValido(), tema: 'x', preparacao: { feitos: 'x', concluida: 1 } });
    expect(doisErrados).toMatchObject({ iniciais: 'JBA' });
  });

  it('refazer a boas-vindas não troca o tema escolhido', () => {
    const base = migrarPerfil(perfilValido()) as Perfil;
    const novo: Perfil = { ...base, iniciais: 'XYZ' };
    expect(perfilDaBoasVindas({ ...base, tema: 'natureza' }, novo)).toEqual({ ...novo, tema: 'natureza' });
    expect('tema' in perfilDaBoasVindas(base, novo)).toBe(false);
  });

  it('temaDoPerfil: sem o campo ou com valor estranho, o padrão', () => {
    expect(temaDoPerfil({})).toBe('padrao');
    expect(temaDoPerfil({ tema: 'occt' })).toBe('occt');
    expect(temaDoPerfil({ tema: 'nada' })).toBe('padrao');
  });
});

describe('bateria (v0.12.0)', () => {
  it('as duas baterias, na ordem das Configurações; a padrão é a Clássica', () => {
    expect(TIPOS_BATERIA).toEqual(['classica', 'blender']);
    expect(BATERIA_PADRAO).toBe('classica');
    expect(TIPOS_BATERIA.map((b) => NOME_BATERIA[b])).toEqual(['Clássica', 'Blender']);
    expect(ehTipoBateria('classica')).toBe(true);
    expect(ehTipoBateria('blender')).toBe(true);
    for (const v of ['Blender', 'classic', '', null, undefined, 1, {}]) expect(ehTipoBateria(v), String(v)).toBe(false);
  });

  it('aceita cada bateria; o perfil sem bateria (de antes da 0.12.0) continua sem o campo', () => {
    for (const bateria of TIPOS_BATERIA) expect(migrarPerfil({ ...perfilValido(), bateria })?.bateria).toBe(bateria);
    const antigo = migrarPerfil(perfilValido());
    expect(antigo).toMatchObject({ iniciais: 'JBA' });
    expect(antigo && 'bateria' in antigo).toBe(false);
    expect(ehPerfil({ ...perfilValido(), bateria: 'blender' })).toBe(true);
  });

  it('bateria errada (de um app mais novo ou editada à mão) sai sozinha, sem jogar fora o perfil', () => {
    for (const bateria of ['outra', 'Blender', '', 3, null, { id: 'blender' }]) {
      const perfil = migrarPerfil({ ...perfilValido(), bateria });
      expect(perfil, JSON.stringify(bateria)).toMatchObject({ iniciais: 'JBA' });
      expect(perfil && 'bateria' in perfil).toBe(false);
    }
    // O ehPerfil (a conferência estrita) recusa; tema e bateria errados juntos saem os dois.
    expect(ehPerfil({ ...perfilValido(), bateria: 'outra' })).toBe(false);
    const doisErrados = migrarPerfil({ ...perfilValido(), tema: 'x', bateria: 'y' });
    expect(doisErrados).toMatchObject({ iniciais: 'JBA' });
    expect(doisErrados && ('tema' in doisErrados || 'bateria' in doisErrados)).toBe(false);
  });

  it('refazer a boas-vindas não troca a bateria escolhida', () => {
    const base = migrarPerfil(perfilValido()) as Perfil;
    const novo: Perfil = { ...base, iniciais: 'XYZ' };
    expect(perfilDaBoasVindas({ ...base, bateria: 'blender' }, novo)).toEqual({ ...novo, bateria: 'blender' });
    expect('bateria' in perfilDaBoasVindas(base, novo)).toBe(false);
  });

  it('bateriaDe: perfil ou rodada sem o campo, ou com valor estranho, a Clássica', () => {
    expect(bateriaDe({})).toBe('classica');
    expect(bateriaDe({ bateria: 'blender' })).toBe('blender');
    expect(bateriaDe({ bateria: 'classica' })).toBe('classica');
    expect(bateriaDe({ bateria: 'nada' })).toBe('classica');
    expect(bateriaDe({ bateria: null })).toBe('classica');
  });
});

describe('perfilNosLimites (v0.13.0: o perfil:salvar recusa o que os campos não deixam digitar)', () => {
  const nos = (mudar: (p: Perfil) => void): boolean => {
    const p = structuredClone(perfilExemplo);
    mudar(p);
    return perfilNosLimites(p);
  };

  it('aceita o perfil de exemplo, a leitura do PC sem a velocidade da RAM e a fonte "Não sei"', () => {
    expect(perfilNosLimites(perfilExemplo)).toBe(true);
    expect(nos((p) => (p.specs.ram.mhz = 0))).toBe(true);
    expect(nos((p) => (p.specs.fonte = null))).toBe(true);
    expect(nos((p) => (p.specs.placa = null))).toBe(true);
    expect(nos((p) => (p.specs.cpu.nome = 'x'.repeat(200)))).toBe(true);
  });

  it('usa os mesmos limites dos campos (pecas.ts)', () => {
    expect(LIMITES_PERFIL.wattsMin).toBe(WATTS_MIN);
    expect(LIMITES_PERFIL.wattsMax).toBe(WATTS_MAX);
    expect(LIMITES_PERFIL.ramGb).toEqual(LIMITES_RAM.gb);
    expect(LIMITES_PERFIL.ramMhzMax).toBe(LIMITES_RAM.mts.max);
  });

  it('v0.13.0: aceita o que a leitura do Windows grava, mesmo fora do campo (clock de SMBIOS antigo, muitos pentes)', () => {
    expect(nos((p) => (p.specs.ram = { ...p.specs.ram, mhz: 667, modulos: 24 }))).toBe(true);
    expect(nos((p) => (p.specs.ram.mhz = 533))).toBe(true);
    expect(nos((p) => (p.specs.ram.modulos = 64))).toBe(true);
  });

  it('recusa nomes enormes', () => {
    expect(nos((p) => (p.specs.cpu.nome = 'x'.repeat(600)))).toBe(false);
    expect(nos((p) => (p.specs.gpu.nome = 'x'.repeat(100_000)))).toBe(false);
    expect(nos((p) => (p.specs.cpu.detalhes = { núcleos: 'x'.repeat(201) }))).toBe(false);
    expect(nos((p) => (p.specs.cpu.detalhes = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`k${i}`, 'v']))))).toBe(false);
    expect(nos((p) => (p.specs.armazenamento[0]!.nome = 'x'.repeat(201)))).toBe(false);
  });

  it('recusa a peça no lugar errado', () => {
    expect(nos((p) => (p.specs.cpu = { ...p.specs.gpu }))).toBe(false);
  });

  it('recusa RAM, fonte e disco negativos ou absurdos', () => {
    expect(nos((p) => (p.specs.ram.gb = -8))).toBe(false);
    expect(nos((p) => (p.specs.ram.gb = 1e300))).toBe(false);
    expect(nos((p) => (p.specs.ram.gb = 16.5))).toBe(false);
    expect(nos((p) => (p.specs.ram.modulos = 0))).toBe(false);
    expect(nos((p) => (p.specs.ram.modulos = 65))).toBe(false);
    expect(nos((p) => (p.specs.ram.mhz = -1))).toBe(false);
    expect(nos((p) => (p.specs.ram.mhz = 3200.5))).toBe(false);
    expect(nos((p) => (p.specs.ram.mhz = 99_999))).toBe(false);
    expect(nos((p) => (p.specs.fonte = { watts: 50, certificacao: '80 Plus' }))).toBe(false);
    expect(nos((p) => (p.specs.fonte = { watts: 9_999_999, certificacao: '80 Plus' }))).toBe(false);
    expect(nos((p) => (p.specs.armazenamento[0]!.gb = -1))).toBe(false);
    expect(nos((p) => (p.specs.armazenamento[0]!.gb = 1e300))).toBe(false);
  });

  it('recusa jogos demais ou com texto comprido', () => {
    const jogo = perfilExemplo.jogos[0] ?? { id: 'j', nome: 'Jogo', resolucao: '1080p' as const, preset: 'Alto', trecho: 't' };
    expect(nos((p) => (p.jogos = Array.from({ length: 50 }, (_, i) => ({ ...jogo, id: `j${i}` }))))).toBe(true);
    // v0.13.0: 50 pelo "+ Outro jogo" e depois os 7 chips dos conhecidos.
    expect(nos((p) => (p.jogos = Array.from({ length: 57 }, (_, i) => ({ ...jogo, id: `j${i}` }))))).toBe(true);
    expect(nos((p) => (p.jogos = Array.from({ length: 58 }, (_, i) => ({ ...jogo, id: `j${i}` }))))).toBe(false);
    expect(nos((p) => (p.jogos = Array.from({ length: 500 }, (_, i) => ({ ...jogo, id: `j${i}` }))))).toBe(false);
    expect(nos((p) => (p.jogos = [{ ...jogo, nome: 'x'.repeat(61) }]))).toBe(false);
    expect(nos((p) => (p.jogos = [{ ...jogo, trecho: 'x'.repeat(81) }]))).toBe(false);
    expect(nos((p) => (p.jogos = [{ ...jogo, id: 'x'.repeat(81) }]))).toBe(false);
    expect(nos((p) => (p.jogos = [{ ...jogo, preset: 'x'.repeat(61) }]))).toBe(false);
  });
});

describe('v1.5.0: a chave "O Claude pode pedir testes" (campo opcional)', () => {
  it('perfil sem o campo (o da 1.0) continua lendo, e a chave fica desligada', () => {
    const lido = migrarPerfil(perfilValido());
    expect(lido).not.toBeNull();
    expect(lido?.claudePodePedirTestes).toBeUndefined();
  });

  it('booleano passa; outro valor sai sozinho sem jogar o perfil fora', () => {
    expect(migrarPerfil({ ...perfilValido(), claudePodePedirTestes: true })?.claudePodePedirTestes).toBe(true);
    expect(migrarPerfil({ ...perfilValido(), claudePodePedirTestes: false })?.claudePodePedirTestes).toBe(false);
    const torto = migrarPerfil({ ...perfilValido(), claudePodePedirTestes: 'sim' });
    expect(torto).toMatchObject({ iniciais: 'JBA' });
    expect(torto && 'claudePodePedirTestes' in torto).toBe(false);
    expect(ehPerfil({ ...perfilValido(), claudePodePedirTestes: 1 })).toBe(false);
  });

  it('a boas-vindas não mexe na chave', () => {
    const atual = { ...(migrarPerfil(perfilValido()) as Perfil), claudePodePedirTestes: true };
    const novo = migrarPerfil(perfilValido()) as Perfil;
    expect(perfilDaBoasVindas(atual, novo).claudePodePedirTestes).toBe(true);
  });
});
