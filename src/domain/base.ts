/**
 * Base de peças (v0.9.0): o `src/data/base/base.json`, gerado da pesquisa por `npm run base`
 * (scripts/gerar-base.mjs), tipado e conferido na carga; e o casamento do nome que o Windows lê com
 * a peça da base. Funções puras: o renderer usa; o processo principal do Electron não importa daqui.
 */
import dados from '../data/base/base.json';
import { ehNumero, ehObjeto } from './perfil';

export { ehNomeDeIgpu } from './videoIntegrado';

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

/** firme = 3 ou mais fontes; fonte única = uma fonte (validador, gpumagick, ssd-tester); estimativa = o resto. */
export type SeloMetrica = 'firme' | 'fonte-unica' | 'estimativa';

export interface MetricaBase {
  valor: number;
  selo: SeloMetrica;
  /** Fontes independentes (0 quando o valor é uma mediana provisória sem fonte contada). */
  fontes: number;
  /** Tamanho da amostra, quando a pesquisa diz. */
  amostra?: number;
}

export type IdMetricaCpu = 'cpuzSingle' | 'cpuzMulti';
export type IdMetricaGpu = 'furmark';
export type IdMetricaDisco = 'leituraSeq' | 'escritaSeq' | 'leitura4k' | 'escrita4k';
export type IdMetrica = IdMetricaCpu | IdMetricaGpu | IdMetricaDisco;

interface PecaBaseComum<M extends IdMetrica> {
  id: string;
  /** Nome curto e limpo ("Ryzen 7 5700X", "GeForce RTX 3060 12 GB", "Kingston NV3 1 TB"). */
  nome: string;
  /** Outros nomes para casar com o que o Windows lê (nome da AMD, device PCI "10DE:2504", código do disco). */
  apelidos: string[];
  metricas: Partial<Record<M, MetricaBase>>;
}

/**
 * v1.0.0: um processador da base. Os Ryzen AM4 só entram com CPU-Z; os Intel e (v1.1.0) os AM5 entram
 * todos (as métricas podem faltar: sem `cpuzSingle`/`cpuzMulti`, a nota usa só o que a rodada mediu e a
 * linha "vs média" some).
 */
export interface PecaBaseCpu extends PecaBaseComum<IdMetricaCpu> {
  /** "AM4", "AM5", "LGA1700", "LGA1151 v2"…; vazio quando a ficha não diz; "FCBGA…" = soldado na placa. */
  soquete: string;
  nucleos: number;
  threads: number;
  /** Temperatura máxima (TjMax) do modelo, em °C. */
  tjmaxC?: number;
  /** TDP oficial, em W. */
  tdpW?: number;
  /**
   * A iGPU da base deste CPU: nos Ryzen, quando ela tem medição (v1.1.0: os 2 AM5 de topo ficam sem, como
   * estavam; a iGPU deles vem pelo nome); nos Intel (v1.0.0), sempre que o CPU tem iGPU.
   */
  igpuId?: string;
  threadripper?: true;
}

export interface PecaBaseGpu extends PecaBaseComum<IdMetricaGpu> {
  fabricante: string;
  /** VRAM em GB (ausente quando o mesmo device tem duas versões, como a RX 580 de 4 e 8 GB). */
  vram?: number;
  /** Potência da placa (TBP/TGP), em W. */
  tbpW?: number;
  /**
   * v0.9.1 ("entre iguais"): os 21 quantis (0%, 5%, …, 100%) das pontuações dos envios públicos do
   * FurMark 2 desta placa. Só quando há 30 envios ou mais.
   */
  quantis?: number[];
  /** Quantos envios entraram nos quantis. */
  amostra?: number;
}

