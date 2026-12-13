/**
 * v0.14.0: os sinais dos avisos da rodada, uma função pura por sinal da spec. Cada um só usa o que a
 * rodada, a rodada anterior do mesmo PC e as peças têm: sem o dado (sem sensor, uma rodada só), sem
 * aviso, nunca erro. Os números do HWiNFO são os `valores` que o leitor grava (`importar/hwinfo.ts`):
 * `tempMaxGpu` e `hotspotMaxGpu` no trecho de carga da GPU, `tempMaxCpu` no da CPU.
 */
import { mesmoDriver } from '../driver';
import { fmtData, fmtPct } from '../formato';
import type { IdBench, Mudancas, PecaAfetada, Rodada, SpecsPerfil, TipoMudanca } from '../tipos';
import { LIMIARES, PECA_DO_AVISO, type ClasseAviso, type GravidadeAviso, type IdAviso } from './limiares';

/** v0.14.0: um aviso da rodada, com o texto pronto: o que viu → por que importa → o que fazer. */
export interface Aviso {
  id: IdAviso;
  classe: ClasseAviso;
  gravidade: GravidadeAviso;
  /** A peça do "o que mudou" que zera a dispensa (null = nenhuma). */
  peca: PecaAfetada | null;
  /** O número que motivou o aviso (°C, MT/s, quantos campos…); null quando não há número. */
  valor: number | null;
  titulo: string;
  viu: string;
  porque: string;
  fazer: string;
}

const fmtAte1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fmtInteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** 54 → "54 °C", 37.5 → "37,5 °C" (como a Nota). */
function graus(n: number): string {
  return `${fmtAte1.format(n)} °C`;
}

/** Uma casa, sem o −0. */
function umaCasa(n: number): number {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r;
}

const GARANTIA = 'Abrir a peça pode tirar a garantia: se ela ainda está na garantia, fale antes com a loja ou o fabricante.';

function aviso(id: IdAviso, classe: ClasseAviso, gravidade: GravidadeAviso, valor: number | null, textos: Pick<Aviso, 'titulo' | 'viu' | 'porque' | 'fazer'>): Aviso {
  return { id, classe, gravidade, peca: PECA_DO_AVISO[id], valor, ...textos };
}

