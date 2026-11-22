import { describe, expect, it } from 'vitest';
import { migrarPerfil } from './perfil';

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
});
