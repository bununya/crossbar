const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desktop',{quit:()=>ipcRenderer.send('quit'),display:(...a)=>ipcRenderer.send('display',...a),check:()=>ipcRenderer.send('check'),install:()=>ipcRenderer.send('install'),onUpdate:fn=>ipcRenderer.on('update-state',(_,status,percent)=>fn(status,percent)),snapshot:n=>ipcRenderer.send('snapshot',n)})
