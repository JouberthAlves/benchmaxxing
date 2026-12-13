/**
 * Vídeo integrado pelo nome que o Windows dá (v0.9.0). Sem importar a base de peças: o processo
 * principal do Electron (leitura das peças) também usa.
 */

/**
 * "AMD Radeon(TM) Graphics", "AMD Radeon(TM) Vega 8 Graphics", "AMD Radeon(TM) RX Vega 11 Graphics",
 * "AMD Radeon 780M", "Intel(R) UHD Graphics 730": vídeo integrado. As placas de vídeo têm número de
 * modelo ("AMD Radeon RX 6600", "NVIDIA GeForce RTX 4070", "Intel(R) Arc(TM) A770 Graphics").
 * v1.0.0: o "Intel(R) Graphics" dos Core Ultra 200S e o "Intel(R) Arc(TM) Graphics" sem modelo também.
 */
export function ehNomeDeIgpu(nome: string): boolean {
  const n = nome.toLowerCase().trim();
  if (/radeon\s*(\(tm\))?\s*(rx\s+)?(vega\s+\d+\s+)?graphics/.test(n)) return true;
  if (/radeon\s*(\(tm\))?\s*\d{3}m\b/.test(n)) return true;
  // Com o tamanho que a leitura do Windows acrescenta ("Intel(R) Graphics 2 GB").
  if (/^intel\s*(\(r\)|®)?\s*(arc\s*(\(tm\)|™)?\s*)?graphics(\s+\d+\s*gb)?$/.test(n)) return true;
  return /intel.*\b(uhd|hd|iris)\b.*graphics/.test(n);
}
