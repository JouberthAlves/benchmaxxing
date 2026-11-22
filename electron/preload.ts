/**
 * Preload do app de desktop (v0.6.0). Expõe só `window.benchmaxxing`, com os dois métodos do
 * perfil; cada um é um `ipcRenderer.invoke`. O `ipcRenderer` em si nunca vai pra página.
 */
import { contextBridge, ipcRenderer } from 'electron';
import type { PonteBenchmaxxing } from '../src/platform/ponte';
import { CANAIS } from './canais';

const ponte: PonteBenchmaxxing = {
  lerPerfil: () => ipcRenderer.invoke(CANAIS.lerPerfil),
  salvarPerfil: (p) => ipcRenderer.invoke(CANAIS.salvarPerfil, p),
};

contextBridge.exposeInMainWorld('benchmaxxing', ponte);
