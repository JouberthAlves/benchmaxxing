/**
 * v0.14.0: os candidatos de upgrade que o app calcula da base de peças (a IA só escolhe um, pelo id):
 * processador do mesmo soquete com nota maior (v1.0.0: AMD ou Intel, pelo soquete; "LGA1151" e
 * "LGA1151 v2" não se misturam; no LGA1200, a 11ª geração para quem tem 10ª vai com o aviso da placa
 * H410/B460); placa de vídeo com nota maior que cabe na fonte; disco
 * NVMe se o atual for SATA ou HD; RAM em dois pentes se está em um. Só no renderer (usa a base).
 */
import { BASE, discosDaBase, soqueteTrocavel, type BaseDePecas, type PecaBaseCpu, type PecaBaseDisco } from '../base';
import { notaArmazenamento, notaCpu, notaGpu, pecasNaBase } from '../nota';
import type { Perfil } from '../tipos';
import type { CandidatoUpgrade } from './pedido';

/** (agente) Quanto a nota do candidato tem de passar a da peça atual pra contar como upgrade. */
export const GANHO_MINIMO = 1.1;

/** (agente) Quantos candidatos por tipo de peça (os de nota maior). */
export const CANDIDATOS_POR_TIPO = 3;

/**
 * (agente) "Cabe na fonte": o TDP do processador + o TBP da placa + 75 W do resto até 80% dos watts da
 * fonte (os 75 W são os da conta da nota da fonte). Sem a fonte no perfil, sem candidato de placa.
 */
export const USO_MAXIMO_FONTE = 0.8;
export const RESTO_DO_PC_W = 75;
/** (agente) O TDP usado quando o processador está fora da base. */
export const TDP_PADRAO_W = 105;

/** v0.14.0: o id do candidato de RAM (não é peça da base). */
export const ID_RAM_DOIS_PENTES = 'ram-dois-pentes';

const fmtInteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

function ganho(nova: number, atual: number): string {
  return `+${fmtInteiro.format(Math.round((nova / atual - 1) * 100))}%`;
}

/** v1.0.0: 11ª geração Intel (Rocket Lake), pelo nome da base ("Core i9-11900K"). */
const ONZE_GERACAO = /-11\d{3}/;

/**
 * v1.0.0: no LGA1200 a 10ª geração (Comet Lake) vai em placa H410/B460, onde a 11ª (Rocket Lake) não liga;
 * o motivo do candidato de 11ª avisa. A v1.1.0 conhece os chipsets Intel na nota da placa-mãe, mas o
 * candidato não olha a placa do PC (ela pode estar sem chipset), então o aviso continua para todo
 * candidato de 11ª de quem tem 10ª. O contrário (10ª numa placa 500) vale.
 */
export const AVISO_ONZE_EM_PLACA_400 = 'A 11ª geração não liga em placa H410/B460; Z490/H470 precisam de BIOS atualizada.';

/** v1.0.0: o processador tem os dois números do CPU-Z na base (a nota pela base precisa dos dois). */
function temCpuZ(c: PecaBaseCpu): boolean {
  return c.metricas.cpuzSingle !== undefined && c.metricas.cpuzMulti !== undefined;
}

function melhores<T>(lista: readonly T[], nota: (x: T) => number): { peca: T; nota: number }[] {
  return lista
    .map((peca) => ({ peca, nota: nota(peca) }))
    .sort((a, b) => b.nota - a.nota)
    .slice(0, CANDIDATOS_POR_TIPO);
}

/**
 * v0.14.0: os candidatos de upgrade do PC, cada um com o id da base, o nome e o motivo com os números da
 * base. Peça fora da base: sem candidato daquele tipo (não dá pra dizer o que é "nota maior").
 */
