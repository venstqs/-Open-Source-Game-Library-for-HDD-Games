'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = (ch, ...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('gla', {
  getState: () => call('state'),
  launch: id => call('launch', id),
  endSession: () => call('endSession'),
  scan: () => call('scan'),
  updateGame: (id, patch) => call('updateGame', id, patch),
  pickExe: defaultPath => call('pickExe', defaultPath),
  pickImage: (id, kind) => call('pickImage', id, kind),
  clearImage: (id, kind) => call('clearImage', id, kind),
  refetchArt: id => call('refetchArt', id),
  refetchAll: () => call('refetchAll'),
  openFolder: id => call('openFolder', id),
  openRepo: () => call('openRepo'),
  addFolder: () => call('addFolder'),
  removeFolder: p => call('removeFolder', p),
  addGame: () => call('addGame'),
  removeGame: id => call('removeGame', id),
  setSettings: patch => call('setSettings', patch),
  toggleFullscreen: () => call('toggleFullscreen'),
  cycleDisplay: dir => call('cycleDisplay', dir),
  win: cmd => call('window', cmd),
  onState: cb => ipcRenderer.on('state', (_e, s) => cb(s)),
  onToast: cb => ipcRenderer.on('toast', (_e, m) => cb(m)),
});
