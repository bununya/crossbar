const {app,BrowserWindow,ipcMain,shell,screen}=require('electron')
const path=require('path'),fs=require('fs')
const smoke=process.argv.includes('--smoke')
if(smoke)app.setPath('userData',fs.mkdtempSync(path.join(require('os').tmpdir(),'crossbar-')))
const prefs=path.join(app.getPath('userData'),'video.json')
let sync=true
try{sync=JSON.parse(fs.readFileSync(prefs,'utf8')).sync}catch{}
if(!sync){app.commandLine.appendSwitch('disable-gpu-vsync');app.commandLine.appendSwitch('disable-frame-rate-limit')}
let win
app.whenReady().then(()=>{
 win=new BrowserWindow({icon:path.join(__dirname,'badge.png'),title:'Crossbar',width:1280,height:720,minWidth:800,minHeight:500,backgroundColor:'#0a182a',show:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:!smoke}})
 win.removeMenu()
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 ipcMain.on('quit',()=>app.quit())
 ipcMain.on('display',(_,mode,w,vsync)=>{
 if(smoke)return
 fs.writeFileSync(prefs,JSON.stringify({sync:!!vsync}))
 let {bounds,workArea}=screen.getDisplayMatching(win.getBounds())
 win.setFullScreen(mode===0)
 if(mode===1){win.setMenuBarVisibility(false);const outer=win.getBounds(),inner=win.getContentBounds();win.setBounds({x:bounds.x-(inner.x-outer.x),y:bounds.y-(inner.y-outer.y),width:bounds.width+outer.width-inner.width,height:bounds.height+outer.height-inner.height})}
 if(mode===2){win.unmaximize();win.setContentSize(Math.min(workArea.width-20,w),Math.min(workArea.height-40,Math.round(w*9/16)));win.center()}
 })
 const repo='bununya/crossbar'
 ipcMain.handle('check',async()=>{
 try{
 let r=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{signal:AbortSignal.timeout(6500),headers:{'User-Agent':'Crossbar'}})
 if(r.status===404)return 'No release yet'
 if(!r.ok)throw Error()
 let data=await r.json(),tag=data.tag_name
 if(!/^v\d+\.\d+\.\d+$/.test(tag)||!data.assets.some(a=>a.name==='Crossbar-Windows-x64.zip'))return 'No compatible release'
 let old=app.getVersion().split('.').map(Number),next=tag.slice(1).split('.').map(Number)
 for(let i=0;i<3;i++){if(next[i]>old[i])return tag;if(next[i]<old[i])break}
 return 'Up to date'
 }catch{return 'Offline • try again'}
 })
 ipcMain.on('download',async()=>{
  const updater=path.join(path.dirname(process.execPath),'CrossbarUpdater.exe')
  if(fs.existsSync(updater)&&!(await shell.openPath(updater)))app.quit()
  else shell.openExternal('https://github.com/'+repo+'/releases/latest')
 })
 if(smoke){
 win.webContents.on('console-message',(_,d)=>console.log(d.message))
 ipcMain.on('snapshot',async(_,name)=>{if(!['menu','split','garage','solo','end'].includes(name))return
 fs.writeFileSync(path.join(require('os').tmpdir(),'crossbar-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
 if(name==="end")app.quit()})
 setTimeout(()=>app.exit(1),45000)
 }
 win.loadFile('index.html',{query:{test:smoke?'1':'0'}})
})
app.on('window-all-closed',()=>app.quit())
