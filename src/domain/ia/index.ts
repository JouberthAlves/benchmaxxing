/**
 * v0.14.0: as dicas com IA, a parte sem a base de peças (o que o processo principal pode importar): a
 * resposta e a conferência dela, o contexto e a conferência dele, o sistema fixo e o schema. v0.15.0: e
 * os provedores (`./provedor`) com o schema de cada um. Os módulos que usam a base ficam fora daqui:
 * `./candidatos` (candidatosDeUpgrade) e `./doApp` (contextoIaDaRodada).
 */
export * from './resposta';
export * from './pedido';
export * from './contexto';
export * from './sistema';
export * from './provedor';
