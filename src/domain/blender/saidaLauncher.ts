/**
 * Bateria Blender (v0.12.0): lê o JSON que o `benchmark-launcher-cli` imprime no stdout com `--json`
 * (um array indentado no fim) e confere se ele é da cena, da versão e do dispositivo esperados.
 * Funções puras; nada lança. Spec: `_spec/v0.12.0-blender.md`, seção 3.
 */
import { VERSAO_BLENDER, type CenaBlender, type CenaMedida, type TipoDispositivo } from './tipos';

/** Uma cena lida: a medida e os avisos, ou o erro em português (pra mostrar pra pessoa). */
export type LeituraCena = { ok: true; cena: CenaMedida; avisos: string[] } | { ok: false; erro: string };

export const ERRO_SEM_RESULTADO = 'A saída do Blender não tem o resultado.';
export const ERRO_VARIOS_DISPOSITIVOS = 'O teste usou mais de um dispositivo ao mesmo tempo: o resultado não vale.';
export const ERRO_SEM_DISPOSITIVO = 'O resultado não diz em que dispositivo rodou.';
export const ERRO_SEM_AMOSTRAS = 'O resultado não tem as amostras por minuto.';

/** Nome do dispositivo como o launcher imprime → sem " (Display)", sem espaços repetidos nem nas pontas. */
export function normalizarNomeDispositivo(nome: string): string {
  return nome
    .replace(/\s*\(Display\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

type Objeto = Record<string, unknown>;

function ehObjeto(v: unknown): v is Objeto {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** `o.a.b…`, quando cada passo é um objeto; senão undefined. */
function campo(o: unknown, ...caminho: string[]): unknown {
  let atual: unknown = o;
  for (const chave of caminho) {
    if (!ehObjeto(atual)) return undefined;
    atual = atual[chave];
  }
  return atual;
}

/** Do primeiro `[` ao último `]` do stdout, parseado; null quando não há array legível. */
function arrayDoStdout(stdout: string): unknown[] | null {
  const ini = stdout.indexOf('[');
  const fim = stdout.lastIndexOf(']');
  if (ini < 0 || fim <= ini) return null;
  try {
    const dados: unknown = JSON.parse(stdout.slice(ini, fim + 1));
    return Array.isArray(dados) ? dados : null;
  } catch {
    return null;
  }
}

/**
 * O stdout do `benchmark <cena> … --json` → a cena medida. Confere, nesta ordem: o array, a cena, a
 * versão do Blender, o tipo de dispositivo, um dispositivo só e as amostras por minuto. Campos
 * desconhecidos são ignorados. Se a cena aparece mais de uma vez no array, vale a última (a spec não
 * define aviso pra isso). Passo 5: mais de 1 item → vários dispositivos; 0 itens, ou o item sem `name`
 * texto que sobre depois de `normalizarNomeDispositivo` → não diz o dispositivo.
 */
export function lerSaidaBlender(
  stdout: string,
  esperado: { cena: CenaBlender; tipoDispositivo: TipoDispositivo },
): LeituraCena {
  const lista = arrayDoStdout(stdout);
  if (!lista || lista.length === 0) return { ok: false, erro: ERRO_SEM_RESULTADO };

  const daCena = lista.filter((e) => campo(e, 'scene', 'label') === esperado.cena);
  const item = daCena[daCena.length - 1];
  if (item === undefined) return { ok: false, erro: `O resultado não é da cena ${esperado.cena}.` };

  const versao = campo(item, 'blender_version', 'label');
  if (versao !== VERSAO_BLENDER) {
    const x = typeof versao === 'string' && versao.trim() !== '' ? versao : '(sem versão)';
    return { ok: false, erro: `O teste rodou no Blender ${x}; a bateria usa o ${VERSAO_BLENDER}.` };
  }

  const tipo = campo(item, 'device_info', 'device_type');
  if (tipo !== esperado.tipoDispositivo) {
    const x = typeof tipo === 'string' && tipo.trim() !== '' ? tipo : '(sem tipo)';
    return { ok: false, erro: `O teste rodou em ${x}, e não em ${esperado.tipoDispositivo}.` };
  }

  const dispositivos = campo(item, 'device_info', 'compute_devices');
  const usados = Array.isArray(dispositivos) ? dispositivos : [];
  if (usados.length > 1) return { ok: false, erro: ERRO_VARIOS_DISPOSITIVOS };
  const nome = campo(usados[0], 'name');
  const dispositivo = typeof nome === 'string' ? normalizarNomeDispositivo(nome) : '';
  if (dispositivo === '') return { ok: false, erro: ERRO_SEM_DISPOSITIVO };

  const amostras = campo(item, 'stats', 'samples_per_minute');
  if (typeof amostras !== 'number' || !Number.isFinite(amostras) || amostras <= 0) {
    return { ok: false, erro: ERRO_SEM_AMOSTRAS };
  }

  const cena: CenaMedida = {
    cena: esperado.cena,
    amostrasPorMinuto: amostras,
    versaoBlender: versao,
    tipoDispositivo: esperado.tipoDispositivo,
    dispositivo,
  };
  const threads = campo(item, 'device_info', 'num_cpu_threads');
  if (typeof threads === 'number' && Number.isInteger(threads) && threads > 0) cena.threadsCpu = threads;
  const momento = campo(item, 'timestamp');
  if (typeof momento === 'string') cena.momento = momento;
  return { ok: true, cena, avisos: [] };
}
