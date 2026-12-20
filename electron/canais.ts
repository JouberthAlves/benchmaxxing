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
  // v0.9.1: FurMark 2 rodando pelo app
  furmarkStatus: 'benchmaxxing:bench:furmarkStatus',
  rodarFurmark: 'benchmaxxing:bench:rodarFurmark',
  cancelarFurmark: 'benchmaxxing:bench:cancelarFurmark',
  // v0.9.1: plano de energia e driver da GPU
  lerCondicoes: 'benchmaxxing:pc:lerCondicoes',
  // v0.10.0: exportar o relatório (PDF pela janela oculta, .md pelo texto)
  exportarPdf: 'benchmaxxing:exportar:pdf',
  exportarMd: 'benchmaxxing:exportar:md',
  relatorioPronto: 'benchmaxxing:exportar:pronto',
  // v0.11.0: o artigo de uma fonte do FPS estimado (só https de um domínio da lista fixa)
  abrirFonteFps: 'benchmaxxing:abrir:fonteFps',
  // v0.12.0: a bateria Blender rodando pelo app (launcher, download, dispositivos e bateria)
  blenderStatus: 'benchmaxxing:blender:status',
  blenderBaixar: 'benchmaxxing:blender:baixar',
  blenderDispositivos: 'benchmaxxing:blender:dispositivos',
  blenderRodar: 'benchmaxxing:blender:rodar',
  blenderCancelar: 'benchmaxxing:blender:cancelar',
  // v0.12.0: evento do processo principal pra janela (não é `invoke`): o progresso do download e da bateria
  blenderProgresso: 'benchmaxxing:blender:progresso',
  // v0.14.0: as dicas com IA (só no desktop): a chave fica no processo principal e nunca volta pra tela.
  // v0.15.0: os mesmos canais pros três provedores (o provedor vai como o primeiro argumento)
  iaStatus: 'benchmaxxing:ia:status',
  iaSalvarChave: 'benchmaxxing:ia:salvarChave',
  iaRemoverChave: 'benchmaxxing:ia:removerChave',
  iaTestarChave: 'benchmaxxing:ia:testarChave',
  iaPedirDicas: 'benchmaxxing:ia:pedirDicas',
  iaCancelar: 'benchmaxxing:ia:cancelar',
  // v0.14.0: grava de novo uma rodada já salva (ressalvas e dicas com IA); nunca cria pasta nem linha
  atualizarRodada: 'benchmaxxing:rodadas:atualizar',
  // v1.4.0: o MCP local (Claude): o servidor e a extensão existem? E abrir a extensão .mcpb (o caminho
  // sai do processo principal, nunca da página)
  mcpInfo: 'benchmaxxing:mcp:info',
  mcpAbrirExtensao: 'benchmaxxing:mcp:abrirExtensao',
  // v1.5.0: evento do processo principal pra janela (não é `invoke`): o FurMark pedido pelo Claude
  // terminou com pontuação (o `_scores.csv`, no formato de um arquivo achado)
  mcpFurmarkConcluido: 'benchmaxxing:mcp:furmarkConcluido',
} as const;
