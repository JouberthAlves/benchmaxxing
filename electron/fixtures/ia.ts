/**
 * v0.15.0: o que os testes das dicas com IA dividem (Anthropic, OpenAI e Gemini): o cofre falso, um
 * contexto de rodada e uma resposta válida. Nenhum teste fala com a API.
 */
import type { CofreChave } from '../ia';
import type { ContextoIa } from '../../src/domain/ia';

/** Cofre falso: "cifra" invertendo o texto (a chave nunca fica legível no arquivo). */
export function cofreFalso(disponivel = true): CofreChave {
  return {
    isEncryptionAvailable: () => disponivel,
    encryptString: (t) => Buffer.from(`cifra:${[...t].reverse().join('')}`, 'utf8'),
    decryptString: (b) => {
      const t = b.toString('utf8');
      if (!t.startsWith('cifra:')) throw new Error('não decifra');
      return [...t.slice('cifra:'.length)].reverse().join('');
    },
  };
}

export function contextoIa(): ContextoIa {
  const condicoes = {
    gabineteFechado: true,
    programasFechados: true,
    planoEnergia: 'Alto desempenho',
    versaoDriverGpu: '25.11.1',
    perfilBios: 'padrão',
    ambienteC: null,
    windows: 'Windows 11 Pro (10.0.26300)',
  };
  return {
    versao: 1,
    rodada: {
      data: '2026-11-16',
      bateria: 'classica',
      completa: true,
      condicoes,
      resultados: [{ teste: 'cpuz', origem: 'digitado', valores: { multi: 6040, single: 641 } }],
      jogos: [],
    },
    anterior: null,
    diferencas: [],
    mudancas: { tipo: 'linhaDeBase', itens: [] },
    pecas: {
      processador: 'Ryzen 7 5700X',
      placaDeVideo: 'Radeon RX 9060 XT 16 GB',
      placaMae: null,
      chipset: null,
      ram: { gb: 32, mts: 3200, pentes: 2, tipo: 'DDR4' },
      fonte: null,
      discos: [],
    },
    notas: { geral: 7.1, pecas: [] },
    avisos: [
      {
        id: 'gpu-hotspot-diferenca',
        classe: 'B',
        gravidade: 'grave',
        peca: 'gpu',
        valor: 38,
        titulo: 'Hotspot da placa de vídeo bem acima da média',
        viu: 'GPU a 54 °C e hotspot a 92 °C: 38 °C de diferença.',
      },
    ],
    dispensados: [],
    ressalvas: [],
    candidatos: [{ id: 'amd-ryzen-7-5800x3d', tipo: 'cpu', nome: 'Ryzen 7 5800X3D', motivo: 'Mesmo soquete (AM4).' }],
  };
}

export const RESPOSTA = {
  itens: [
    {
      titulo: 'Hotspot alto na placa de vídeo',
      viu: 'GPU a 54 °C e hotspot a 92 °C (38 °C de diferença).',
      porque: 'Diferença grande costuma ser pasta térmica ou contato ruim.',
      fazer: 'Limpe a poeira e confira os fans; se estiver na garantia, fale com a loja antes de abrir.',
      confianca: 'media',
    },
  ],
  gargalo: { peca: 'refrigeracao', explicacao: 'A temperatura limita o clock da placa.' },
  upgrade: null,
};
