/**
 * Nomes das colunas do CSV de sensores do HWiNFO (v0.8.0), por campo, em ordem de preferência.
 * Comparação sem diferença de maiúsculas e com os espaços normalizados; a unidade (`[°C]`, `[%]`…)
 * faz parte do nome.
 *
 * pt-BR: conferido nas amostras deste PC (Ryzen 7 5700X, RX 9060 XT, 2026-11-17 e 2026-11-26).
 */

export type CampoHwinfo =
  | 'cpuUso'
  | 'tempCpu'
  | 'pptCpu'
  | 'estrangCpu'
  | 'gpuUso'
  | 'tempGpu'
  | 'hotspot'
  | 'potGpu'
  | 'tempDisco';

/** Apelidos exatos de cada campo. `potGpu` e `tempDisco` também têm regra própria (ver abaixo). */
export type ApelidosHwinfo = Record<CampoHwinfo, readonly string[]>;

export const APELIDOS_PT_BR: ApelidosHwinfo = {
  cpuUso: ['Uso total da CPU [%]'],
  // AMD primeiro; "CPU Package" é o da Intel.
  tempCpu: ['CPU (Tctl/Tdie) [°C]', 'CPU Package [°C]'],
  pptCpu: ['CPU PPT [W]'],
  estrangCpu: ['Estrangulamento térmico (HTC) [Yes/No]', 'Estrangulamento térmico (PROCHOT CPU) [Yes/No]'],
  gpuUso: ['Utilização de GPU [%]', 'Utilização de D3D GPU [%]'],
  tempGpu: ['Temperatura GPU [°C]'],
  hotspot: ['GPU Hot Spot Temperatura (Max) [°C]', 'Temperatura de ponto quente da GPU [°C]'],
  // Só a reserva (a do núcleo): a regra de "total/máxima/board" vem antes.
  potGpu: ['GPU Potência do núcleo (VDDCR_GFX) [W]'],
  tempDisco: [],
};

/**
 * en-US: **NÃO VERIFICADO** (não há amostra do HWiNFO em inglês). Os nomes saíram da documentação e
 * de prints públicos; ajustar aqui quando aparecer um log de verdade.
 */
export const APELIDOS_EN_US: ApelidosHwinfo = {
  cpuUso: ['Total CPU Usage [%]'],
  tempCpu: ['CPU (Tctl/Tdie) [°C]', 'CPU Package [°C]'],
  pptCpu: ['CPU PPT [W]', 'CPU Package Power [W]'],
  estrangCpu: [
    'Thermal Throttling (HTC) [Yes/No]',
    'Thermal Throttling (PROCHOT CPU) [Yes/No]',
    // Intel
    'Core Thermal Throttling [Yes/No]',
    'Package/Ring Thermal Throttling [Yes/No]',
  ],
  gpuUso: ['GPU Utilization [%]', 'GPU D3D Usage [%]', 'GPU Core Load [%]'],
  tempGpu: ['GPU Temperature [°C]'],
  hotspot: ['GPU Hot Spot Temperature (Max) [°C]', 'GPU Hot Spot Temperature [°C]'],
  potGpu: ['GPU Core Power (VDDCR_GFX) [W]', 'GPU Core Power [W]'],
  tempDisco: [],
};

/**
 * Potência da GPU: entre as colunas `[W]` da GPU, as que têm uma destas palavras (a maior delas, ponto
 * a ponto). Coluna de limite ("Limit", "Limite") nunca entra: é o teto configurado, não a medição.
 */
export const PALAVRAS_POTENCIA_GPU: readonly string[] = ['total', 'máxima', 'maxima', 'board', 'max'];
export const PALAVRAS_LIMITE: readonly string[] = ['limit', 'limite'];

/** Temperatura dos discos: todas as colunas `[°C]` que começam com um destes (pt-BR e en-US). */
export const PREFIXOS_TEMP_DISCO: readonly string[] = ['Temperatura do disco', 'Drive Temperature'];

/** Nome de cada campo nos avisos ("o log não tem a coluna de …"). */
export const ROTULO_CAMPO_HWINFO: Record<CampoHwinfo, string> = {
  cpuUso: 'uso total da CPU',
  tempCpu: 'temperatura da CPU',
  pptCpu: 'potência da CPU (PPT)',
  estrangCpu: 'estrangulamento térmico da CPU',
  gpuUso: 'uso da GPU',
  tempGpu: 'temperatura da GPU',
  hotspot: 'hotspot da GPU',
  potGpu: 'potência da GPU',
  tempDisco: 'temperatura dos discos',
};
