import { describe, expect, it } from 'vitest';
import { BASE } from '../../domain/base';
import { BASE_BLENDER } from '../../domain/blender/baseBlenderDados';
import { TAMANHOS_APROX } from '../../domain/blender/preparo';
import { TEXTO_POLARIS_SEM_SUPORTE } from '../../domain/blender/tipos';
import { minutosDoBlender } from '../NovaRodada/blender';
import {
  AVISO_AMD_CARTAO,
  avisoDaTroca,
  cartoesDaBateria,
  confirmacaoDaTroca,
  motivoSemBlender,
  NOTA_NAVEGADOR,
  precisaConfirmar,
} from './cartoesBateria';

describe('bloco "Bateria de testes" (v0.12.0)', () => {
  it('os dois cartões, na ordem: Clássica e Blender, com as contas das bases de verdade', () => {
    const [classica, blender] = cartoesDaBateria({ desktop: true, baseBlender: BASE_BLENDER });
    expect(classica?.id).toBe('classica');
    expect(classica?.nome).toBe('Clássica');
    expect(classica?.ficha).toEqual([
      { rotulo: 'Tempo', valor: 'uns 20 min' },
      { rotulo: 'Placa de vídeo', valor: 'qualquer uma, inclusive vídeo integrado' },
      { rotulo: 'Base', valor: `reviews, CPU-Z e FurMark (${BASE.cpus.length} processadores, ${BASE.gpus.length} placas)` },
    ]);
    expect(blender?.id).toBe('blender');
    expect(blender?.texto).toBe(
      'Blender 4.5.0 no processador e na placa de vídeo, mais CrystalDiskMark e HWiNFO. O app roda as cenas do Blender sozinho.',
    );
    expect(blender?.ficha.map((l) => l.rotulo)).toEqual(['Tempo', 'Placa de vídeo', 'Base', 'Na 1ª vez']);
    // v0.12.1: o tempo medido na conferência do launcher (6 cenas de 39 a 59 s), o mesmo do plano da Nova rodada.
    expect(blender?.ficha[0]?.valor).toBe('uns 5 min de Blender, mais o CrystalDiskMark');
    expect(blender?.ficha[0]?.valor).toContain(`uns ${minutosDoBlender(true)} min`);
    expect(blender?.ficha[2]?.valor).toBe(
      `Open Data da Blender (${Object.keys(BASE_BLENDER.cpus).length} processadores, ${Object.keys(BASE_BLENDER.gpus).length} placas)`,
    );
    // O tamanho do download da 1ª vez é o da estimativa do preparo (launcher, Blender e cenas).
    expect(TAMANHOS_APROX.launcher + TAMANHOS_APROX.blender + TAMANHOS_APROX.cenas).toBeGreaterThan(0.85e9);
    expect(blender?.ficha[3]?.valor).toBe('baixa 0,9 GB, só depois do seu "sim"');
    expect(blender?.aviso).toBe(AVISO_AMD_CARTAO);
    expect(blender?.nota).toBeUndefined();
  });

  it('no navegador: o cartão Blender fica, sem o download e com a nota de que rodar é só no desktop', () => {
    const [classica, blender] = cartoesDaBateria({ desktop: false, baseBlender: BASE_BLENDER });
    expect(classica?.texto).toBe('CPU-Z, FurMark 2, CrystalDiskMark e HWiNFO. Você roda cada programa e solta o arquivo ou digita os resultados.');
    expect(blender?.ficha.map((l) => l.rotulo)).toEqual(['Tempo', 'Placa de vídeo', 'Base']);
    expect(blender?.ficha[0]?.valor).toBe('uns 5 min de Blender, mais o CrystalDiskMark');
    expect(blender?.nota).toBe(NOTA_NAVEGADOR);
    expect(NOTA_NAVEGADOR).toBe('Rodar o Blender é só no app de desktop; aqui você digita os resultados.');
  });

  it('o cartão Blender desabilitado diz o motivo e que a Clássica continua', () => {
    expect(motivoSemBlender({ suportada: true, tipo: 'OPTIX' })).toBeNull();
    expect(motivoSemBlender({ suportada: false, motivo: TEXTO_POLARIS_SEM_SUPORTE })).toBe(
      `${TEXTO_POLARIS_SEM_SUPORTE} A bateria Clássica continua valendo pra este PC.`,
    );
  });

  it('trocar com rodadas salvas pede confirmação; sem rodadas, ou a mesma bateria, não', () => {
    expect(precisaConfirmar('classica', 'blender', 3)).toBe(true);
    expect(precisaConfirmar('classica', 'blender', 0)).toBe(false);
    expect(precisaConfirmar('blender', 'blender', 3)).toBe(false);
    expect(confirmacaoDaTroca('blender')).toEqual({
      titulo: 'Trocar pra bateria Blender?',
      texto: 'Rodadas de baterias diferentes não se comparam. O placar e o Comparar passam a usar a Blender; as rodadas antigas ficam.',
      acao: 'Trocar pra Blender',
    });
    expect(confirmacaoDaTroca('classica').texto).toContain('passam a usar a Clássica; as rodadas antigas ficam.');
    expect(avisoDaTroca('blender')).toBe('Bateria Blender escolhida: a próxima Nova rodada já usa ela.');
  });
});
