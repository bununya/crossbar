const {app,BrowserWindow,ipcMain,screen}=require('electron')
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
 const replays=require('./replay-store.cjs')(path.join(app.getPath('userData'),'Replays'))
 for(const op of ['save','list','load','remove','rename']){
  ipcMain.handle('replay-'+op,({sender},...args)=>{
   if(sender!==win.webContents)throw Error('Unknown window')
   return replays[op](...args)
  })
 }
 require('./standings.cjs').register(ipcMain,win,require('electron').safeStorage)
 ipcMain.on('quit',()=>app.quit())
 ipcMain.on('display',(_,mode,w,vsync)=>{
 if(smoke)return
 fs.writeFileSync(prefs,JSON.stringify({sync:!!vsync}))
 let {bounds,workArea}=screen.getDisplayMatching(win.getBounds())
 win.setFullScreen(mode===0)
 if(mode===1){win.setMenuBarVisibility(false);const outer=win.getBounds(),inner=win.getContentBounds();win.setBounds({x:bounds.x-(inner.x-outer.x),y:bounds.y-(inner.y-outer.y),width:bounds.width+outer.width-inner.width,height:bounds.height+outer.height-inner.height})}
 if(mode===2){win.unmaximize();win.setContentSize(Math.min(workArea.width-20,w),Math.min(workArea.height-40,Math.round(w*9/16)));win.center()}
 })
 let updater
 if(app.isPackaged&&process.platform==='win32'){
  updater=require('electron-updater').autoUpdater
  // Upgrades from the portable ZIP only replace resources/app.
  if(!fs.existsSync(path.join(process.resourcesPath,'app-update.yml')))
   updater.updateConfigPath=path.join(__dirname,'app-update.yml')
 }
 const updates=require('./updates.cjs')(updater,(status,percent)=>{
  if(!win.isDestroyed())win.webContents.send('update-state',status,percent)
 })
 ipcMain.on('check',()=>updates.check())
 ipcMain.on('install',()=>updates.install())
 if(smoke){
 win.webContents.on('console-message',event=>console.log(event.message))
 ipcMain.on('snapshot',async(_,name)=>{if(!['menu','split','garage','solo','end'].includes(name))return
 fs.writeFileSync(path.join(require('os').tmpdir(),'crossbar-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
 if(name==="end")app.quit()})
 setTimeout(()=>{console.error('Desktop smoke test exceeded 120 seconds');app.exit(1)},120000)
 }
 win.loadFile('index.html',{query:{test:smoke?'1':'0'}})
})
app.on('window-all-closed',()=>app.quit())
