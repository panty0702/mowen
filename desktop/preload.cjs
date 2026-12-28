const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mowenDesktop', {
  readWorkspace: () => ipcRenderer.invoke('workspace:read'),
  writeWorkspace: (data) => ipcRenderer.invoke('workspace:write', data),
  prepareRestore: () => ipcRenderer.invoke('workspace:prepare-restore'),
  readConnections: () => ipcRenderer.invoke('connections:read'),
  writeConnections: (data) => ipcRenderer.invoke('connections:write', data),
  info: () => ipcRenderer.invoke('desktop:info'),
  backupNow: () => ipcRenderer.invoke('desktop:backup'),
  openDataFolder: () => ipcRenderer.invoke('desktop:folder'),
  onPrepareClose: (callback) => {
    const listener = () => Promise.resolve().then(callback)
      .then(() => ipcRenderer.send('desktop:close-ready', true))
      .catch(() => ipcRenderer.send('desktop:close-ready', false));
    ipcRenderer.on('desktop:prepare-close', listener);
    return () => ipcRenderer.removeListener('desktop:prepare-close', listener);
  },
});
