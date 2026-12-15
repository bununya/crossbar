import {clamp} from './physics.mjs'
export const names=['Throttle','Reverse','Steer left','Steer right','Jump','Boost','Powerslide','Ball camera','Roll left','Roll right','Rear view','Pause']
export const defaults=['KeyW KeyS KeyA KeyD Space ShiftLeft ControlLeft KeyQ KeyZ KeyX KeyE Escape','ArrowUp ArrowDown ArrowLeft ArrowRight ControlRight ShiftRight Enter Slash Comma Period Backspace Escape'].map((s,i)=>({keys:s.split(' '),buttons:[7,6,14,15,0,1,2,3,4,5,10,9],pad:i,steering:100,aerial:100,deadzone:13,hold:false}))
export const keys=new Set(),tracking=[true,true],pads=()=>Array.from(navigator.getGamepads())
let held=[false,false]
export function read(players,m){
 let list=pads()
 return players.map((p,i)=>{
 let g=p.pad===2?null:list[p.pad],val=a=>Math.max(keys.has(p.keys[a])?1:0,g?.buttons[p.buttons[a]]?.value||0)
 let axis=n=>{let d=p.deadzone/100,v=g?.axes[n]||0;return Math.sign(v)*Math.max(0,Math.abs(v)-d)/(1-d)}
 let air=m&&!m.cars[i]?.ground,sens=(air?p.aerial:p.steering)/100
 if(p.hold)tracking[i]=!!val(7)
 else if(val(7)&&!held[i])tracking[i]=!tracking[i]
 held[i]=!!val(7)
 return {gas:val(0)-val(1),nose:clamp((Number(keys.has(p.keys[0]))-Number(keys.has(p.keys[1]))-axis(1))*p.aerial/100,-1,1),steer:clamp((val(3)-val(2)+axis(0))*sens,-1,1),jump:!!val(4),boost:!!val(5),slide:!!val(6),ball:tracking[i],roll:(val(9)-val(8))*sens,rear:!!val(10),pause:!!val(11),look:axis(2),pitch:axis(3)}
 })
}

// Preserve taps shorter than a rendered frame. Consume one edge per physics tick.
const jumps=[[],[]]
export function jumpEdge(players,key,down){
 players.forEach((p,i)=>{
  if(p.keys[4]===key&&jumps[i].length<8)jumps[i].push(down)
 })
}
export function tickInputs(inputs){
 if(!jumps[0].length&&!jumps[1].length)return inputs
 return inputs.map((input,i)=>jumps[i].length?{...input,jump:jumps[i].shift()}:input)
}
export function clearJumps(){for(const edges of jumps)edges.length=0}

// Keep physical controller assignment separate from the saved button layout.
export function controlPresets(){
 const pad=structuredClone(defaults[0]);pad.keys.fill(null)
 return [{name:'Controller',layout:pad},{name:'WASD',layout:{...structuredClone(defaults[0]),pad:2}},
  {name:'Arrows',layout:{...structuredClone(defaults[1]),pad:2}}]
}
export function assignPad(players,i,pad){
 const self=players[i],other=players[1-i]
 if(pad<2&&other.pad===pad)other.pad=self.pad<2&&self.pad!==pad?self.pad:1-pad
 self.pad=pad
}
export function applyLayout(players,i,layout){
 const old=players[i],other=players[1-i],next=structuredClone(layout)
 if(next.pad!==2)next.pad=old.pad<2?old.pad:other.pad===0?1:0
 // Move a conflicting keyboard layout to the vacated seat in one step.
 const conflict=next.keys.some((key,j)=>key&&j!==11&&other.keys.includes(key))
 if(conflict){
  const fallback=[old.keys,defaults[1].keys,defaults[0].keys].find(row=>row.every((key,j)=>!key||j===11||!next.keys.includes(key)))
  other.keys=fallback?[...fallback]:other.keys.map((key,j)=>j!==11&&next.keys.includes(key)?null:key)
 }
 players[i]=next
}
export function setBinding(players,i,kind,j,value){
 const row=players[i][kind]
 if(value!=null){
  if(kind==='keys'){
   const other=players[1-i].keys,at=other.indexOf(value)
   if(at!==-1&&!(at===11&&j===11))return false
  }
  const duplicate=row.indexOf(value)
  if(duplicate!==-1&&duplicate!==j)row[duplicate]=row[j]
 }
 row[j]=value
 return true
}
