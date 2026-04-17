const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  // Add neural uplink specific IPC calls here if needed
  ping: () => ipcRenderer.invoke('ping')
});
