import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge } from '../src/contracts'
const bridge: Bridge = {
  windowAction: action => ipcRenderer.send('window-action', action),
  read: history => ipcRenderer.invoke('read-usage', history),
  source: key => ipcRenderer.invoke('open-source', key)
}
contextBridge.exposeInMainWorld('waterly', bridge)
