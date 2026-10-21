import { contextBridge, ipcRenderer } from 'electron';
import type { Bridge } from './bridge';
const bridge: Bridge = { run: (command) => ipcRenderer.invoke('siwc:run', command) };
contextBridge.exposeInMainWorld('siwc', bridge);
