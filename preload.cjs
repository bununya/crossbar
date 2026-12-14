const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desktop',{quit:()=>ipcRenderer.send('quit'),display:(...a)=>ipcRenderer.send('display',...a),check:()=>ipcRenderer.invoke('check'),download:()=>ipcRenderer.send('download'),snapshot:n=>ipcRenderer.send('snapshot',n)})
