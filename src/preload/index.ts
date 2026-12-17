import { contextBridge, ipcRenderer } from 'electron'
import type { PosBridge } from '@shared/types'

/** The only thing the page can reach: one typed call, checked again in the main process. */
const bridge: PosBridge = { invoke: (channel, input) => ipcRenderer.invoke('pos', channel, input) }
contextBridge.exposeInMainWorld('pos', bridge)
