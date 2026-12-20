/**
 * v1.5.0: um log do HWiNFO sintético pros testes do MCP que conduz a bateria (o HWiNFO em português, só
 * as colunas que a vigia usa): o cabeçalho e uma linha por leitura, com a data e a hora locais.
 */
export const CABECALHO_HWINFO =
  '\uFEFFDate,Time,"Temperatura GPU [°C]","GPU Hot Spot Temperatura (Max) [°C]","Utilização de GPU [%]",\r\n';

const dois = (n: number) => String(n).padStart(2, '0');

/** Uma linha de medição: "19.12.2026,23:00:05.123,71.0,84.0,99.0,". */
export function linhaHwinfo(quando: Date, tempGpu: number, hotspot: number): string {
  const data = `${dois(quando.getDate())}.${dois(quando.getMonth() + 1)}.${quando.getFullYear()}`;
  const hora = `${dois(quando.getHours())}:${dois(quando.getMinutes())}:${dois(quando.getSeconds())}.${String(quando.getMilliseconds()).padStart(3, '0')}`;
  return `${data},${hora},${tempGpu.toFixed(1)},${hotspot.toFixed(1)},99.0,\r\n`;
}
