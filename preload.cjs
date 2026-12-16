const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desktop',{
 career:(op,p)=>ipcRenderer.invoke('career',op,p),
 saveReplay:(meta,frames)=>ipcRenderer.invoke('replay-save',meta,frames),
 listReplays:()=>ipcRenderer.invoke('replay-list'),
 loadReplay:id=>ipcRenderer.invoke('replay-load',id),
 renameReplay:(id,name)=>ipcRenderer.invoke('replay-rename',id,name),
 removeReplay:id=>ipcRenderer.invoke('replay-remove',id),
 quit:()=>ipcRenderer.send('quit'),display:(...a)=>ipcRenderer.send('display',...a),check:()=>ipcRenderer.send('check'),install:()=>ipcRenderer.send('install'),onUpdate:fn=>ipcRenderer.on('update-state',(_,status,percent)=>fn(status,percent)),snapshot:n=>ipcRenderer.send('snapshot',n)})
