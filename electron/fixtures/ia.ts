/**
 * v0.15.0: o que os testes das dicas com IA dividem (Anthropic, OpenAI e Gemini): o cofre falso, um
 * contexto de rodada e uma resposta válida. Nenhum teste fala com a API.
 */
import type { CofreChave } from '../ia';
import type { ContextoIa } from '../../src/domain/ia';

const ANTIGA = 'cifra:';
const NOVA = 'cifra2:';

function inverter(t: string): string {
  return [...t].reverse().join('');
}

/**
 * v1.0.0: o arquivo como a 0.14/0.15 gravava (o `encryptString` síncrono do cofre falso de antes). O
 * cofre falso de agora abre os dois formatos, como o `decryptStringAsync` do Electron.
 */
export function cifraAntiga(texto: string): Buffer {
  return Buffer.from(`${ANTIGA}${inverter(texto)}`, 'utf8');
}

export interface OpcoesCofreFalso {
  /** O `decryptStringAsync` pede pra cifrar de novo o que está no formato antigo (`shouldReEncrypt`). */
  recifrarAntigas?: boolean;
  /** O `isAsyncEncryptionAvailable` rejeita em vez de responder. */
  disponibilidadeFalha?: boolean;
  /** O `encryptStringAsync` rejeita. */
  cifraFalha?: boolean;
}

/** O cofre falso e quantas vezes cada chamada rodou (pra conferir que a recifragem não repete). */
export type CofreFalso = CofreChave & { contagem: { cifrou: number; decifrou: number } };

/**
 * Cofre falso: "cifra" invertendo o texto (a chave nunca fica legível no arquivo). v1.0.0: assíncrono,
 * como o `safeStorage` sem as chamadas obsoletas; grava no formato novo e abre o antigo também.
 */
export function cofreFalso(disponivel = true, opcoes: OpcoesCofreFalso = {}): CofreFalso {
  const contagem = { cifrou: 0, decifrou: 0 };
  return {
    contagem,
    isAsyncEncryptionAvailable: () =>
      opcoes.disponibilidadeFalha ? Promise.reject(new Error('sem cifra')) : Promise.resolve(disponivel),
    encryptStringAsync: (t) => {
      if (opcoes.cifraFalha) return Promise.reject(new Error('a cifra falhou'));
      contagem.cifrou++;
      return Promise.resolve(Buffer.from(`${NOVA}${inverter(t)}`, 'utf8'));
    },
    decryptStringAsync: (b) => {
      contagem.decifrou++;
      const t = b.toString('utf8');
      if (t.startsWith(NOVA)) return Promise.resolve({ shouldReEncrypt: false, result: inverter(t.slice(NOVA.length)) });
      if (t.startsWith(ANTIGA)) {
        return Promise.resolve({ shouldReEncrypt: opcoes.recifrarAntigas === true, result: inverter(t.slice(ANTIGA.length)) });
      }
      return Promise.reject(new Error('não decifra'));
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