/** Vídeo integrado, um por CPU ("Radeon Vega 7 (Ryzen 5 5600G)", v1.0.0: "Intel UHD Graphics 730 (Core i5-12400)"). */
export interface PecaBaseIgpu extends PecaBaseComum<IdMetricaGpu> {
  /** Nome do CPU ("Ryzen 5 5600G", "Core i5-12400"). */
  cpu: string;
  /** Mediana do grupo de 1 pente (a métrica `furmark` é a do grupo de 2 pentes). */
  umPente?: number;
  /** v1.1.0: vídeo integrado RDNA (os AM5: Raphael, Granite Ridge, Phoenix), não Vega. */
  rdna?: true;
}

export type TipoDiscoBase = 'NVMe' | 'SATA SSD' | 'HD';
export type ClasseDisco = 'nvme_gen3' | 'nvme_gen4' | 'nvme_gen5' | 'sata' | 'hd_7200' | 'hd_5400';

export interface PecaBaseDisco extends PecaBaseComum<IdMetricaDisco> {
  tipo: TipoDiscoBase;
  classe: ClasseDisco;
  /** Capacidade em GB (ausente nas linhas "Classe …"). */
  gb?: number;
  /** Linha "Classe …": mediana da classe, nunca casa por nome. */
  classeMedia?: true;
}

export type PecaDaBase = PecaBaseCpu | PecaBaseGpu | PecaBaseIgpu | PecaBaseDisco;

export interface AncoraSimples {
  id: string;
  valor: number;
}

export interface Ancoras {
  cpuzSingle: AncoraSimples;
  cpuzMulti: AncoraSimples;
  furmark: AncoraSimples;
  disco: { id: string } & Record<IdMetricaDisco, number>;
}

export interface BaseDePecas {
  /** Data da pesquisa (AAAA-MM-DD). */
  versao: string;
  ancoras: Ancoras;
  cpus: PecaBaseCpu[];
  gpus: PecaBaseGpu[];
  igpus: PecaBaseIgpu[];
  discos: PecaBaseDisco[];
}

/* ------------------------------------------------------------------ */
/* Conferência na carga                                                */
/* ------------------------------------------------------------------ */

const SELOS: readonly string[] = ['firme', 'fonte-unica', 'estimativa'];
const TIPOS_DISCO: readonly string[] = ['NVMe', 'SATA SSD', 'HD'];
const CLASSES: readonly string[] = ['nvme_gen3', 'nvme_gen4', 'nvme_gen5', 'sata', 'hd_7200', 'hd_5400'];
const METRICAS_CPU: readonly string[] = ['cpuzSingle', 'cpuzMulti'];
const METRICAS_GPU: readonly string[] = ['furmark'];
const METRICAS_DISCO: readonly string[] = ['leituraSeq', 'escritaSeq', 'leitura4k', 'escrita4k'];

function ehTexto(v: unknown): v is string {
  return typeof v === 'string' && v !== '';
}

function ehOpcional(v: unknown, conferir: (x: unknown) => boolean): boolean {
  return v === undefined || conferir(v);
}

function ehPositivo(v: unknown): boolean {
  return ehNumero(v) && v > 0;
}

function ehMetrica(v: unknown): v is MetricaBase {
  return (
    ehObjeto(v) &&
    ehNumero(v.valor) &&
    v.valor > 0 &&
    SELOS.includes(v.selo as string) &&
    ehNumero(v.fontes) &&
    v.fontes >= 0 &&
    ehOpcional(v.amostra, ehPositivo)
  );
}

function ehComum(v: unknown, metricas: readonly string[]): v is Record<string, unknown> {
  return (
    ehObjeto(v) &&
    ehTexto(v.id) &&
    ehTexto(v.nome) &&
    Array.isArray(v.apelidos) &&
    v.apelidos.every(ehTexto) &&
    ehObjeto(v.metricas) &&
    Object.entries(v.metricas).every(([k, m]) => metricas.includes(k) && ehMetrica(m))
  );
}

function ehCpu(v: unknown): v is PecaBaseCpu {
  return (
    ehComum(v, METRICAS_CPU) &&
    typeof v.soquete === 'string' &&
    ehNumero(v.nucleos) &&
    ehNumero(v.threads) &&
    ehOpcional(v.tjmaxC, ehPositivo) &&
    ehOpcional(v.tdpW, ehPositivo) &&
    ehOpcional(v.igpuId, ehTexto) &&
    (v.threadripper === undefined || v.threadripper === true)
  );
}

