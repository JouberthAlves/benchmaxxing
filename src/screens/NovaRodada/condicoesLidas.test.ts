import { describe, expect, it } from 'vitest';
import { comparacaoComLidas, condicoesComLidas } from './condicoesLidas';

const rascunho = { planoEnergia: '', versaoDriverGpu: '', perfilBios: 'Padrão' };
const lidas = { planoEnergia: 'Desempenho Máximo', driverGpu: 'AMD Software 26.11.2' };

describe('condicoesComLidas', () => {
  it('preenche os campos vazios com o que o Windows leu', () => {
    expect(condicoesComLidas(rascunho, lidas, {})).toEqual({
      condicoes: { planoEnergia: 'Desempenho Máximo', versaoDriverGpu: 'AMD Software 26.11.2', perfilBios: 'Padrão' },
      doWindows: { planoEnergia: true, versaoDriverGpu: true },
    });
  });

  it('troca o que veio pré-preenchido da rodada anterior pelo de hoje', () => {
    const daAnterior = { ...rascunho, planoEnergia: 'Alto desempenho', versaoDriverGpu: 'Adrenalin 25.11.1' };
    expect(condicoesComLidas(daAnterior, lidas, {}).condicoes).toMatchObject({
      planoEnergia: 'Desempenho Máximo',
      versaoDriverGpu: 'AMD Software 26.11.2',
    });
  });

  it('não sobrescreve o que a pessoa digitou (nem o campo que ela apagou)', () => {
    const digitado = { ...rascunho, planoEnergia: 'Meu plano', versaoDriverGpu: '' };
    expect(condicoesComLidas(digitado, lidas, { planoEnergia: true, versaoDriverGpu: true })).toEqual({
      condicoes: digitado,
      doWindows: { planoEnergia: false, versaoDriverGpu: false },
    });
    expect(condicoesComLidas(digitado, lidas, { planoEnergia: true })).toEqual({
      condicoes: { ...digitado, versaoDriverGpu: 'AMD Software 26.11.2' },
      doWindows: { planoEnergia: false, versaoDriverGpu: true },
    });
  });

  it('o que não foi lido (null) ou o navegador (sem leitura) deixa o campo como está', () => {
    const daAnterior = { ...rascunho, planoEnergia: 'Alto desempenho' };
    expect(condicoesComLidas(daAnterior, { planoEnergia: null, driverGpu: 'NVIDIA 566.14' }, {})).toEqual({
      condicoes: { ...daAnterior, versaoDriverGpu: 'NVIDIA 566.14' },
      doWindows: { planoEnergia: false, versaoDriverGpu: true },
    });
    expect(condicoesComLidas(daAnterior, null, {})).toEqual({
      condicoes: daAnterior,
      doWindows: { planoEnergia: false, versaoDriverGpu: false },
    });
  });
});

describe('comparacaoComLidas', () => {
  it('igual à base marca sozinho (sem diferença de maiúscula ou espaço)', () => {
    const base = { planoEnergia: 'desempenho  máximo', versaoDriverGpu: 'AMD Software 26.11.2' };
    expect(comparacaoComLidas(base, lidas)).toEqual({
      energia: { igual: true, hoje: 'Desempenho Máximo' },
      driver: { igual: true, hoje: 'AMD Software 26.11.2' },
    });
  });

  it('driver: vale a versão quando os dois têm número (o "Adrenalin" digitado antes casa)', () => {
    expect(comparacaoComLidas({ planoEnergia: '', versaoDriverGpu: 'Adrenalin 26.11.2' }, lidas).driver).toEqual({
      igual: true,
      hoje: 'AMD Software 26.11.2',
    });
    expect(comparacaoComLidas({ planoEnergia: '', versaoDriverGpu: 'Adrenalin 25.11.1' }, lidas).driver).toEqual({
      igual: false,
      hoje: 'AMD Software 26.11.2',
    });
  });

  it('mudou: não marca e devolve o de hoje', () => {
    expect(comparacaoComLidas({ planoEnergia: 'Equilibrado', versaoDriverGpu: '' }, lidas)).toEqual({
      energia: { igual: false, hoje: 'Desempenho Máximo' },
    });
  });

  it('sem base, sem o valor da base ou sem leitura: nada a comparar', () => {
    expect(comparacaoComLidas(undefined, lidas)).toEqual({});
    expect(comparacaoComLidas({ planoEnergia: 'Equilibrado', versaoDriverGpu: '1.0' }, null)).toEqual({});
    expect(comparacaoComLidas({ planoEnergia: ' ', versaoDriverGpu: '' }, lidas)).toEqual({});
    expect(comparacaoComLidas({ planoEnergia: 'Equilibrado', versaoDriverGpu: '1.0' }, { planoEnergia: null, driverGpu: null })).toEqual(
      {},
    );
  });

  it('driver da versão do Windows contra o do pacote: nada a comparar (a pessoa confere)', () => {
    expect(comparacaoComLidas({ planoEnergia: '', versaoDriverGpu: 'driver 32.0.32029.2010' }, lidas)).toEqual({});
    expect(
      comparacaoComLidas(
        { planoEnergia: '', versaoDriverGpu: 'AMD Software 26.11.2' },
        { planoEnergia: null, driverGpu: 'driver 32.0.32029.2010' },
      ),
    ).toEqual({});
    // Os dois da versão do Windows: compara.
    expect(
      comparacaoComLidas(
        { planoEnergia: '', versaoDriverGpu: 'driver 32.0.32029.2010' },
        { planoEnergia: null, driverGpu: 'driver 32.0.32029.2010' },
      ).driver,
    ).toEqual({ igual: true, hoje: 'driver 32.0.32029.2010' });
  });
});
