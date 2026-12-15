const fs=require('node:fs/promises'),path=require('node:path'),{randomUUID}=require('node:crypto')
const maxBytes=128*1024*1024
module.exports=function replayStore(dir){
 function file(id){
  if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid replay ID')
  return path.join(dir,id+'.cbr')
 }
 async function read(id,full=false){
  const f=await fs.open(file(id),'r')
  try{
   const n=Buffer.alloc(4)
   await f.read(n,0,4,0)
   const size=n.readUInt32LE()
   if(!size||size>1024*1024)throw Error('Invalid index')
   const header=Buffer.alloc(size)
   await f.read(header,0,size,4)
   const meta=JSON.parse(header.toString())
   const bytes=(await f.stat()).size-size-4
   if(meta.version!==1||!Array.isArray(meta.score)||!meta.score.every(Number.isSafeInteger)||!Number.isFinite(meta.date)||!Number.isSafeInteger(meta.frames)||bytes<4||bytes>maxBytes||bytes!==meta.frames*meta.width*4)throw Error('Invalid replay')
   if(!full)return {id,name:meta.name||'',kind:meta.kind==='goal'?'goal':'match',number:meta.number||0,scorer:meta.goals?.[0]?.scorer||'',date:meta.date,arena:meta.options.arena,score:meta.score,frames:meta.frames,mode:meta.options.mode,partial:!!meta.partial}
   const buf=await f.readFile()
   return {meta,frames:new Float32Array(buf.buffer.slice(buf.byteOffset+4+size,buf.byteOffset+buf.length))}
  }finally{await f.close()}
 }
 async function write(id,meta,frames){
   if(!(frames instanceof Float32Array)||frames.byteLength>maxBytes||frames.length!==meta.frames*meta.width)throw Error('Invalid frames')
   const header=Buffer.from(JSON.stringify(meta)),n=Buffer.alloc(4)
   if(header.length>1024*1024)throw Error('Index too large')
   n.writeUInt32LE(header.length)
   await fs.mkdir(dir,{recursive:true})
   const dest=file(id),tmp=dest+'.'+randomUUID()+'.tmp'
   try{
    await fs.writeFile(tmp,Buffer.concat([n,header,Buffer.from(frames.buffer,frames.byteOffset,frames.byteLength)]),{flag:'wx'})
    await fs.rename(tmp,dest)
   }catch(e){await fs.rm(tmp,{force:true});throw e}
   return id
 }
 return {
  save:(meta,frames)=>write(randomUUID(),meta,frames),
  async rename(id,name){
   if(typeof name!=='string'||!name.trim()||name.length>48)throw Error('Invalid name')
   const {meta,frames}=await read(id,true)
   meta.name=name.trim()
   return write(id,meta,frames)
  },
  async list(){
   await fs.mkdir(dir,{recursive:true})
   const rows=[]
   for(const name of await fs.readdir(dir)){
    if(!name.endsWith('.cbr'))continue
    try{rows.push(await read(name.slice(0,-4)))}catch{/* Ignore damaged or newer formats. */}
   }
   return rows.sort((a,b)=>b.date-a.date||b.number-a.number)
  },
  load:id=>read(id,true),
  remove:id=>fs.unlink(file(id))
 }
}