/** 21 quantis positivos, em ordem crescente (0% a 100% de 5 em 5). */
function ehQuantis(v: unknown): boolean {
  return Array.isArray(v) && v.length === 21 && v.every((q, i) => ehPositivo(q) && (i === 0 || q >= (v[i - 1] as number)));
}

function ehGpu(v: unknown): v is PecaBaseGpu {
  return (
    ehComum(v, METRICAS_GPU) &&
    ehTexto(v.fabricante) &&
    ehOpcional(v.vram, ehPositivo) &&
    ehOpcional(v.tbpW, ehPositivo) &&
    ehOpcional(v.quantis, ehQuantis) &&
    // A amostra vem junto com os quantis (e só com eles).
    (v.quantis === undefined) === (v.amostra === undefined) &&
    ehOpcional(v.amostra, (a) => ehNumero(a) && Number.isInteger(a) && a >= 30)
  );
}

function ehIgpu(v: unknown): v is PecaBaseIgpu {
  return (
    ehComum(v, METRICAS_GPU) && ehTexto(v.cpu) && ehOpcional(v.umPente, ehPositivo) && (v.rdna === undefined || v.rdna === true)
  );
}

function ehDisco(v: unknown): v is PecaBaseDisco {
  return (
    ehComum(v, METRICAS_DISCO) &&
    TIPOS_DISCO.includes(v.tipo as string) &&
    CLASSES.includes(v.classe as string) &&
    ehOpcional(v.gb, ehPositivo) &&
    (v.classeMedia === undefined || v.classeMedia === true)
  );
}

function ehAncora(v: unknown): v is AncoraSimples {
  return ehObjeto(v) && ehTexto(v.id) && ehPositivo(v.valor);
}

/** Confere a forma da base inteira (o `base.json` passa por aqui na carga do app). */
export function ehBase(x: unknown): x is BaseDePecas {
  if (!ehObjeto(x) || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.versao))) return false;
  const a = x.ancoras;
  if (!ehObjeto(a) || !ehAncora(a.cpuzSingle) || !ehAncora(a.cpuzMulti) || !ehAncora(a.furmark)) return false;
  const d = a.disco;
  if (!ehObjeto(d) || !ehTexto(d.id) || !METRICAS_DISCO.every((m) => ehPositivo(d[m]))) return false;
  const listas: [unknown, (v: unknown) => boolean][] = [
    [x.cpus, ehCpu],
    [x.gpus, ehGpu],
    [x.igpus, ehIgpu],
    [x.discos, ehDisco],
  ];
  if (!listas.every(([l, conferir]) => Array.isArray(l) && l.every(conferir))) return false;
  // Ids únicos na base inteira (pecaPorId).
  const ids = [x.cpus, x.gpus, x.igpus, x.discos].flatMap((l) => (l as { id: string }[]).map((p) => p.id));
  return new Set(ids).size === ids.length;
}

const lido: unknown = dados;
if (!ehBase(lido)) throw new Error('src/data/base/base.json não tem a forma da base de peças (rode `npm run base`).');

/** A base de peças do app (versão em `BASE.versao`). */
export const BASE: BaseDePecas = lido;

/* ------------------------------------------------------------------ */
/* Busca                                                               */
/* ------------------------------------------------------------------ */

/** Peça da base pelo id (qualquer tipo), ou null. */
export function pecaPorId(id: string, base: BaseDePecas = BASE): PecaDaBase | null {
  return (
    base.cpus.find((p) => p.id === id) ??
    base.gpus.find((p) => p.id === id) ??
    base.igpus.find((p) => p.id === id) ??
    base.discos.find((p) => p.id === id) ??
    null
  );
}

export function cpuPorId(id: string | undefined, base: BaseDePecas = BASE): PecaBaseCpu | null {
  return id ? (base.cpus.find((p) => p.id === id) ?? null) : null;
}

