const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('unimealDesktop', {
  isDesktop: true,
  getError: () => ipcRenderer.invoke('app:get-error'),
  getStatus: () => ipcRenderer.invoke('app:status'),
  retry: () => ipcRenderer.invoke('app:retry'),
  startMySQL: () => ipcRenderer.invoke('app:start-mysql'),
  openLogs: () => ipcRenderer.invoke('app:open-logs'),
  quit: () => ipcRenderer.invoke('app:quit'),
  onError: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (event, payload) => callback(payload);
    ipcRenderer.on('app:error', listener);
    return () => ipcRenderer.removeListener('app:error', listener);
  },
});
