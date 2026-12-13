/**
 * Rodadas no desktop (v0.7.0): a pasta de cada rodada em `userData/rodadas` (os arquivos originais e
 * o resumo.json) e a linha na tabela `rodadas`. Sem `import` de 'electron', pra rodar no Vitest.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { conferirRodada, IDS_BENCH, MAX_BYTES_ORIGINAL } from '../src/domain/rodada';
import type { Rodada } from '../src/domain/tipos';
import { emTransacao } from './banco';

/**
 * v1.0.0: a pasta das rodadas, dentro do `userData`. Congelada (formatos.test.ts): trocar o nome deixa
 * as pastas das rodadas da 1.0 (originais e resumo.json) pra trás.
 */
export const PASTA_RODADAS = 'rodadas';

/** No máximo 20 arquivos por rodada, cada um com até 500 MB (um log longo do HWiNFO passa de 100 MB). */
export const MAX_ARQUIVOS = 20;
export const MAX_BYTES_ARQUIVO = MAX_BYTES_ORIGINAL;

/** O que o preload manda de cada arquivo solto: a chave (bench ou `jogo:<id>`) e o caminho no disco. */
export interface ArquivoNoDisco {
  chave: string;
  caminho: string;
}

const CHAVE_JOGO = /^jogo:[a-z0-9-]{1,80}$/;

function ehChave(v: unknown): v is string {
  return typeof v === 'string' && (IDS_BENCH.includes(v as never) || CHAVE_JOGO.test(v));
}

/**
 * Confere a lista de arquivos que veio do renderer: até 20, cada um com chave conhecida e caminho
 * absoluto de um arquivo comum que existe (não pasta, não link) com até 500 MB. Qualquer um errado
 * recusa a lista inteira (null).
 */
export function conferirArquivos(dado: unknown): ArquivoNoDisco[] | null {
  if (!Array.isArray(dado) || dado.length > MAX_ARQUIVOS) return null;
  const saida: ArquivoNoDisco[] = [];
  for (const item of dado) {
    if (typeof item !== 'object' || item === null) return null;
    const { chave, caminho } = item as Record<string, unknown>;
    if (!ehChave(chave) || typeof caminho !== 'string' || caminho.length > 1024 || !path.isAbsolute(caminho)) return null;
    // Caminho de rede (UNC, `\\host\share`) ou de dispositivo (`\\?\`, `\\.\`): o lstat já abriria
    // conexão com outra máquina. Arquivo solto do disco local (ou de unidade mapeada) passa.
    if (/^[\\/]{2}/.test(caminho)) return null;
    let info: fs.Stats;
    try {
      info = fs.lstatSync(caminho);
    } catch {
      return null;
    }
    if (!info.isFile() || info.size > MAX_BYTES_ARQUIVO) return null;
    saida.push({ chave, caminho });
  }
  return saida;
}

/** `<AAAA-MM-DD_HH-mm>_<8 primeiros do id>`, com a hora local gravada na data da rodada. */
export function nomeDaPasta(r: Pick<Rodada, 'id' | 'data'>): string {
  const dia = r.data.slice(0, 10);
  const hora = /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})/.exec(r.data);
  return `${dia}_${hora ? `${hora[1]}-${hora[2]}` : '00-00'}_${r.id.slice(0, 8)}`;
}

