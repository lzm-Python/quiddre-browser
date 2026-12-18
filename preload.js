'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('q', {
  ready: () => ipcRenderer.send('ui:ready'),
  panel: (open) => ipcRenderer.send('ui:panel', open),

  newTab: () => ipcRenderer.send('tab:new'),
  newIncognito: () => ipcRenderer.send('tab:new-incognito'),
  closeTab: (id) => ipcRenderer.send('tab:close', id),
  switchTab: (id) => ipcRenderer.send('tab:switch', id),

  go: (input) => ipcRenderer.send('nav:go', input),
  nav: (action) => ipcRenderer.send('nav:action', action),

  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMax: () => ipcRenderer.send('win:toggle-max'),
  closeWindow: () => ipcRenderer.send('win:close'),

  devtools: () => ipcRenderer.send('app:devtools'),
  revealDownload: (id) => ipcRenderer.send('dl:reveal', id),
  clearDownloads: () => ipcRenderer.send('dl:clear'),

  theme: (t) => ipcRenderer.send('ui:theme', t),
  getTheme: () => ipcRenderer.invoke('ui:theme-get'),

  onState: (cb) => ipcRenderer.on('ui:state', (_e, s) => cb(s)),
  onMaximized: (cb) => ipcRenderer.on('ui:maximized', (_e, v) => cb(v)),
  onFocusAddress: (cb) => ipcRenderer.on('ui:focus-address', () => cb()),
  onTheme: (cb) => ipcRenderer.on('ui:theme', (_e, t) => cb(t))
});