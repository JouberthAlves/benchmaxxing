/**
 * Log de diagnóstico do processo principal (v0.6.0): `userData/logs/main.log`, uma linha por evento
 * com a data ISO. Sem dados pessoais: nunca iniciais nem nomes de peça, e o caminho da pasta do
 * usuário vira `~`. Sem `import` de 'electron', pra rodar no Vitest.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Passou disso, o arquivo recomeça (o log é só pra diagnóstico, não histórico). */
export const LIMITE_LOG_BYTES = 200 * 1024;

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Troca a pasta do usuário por `~`, com barra normal ou invertida e sem ligar pra maiúscula (Windows). */
export function limparCaminhos(texto: string, pastaDoUsuario: string): string {
  const pasta = pastaDoUsuario.replace(/[\\/]+$/, '');
  if (pasta === '') return texto;
  const variantes = new Set([pasta, pasta.replaceAll('\\', '/'), pasta.replaceAll('/', '\\')]);
  let limpo = texto;
  for (const v of variantes) limpo = limpo.replace(new RegExp(escaparRegex(v), 'gi'), '~');
  return limpo;
}

/** Só o nome e a mensagem do erro (sem a pilha), numa linha. */
export function descreverErro(erro: unknown): string {
  const texto = erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro);
  return texto.replace(/\s+/g, ' ').trim();
}

export type Registrar = (evento: string, erro?: unknown) => void;

/** Cria a função que escreve no log. Ela nunca lança: log que falha não pode derrubar o app. */
export function criarLog(arquivo: string, pastaDoUsuario: string): Registrar {
  return (evento, erro) => {
    try {
      const detalhe = erro === undefined ? '' : ` | ${descreverErro(erro)}`;
      const linha = `${new Date().toISOString()} ${limparCaminhos(evento + detalhe, pastaDoUsuario)}\n`;
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      let tamanho = 0;
      try {
        tamanho = fs.statSync(arquivo).size;
      } catch {
        // Arquivo ainda não existe.
      }
      if (tamanho > LIMITE_LOG_BYTES) fs.writeFileSync(arquivo, linha, 'utf8');
      else fs.appendFileSync(arquivo, linha, 'utf8');
    } catch {
      // Sem como gravar o log (disco cheio, pasta sem permissão): segue sem ele.
    }
  };
}
