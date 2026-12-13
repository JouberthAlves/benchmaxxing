/**
 * v0.14.0: os limiares dos avisos da rodada, numa tabela só e versionada (decididos na spec 0.14.0; os
 * marcados "agente" foram decididos na implementação e ficam pra confirmar no teste). Mudar um número
 * aqui muda o aviso em toda rodada (os avisos não são guardados, são recalculados).
 */
import type { PecaAfetada } from '../tipos';

/** O que o aviso diz da rodada: A = validade, B = condição conhecida do PC, C = risco ao hardware. */
export type ClasseAviso = 'A' | 'B' | 'C';

export type GravidadeAviso = 'media' | 'grave';

/** Os avisos que as regras conhecem, na ordem de desempate da lista (depois da classe e da gravidade). */
export const IDS_AVISO = [
  'gpu-hotspot-critico',
  'cpu-no-limite',
  'gpu-hotspot-diferenca',
  'gpu-hotspot-subiu',
  'gpu-hotspot-alto',
  'cpu-perto-limite',
  'condicoes-diferentes',
  'ram-um-pente',
  'ram-lenta',
  'ambiente-sem',
  'sem-hwinfo',
] as const;

export type IdAviso = (typeof IDS_AVISO)[number];

/**
 * Quando um aviso B dispensado volta: o número dele piorou pelo menos `margem` no `sentido` (`sobe` =
 * maior é pior).
 */
export interface PioraDispensa {
  sentido: 'sobe' | 'desce';
  margem: number;
}

/**
 * Quando cada aviso B dispensado volta pelo número: a margem do hotspot (+5 °C) é a da spec; as outras,
 * agente. Os avisos B que não estão aqui não voltam pelo número (só zeram pelo "o que mudou").
 */
export const PIORA_DISPENSA: Readonly<Partial<Record<IdAviso, PioraDispensa>>> = {
  'gpu-hotspot-diferenca': { sentido: 'sobe', margem: 5 },
  'gpu-hotspot-subiu': { sentido: 'sobe', margem: 5 },
  'gpu-hotspot-alto': { sentido: 'sobe', margem: 5 },
  'cpu-perto-limite': { sentido: 'sobe', margem: 3 },
  'ram-lenta': { sentido: 'desce', margem: 1 },
};

export const LIMIARES = {
  /** A versão da tabela (sobe a cada mudança de número). */
  versao: 1,
  hotspot: {
    /** Hotspot − temperatura da GPU sob carga: até 15 °C é o normal (só no detalhe). */
    normalAte: 15,
    /** 16 a 20 °C: nada (só no detalhe); acima de 20, atenção média. */
    atencaoAcimaDe: 20,
    /** A partir de 30 °C: grave (investigar). */
    graveAPartirDe: 30,
    /** A diferença subiu isso ou mais sobre a rodada anterior do mesmo PC: média. */
    subiuAPartirDe: 5,
    /** Hotspot a partir de 100 °C: média (B). */
    altoAPartirDe: 100,
    /** Hotspot a partir de 105 °C: grave (C). */
    criticoAPartirDe: 105,
  },
  cpu: {
    /** Pico a 5 °C ou menos do limite (TjMax): grave (C). */
    graveFolgaAte: 5,
    /** Pico a 10 °C ou menos do limite: média (B). */
    mediaFolgaAte: 10,
    /**
     * O limite quando a base não tem o TjMax do processador (o `TJMAX_PADRAO` de `nota.ts`; um teste
     * confere). (agente) Com o limite não confirmado, o aviso fica na classe B, nunca C.
     */
    tjmaxPadrao: 95,
  },
  /** (agente) Melhora ou piora menor que isso (%) sobre a rodada anterior num teste: dentro da variação. */
  ruidoPct: 2,
  ram: {
    /**
     * (agente) A velocidade padrão de cada tipo, em MT/s: abaixo disso, aviso. Abaixo do `minimoLido`
     * a leitura do Windows deve ser o clock (metade dos MT/s) e não a velocidade: sem aviso.
     */
    DDR4: { padrao: 2666, minimoLido: 1600 },
    DDR5: { padrao: 4800, minimoLido: 3200 },
  },
  /** Quando cada aviso B dispensado volta (`PIORA_DISPENSA`). */
  dispensa: PIORA_DISPENSA,
} as const;

/** A peça do "o que mudou" de cada aviso (a que zera a dispensa); null = nenhuma. */
export const PECA_DO_AVISO: Readonly<Record<IdAviso, PecaAfetada | null>> = {
  'gpu-hotspot-critico': 'gpu',
  'gpu-hotspot-diferenca': 'gpu',
  'gpu-hotspot-subiu': 'gpu',
  'gpu-hotspot-alto': 'gpu',
  'cpu-no-limite': 'cpu',
  'cpu-perto-limite': 'cpu',
  'condicoes-diferentes': null,
  'ram-um-pente': 'ram',
  'ram-lenta': 'ram',
  'ambiente-sem': null,
  'sem-hwinfo': null,
};
