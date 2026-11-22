import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Perfil } from '../domain/tipos';
import { criarPlataformaElectron } from './electron';
import type { PonteBenchmaxxing } from './ponte';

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

function ponteFalsa(mudar: Partial<PonteBenchmaxxing> = {}): PonteBenchmaxxing {
  return {
    lerPerfil: async () => null,
    salvarPerfil: async () => undefined,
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
});