export function candidatosDeUpgrade(perfil: Pick<Perfil, 'specs'>, base: BaseDePecas = BASE): CandidatoUpgrade[] {
  const s = perfil.specs;
  const naBase = pecasNaBase(s, base);
  const saida: CandidatoUpgrade[] = [];

  // Processador do mesmo soquete com nota maior (Threadripper só pra quem já tem um). v1.0.0: só entre
  // processadores com o CPU-Z na base (sem ele não há nota pra comparar) e só em soquete de verdade
  // (processador soldado, BGA, não se troca; ficha sem soquete também não).
  const cpu = naBase.cpu;
  if (cpu && temCpuZ(cpu) && soqueteTrocavel(cpu.soquete)) {
    const notaDe = (c: typeof cpu) => notaCpu({ cpu: c, modelo: c.nome, build: true }, base).nota;
    const atual = notaDe(cpu);
    const opcoes = base.cpus.filter(
      (c) =>
        c.id !== cpu.id &&
        temCpuZ(c) &&
        c.soquete === cpu.soquete &&
        (!c.threadripper || cpu.threadripper) &&
        notaDe(c) >= atual * GANHO_MINIMO,
    );
    const dezEmLga1200 = cpu.soquete === 'LGA1200' && !ONZE_GERACAO.test(cpu.nome);
    for (const { peca, nota } of melhores(opcoes, notaDe)) {
      const aviso = dezEmLga1200 && ONZE_GERACAO.test(peca.nome) ? ` ${AVISO_ONZE_EM_PLACA_400}` : '';
      saida.push({
        id: peca.id,
        tipo: 'cpu',
        nome: peca.nome,
        motivo: `Mesmo soquete (${cpu.soquete}): nota de processador ${fmtInteiro.format(nota)} contra ${fmtInteiro.format(atual)} do ${cpu.nome} (${ganho(nota, atual)}).${aviso}`,
      });
    }
  }

  // Placa de vídeo com nota maior que cabe na fonte.
  if (s.fonte && (naBase.gpu || naBase.semPlacaDeVideo)) {
    const atual = naBase.gpu ? notaGpu({ gpu: naBase.gpu, modelo: naBase.gpu.nome, build: true, pentes: s.ram.modulos }, base).nota : 0;
    const tdp = cpu?.tdpW ?? TDP_PADRAO_W;
    const limite = s.fonte.watts * USO_MAXIMO_FONTE;
    const notaDe = (g: (typeof base.gpus)[number]) => notaGpu({ gpu: g, modelo: g.nome, build: true }, base).nota;
    const atualId = naBase.gpu?.id;
    const opcoes = base.gpus.filter(
      (g) =>
        g.id !== atualId &&
        g.tbpW !== undefined &&
        g.metricas.furmark !== undefined &&
        tdp + g.tbpW + RESTO_DO_PC_W <= limite &&
        notaDe(g) >= Math.max(1, atual * GANHO_MINIMO),
    );
    for (const { peca, nota } of melhores(opcoes, notaDe)) {
      const consumo = tdp + (peca.tbpW ?? 0) + RESTO_DO_PC_W;
      // v1.0.0: sem a nota atual (vídeo, integrado ou não, sem FurMark na base), sem "contra 0 (+∞%)".
      const contra =
        naBase.gpu && atual > 0
          ? ` contra ${fmtInteiro.format(atual)} da ${naBase.gpu.nome} (${ganho(nota, atual)})`
          : naBase.semPlacaDeVideo
            ? ' (hoje o PC usa o vídeo integrado)'
            : ` (a ${naBase.gpu?.nome ?? 'placa atual'} não tem FurMark 2 na base para comparar)`;
      saida.push({
        id: peca.id,
        tipo: 'gpu',
        nome: peca.nome,
        motivo: `Nota de placa de vídeo ${fmtInteiro.format(nota)}${contra}; consumo estimado do PC ${fmtInteiro.format(consumo)} W, cabe na fonte de ${fmtInteiro.format(s.fonte.watts)} W.`,
      });
    }
  }

  // Disco NVMe se o do sistema é SATA ou HD: o de nota maior de cada geração (Gen3 e Gen4), de 500 GB ou mais.
  const disco = s.armazenamento[0];
  if (disco && disco.tipo !== 'NVMe') {
    const notaDe = (d: PecaBaseDisco) => notaArmazenamento({ disco: d, tipoLido: d.tipo, modelo: d.nome, build: true }, base).nota;
    const atual = notaArmazenamento(
      { disco: naBase.disco, tipoLido: disco.tipo, modelo: disco.nome, build: true },
      base,
    ).nota;
    for (const classe of ['nvme_gen3', 'nvme_gen4'] as const) {
      const opcoes = discosDaBase(base).filter((d) => d.classe === classe && (d.gb ?? 0) >= 500 && notaDe(d) > atual);
      const melhor = melhores(opcoes, notaDe)[0];
      if (!melhor) continue;
      const geracao = classe === 'nvme_gen3' ? 'Gen 3' : 'Gen 4 (confira se a placa-mãe tem slot M.2 Gen 4)';
      saida.push({
        id: melhor.peca.id,
        tipo: 'disco',
        nome: melhor.peca.nome,
        motivo: `O disco do sistema é ${disco.tipo}; um NVMe ${geracao} tem nota de disco ${fmtInteiro.format(melhor.nota)} contra ${fmtInteiro.format(atual)}.`,
      });
    }
  }

  // RAM em dois pentes (a mesma capacidade).
  if (s.ram.modulos === 1) {
    const metade = s.ram.gb / 2;
    const nome = Number.isInteger(metade)
      ? `2 × ${fmtInteiro.format(metade)} GB ${s.ram.ddr}`
      : `${fmtInteiro.format(s.ram.gb)} GB ${s.ram.ddr} em 2 pentes`;
    saida.push({
      id: ID_RAM_DOIS_PENTES,
      tipo: 'ram',
      nome,
      motivo: 'A memória está em um pente só: dois pentes iguais com a mesma capacidade trabalham em canal duplo (o dobro da banda).',
    });
  }
  return saida;
}