/** Nome do arquivo copiado: o original, sem caractere que o Windows recusa; repetido ganha " (2)", " (3)"… */
export function nomeLivre(original: string, usados: Set<string>): string {
  const semControle = [...path.basename(original)].map((c) => (c.charCodeAt(0) < 32 ? '_' : c)).join('');
  const base = semControle.replace(/[<>:"/\\|?*]/g, '_').replace(/[. ]+$/, '') || 'arquivo';
  const ext = path.extname(base);
  const raiz = ext ? base.slice(0, -ext.length) : base;
  let nome = base;
  for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = `${raiz} (${n})${ext}`;
  usados.add(nome.toLowerCase());
  return nome;
}

/** Erro do fs ou do banco ao salvar ou excluir, com a etapa. O log guarda só etapa, `code` e `syscall`. */
export class ErroDaRodada extends Error {
  readonly etapa: string;
  readonly code: string | undefined;
  readonly syscall: string | undefined;

  constructor(etapa: string, causa: unknown) {
    super(`Falhou na etapa ${etapa}.`);
    this.name = 'ErroDaRodada';
    this.etapa = etapa;
    const c = causa as { code?: unknown; syscall?: unknown } | null;
    this.code = typeof c?.code === 'string' ? c.code : undefined;
    this.syscall = typeof c?.syscall === 'string' ? c.syscall : undefined;
  }
}

/**
 * Descrição de um erro pro log, sem nome de arquivo nem caminho: só a etapa, o `code` e o `syscall`
 * (EBUSY, EACCES, ENOSPC, EEXIST…). Nunca a mensagem, que traz os caminhos de origem e de destino.
 */
export function descreverErroFs(erro: unknown): string {
  const e = erro as { etapa?: unknown; code?: unknown; syscall?: unknown; name?: unknown } | null;
  const partes: string[] = [];
  if (typeof e?.etapa === 'string') partes.push(`etapa ${e.etapa}`);
  if (typeof e?.code === 'string') partes.push(e.code);
  if (typeof e?.syscall === 'string') partes.push(e.syscall);
  if (partes.length === 0) partes.push(typeof e?.name === 'string' ? e.name : 'erro');
  // Só letras, números e pontuação simples (nada que possa carregar um caminho).
  return partes.map((p) => p.replace(/[^\p{L}\p{N}_ -]/gu, '').slice(0, 40)).join(' ');
}

/**
 * Apaga um arquivo ou uma pasta **sem seguir link nem junção**: um link dentro da pasta perde só o
 * link, e o destino fica intacto. O `fs.rmSync({ recursive })` do Node do Electron 45 entra nas
 * junções e apaga o conteúdo de fora (e a pasta da rodada fica na mão da pessoa pelo "Abrir pasta").
 */
export function apagarSemSeguirLinks(alvo: string): void {
  let info: fs.Stats;
  try {
    info = fs.lstatSync(alvo);
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw erro;
  }
  if (info.isSymbolicLink()) {
    try {
      fs.unlinkSync(alvo);
    } catch (erro) {
      // Link de pasta (não junção) no Windows: sai com rmdir, que também tira só o link.
      const codigo = (erro as NodeJS.ErrnoException).code;
      if (codigo !== 'EPERM' && codigo !== 'EISDIR') throw erro;
      fs.rmdirSync(alvo);
    }
    return;
  }
  if (info.isDirectory()) {
    for (const nome of fs.readdirSync(alvo)) apagarSemSeguirLinks(path.join(alvo, nome));
    fs.rmdirSync(alvo);
    return;
  }
  fs.unlinkSync(alvo);
}

/**
 * Caminho da pasta de uma rodada, só se ela fica **dentro** de `raiz`: o nome é uma pasta só (sem
 * barra, sem `..`), e nem ela nem a raiz real escapam por link. null = recusada.
 */
export function pastaDentro(raiz: string, pasta: string): string | null {
  if (!pasta || pasta === '.' || pasta === '..' || /[\\/]/.test(pasta) || pasta.includes('\u0000')) return null;
  const alvo = path.resolve(raiz, pasta);
  const relativo = path.relative(path.resolve(raiz), alvo);
  if (relativo === '' || relativo.startsWith('..') || path.isAbsolute(relativo)) return null;
  try {
    const info = fs.lstatSync(alvo);
    // Link (ou junção) no lugar da pasta: nunca segue.
    if (info.isSymbolicLink() || !info.isDirectory()) return null;
    const real = fs.realpathSync(alvo);
    const raizReal = fs.realpathSync(raiz);
    const relReal = path.relative(raizReal, real);
    if (relReal === '' || relReal.startsWith('..') || path.isAbsolute(relReal)) return null;
  } catch (erro) {
    // Pasta que não existe mais: o caminho continua dentro da raiz (dá pra apagar só a linha).
    if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') return null;
  }
  return alvo;
}

/**
 * Salva a rodada: cria a pasta, copia os originais pra `originais/`, grava o `resumo.json` e insere
 * no banco numa transação. Se algo falhar, apaga a pasta criada e lança um `ErroDaRodada` (com a
 * etapa). Quem chama já conferiu a rodada (`conferirRodada`) e os arquivos (`conferirArquivos`).
 * O `resumo.json` leva também `arquivos`: a chave de cada original (bench ou `jogo:<id>`) → os nomes
 * das cópias em `originais/`, na ordem em que vieram (uma chave pode ter vários: o Cyberpunk 2077 manda
 * o summary.json e o frames.csv; nomes repetidos ganham sufixo, então o nome original sozinho não basta).
 */
export function salvarRodada(
  db: DatabaseSync,
  raiz: string,
  rodada: Rodada,
  arquivos: readonly ArquivoNoDisco[],
  versaoApp: string,
): { pasta: string; arquivos: Record<string, string[]> } {
  const pasta = nomeDaPasta(rodada);
  const destino = path.join(raiz, pasta);
  try {
    fs.mkdirSync(raiz, { recursive: true });
    // Sem `recursive`: pasta que já existe é erro (nunca mistura duas rodadas).
    fs.mkdirSync(destino);
  } catch (erro) {
    throw new ErroDaRodada('pasta', erro);
  }
  let etapa = 'pasta';
  const copiados: Record<string, string[]> = {};
  try {
    const originais = path.join(destino, 'originais');
    fs.mkdirSync(originais);
    etapa = 'copia';
    const usados = new Set<string>();
    for (const a of arquivos) {
      const nome = nomeLivre(a.caminho, usados);
      fs.copyFileSync(a.caminho, path.join(originais, nome), fs.constants.COPYFILE_EXCL);
      (copiados[a.chave] ??= []).push(nome);
    }
    etapa = 'resumo';
    const resumo = { ...rodada, arquivos: copiados, versaoApp };
    fs.writeFileSync(path.join(destino, 'resumo.json'), `${JSON.stringify(resumo, null, 2)}\n`, {
      encoding: 'utf8',
      flag: 'wx',
    });
    etapa = 'banco';
    emTransacao(db, () => {
      db.prepare(
        'INSERT INTO rodadas (id, data, nome, pasta, completa, dados, criada_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(rodada.id, rodada.data, rodada.nome, pasta, rodada.completa ? 1 : 0, JSON.stringify(rodada), new Date().toISOString());
    });
  } catch (erro) {
    try {
      apagarSemSeguirLinks(destino);
    } catch {
      // A pasta fica pra trás; o erro que vale é o de cima.
    }
    throw new ErroDaRodada(etapa, erro);
  }
  return { pasta, arquivos: copiados };
}

/** As rodadas salvas, da mais antiga pra mais nova. Linha que não passa na conferência fica de fora. */
export function listarRodadas(db: DatabaseSync): Rodada[] {
  const linhas = db.prepare('SELECT dados FROM rodadas ORDER BY data, criada_em').all() as { dados?: unknown }[];
  const saida: Rodada[] = [];
  for (const linha of linhas) {
    if (typeof linha.dados !== 'string') continue;
    try {
      const r = conferirRodada(JSON.parse(linha.dados));
      if (r) saida.push(r);
    } catch {
      // JSON quebrado: a linha fica de fora.
    }
  }
  return saida;
}

/** Pasta da rodada, conferida (dentro de `raiz`). Lança se a rodada não existe ou se a pasta é recusada. */
export function pastaDaRodada(db: DatabaseSync, raiz: string, id: string): string {
  const linha = db.prepare('SELECT pasta FROM rodadas WHERE id = ?').get(id) as { pasta?: unknown } | undefined;
  if (typeof linha?.pasta !== 'string') {
    throw Object.assign(new Error('Rodada não encontrada.'), { code: 'RODADA_NAO_ENCONTRADA' });
  }
  const pasta = pastaDentro(raiz, linha.pasta);
  if (!pasta) throw Object.assign(new Error('Pasta da rodada fora do lugar.'), { code: 'PASTA_RECUSADA' });
  return pasta;
}

/** v0.14.0: o `arquivos` do resumo.json que já está na pasta (o que as cópias em `originais/` são). */
function arquivosDoResumo(caminho: string): Record<string, string[]> {
  // Link no lugar do resumo: nunca segue (o resumo novo troca o link, não o alvo).
  if (!fs.lstatSync(caminho).isFile()) return {};
  try {
    const lido = JSON.parse(fs.readFileSync(caminho, 'utf8')) as { arquivos?: unknown } | null;
    const arquivos = lido?.arquivos;
    if (!arquivos || typeof arquivos !== 'object' || Array.isArray(arquivos)) return {};
    const saida: Record<string, string[]> = {};
    for (const [chave, nomes] of Object.entries(arquivos)) {
      if (Array.isArray(nomes) && nomes.every((n) => typeof n === 'string')) saida[chave] = nomes as string[];
    }
    return saida;
  } catch {
    // resumo.json quebrado: o novo sai sem a lista (os originais continuam na pasta).
    return {};
  }
}

/**
 * v0.14.0: grava de novo uma rodada já salva (as `ressalvas` do "usar mesmo assim" e as `dicasIa`).
 * Nunca cria pasta nem linha: troca `nome`, `completa` e `dados` da linha do mesmo `id` e `data` e
 * reescreve o `resumo.json` da pasta (mantém o `arquivos` dele; o arquivo novo é escrito ao lado e
 * renomeado por cima). Rodada que não existe lança com `code` RODADA_NAO_ENCONTRADA; falha no fs ou
 * no banco, um `ErroDaRodada` com a etapa. Pasta que sumiu: só o banco muda.
 */
export function atualizarRodada(db: DatabaseSync, raiz: string, rodada: Rodada, versaoApp: string): void {
  const linha = db.prepare('SELECT data FROM rodadas WHERE id = ?').get(rodada.id) as { data?: unknown } | undefined;
  if (linha?.data !== rodada.data) {
    throw Object.assign(new Error('Rodada não encontrada.'), { code: 'RODADA_NAO_ENCONTRADA' });
  }
  const pasta = pastaDaRodada(db, raiz, rodada.id);
  const resumo = path.join(pasta, 'resumo.json');
  const temporario = path.join(pasta, `resumo.json.${process.pid}.tmp`);
  let escreveu = false;
  try {
    if (fs.existsSync(pasta)) {
      const arquivos = fs.existsSync(resumo) ? arquivosDoResumo(resumo) : {};
      fs.writeFileSync(temporario, `${JSON.stringify({ ...rodada, arquivos, versaoApp }, null, 2)}\n`, {
        encoding: 'utf8',
        flag: 'w',
      });
      escreveu = true;
    }
  } catch (erro) {
    if (escreveu) fs.rmSync(temporario, { force: true });
    throw new ErroDaRodada('resumo', erro);
  }
  try {
    emTransacao(db, () => {
      const r = db
        .prepare('UPDATE rodadas SET nome = ?, completa = ?, dados = ? WHERE id = ? AND data = ?')
        .run(rodada.nome, rodada.completa ? 1 : 0, JSON.stringify(rodada), rodada.id, rodada.data);
      if (r.changes !== 1) {
        throw Object.assign(new Error('Rodada não encontrada.'), { code: 'RODADA_NAO_ENCONTRADA' });
      }
    });
  } catch (erro) {
    if (escreveu) fs.rmSync(temporario, { force: true });
    if ((erro as { code?: unknown }).code === 'RODADA_NAO_ENCONTRADA') throw erro;
    throw new ErroDaRodada('banco', erro);
  }
  if (!escreveu) return;
  try {
    fs.renameSync(temporario, resumo);
  } catch (erro) {
    fs.rmSync(temporario, { force: true });
    throw new ErroDaRodada('resumo', erro);
  }
}

/** Exclui a rodada: apaga a pasta (conferida, sem seguir link que esteja dentro dela) e a linha. */
export function excluirRodada(db: DatabaseSync, raiz: string, id: string): void {
  const pasta = pastaDaRodada(db, raiz, id);
  try {
    apagarSemSeguirLinks(pasta);
  } catch (erro) {
    throw new ErroDaRodada('pasta', erro);
  }
  try {
    db.prepare('DELETE FROM rodadas WHERE id = ?').run(id);
  } catch (erro) {
    throw new ErroDaRodada('banco', erro);
  }
}
