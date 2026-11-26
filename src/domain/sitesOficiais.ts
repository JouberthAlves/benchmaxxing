/**
 * Sites oficiais dos programas da bateria (v0.8.0), pro botão "Abrir o site oficial" da Preparar.
 * Lista fixa: o processo principal do Electron só abre no navegador do sistema o que passar em
 * `ehSiteOficial` (https, um destes domínios, sem usuário/senha nem porta). Sem DOM e sem Electron:
 * o main e o renderer usam o mesmo arquivo.
 */
import type { IdBateria } from './tipos';

/** O site oficial de cada programa (o CPU-Z é o da CPUID; a edição da MSI também serve). */
export const SITES_OFICIAIS: Readonly<Record<IdBateria, string>> = {
  hwinfo: 'https://www.hwinfo.com/download/',
  cpuz: 'https://www.cpuid.com/softwares/cpu-z.html',
  furmark2: 'https://geeks3d.com/furmark/downloads/',
  crystaldiskmark: 'https://crystalmark.info/en/software/crystaldiskmark/',
};

/** Os domínios aceitos (o host exato, sem subdomínio a mais). */
export const DOMINIOS_OFICIAIS: readonly string[] = ['www.hwinfo.com', 'www.cpuid.com', 'geeks3d.com', 'crystalmark.info'];

/** Endereço que pode ser aberto: https, host exato da lista, sem credencial e na porta padrão. */
export function ehSiteOficial(url: unknown): url is string {
  if (typeof url !== 'string' || url.length > 300) return false;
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
    DOMINIOS_OFICIAIS.includes(u.hostname.toLowerCase())
  );
}