export function gpuPorId(id: string | undefined, base: BaseDePecas = BASE): PecaBaseGpu | null {
  return id ? (base.gpus.find((p) => p.id === id) ?? null) : null;
}

export function igpuPorId(id: string | undefined, base: BaseDePecas = BASE): PecaBaseIgpu | null {
  return id ? (base.igpus.find((p) => p.id === id) ?? null) : null;
}

export function discoPorId(id: string | undefined, base: BaseDePecas = BASE): PecaBaseDisco | null {
  return id ? (base.discos.find((p) => p.id === id) ?? null) : null;
}

/** As peças que a busca do Meu PC oferece: CPUs; placas de vídeo e iGPUs; discos (sem as linhas "Classe …"). */
export function cpusDaBase(base: BaseDePecas = BASE): readonly PecaBaseCpu[] {
  return base.cpus;
}

/**
 * v1.0.0: o processador sai da placa e outro do mesmo soquete entra? Não quando ele é soldado (BGA:
 * Celeron J, Core "B", Kaby Lake-G) ou a ficha não diz o soquete.
 */
export function soqueteTrocavel(soquete: string): boolean {
  return soquete.trim() !== '' && !/^FCBGA/i.test(soquete.trim());
}

export function gpusDaBase(base: BaseDePecas = BASE): readonly (PecaBaseGpu | PecaBaseIgpu)[] {
  return [...base.gpus, ...base.igpus];
}

export function discosDaBase(base: BaseDePecas = BASE): readonly PecaBaseDisco[] {
  return base.discos.filter((d) => !d.classeMedia);
}

/**
 * A métrica principal de cada peça (a que ordena os "Similares" da busca): CPU = multi do CPU-Z;
 * GPU/iGPU = FurMark; disco = 4K de leitura. null quando a peça não tem essa métrica.
 */
export function metricaPrincipal(p: PecaDaBase): number | null {
  if ('soquete' in p) return p.metricas.cpuzMulti?.valor ?? null;
  if ('classe' in p) return p.metricas.leitura4k?.valor ?? null;
  return p.metricas.furmark?.valor ?? null;
}

/* ------------------------------------------------------------------ */
/* Casamento com o nome lido do Windows                                */
/* ------------------------------------------------------------------ */

/**
 * Nome em minúsculas sem o que não ajuda a casar: "(R)", "(TM)", "Processor", "with Radeon …
 * Graphics", "8-Core", "NVIDIA", "AMD", "GeForce"; espaços e hífens únicos.
 * "AMD Ryzen 7 5700X 8-Core Processor" → "ryzen 7 5700x".
 */
