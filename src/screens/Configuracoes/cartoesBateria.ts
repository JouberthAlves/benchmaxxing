/**
 * v0.12.0 (Parte 2, escolha "B" do canvas): o bloco "Bateria de testes" da aba Configurações. A bateria
 * é escolhida uma vez, no perfil; a Nova rodada só lembra a escolha. Funções puras (testadas em
 * cartoesBateria.test.ts): os dois cartões, o motivo do Blender desabilitado e a confirmação da troca.
 */
import { BASE, type BaseDePecas } from '../../domain/base';
import { estimativaPreparo } from '../../domain/blender/preparo';
import type { SuporteGpu } from '../../domain/blender/suporte';
import { VERSAO_BLENDER, type BaseBlender } from '../../domain/blender/tipos';
import { NOME_BATERIA } from '../../domain/perfil';
import type { TipoBateria } from '../../domain/tipos';
import { minutosDoBlender } from '../NovaRodada/blender';

const fmtInteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** Uma linha da ficha do cartão ("Tempo" · "uns 20 min"). */
export interface LinhaFicha {
  rotulo: string;
  valor: string;
}

export interface CartaoBateria {
  id: TipoBateria;
  nome: string;
  /** O que a bateria roda e quem roda. */
  texto: string;
  ficha: LinhaFicha[];
  /** Uma nota a mais (no navegador, na Blender: rodar é só no desktop). */
  nota?: string;
  /** O aviso em destaque (na Blender: as placas AMD no Blender 4.5). */
  aviso?: string;
}

/** O aviso das placas AMD no cartão Blender (o Blender 4.5 roda nelas sem HIP RT). */
export const AVISO_AMD_CARTAO = 'No Blender 4.5 as placas AMD ficam bem atrás das NVIDIA: a ordem pode mudar nos jogos.';

/** A nota do cartão Blender no navegador. */
export const NOTA_NAVEGADOR = 'Rodar o Blender é só no app de desktop; aqui você digita os resultados.';

/**
 * Os dois cartões, na ordem da tela: o que cada bateria roda, o tempo, a placa de vídeo aceita e a base
 * (com as contas das bases de verdade). Na Blender, no desktop, o download da 1ª vez (o tamanho do
 * `estimativaPreparo`, só depois do "sim"); no navegador, a nota de que rodar é só no desktop. v0.12.1:
 * o tempo do Blender é o do plano da Nova rodada (`minutosDoBlender`, medido na conferência: uns 5 min).
 */
export function cartoesDaBateria(o: { desktop: boolean; baseBlender: BaseBlender; base?: BaseDePecas }): CartaoBateria[] {
  const base = o.base ?? BASE;
  const tudo = estimativaPreparo({ faltaLauncher: true, faltaBlender: true, faltaCenas: true, tipoDisco: null });
  const cpusBlender = Object.keys(o.baseBlender.cpus).length;
  const gpusBlender = Object.keys(o.baseBlender.gpus).length;
  const blender: CartaoBateria = {
    id: 'blender',
    nome: NOME_BATERIA.blender,
    texto: `Blender ${VERSAO_BLENDER} no processador e na placa de vídeo, mais CrystalDiskMark e HWiNFO. ${
      o.desktop ? 'O app roda as cenas do Blender sozinho.' : 'Você digita as amostras por minuto de cada cena.'
    }`,
    ficha: [
      { rotulo: 'Tempo', valor: `uns ${minutosDoBlender(true)} min de Blender, mais o CrystalDiskMark` },
      { rotulo: 'Placa de vídeo', valor: 'RX 570 a 590 e vídeo integrado não rodam no Blender 4.5' },
      {
        rotulo: 'Base',
        valor: `Open Data da Blender (${fmtInteiro.format(cpusBlender)} processadores, ${fmtInteiro.format(gpusBlender)} placas)`,
      },
      ...(o.desktop && tudo ? [{ rotulo: 'Na 1ª vez', valor: `baixa ${tudo.tamanhoTexto}, só depois do seu "sim"` }] : []),
    ],
    ...(o.desktop ? {} : { nota: NOTA_NAVEGADOR }),
    aviso: AVISO_AMD_CARTAO,
  };
  return [
    {
      id: 'classica',
      nome: NOME_BATERIA.classica,
      texto: o.desktop
        ? 'CPU-Z, FurMark 2, CrystalDiskMark e HWiNFO. Você abre cada programa e o app lê os resultados (o FurMark 2 o app roda sozinho).'
        : 'CPU-Z, FurMark 2, CrystalDiskMark e HWiNFO. Você roda cada programa e solta o arquivo ou digita os resultados.',
      ficha: [
        { rotulo: 'Tempo', valor: 'uns 20 min' },
        { rotulo: 'Placa de vídeo', valor: 'qualquer uma, inclusive vídeo integrado' },
        {
          rotulo: 'Base',
          valor: `reviews, CPU-Z e FurMark (${fmtInteiro.format(base.cpus.length)} processadores, ${fmtInteiro.format(base.gpus.length)} placas)`,
        },
      ],
    },
    blender,
  ];
}

/**
 * O cartão Blender desabilitado: a placa do perfil não roda no Blender 4.5 (`suporteGpuBlender`). O
 * motivo e que a Clássica continua; null = o cartão vale.
 */
export function motivoSemBlender(suporte: SuporteGpu): string | null {
  return suporte.suportada ? null : `${suporte.motivo} A bateria Clássica continua valendo pra este PC.`;
}

/** Trocar de bateria com rodadas salvas pede confirmação (as de baterias diferentes não se comparam). */
export function precisaConfirmar(atual: TipoBateria, nova: TipoBateria, rodadasSalvas: number): boolean {
  return nova !== atual && rodadasSalvas > 0;
}

/** O diálogo da troca com rodadas salvas. */
export function confirmacaoDaTroca(nova: TipoBateria): { titulo: string; texto: string; acao: string } {
  const nome = NOME_BATERIA[nova];
  return {
    titulo: `Trocar pra bateria ${nome}?`,
    texto: `Rodadas de baterias diferentes não se comparam. O placar e o Comparar passam a usar a ${nome}; as rodadas antigas ficam.`,
    acao: `Trocar pra ${nome}`,
  };
}

/** O que a região viva do bloco diz depois da troca. */
export function avisoDaTroca(nova: TipoBateria): string {
  return `Bateria ${NOME_BATERIA[nova]} escolhida: a próxima Nova rodada já usa ela.`;
}
