import { describe, expect, it } from 'vitest';
import type { Perfil } from '../src/domain/tipos';
import { abrirBanco, lerPerfil, limparPerfil, migrar, salvarPerfil } from './banco';

/** v0.14.0: o perfil gravado leva os avisos dispensados, só com os campos deles. */

const perfil: Perfil = {
  versao: 1,
  iniciais: 'JBA',
  boasVindasConcluida: true,
  jogos: [],
  specs: {
    cpu: { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: {} },
    gpu: { tipo: 'gpu', nome: 'Radeon RX 9060 XT 16 GB', detalhes: {} },
    placa: null,
    fonte: { watts: 600, certificacao: '80 Plus' },
    ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
    armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000 }],
  },
};

describe('limparPerfil e o banco com avisosDispensados (v0.14.0)', () => {
  it('copia os avisos dispensados sem campos a mais; sem o campo, nada', () => {
    const dispensa = { id: 'gpu-hotspot-diferenca', valor: 38, data: '2026-11-17T10:00:00.000Z', peca: 'gpu' as const };
    const limpo = limparPerfil({ ...perfil, avisosDispensados: [{ ...dispensa, extra: 1 } as typeof dispensa] });
    expect(limpo.avisosDispensados).toEqual([dispensa]);
    expect(limparPerfil(perfil)).not.toHaveProperty('avisosDispensados');

    const db = abrirBanco(':memory:');
    try {
      migrar(db);
      salvarPerfil(db, { ...perfil, avisosDispensados: [dispensa] });
      expect(lerPerfil(db)?.avisosDispensados).toEqual([dispensa]);
    } finally {
      db.close();
    }
  });
});