/** Um número do HWiNFO da rodada (finito), ou null sem o log ou sem o sensor. */
export function valorHwinfo(r: Pick<Rodada, 'resultados'>, chave: string): number | null {
  const v = r.resultados.find((x) => x.bench === 'hwinfo')?.valores[chave];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * v0.14.0: hotspot − temperatura da GPU sob carga, em °C com uma casa (o detalhe mostra mesmo sem aviso,
 * de 16 a 20 °C); null sem um dos dois sensores ou com o hotspot abaixo da temperatura (leitura estranha).
 */
export function diferencaHotspot(r: Pick<Rodada, 'resultados'>): number | null {
  const gpu = valorHwinfo(r, 'tempMaxGpu');
  const hotspot = valorHwinfo(r, 'hotspotMaxGpu');
  if (gpu === null || hotspot === null || hotspot < gpu) return null;
  return umaCasa(hotspot - gpu);
}

function normal(t: string): string {
  return t.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** As duas rodadas são da mesma placa de vídeo? Sem as peças numa delas (rodada antiga), conta que sim. */
function mesmaPlacaDeVideo(a: Rodada, b: Rodada): boolean {
  if (!a.pecas || !b.pecas) return true;
  const ga = a.pecas.gpu;
  const gb = b.pecas.gpu;
  if (ga.baseId && gb.baseId) return ga.baseId === gb.baseId;
  return normal(ga.nome) === normal(gb.nome);
}

/* ------------------------------------------------------------------ */
/* 1. Hotspot da GPU                                                   */
/* ------------------------------------------------------------------ */

/**
 * Sinal 1: hotspot da placa de vídeo. A diferença hotspot − temperatura sob carga: até 20 °C nada
 * (até 15 é o normal); 21 a 29 média; 30 ou mais grave (B, investigar). A diferença subiu 5 °C ou mais
 * sobre a rodada anterior do mesmo PC (mesma placa): média (B), ou uma frase a mais no aviso da diferença
 * quando ele já aparece. O hotspot: a partir de 100 °C média (B); a partir de 105 °C grave (C).
 */
export function sinalHotspotGpu(rodada: Rodada, anterior: Rodada | null): Aviso[] {
  const L = LIMIARES.hotspot;
  const saida: Aviso[] = [];
  const gpu = valorHwinfo(rodada, 'tempMaxGpu');
  const hotspot = valorHwinfo(rodada, 'hotspotMaxGpu');
  const dif = diferencaHotspot(rodada);
  const difAntes = anterior && mesmaPlacaDeVideo(rodada, anterior) ? diferencaHotspot(anterior) : null;
  const subiu = dif !== null && difAntes !== null ? umaCasa(dif - difAntes) : null;
  const frasesSubiu =
    subiu !== null && subiu >= L.subiuAPartirDe && anterior
      ? ` Na rodada anterior (${fmtData(anterior.data)}) a diferença era ${graus(difAntes as number)}: subiu ${graus(subiu)}.`
      : '';

  if (dif !== null && gpu !== null && hotspot !== null && dif > L.atencaoAcimaDe) {
    const grave = dif >= L.graveAPartirDe;
    saida.push(
      aviso('gpu-hotspot-diferenca', 'B', grave ? 'grave' : 'media', dif, {
        titulo: grave ? 'Hotspot da placa de vídeo muito acima da temperatura dela' : 'Hotspot da placa de vídeo acima do normal',
        viu: `Sob carga, a placa de vídeo chegou a ${graus(gpu)} e o hotspot (o ponto mais quente do chip) a ${graus(hotspot)}: ${graus(dif)} de diferença.${frasesSubiu}`,
        porque: grave
          ? `Até uns ${L.normalAte} °C de diferença é o normal. A partir de ${L.graveAPartirDe} °C vale investigar: costuma ser o contato entre o chip e o dissipador (pasta térmica seca ou mal espalhada, pressão desigual). Investigar não quer dizer defeito: muitas placas trabalham assim por anos, mas o chip esquenta mais num ponto e pode baixar o clock antes da hora.`
          : `Até uns ${L.normalAte} °C de diferença é o normal; entre ${L.atencaoAcimaDe + 1} e ${L.graveAPartirDe - 1} °C pede atenção. Costuma ser o contato entre o chip e o dissipador começando a piorar (pasta térmica envelhecendo, poeira). Não é defeito: é pra acompanhar.`,
        fazer: grave
          ? `Comece pelo mais barato: limpe a poeira, confira se as fans da placa giram e se o ar do gabinete circula, e rode a bateria de novo pra confirmar. Se a diferença continuar, a troca da pasta térmica (e dos pads) costuma resolver. ${GARANTIA}`
          : 'Limpe a poeira da placa e do gabinete, confira se as fans dela giram e se o ar circula, e compare na próxima rodada. Se a diferença subir, aí vale pensar na pasta térmica.',
      }),
    );
  } else if (dif !== null && subiu !== null && subiu >= L.subiuAPartirDe && anterior) {
    saida.push(
      aviso('gpu-hotspot-subiu', 'B', 'media', dif, {
        titulo: 'A diferença do hotspot da placa de vídeo subiu',
        viu: `A diferença entre o hotspot e a temperatura da placa de vídeo sob carga foi de ${graus(dif)}; na rodada anterior (${fmtData(anterior.data)}) era ${graus(difAntes as number)}: subiu ${graus(subiu)}.`,
        porque:
          'Com a mesma placa, a diferença subindo de uma rodada pra outra costuma ser o contato do chip com o dissipador piorando (pasta térmica secando, poeira). Ainda está numa faixa comum, então é pra acompanhar, não pra se preocupar.',
        fazer: `Limpe a poeira e meça de novo, de preferência com o ambiente parecido. Se continuar subindo, a troca da pasta térmica costuma resolver. ${GARANTIA}`,
      }),
    );
  }

  if (hotspot !== null && hotspot >= L.criticoAPartirDe) {
    saida.push(
      aviso('gpu-hotspot-critico', 'C', 'grave', hotspot, {
        titulo: 'Hotspot da placa de vídeo no limite',
        viu: `O hotspot da placa de vídeo (o ponto mais quente do chip) chegou a ${graus(hotspot)} sob carga.`,
        porque: `A partir de uns ${L.criticoAPartirDe} °C a placa está no limite: ela baixa o clock com força pra se proteger e o chip trabalha quente demais. Não é pra ignorar.`,
        fazer: `Evite carga pesada até resolver. Limpe a poeira, confira se as fans da placa giram e se o gabinete tem entrada e saída de ar. Se continuar, a placa precisa de manutenção (pasta térmica, pads) ou da garantia. ${GARANTIA}`,
      }),
    );
  } else if (hotspot !== null && hotspot >= L.altoAPartirDe) {
    saida.push(
      aviso('gpu-hotspot-alto', 'B', 'media', hotspot, {
        titulo: 'Hotspot da placa de vídeo alto',
        viu: `O hotspot da placa de vídeo (o ponto mais quente do chip) chegou a ${graus(hotspot)} sob carga.`,
        porque:
          'Muitas placas aguentam o hotspot perto de 100 °C, mas aí elas já começam a baixar o clock pra se proteger, e o calor gasta mais rápido a pasta térmica e os pads.',
        fazer: `Melhore o ar do gabinete (fans, poeira, cabos no caminho), confira a curva das fans da placa e meça de novo. ${GARANTIA}`,
      }),
    );
  }
  return saida;
}

/* ------------------------------------------------------------------ */
/* 2. Processador perto do limite                                      */
/* ------------------------------------------------------------------ */

/**
 * Sinal 2: o pico do processador no teste dele perto do limite (TjMax da base): a 5 °C ou menos, grave
 * (C); a 10 °C ou menos, média (B). (agente) Sem o TjMax na base, o limite é 95 °C e o aviso fica na
 * classe B (perto ou no limite), porque o limite não está confirmado.
 */
export function sinalLimiteCpu(rodada: Rodada, tjmaxC: number | null, nomeCpu: string): Aviso[] {
  const L = LIMIARES.cpu;
  const pico = valorHwinfo(rodada, 'tempMaxCpu');
  if (pico === null) return [];
  const conhecido = typeof tjmaxC === 'number' && Number.isFinite(tjmaxC) && tjmaxC > 0;
  const limite = conhecido ? tjmaxC : L.tjmaxPadrao;
  const folga = umaCasa(limite - pico);
  if (folga > L.mediaFolgaAte) return [];
  const noLimite = folga <= L.graveFolgaAte;
  const nome = nomeCpu.trim() || 'o processador';
  const folgaTexto = folga >= 0 ? `${graus(folga)} de folga` : `${graus(-folga)} acima do limite`;
  const limiteTexto = conhecido ? `o limite dele é ${graus(limite)}` : `o limite dele não está confirmado (usei ${graus(limite)})`;
  const viu = `No teste do processador, ${nome} chegou a ${graus(pico)}; ${limiteTexto} (${folgaTexto}).`;
  const fazer =
    'Comece pelo mais barato: confira se o cooler está bem preso e as fans giram, limpe a poeira e veja se a BIOS não tem overclock ou voltagem a mais (voltar ao padrão é reversível). Se continuar, refazer a pasta térmica do processador ou um cooler melhor costuma resolver.';
  if (noLimite && conhecido) {
    return [
      aviso('cpu-no-limite', 'C', 'grave', pico, {
        titulo: 'Processador no limite de temperatura',
        viu,
        porque:
          'No limite, o processador baixa o clock pra se proteger: perde desempenho e trabalha no máximo do que foi projetado o tempo todo que está sob carga.',
        fazer,
      }),
    ];
  }
  return [
    aviso('cpu-perto-limite', 'B', noLimite ? 'grave' : 'media', pico, {
      titulo: 'Processador perto do limite de temperatura',
      viu,
      porque:
        'Ainda não é risco, mas sobra pouca folga: num dia quente ou com mais poeira ele chega no limite e começa a baixar o clock.',
      fazer,
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* 3. Condições diferentes sem estar no "o que mudou"                  */
/* ------------------------------------------------------------------ */

/** O campo das condições, o nome na tela e os tipos do "o que mudou" que explicam a diferença. */
const CAMPOS_CONDICAO: readonly {
  campo: 'planoEnergia' | 'versaoDriverGpu' | 'perfilBios';
  rotulo: string;
  explicam: readonly TipoMudanca[];
}[] = [
  { campo: 'planoEnergia', rotulo: 'plano de energia', explicam: ['driverWindows', 'overclockBios'] },
  { campo: 'versaoDriverGpu', rotulo: 'driver da placa de vídeo', explicam: ['driverWindows'] },
  { campo: 'perfilBios', rotulo: 'perfil da BIOS', explicam: ['overclockBios'] },
];

function marcouTipo(m: Mudancas | undefined, tipos: readonly TipoMudanca[]): boolean {
  return m?.tipo === 'lista' && m.itens.some((i) => tipos.includes(i.tipo));
}

function curto(t: string): string {
  const s = t.trim().replace(/\s+/g, ' ');
  return s.length > 40 ? `${s.slice(0, 39)}…` : s;
}

function lista(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1] ?? ''}`;
}

/**
 * Sinal 3: plano de energia, driver da placa de vídeo ou perfil da BIOS diferentes da rodada anterior,
 * sem a pessoa ter marcado no "o que você mudou?" (driver ou Windows explica o driver e o plano; overclock
 * ou BIOS explica a BIOS e o plano). Campo vazio numa das duas: sem dado. Classe A ("comparação injusta");
 * `valor` = quantos campos.
 */
export function sinalCondicoesDiferentes(rodada: Rodada, anterior: Rodada | null): Aviso[] {
  if (!anterior) return [];
  const diferentes: string[] = [];
  for (const { campo, rotulo, explicam } of CAMPOS_CONDICAO) {
    const agora = rodada.condicoes[campo];
    const antes = anterior.condicoes[campo];
    if (typeof agora !== 'string' || typeof antes !== 'string' || !agora.trim() || !antes.trim()) continue;
    // v0.14.0: o driver vale pela versão ("Adrenalin 25.11.1" = "AMD Software 25.11.1"); a do Windows
    // ("driver 32.0…") contra a do pacote não se compara (null: sem dado).
    const igual = campo === 'versaoDriverGpu' ? mesmoDriver(agora, antes) : normal(agora) === normal(antes);
    if (igual !== false || marcouTipo(rodada.mudancas, explicam)) continue;
    diferentes.push(`o ${rotulo} (${curto(antes)} → ${curto(agora)})`);
  }
  if (diferentes.length === 0) return [];
  const um = diferentes.length === 1;
  const oQue = lista(diferentes);
  return [
    aviso('condicoes-diferentes', 'A', 'media', diferentes.length, {
      titulo: 'Condições diferentes da rodada anterior',
      viu: `${um ? `${oQue.charAt(0).toUpperCase()}${oQue.slice(1)} mudou` : `Mudaram ${oQue}`} desde a rodada anterior (${fmtData(anterior.data)}), e o "o que você mudou?" não marcou isso.`,
      porque:
        'Com condições diferentes a comparação fica injusta: parte da diferença nos números pode vir disso, e não do que você mudou no PC.',
      fazer:
        'Se foi de propósito, use mesmo assim (a rodada fica marcada com ressalva). Se não, volte as condições às da rodada anterior e rode a bateria de novo.',
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* 4. Temperatura do ambiente não informada                            */
/* ------------------------------------------------------------------ */

/**
 * Sinal 4: a temperatura do ambiente faltando nesta rodada ou na anterior, numa rodada com o HWiNFO
 * comparada com outra: média (B, os °C só se comparam de forma aproximada). Uma rodada só: sem aviso.
 */
export function sinalAmbienteSemTemperatura(rodada: Rodada, anterior: Rodada | null): Aviso[] {
  if (!anterior || !rodada.resultados.some((x) => x.bench === 'hwinfo')) return [];
  const faltaAqui = rodada.condicoes.ambienteC === undefined;
  const faltaAntes = anterior.condicoes.ambienteC === undefined;
  if (!faltaAqui && !faltaAntes) return [];
  const quem =
    faltaAqui && faltaAntes
      ? `Nem esta rodada nem a anterior (${fmtData(anterior.data)}) têm`
      : faltaAqui
        ? 'Esta rodada não tem'
        : `A rodada anterior (${fmtData(anterior.data)}) não tem`;
  return [
    aviso('ambiente-sem', 'B', 'media', null, {
      titulo: 'Temperatura do ambiente não informada',
      viu: `${quem} a temperatura do ambiente.`,
      porque:
        'Cada grau a mais no cômodo sobe as temperaturas do PC mais ou menos o mesmo tanto: sem ela, a comparação de °C entre as rodadas é só aproximada.',
      fazer: 'Na próxima rodada, anote a temperatura do cômodo (um termômetro simples ou a previsão do tempo já serve).',
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* 5. Diferença menor que o ruído (na comparação)                      */
/* ------------------------------------------------------------------ */

/** v0.14.0: uma métrica que mudou menos que o ruído entre duas rodadas (informativo, não alarma). */
export interface VariacaoNoRuido {
  bench: IdBench;
  chave: string;
  rotulo: string;
  /** A variação sobre a rodada anterior, em %. */
  delta: number;
  /** "Multi do CPU-Z: +1,2%, dentro da variação normal entre rodadas (menos de 2%)." */
  texto: string;
}

/** As métricas comparadas (maior é melhor em todas). */
const METRICAS_RUIDO: readonly { bench: IdBench; chave: string; rotulo: string }[] = [
  { bench: 'cpuz', chave: 'single', rotulo: 'Single do CPU-Z' },
  { bench: 'cpuz', chave: 'multi', rotulo: 'Multi do CPU-Z' },
  { bench: 'furmark2', chave: 'pontos', rotulo: 'FurMark 2' },
  { bench: 'crystaldiskmark', chave: 'leituraSeq', rotulo: 'Leitura sequencial' },
  { bench: 'crystaldiskmark', chave: 'escritaSeq', rotulo: 'Escrita sequencial' },
  { bench: 'crystaldiskmark', chave: 'leitura4k', rotulo: 'Leitura 4K' },
  { bench: 'crystaldiskmark', chave: 'escrita4k', rotulo: 'Escrita 4K' },
  { bench: 'blender-cpu', chave: 'pontos', rotulo: 'Blender no processador' },
  { bench: 'blender-gpu', chave: 'pontos', rotulo: 'Blender na placa de vídeo' },
];

function valorPositivo(r: Rodada, bench: IdBench, chave: string): number | null {
  const v = r.resultados.find((x) => x.bench === bench)?.valores[chave];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Sinal 5 (agente): as métricas que melhoraram ou pioraram menos de 2% sobre a rodada anterior: um
 * aviso informativo na comparação ("dentro da variação"), fora da lista de avisos da rodada. Sem a
 * métrica numa das duas: fica de fora.
 */
export function variacoesDentroDoRuido(rodada: Rodada, anterior: Rodada | null): VariacaoNoRuido[] {
  if (!anterior) return [];
  const saida: VariacaoNoRuido[] = [];
  for (const { bench, chave, rotulo } of METRICAS_RUIDO) {
    const agora = valorPositivo(rodada, bench, chave);
    const antes = valorPositivo(anterior, bench, chave);
    if (agora === null || antes === null) continue;
    const delta = ((agora - antes) / antes) * 100;
    if (Math.abs(delta) >= LIMIARES.ruidoPct) continue;
    saida.push({
      bench,
      chave,
      rotulo,
      delta,
      texto: `${rotulo}: ${fmtPct(delta)}, dentro da variação normal entre rodadas (menos de ${fmtInteiro.format(LIMIARES.ruidoPct)}%).`,
    });
  }
  return saida;
}

/* ------------------------------------------------------------------ */
/* 6. RAM                                                              */
/* ------------------------------------------------------------------ */

/**
 * Sinal 6 (agente): pelas peças, a RAM num pente só, ou abaixo da velocidade padrão do tipo (DDR4 abaixo
 * de 2666, DDR5 abaixo de 4800 MT/s): média (B) cada. Velocidade 0 (não lida) ou abaixo do mínimo do
 * tipo (o Windows deu o clock, não os MT/s): sem aviso de velocidade.
 */
export function sinalRam(specs: SpecsPerfil): Aviso[] {
  const { gb, mhz, modulos, ddr } = specs.ram;
  const saida: Aviso[] = [];
  const nome = `${fmtInteiro.format(gb)} GB ${ddr}`;
  if (modulos === 1) {
    saida.push(
      aviso('ram-um-pente', 'B', 'media', 1, {
        titulo: 'Memória em um pente só',
        viu: `A memória (${nome}) está em um pente só.`,
        porque:
          'Com um pente, a memória trabalha em canal único, com metade da banda. Jogos e o vídeo integrado são os que mais sentem.',
        fazer:
          'Se a placa-mãe tem slot livre, dois pentes iguais (mesma capacidade e velocidade) dobram a banda. Confira no manual da placa em quais slots colocar.',
      }),
    );
  }
  const L = LIMIARES.ram[ddr];
  if (Number.isFinite(mhz) && mhz >= L.minimoLido && mhz < L.padrao) {
    saida.push(
      aviso('ram-lenta', 'B', 'media', mhz, {
        titulo: 'Memória abaixo da velocidade padrão',
        viu: `A memória está a ${fmtInteiro.format(mhz)} MT/s; o padrão do ${ddr} é a partir de ${fmtInteiro.format(L.padrao)} MT/s.`,
        porque: 'Memória mais lenta deixa o processador esperando os dados, e isso aparece em jogos e no vídeo integrado.',
        fazer:
          'Na BIOS, ligue o perfil da memória (XMP, EXPO ou DOCP), se ela tiver um. É reversível: se o PC ficar instável, volte ao padrão.',
      }),
    );
  }
  return saida;
}

/* ------------------------------------------------------------------ */
/* 7. Rodada sem o log do HWiNFO                                       */
/* ------------------------------------------------------------------ */

/** Sinal 7: rodada sem o HWiNFO: um aviso só, informativo (A), dizendo que sem ele não há avisos de temperatura. */
export function sinalSemHwinfo(rodada: Rodada): Aviso[] {
  if (rodada.resultados.some((x) => x.bench === 'hwinfo')) return [];
  return [
    aviso('sem-hwinfo', 'A', 'media', null, {
      titulo: 'Rodada sem o log do HWiNFO',
      viu: 'Esta rodada não tem o log do HWiNFO.',
      porque:
        'Sem ele não dá pra ver as temperaturas: os avisos de temperatura da placa de vídeo e do processador ficam de fora, e a nota de temperatura também.',
      fazer: 'Na próxima rodada, deixe o HWiNFO gravando o log durante a bateria (a tela Preparar a bateria mostra como).',
    }),
  ];
}
