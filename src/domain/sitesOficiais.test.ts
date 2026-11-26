import { describe, expect, it } from 'vitest';
import { ehSiteOficial, SITES_OFICIAIS } from './sitesOficiais';

describe('ehSiteOficial', () => {
  it('aceita os 4 sites oficiais da Preparar', () => {
    for (const url of Object.values(SITES_OFICIAIS)) expect(ehSiteOficial(url)).toBe(true);
    expect(SITES_OFICIAIS.hwinfo).toBe('https://www.hwinfo.com/download/');
    expect(SITES_OFICIAIS.cpuz).toBe('https://www.cpuid.com/softwares/cpu-z.html');
    expect(SITES_OFICIAIS.furmark2).toBe('https://geeks3d.com/furmark/downloads/');
    expect(SITES_OFICIAIS.crystaldiskmark).toBe('https://crystalmark.info/en/software/crystaldiskmark/');
  });

  it('recusa http:, outro host e host parecido', () => {
    expect(ehSiteOficial('http://www.hwinfo.com/download/')).toBe(false);
    expect(ehSiteOficial('https://example.com/')).toBe(false);
    expect(ehSiteOficial('https://www.hwinfo.com.example.com/')).toBe(false);
    expect(ehSiteOficial('https://evil.geeks3d.com/')).toBe(false);
    expect(ehSiteOficial('https://hwinfo.com/')).toBe(false);
  });

  it('recusa credencial, porta, outro esquema e o que não é texto', () => {
    expect(ehSiteOficial('https://user:senha@www.cpuid.com/')).toBe(false);
    expect(ehSiteOficial('https://www.cpuid.com:8443/')).toBe(false);
    expect(ehSiteOficial('file:///C:/Windows/system32/calc.exe')).toBe(false);
    expect(ehSiteOficial('javascript:alert(1)')).toBe(false);
    expect(ehSiteOficial('não é endereço')).toBe(false);
    expect(ehSiteOficial(undefined)).toBe(false);
    expect(ehSiteOficial(42)).toBe(false);
  });

  it('aceita outra página do mesmo site oficial (o host é o que conta)', () => {
    expect(ehSiteOficial('https://crystalmark.info/en/')).toBe(true);
    expect(ehSiteOficial('https://WWW.HWINFO.COM/download/')).toBe(true);
  });
});
