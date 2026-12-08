/** Nomes dos canais de IPC entre o preload e o processo principal (um lugar só, pra não divergir). */
export const CANAIS = {
  lerPerfil: 'benchmaxxing:perfil:ler',
  salvarPerfil: 'benchmaxxing:perfil:salvar',
  // v0.7.0
  listarRodadas: 'benchmaxxing:rodadas:listar',
  salvarRodada: 'benchmaxxing:rodadas:salvar',
  excluirRodada: 'benchmaxxing:rodadas:excluir',
  abrirPastaRodada: 'benchmaxxing:rodadas:abrirPasta',
  lerSpecsDoPc: 'benchmaxxing:pc:lerSpecs',
  // v0.8.0
  procurarArquivos: 'benchmaxxing:arquivos:procurar',
  lerArquivoAchado: 'benchmaxxing:arquivos:ler',
  escolherPasta: 'benchmaxxing:dialog:escolherPasta',
  abrirSiteOficial: 'benchmaxxing:abrir:siteOficial',
  abrirPastaDoPrograma: 'benchmaxxing:pastas:abrir',
  // v0.9.0
  estadoBenchs: 'benchmaxxing:benchs:estado',
  baixarBlender: 'benchmaxxing:benchs:baixarBlender',
  executarBench: 'benchmaxxing:benchs:executar',
  cancelarBench: 'benchmaxxing:benchs:cancelar',
  /** Único canal do processo principal pra página: o progresso do teste que está rodando. */
  progressoBench: 'benchmaxxing:benchs:progresso',
} as const;
