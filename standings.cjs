const base='https://crossbar-driver-standings.ykjudah.chatgpt.site'
async function request(path,body){
 const response=await fetch(base+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
  headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined})
 if(!response.ok)throw Error(response.status===404?'Unknown link code':'Sync unavailable')
 return response.json()
}
function register(ipc,win,safeStorage){
 const valid=s=>typeof s==='string'&&/^[0-9a-f]{32}$/.test(s)
 function unlock(token){
  const raw=safeStorage.decryptString(Buffer.from(token,'base64'))
  if(!raw.startsWith('crossbar:')||!valid(raw.slice(9)))throw Error('Invalid driver')
  return raw.slice(9)
 }
 ipc.handle('career',async({sender},op,p={})=>{
  if(sender!==win.webContents)throw Error('Wrong window')
  if(op==='board')return request('/board')
  if(!safeStorage.isEncryptionAvailable())throw Error('Secure storage unavailable')
  if(op==='show')return unlock(p.token)
  if(!valid(p.device))throw Error('Invalid device')
  const code=op==='create'?require('node:crypto').randomBytes(16).toString('hex'):op==='link'?p.code:unlock(p.token)
  if(!valid(code))throw Error('Invalid link code')
  if(op==='link'){
   const remote=await request('/sync',{code,device:p.device})
   if(remote.name===p.otherDriver)throw Error('Already linked')
  }
  const result=await request('/sync',{code,device:p.device,stats:p.stats,nickname:op==='link'?undefined:p.nickname})
  return {...result,token:safeStorage.encryptString('crossbar:'+code).toString('base64')}
 })
}
module.exports={register,request}
