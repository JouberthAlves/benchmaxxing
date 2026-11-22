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
} as const;