export function normalizar(nome: string): string {
  return nome
    .toLowerCase()
    .replace(/\(r\)|\(tm\)|[®™]/g, ' ')
    .replace(/\b(with|w\/)\s+radeon\b.*?\bgraphics\b/g, ' ')
    .replace(/\b\d+-cores?\b/g, ' ')
    .replace(/-cores?\b/g, ' ')
    .replace(/\b(processor|nvidia|amd|geforce)\b/g, ' ')
    .replace(/_/g, ' ')
    .replace(/-+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tamanho escrito no nome ("16 GB", "1TB"), que sai das palavras (VRAM e capacidade desempatam à parte). */
const TAMANHO = /\b\d+(?:[.,]\d+)?\s*(gb|tb)\b/g;

/**
 * "radeon" é opcional como o "geforce": a 0.8.0 gravou a placa como "RX 9060 XT 16 GB", e a base diz
 * "Radeon RX 9060 XT 16 GB". Só nas palavras (o apelido exato continua comparando o nome inteiro).
 */
const OPCIONAIS: ReadonlySet<string> = new Set(['radeon']);

function palavras(nome: string): string[] {
  return normalizar(nome)
    .replace(TAMANHO, ' ')
    .split(/[\s,()/]+/)
    .filter((w) => w !== '' && !OPCIONAIS.has(w));
}

/** "16 GB" no nome → 16; "1 TB" → 1000. */
function tamanhoDoNome(nome: string): number | undefined {
  const m = /(\d+(?:[.,]\d+)?)\s*(GB|TB)\b/i.exec(nome);
  if (!m?.[1] || !m[2]) return undefined;
  const n = Number(m[1].replace(',', '.'));
  return m[2].toUpperCase() === 'TB' ? Math.round(n * 1000) : Math.round(n);
}

/** Sufixo de linha que vem como palavra solta: é outro modelo ("RX 6600 XT" não é a "RX 6600"). */
export const SUFIXOS_DE_LINHA: ReadonlySet<string> = new Set(['ti', 'super', 'xt', 'xtx', 'gre', 'x3d']);

/**
 * As peças cujas palavras estão todas no nome lido, sem sobrar no nome lido um sufixo de linha que a
 * peça não tem; só as mais específicas (de mais palavras). "5700X3D" não casa com "5700X" (palavras
 * inteiras).
 */
function maisEspecificas<P extends { nome: string }>(nomeLido: string, pecas: readonly P[], nomeDe: (p: P) => string = (p) => p.nome): P[] {
  const lidas = new Set(palavras(nomeLido));
  let melhores: P[] = [];
  let tamanho = 0;
  for (const p of pecas) {
    const daPeca = palavras(nomeDe(p));
    if (daPeca.length === 0 || daPeca.length < tamanho || !daPeca.every((w) => lidas.has(w))) continue;
    const conjunto = new Set(daPeca);
    if ([...lidas].some((w) => SUFIXOS_DE_LINHA.has(w) && !conjunto.has(w))) continue;
    if (daPeca.length > tamanho) {
      melhores = [];
      tamanho = daPeca.length;
    }
    melhores.push(p);
  }
  return melhores;
}

function iguais(a: string, b: string): boolean {
  return normalizar(a) === normalizar(b);
}

/** "PCI\VEN_10DE&DEV_2504&…", "10de-2504" ou "10DE:2504" → "10DE:2504". */
export function normalizarDeviceId(texto: string): string | null {
  const pci = /VEN_([0-9A-F]{4})&DEV_([0-9A-F]{4})/i.exec(texto);
  if (pci?.[1] && pci[2]) return `${pci[1].toUpperCase()}:${pci[2].toUpperCase()}`;
  const curto = /^\s*([0-9A-F]{4})[-:]([0-9A-F]{4})\s*$/i.exec(texto);
  return curto?.[1] && curto[2] ? `${curto[1].toUpperCase()}:${curto[2].toUpperCase()}` : null;
}

/** O CPU da base para o nome lido ("AMD Ryzen 7 5700X 8-Core Processor" → Ryzen 7 5700X), ou null. */
export function acharCpu(nomeLido: string, base: BaseDePecas = BASE): PecaBaseCpu | null {
  if (!nomeLido.trim()) return null;
  const porApelido = base.cpus.filter((c) => iguais(c.nome, nomeLido) || c.apelidos.some((a) => iguais(a, nomeLido)));
  if (porApelido.length === 1) return porApelido[0] ?? null;
  const achadas = maisEspecificas(nomeLido, base.cpus);
  return achadas.length === 1 ? (achadas[0] ?? null) : null;
}

/** Entre peças empatadas pelo nome, a VRAM desempata; VRAM conhecida e diferente descarta. */
function porVram(candidatas: readonly PecaBaseGpu[], vramGb: number | undefined): PecaBaseGpu | null {
  const compativeis = vramGb === undefined ? candidatas : candidatas.filter((g) => g.vram === undefined || g.vram === vramGb);
  if (compativeis.length === 1) return compativeis[0] ?? null;
  if (vramGb === undefined) return null;
  const exatas = compativeis.filter((g) => g.vram === vramGb);
  return exatas.length === 1 ? (exatas[0] ?? null) : null;
}

/**
 * A placa de vídeo da base: pelo device PCI ("10DE:2504"); depois pelo nome (palavras, o mais
 * específico; a VRAM desempata). A VRAM vem do parâmetro ou do nome ("… 16 GB"). iGPU não entra aqui
 * (ver `acharIgpu`).
 */
export function acharGpu(nomeLido: string, deviceId?: string, vramGb?: number, base: BaseDePecas = BASE): PecaBaseGpu | null {
  const vram = vramGb ?? tamanhoDoNome(nomeLido);
  const id = deviceId ? normalizarDeviceId(deviceId) : null;
  if (id) {
    const doDevice = base.gpus.filter((g) => g.apelidos.includes(id));
    if (doDevice.length === 1) return doDevice[0] ?? null;
    if (doDevice.length > 1) {
      const entre = porVram(maisEspecificas(nomeLido, doDevice), vram);
      if (entre) return entre;
    }
  }
  if (!nomeLido.trim()) return null;
  const porApelido = base.gpus.filter((g) => g.apelidos.some((a) => iguais(a, nomeLido)));
  if (porApelido.length === 1) return porApelido[0] ?? null;
  return porVram(maisEspecificas(nomeLido, base.gpus), vram);
}

/** A iGPU do CPU (pelo nome do CPU lido: "AMD Ryzen 5 5600G with Radeon Graphics" → Vega 7 do 5600G), ou null. */
export function acharIgpu(nomeCpu: string, base: BaseDePecas = BASE): PecaBaseIgpu | null {
  const cpu = acharCpu(nomeCpu, base);
  if (cpu?.igpuId) return igpuPorId(cpu.igpuId, base);
  if (!nomeCpu.trim()) return null;
  const achadas = maisEspecificas(nomeCpu, base.igpus, (i) => i.cpu);
  return achadas.length === 1 ? (achadas[0] ?? null) : null;
}

/** Código de modelo dentro do nome lido: "WDC WD10EZEX-00WN4A0" tem o código "WD10EZEX". */
function temCodigo(nomeLido: string, codigo: string): boolean {
  const c = codigo.toUpperCase();
  if (/\s/.test(c) || c.length < 6) return false;
  return nomeLido
    .toUpperCase()
    .split(/\s+/)
    .some((t) => t === c || t.startsWith(`${c}-`) || t.replace(/\//g, '') === c.replace(/\//g, ''));
}

/**
 * O disco da base: pelo código do modelo ("KINGSTON SNV3S1000G", "WDC WD10EZEX-…"); depois apelido
 * exato; depois palavras (o mais específico; a capacidade desempata). As linhas "Classe …" nunca casam.
 */
export function acharDisco(nomeLido: string, gb?: number, base: BaseDePecas = BASE): PecaBaseDisco | null {
  if (!nomeLido.trim()) return null;
  const discos = base.discos.filter((d) => !d.classeMedia);
  const porApelido = discos.filter((d) => iguais(d.nome, nomeLido) || d.apelidos.some((a) => iguais(a, nomeLido)));
  if (porApelido.length === 1) return porApelido[0] ?? null;
  const porCodigo = discos.filter((d) => d.apelidos.some((a) => temCodigo(nomeLido, a)));
  if (porCodigo.length === 1) return porCodigo[0] ?? null;
  // A capacidade conhecida (lida ou escrita no nome) descarta o modelo de outro tamanho também quando
  // ele é o único candidato: um "990 PRO 2TB" não é o "990 PRO 1 TB" da base.
  const achados = maisEspecificas(nomeLido, discos);
  const tamanho = gb ?? tamanhoDoNome(nomeLido);
  const doTamanho =
    tamanho === undefined ? achados : achados.filter((d) => d.gb === undefined || Math.abs(d.gb - tamanho) / d.gb <= 0.1);
  return doTamanho.length === 1 ? (doTamanho[0] ?? null) : null;
}

/** A linha "Classe …" do disco ('nvme_gen3', 'sata'…). */
export function classeDoDisco(classe: ClasseDisco, base: BaseDePecas = BASE): PecaBaseDisco | null {
  return base.discos.find((d) => d.classeMedia && d.classe === classe) ?? null;
}
