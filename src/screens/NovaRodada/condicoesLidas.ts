/**
 * v0.9.1: o plano de energia e o driver da GPU lidos do Windows nas condições da Nova rodada (passo 1).
 * Funções puras: o que aparece nos campos e o que o checklist marca sozinho.
 */
import type { Condicoes } from '../../domain/tipos';
import type { CondicoesDoPc } from '../../platform/plataforma';

/** Os dois campos que o Windows preenche. */
export type CampoLido = 'planoEnergia' | 'versaoDriverGpu';

/** Os campos que a pessoa digitou nesta rodada (o lido do Windows não passa por cima deles). */
export type CamposDigitados = Partial<Record<CampoLido, true>>;

interface ComCamposLidos {
  planoEnergia: string;
  versaoDriverGpu: string;
}

/**
 * O rascunho com o que o Windows leu, nos campos que a pessoa não digitou nesta rodada (o que veio
 * pré-preenchido da rodada anterior é trocado pelo de hoje). O que não foi lido (null) fica como está.
 * `doWindows` diz em quais campos o valor mostrado é o lido (a dica "lido do Windows").
 */
export function condicoesComLidas<T extends ComCamposLidos>(
  rascunho: T,
  lidas: CondicoesDoPc | null,
  digitados: CamposDigitados,
): { condicoes: T; doWindows: Record<CampoLido, boolean> } {
  const plano = !digitados.planoEnergia && lidas?.planoEnergia ? lidas.planoEnergia : null;
  const driver = !digitados.versaoDriverGpu && lidas?.driverGpu ? lidas.driverGpu : null;
  return {
    condicoes: {
      ...rascunho,
      ...(plano === null ? {} : { planoEnergia: plano }),
      ...(driver === null ? {} : { versaoDriverGpu: driver }),
    },
    doWindows: { planoEnergia: plano !== null, versaoDriverGpu: driver !== null },
  };
}

function normalizado(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
}

/** A versão do texto do driver ("AMD Software 26.11.2" → "26.11.2"; "Adrenalin 26.11.2" → "26.11.2"). */
function versaoDoDriver(texto: string): string | null {
  return /\d+(?:\.\d+)+/.exec(texto)?.[0] ?? null;
}

/**
 * O texto de reserva, quando o pacote do fabricante não foi achado: a versão do Windows ("driver
 * 32.0.32029.2010"), que não se compara com a do pacote ("AMD Software 26.11.2").
 */
function ehVersaoDoWindows(texto: string): boolean {
  return /^driver\s/i.test(texto.trim());
}

/** Um item do checklist comparado com o lido: igual (marca sozinho), diferente ou sem como comparar. */
export interface ComparacaoLida {
  igual: boolean;
  /** O valor lido hoje, pra mostrar quando mudou. */
  hoje: string;
}

/**
 * O plano de energia e o driver de hoje contra os da rodada base. Plano: o mesmo texto (sem diferença
 * de maiúscula nem espaço). Driver: a mesma versão quando os dois têm número ("Adrenalin 26.11.2" =
 * "AMD Software 26.11.2"), senão o mesmo texto. Sem o lido, sem o da base ou um da versão do Windows
 * ("driver 32.0…") e o outro do pacote: nada (a pessoa confere).
 */
export function comparacaoComLidas(
  base: Pick<Condicoes, 'planoEnergia' | 'versaoDriverGpu'> | undefined,
  lidas: CondicoesDoPc | null,
): { energia?: ComparacaoLida; driver?: ComparacaoLida } {
  const saida: { energia?: ComparacaoLida; driver?: ComparacaoLida } = {};
  if (!base || !lidas) return saida;
  if (lidas.planoEnergia && base.planoEnergia.trim()) {
    saida.energia = {
      igual: normalizado(base.planoEnergia) === normalizado(lidas.planoEnergia),
      hoje: lidas.planoEnergia,
    };
  }
  // Um da versão do Windows e o outro do pacote: são números de tipos diferentes (a pessoa confere).
  if (
    lidas.driverGpu &&
    base.versaoDriverGpu.trim() &&
    ehVersaoDoWindows(base.versaoDriverGpu) === ehVersaoDoWindows(lidas.driverGpu)
  ) {
    const antes = versaoDoDriver(base.versaoDriverGpu);
    const hoje = versaoDoDriver(lidas.driverGpu);
    saida.driver = {
      igual:
        antes && hoje ? antes === hoje : normalizado(base.versaoDriverGpu) === normalizado(lidas.driverGpu),
      hoje: lidas.driverGpu,
    };
  }
  return saida;
}
