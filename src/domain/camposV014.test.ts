import { describe, expect, it } from 'vitest';
import { perfilExemplo, rodadasExemplo } from '../data/exemplo';
import { MODELO_DICAS } from './ia/sistema';
import { PECAS_AFETADAS } from './mudancas';
import {
  ehAvisosDispensados,
  ehPerfil,
  MAX_AVISOS_DISPENSADOS,
  migrarPerfil,
  PECAS_DE_AVISO,
  perfilDaBoasVindas,
  perfilNosLimites,
} from './perfil';
import { conferirRodada, ehRodada, ehRessalvas, limparRodada, MAX_RESSALVAS, rodadaNosLimites } from './rodada';
import type { AvisoDispensado, DicasIa, Perfil, Rodada } from './tipos';

/** v0.14.0: os campos novos da rodada (ressalvas, dicasIa) e do perfil (avisosDispensados). */

/** As de exemplo têm ids curtos ("r3"); as salvas, o randomUUID. */
const comId = (r: Rodada, i: number): Rodada => ({ ...r, id: `0f8e2c1a-1111-4222-8333-94445555000${i}` });
const rodada = comId(rodadasExemplo[2] as Rodada, 2);
const perfil: Perfil = { ...perfilExemplo, iniciais: 'JBA', boasVindasConcluida: true, versao: 1 };

const dicas: DicasIa = {
  modelo: MODELO_DICAS,
  data: '2026-12-13T02:00:00.000Z',
  resposta: {
    itens: [{ titulo: 'Hotspot', viu: 'Viu.', porque: 'Porque.', fazer: 'Faça.', confianca: 'media' }],
    gargalo: null,
    upgrade: { id: 'amd-ryzen-7-5800x3d', motivo: 'Mesmo soquete.' },
  },
};

const dispensa: AvisoDispensado = { id: 'gpu-hotspot-diferenca', valor: 38, data: '2026-11-17T10:00:00.000Z', peca: 'gpu' };

describe('Rodada: ressalvas e dicasIa', () => {
  it('rodada antiga, sem os campos, continua válida (todas as de exemplo)', () => {
    for (const r of rodadasExemplo.map(comId)) {
      expect(ehRodada(r)).toBe(true);
      expect(conferirRodada(r)).not.toBeNull();
      expect(rodadaNosLimites(conferirRodada(r) as Rodada)).toBe(true);
    }
  });

  it('com os campos: confere, limpa e guarda', () => {
    const com = { ...rodada, ressalvas: ['sem-hwinfo'], dicasIa: { ...dicas, extra: 1 } };
    expect(ehRodada(com)).toBe(true);
    const limpa = conferirRodada(com) as Rodada;
    expect(limpa.ressalvas).toEqual(['sem-hwinfo']);
    expect(limpa.dicasIa).toEqual(dicas);
    expect(rodadaNosLimites(limpa)).toBe(true);
    expect(limparRodada(rodada)).not.toHaveProperty('ressalvas');
    expect(limparRodada(rodada)).not.toHaveProperty('dicasIa');
  });

  it('ressalvas: até 20 ids curtos, sem repetir', () => {
    expect(ehRessalvas([])).toBe(true);
    expect(ehRessalvas(['condicoes-diferentes', 'sem-hwinfo'])).toBe(true);
    expect(ehRessalvas(['a', 'a'])).toBe(false);
    expect(ehRessalvas(['Com Espaço'])).toBe(false);
    expect(ehRessalvas(['x'.repeat(61)])).toBe(false);
    expect(ehRessalvas(Array.from({ length: MAX_RESSALVAS + 1 }, (_, i) => `a-${i}`))).toBe(false);
  });

  it('ressalvas ou dicas estragadas: ehRodada recusa, mas conferirRodada só tira o campo (a rodada fica)', () => {
    const estragada = { ...rodada, ressalvas: 'sem-hwinfo', dicasIa: { ...dicas, resposta: { itens: [1, 2, 3, 4] } } };
    expect(ehRodada(estragada)).toBe(false);
    const lida = conferirRodada(estragada) as Rodada;
    expect(lida).not.toBeNull();
    expect(lida).not.toHaveProperty('ressalvas');
    expect(lida).not.toHaveProperty('dicasIa');
    expect(lida.id).toBe(rodada.id);
  });

  it('textos das dicas acima do teto não passam', () => {
    const longa = { ...dicas, resposta: { ...dicas.resposta, upgrade: { id: 'x', motivo: 'm'.repeat(601) } } };
    expect(ehRodada({ ...rodada, dicasIa: longa })).toBe(false);
    expect(conferirRodada({ ...rodada, dicasIa: longa })).not.toHaveProperty('dicasIa');
  });
});

describe('Perfil: avisosDispensados', () => {
  it('as peças de aviso são as do "o que mudou"', () => {
    expect([...PECAS_DE_AVISO]).toEqual(PECAS_AFETADAS.map((p) => p.id));
  });

  it('perfil antigo, sem o campo, continua válido; com o campo, confere', () => {
    expect(ehPerfil(perfil)).toBe(true);
    expect(perfilNosLimites(perfil)).toBe(true);
    const com = { ...perfil, avisosDispensados: [dispensa, { id: 'ambiente-sem', valor: null, data: '2026-11-17', peca: null }] };
    expect(ehPerfil(com)).toBe(true);
    expect(migrarPerfil(com)?.avisosDispensados).toHaveLength(2);
    expect(perfilNosLimites(com)).toBe(true);
  });

  it('forma: id curto, valor número ou null, data ISO, peça conhecida ou null; sem repetir; até 50', () => {
    expect(ehAvisosDispensados([dispensa])).toBe(true);
    expect(ehAvisosDispensados([{ ...dispensa, valor: Number.NaN }])).toBe(false);
    expect(ehAvisosDispensados([{ ...dispensa, data: 'ontem' }])).toBe(false);
    expect(ehAvisosDispensados([{ ...dispensa, peca: 'monitor' }])).toBe(false);
    expect(ehAvisosDispensados([{ ...dispensa, id: 'X Y' }])).toBe(false);
    expect(ehAvisosDispensados([dispensa, dispensa])).toBe(false);
    const muitos = Array.from({ length: MAX_AVISOS_DISPENSADOS + 1 }, (_, i) => ({ ...dispensa, id: `a-${i}` }));
    expect(ehAvisosDispensados(muitos)).toBe(false);
  });

  it('lista estragada sai sozinha no migrarPerfil (o resto do perfil fica)', () => {
    const lido = migrarPerfil({ ...perfil, avisosDispensados: [{ id: 1 }] });
    expect(lido).not.toBeNull();
    expect(lido).not.toHaveProperty('avisosDispensados');
    expect(lido?.iniciais).toBe('JBA');
  });

  it('a boas-vindas mantém as dispensas', () => {
    expect(perfilDaBoasVindas({ ...perfil, avisosDispensados: [dispensa] }, { ...perfil }).avisosDispensados).toEqual([dispensa]);
  });
});
