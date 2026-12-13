import { describe, expect, it } from 'vitest';
import { ehVersaoDoWindows, mesmoDriver, normalizado, versaoDoDriver } from './driver';

describe('driver da placa de vídeo (v0.14.0: uma regra pro checklist e pro sinal 3)', () => {
  it('versão e texto de reserva do Windows', () => {
    expect(versaoDoDriver('AMD Software 26.11.2')).toBe('26.11.2');
    expect(versaoDoDriver('Adrenalin')).toBeNull();
    expect(ehVersaoDoWindows(' driver 32.0.32029.2010')).toBe(true);
    expect(ehVersaoDoWindows('Adrenalin 25.11.1')).toBe(false);
    expect(normalizado('  Alto   DESEMPENHO ')).toBe('alto desempenho');
  });

  it('mesmoDriver: a mesma versão é o mesmo driver; Windows × pacote não se compara', () => {
    expect(mesmoDriver('Adrenalin 25.11.1', 'AMD Software 25.11.1')).toBe(true);
    expect(mesmoDriver('AMD Software 25.11.1', 'AMD Software 25.12.1')).toBe(false);
    expect(mesmoDriver('driver 32.0.1', 'AMD Software 25.11.1')).toBeNull();
    expect(mesmoDriver('Adrenalin', ' adrenalin ')).toBe(true);
    expect(mesmoDriver('Adrenalin', 'GeForce')).toBe(false);
  });
});
