import {validName} from './progression.mjs'
import {Match,clamp} from './physics.mjs'

export const rate=30
const phases=['live','kick','goal','end']
const stride=m=>6+10+16*m.cars.length+m.pads.length
export const stamp=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')

// A frame has six match fields, a ball pose and velocity, car states and pad timers.
export class Recording{
 constructor(m,looks){
  const {mode,duo,arena,minutes,unlimited,difficulty}=m.o
  this.meta={version:1,date:Date.now(),options:{mode,duo,arena,minutes,unlimited,difficulty},
   drivers:m.cars.map(c=>c.name),looks:structuredClone(looks),width:stride(m),goals:[],frames:0,score:[0,0]}
  this.data=new Float32Array(this.meta.width*rate*60)
  this.tick=0
  this.capture(m)
 }
 capture(m,force=false){
  const meta=this.meta,w=meta.width
  const goal=m.score[0]!==meta.score[0]||m.score[1]!==meta.score[1]
  if(!force&&!goal&&m.phase==='goal'&&m.wait<2.9)return
  if(!force&&!goal&&m.phase===this.phase&&++this.tick<4)return
  this.tick=0
  if(goal)meta.goals.push({frame:meta.frames,team:m.score[0]>meta.score[0]?0:1,scorer:m.scorer})
  this.phase=m.phase
  let i=meta.frames*w
  if(i+w>this.data.length){
   const bigger=new Float32Array(this.data.length*2)
   bigger.set(this.data);this.data=bigger
  }
  const a=this.data
  a[i++]=m.clock;a[i++]=meta.score[0]=m.score[0];a[i++]=meta.score[1]=m.score[1]
  a[i++]=phases.indexOf(m.phase);a[i++]=m.wait;a[i++]=+m.ot
  const pose=c=>{c.p.toArray(a,i);c.q.toArray(a,i+3);c.v.toArray(a,i+7);i+=10}
  pose(m.ball)
  for(const c of m.cars){
   pose(c);a[i++]=c.fuel;a[i++]=c.steer;a[i++]=c.travel;a[i++]=c.demo
   a[i++]=+c.ground|(+c.boost<<1)|(+c.slide<<2)|(+c.supersonic<<3)
   a[i++]=c.hit
  }
  for(const p of m.pads)a[i++]=p.t
  meta.frames++
 }
 finish(partial=false){
  this.meta.partial=partial
  return {meta:this.meta,frames:this.data.subarray(0,this.meta.width*this.meta.frames)}
 }
}

export class Playback{
 constructor({meta,frames}){
  const m=this.match=new Match(meta.options)
  m.cars.forEach((c,i)=>{if(validName(meta.drivers?.[i]))c.name=meta.drivers[i]})
  if(meta.version!==1||meta.width!==stride(m)||meta.frames<1||frames.length!==meta.frames*meta.width||!Array.isArray(meta.goals))throw Error('Invalid recording')
  this.meta=meta;this.data=frames
  this.duration=(meta.frames-1)/rate;this.speed=1;this.playing=true;this.camera='cinema'
  this.seek(0)
 }
 seek(seconds){
  this.time=clamp(seconds,0,this.duration)
  const m=this.match,a=this.data,w=this.meta.width
  const frame=Math.min(this.meta.frames-1,this.time*rate+1e-7),n=Math.floor(frame)
  let i=n*w
  const step=n+1<this.meta.frames?w:0
  const t=a[i+3]===a[i+step+3]?frame-n:0
  m.clock=a[i++];m.score[0]=a[i++];m.score[1]=a[i++]
  m.phase=phases[a[i++]];m.wait=a[i++];m.ot=!!a[i++]
  const pose=(c,mix)=>{
   c.p.fromArray(a,i);c.q.fromArray(a,i+3);c.v.fromArray(a,i+7)
   if(mix){
    c.p.lerp(this.tmpP.fromArray(a,i+step),mix)
    c.q.slerp(this.tmpQ.fromArray(a,i+step+3),mix)
    c.v.lerp(this.tmpP.fromArray(a,i+step+7),mix)
   }
   i+=10
  }
  this.tmpP??=m.ball.p.clone();this.tmpQ??=m.ball.q.clone()
  pose(m.ball,t)
  for(const c of m.cars){
   const blend=!!a[i+13]===!!a[i+step+13]?t:0
   pose(c,blend)
   c.fuel=a[i++];c.steer=a[i++];c.travel=a[i]+blend*(a[i+step]-a[i]);i++
   c.demo=a[i++];const flags=a[i++]
   c.ground=!!(flags&1);c.boost=!!(flags&2);c.slide=!!(flags&4);c.supersonic=!!(flags&8)
   c.hit=a[i++]
  }
  for(const pad of m.pads)pad.t=a[i++]
  this.goal=this.meta.goals.findLast(g=>g.frame<=n)
  m.scorer=this.goal?.scorer||''
  if(this.time>=this.duration)this.playing=false
  return m
 }
 advance(seconds){if(this.playing)this.seek(this.time+seconds*this.speed)}
}

// Keep goals independent of the full match. Trim the lead-in at the last kickoff.
export function goalClip(tape,index){
 const {meta,data}=tape,w=meta.width,g=meta.goals[index]
 let first=g.frame,last=g.frame
 while(first>0&&g.frame-first<rate*8&&data[(first-1)*w+3]===0)first--
 while(last+1<meta.frames&&data[(last+1)*w+3]===2)last++
 const clip={...meta,kind:'goal',frames:last-first+1,partial:false,number:index+1,
  score:[data[g.frame*w+1],data[g.frame*w+2]],goals:[{...g,frame:g.frame-first}]}
 return {meta:clip,frames:data.slice(first*w,(last+1)*w)}
}

// The library is newest first. Keep display numbers independent of file names and sort order.
export function numberClips(rows,previous={}){
 const counters={goal:0,match:0,...previous.counters},ids={}
 for(const row of [...rows].reverse()){
  const n=previous.ids?.[row.id]??++counters[row.kind]
  ids[row.id]=n
  row.title=row.name||'Clip '+n
 }
 return {counters,ids}
}
