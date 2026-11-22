/** Nomes dos canais de IPC entre o preload e o processo principal (um lugar só, pra não divergir). */
export const CANAIS = {
  lerPerfil: 'benchmaxxing:perfil:ler',
  salvarPerfil: 'benchmaxxing:perfil:salvar',
} as const;
