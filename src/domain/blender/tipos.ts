/**
 * Bateria Blender (v0.12.0, adiantada no PC de trabalho em 2026-12-10): os tipos e as constantes que
 * todos os módulos de `src/domain/blender/`, o `electron/blender.ts` e o `scripts/gerar-base-blender.mjs`
 * seguem. Spec: `_spec/v0.12.0-blender.md`.
 *
 * Nada aqui mexe nos tipos de `../tipos.ts`: a integração com a rodada (IdBench, TesteTrecho, telas)
 * fica pra depois da 0.11.0 entrar no `main`. Por isso os resultados guardados usam `bench: string`.
 */

/** A bateria de uma rodada: a Clássica (CPU-Z + FurMark 2) ou a Blender. As duas têm CrystalDiskMark e HWiNFO. */
export type TipoBateria = 'classica' | 'blender';

/** A versão do Blender fixada pra bateria (o rótulo exato do launcher e do Open Data). */
export const VERSAO_BLENDER = '4.5.0';

/** As cenas do Blender Benchmark pra 4.5.0, na ordem em que o app roda. */
export const CENAS_BLENDER = ['monster', 'junkshop', 'classroom'] as const;
export type CenaBlender = (typeof CENAS_BLENDER)[number];

/** Os valores de `--device-type` que o launcher aceita (maiúsculas, como no launcher). */
export const TIPOS_DISPOSITIVO = ['CPU', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'] as const;
export type TipoDispositivo = (typeof TIPOS_DISPOSITIVO)[number];

/** O backend que a bateria usa pra placa de vídeo de cada fabricante (nunca CUDA nem METAL). */
export type TipoDispositivoGpu = 'OPTIX' | 'HIP' | 'ONEAPI';

/** O que foi medido numa execução: o processador ou a placa de vídeo. */
export type AlvoBlender = 'cpu' | 'gpu';

/** Os `bench` que a rodada vai guardar (strings até a integração pôr no IdBench). */
export const BENCH_BLENDER: Readonly<Record<AlvoBlender, string>> = { cpu: 'blender-cpu', gpu: 'blender-gpu' };

/** Placas sem suporte no Blender 4.5 (o script da base repete estas duas frases: ele não importa TS). */
export const TEXTO_IGPU_SEM_SUPORTE = 'Vídeo integrado Radeon Vega: o Blender 4.5 não renderiza nesse vídeo.';
export const TEXTO_POLARIS_SEM_SUPORTE = 'Radeon RX 500: o Blender 4.5 só renderiza em placas AMD a partir da RX 5000.';
/**
 * Vídeo integrado que não é Vega da base (ex.: Radeon do Ryzen 7000, Intel UHD): a base Blender não tem
 * referência pra ele, então a bateria não dá nota de GPU. Não afirma que o Blender não renderiza nele.
 */
export const TEXTO_IGPU_FORA_DA_BASE = 'Vídeo integrado: a bateria Blender só dá nota de placa de vídeo dedicada.';

/** Uma cena lida do JSON que o launcher imprime (um elemento do array de `--json`). */
export interface CenaMedida {
  cena: CenaBlender;
  /** `stats.samples_per_minute`: amostras por minuto (> 0). */
  amostrasPorMinuto: number;
  /** `blender_version.label` ("4.5.0"). */
  versaoBlender: string;
  /** `device_info.device_type`. */
  tipoDispositivo: TipoDispositivo;
  /** `device_info.compute_devices[0].name`, sem " (Display)" e com espaços normalizados. */
  dispositivo: string;
  /** `device_info.num_cpu_threads`, quando veio (pro aviso de Threadripper no Windows 10). */
  threadsCpu?: number;
  /** `timestamp`, como veio (texto). */
  momento?: string;
}

/** Uma execução do Blender pra um alvo: as cenas que terminaram e a pontuação (soma das cenas). */
export interface ResultadoBlender {
  alvo: AlvoBlender;
  tipoDispositivo: TipoDispositivo;
  dispositivo: string;
  versaoBlender: string;
  /** Na ordem de CENAS_BLENDER; só as que terminaram. */
  cenas: CenaMedida[];
  /** Soma das amostras por minuto das 3 cenas, arredondada a 2 casas; null se faltou alguma cena. */
  pontuacao: number | null;
  /** Avisos do resultado ("Faltou a cena junkshop", "Blender usou 64 de 128 threads"…). */
  avisos: string[];
}

/** Números da rodada Blender que entram na nota (só positivos e finitos). */
export interface MedidasBlender {
  /** Pontuação do Blender no processador (soma das 3 cenas). */
  pontosCpu?: number;
  /** Pontuação do Blender na placa de vídeo (soma das 3 cenas). */
  pontosGpu?: number;
  leituraSeq?: number;
  escritaSeq?: number;
  leitura4k?: number;
  escrita4k?: number;
  /** HWiNFO: pico do processador no render do Blender na CPU. */
  tempMaxCpu?: number;
  /** HWiNFO: potência máxima do processador (render na CPU) e da placa (render na GPU), em W. */
  pptMaxCpu?: number;
  potMaxGpu?: number;
}

/* ------------------------------------------------------------------ */
/* Base Blender (gerada do snapshot do Open Data)                      */
/* ------------------------------------------------------------------ */

/** Selo da referência: fonte única (5 execuções ou mais) ou estimativa (1 a 4). */
export type SeloBlender = 'fonte-unica' | 'estimativa';

/** A referência pública de uma peça: a mediana das execuções completas no Open Data. */
export interface ReferenciaBlender {
  /** Mediana da pontuação por execução (soma das 3 cenas), arredondada a 2 casas. */
  valor: number;
  /** Execuções completas na mediana. */
  amostra: number;
  selo: SeloBlender;
  /**
   * 'windows' = execuções no Windows (há pelo menos uma); 'linux' = o modelo não tem nenhuma no Windows
   * e vale o Linux, com aviso na nota (decisão do usuário, 2026-12-10). Mac fica fora.
   */
  sistema: 'windows' | 'linux';
  /** O nome do Open Data usado, já normalizado. */
  nomeOpenData: string;
  /** Outras peças da base com o mesmo nome no Open Data (ex.: RX 9060 XT 8 GB e 16 GB). */
  compartilhadaCom?: string[];
}

export interface ReferenciaBlenderGpu extends ReferenciaBlender {
  tipoDispositivo: TipoDispositivoGpu;
}

export interface BaseBlender {
  /** Data do snapshot do Open Data (AAAA-MM-DD). */
  versao: string;
  /** Sempre VERSAO_BLENDER. */
  versaoBlender: string;
  /** De onde veio: o arquivo do snapshot e o SHA-256 dele. */
  snapshot: { arquivo: string; sha256: string };
  ancoras: { cpu: { id: string; valor: number }; gpu: { id: string; valor: number } };
  /** Por id da base de peças (`src/data/base/base.json`). */
  cpus: Record<string, ReferenciaBlender>;
  gpus: Record<string, ReferenciaBlenderGpu>;
  /** Peças de vídeo da base sem placa compatível com o Blender 4.5 (id → motivo em português). */
  semSuporteGpu: Record<string, string>;
}
