/**
 * Qual leitor reconhece um arquivo (v0.8.0): pra quando a pessoa solta o arquivo no item errado (o
 * CSV do FurMark 2 no HWiNFO, por exemplo) e a mensagem sugerir o item certo.
 */
import { decodificar } from './comum';
import { pareceCrystalDiskMark } from './crystaldiskmark';
import { pareceCyberpunk } from './cyberpunk';
import { pareceFurmark } from './furmark';
import { pareceHwinfo } from './hwinfo';

export type FormatoArquivo = 'hwinfo' | 'furmark2' | 'crystaldiskmark' | 'cyberpunk';

/** Nome de cada formato pra mensagem ("Este arquivo parece ser do …"). */
export const NOME_FORMATO: Record<FormatoArquivo, string> = {
  hwinfo: 'HWiNFO',
  furmark2: 'FurMark 2',
  crystaldiskmark: 'CrystalDiskMark',
  cyberpunk: 'benchmark do Cyberpunk 2077',
};

/** Testa os 4 formatos pelo conteúdo (o nome do arquivo não decide nada). null = nenhum. */
export function reconhecer(bytes: Uint8Array, nome: string): FormatoArquivo | null {
  void nome;
  const lido = decodificar(bytes);
  if (!lido.ok) return null;
  const texto = lido.texto;
  // O FurMark antes do HWiNFO: os dois começam com "date"; o do FurMark tem "demo" e "score".
  if (pareceFurmark(texto)) return 'furmark2';
  if (pareceHwinfo(texto)) return 'hwinfo';
  if (pareceCrystalDiskMark(texto)) return 'crystaldiskmark';
  if (pareceCyberpunk(texto)) return 'cyberpunk';
  return null;
}
