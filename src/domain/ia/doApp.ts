/**
 * v0.14.0: o contexto das dicas com IA montado com o que o app já calcula (a nota pela bateria, os avisos,
 * as dispensas do perfil e os candidatos da base). Só no renderer (usa a base de peças).
 */
import { avisosDaRodada, separarDispensados } from '../avisos/avisos';
import { entradaDosAvisos } from '../avisos/entrada';
import { BASE, type BaseDePecas } from '../base';
import { notaDaRodadaPelaBateria } from '../notaRodada';
import type { Perfil, Rodada } from '../tipos';
import { candidatosDeUpgrade } from './candidatos';
import { montarContextoIa } from './contexto';
import type { ContextoIa } from './pedido';

/**
 * v0.14.0: o contexto da rodada pro "Pedir dicas com IA": a anterior do mesmo PC entre `rodadas`, as peças
 * da rodada (ou as do perfil), a nota, os avisos que aparecem e os dispensados neste PC, e os candidatos
 * de upgrade das peças da rodada.
 */
export function contextoIaDaRodada(
  rodada: Rodada,
  rodadas: readonly Rodada[],
  perfil: Pick<Perfil, 'specs' | 'avisosDispensados'>,
  base: BaseDePecas = BASE,
): ContextoIa {
  const entrada = entradaDosAvisos(rodada, rodadas, perfil.specs, base);
  const { visiveis, dispensados } = separarDispensados(avisosDaRodada(entrada), perfil.avisosDispensados, rodada, rodadas);
  return montarContextoIa({
    rodada,
    anterior: entrada.anterior,
    specs: entrada.specs,
    nota: notaDaRodadaPelaBateria(rodada, perfil.specs, base),
    avisos: visiveis,
    dispensados,
    candidatos: candidatosDeUpgrade({ specs: entrada.specs }, base),
  });
}
