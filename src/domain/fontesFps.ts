/**
 * Domínios das fontes do FPS estimado (v0.11.0), pros links do painel que explica o número.
 * Lista fixa, tirada uma vez da pesquisa (`docs/pesquisa-fps/verificado/`): o `npm run fps` lê esta
 * lista do texto deste arquivo e falha se alguma fonte da pesquisa estiver fora dela; o processo
 * principal do Electron só abre no navegador do sistema o que passar em `ehFonteDeFps` (https, host
 * exato da lista, sem usuário/senha nem porta). Sem DOM, sem Electron e sem import: o main, o renderer
 * e o gerador usam o mesmo arquivo.
 */

/** Os hosts aceitos (o host exato da URL, sem subdomínio a mais), em ordem alfabética. */
export const DOMINIOS_FPS: readonly string[] = [
  'en.gamegpu.com',
  'lootka.cz',
  'nemez.net',
  'www.bestcomp.cz',
  'www.computerbase.de',
  'www.notebookcheck.net',
  'www.pcgamerbarato.com.br',
  'www.purepc.pl',
  'www.techpowerup.com',
  'www.techspot.com',
  'www.tomshardware.com',
  'www.youtube.com',
];

/** Tamanho máximo do endereço (a maior URL da pesquisa tem 129 caracteres). */
export const MAX_URL_FONTE = 500;

/** Endereço de fonte que pode ser aberto: https, host exato da lista, sem credencial e na porta padrão. */
export function ehFonteDeFps(url: unknown): url is string {
  if (typeof url !== 'string' || url.length > MAX_URL_FONTE) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return (
    u.protocol === 'https:' &&
    u.username === '' &&
    u.password === '' &&
    u.port === '' &&
    DOMINIOS_FPS.includes(u.hostname.toLowerCase())
  );
}
