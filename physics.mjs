import {Vector3 as V,Quaternion as Q} from './three.core.js'
export {V,Q}
export const dt=1/120, R=91.25/32, Y=new V(0,1,0), clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const {abs,sign,hypot}=Math, flat=v=>new V(v.x,0,v.z)
export const forward=c=>new V(0,0,-1).applyQuaternion(c.q),up=c=>Y.clone().applyQuaternion(c.q)
const rotate=(c,a,n)=>c.q.multiply(new Q().setFromAxisAngle(a,n)).normalize()
const X=new V(1,0,0),Z=new V(0,0,1)
// Measurements in 32 uu units, Y up. Reference: wiki.rlbot.org/v5/botmaking/useful-game-values/
export const W=128,L=160,H=64,G=892.755/32,BAR=642.775/32,GRAV=650/32
const impulse=291.667/32
export function boundary(p,r){
 const x=abs(p.x),z=abs(p.z),sx=sign(p.x),sz=sign(p.z)
 if(z>L && x<G && p.y<BAR){
  let d=[G-x,BAR-p.y,p.y,187.5-z],i=d.indexOf(Math.min(...d))
  return [d[i],[new V(-sx,0,0),new V(0,-1,0),Y,new V(0,0,-sz)][i]]
 }
 const opening=x<=G-r&&p.y<=BAR-r
 const radius=opening?0:Math.min(8,Math.max(0,x-G))
 const side=W-x,end=opening?Infinity:L-z,corner=(252-x-z)*Math.SQRT1_2
 const wall=Math.min(side,end,corner),floor=Math.min(p.y,H-p.y)
 const normal=wall===side?new V(-sx,0,0):wall===end?new V(0,0,-sz):new V(-sx,0,-sz).normalize()
 const vertical=p.y<H/2?Y:new V(0,-1,0)
 if(wall<radius&&floor<radius){
  normal.multiplyScalar(radius-wall).addScaledVector(vertical,radius-floor)
  return [radius-normal.length(),normal.normalize()]
 }
 return floor<wall?[floor,vertical]:[wall,normal]
}
function pads(){
 const out=[]
 for(const [x,z,big=false] of [[0,4240],[1792,4184],[3072,4096,true],[940,3308],[0,2816],[3584,2484],[1788,2300],[2048,1036],[0,1024],[3584,0,true],[1024,0]])
 for(const a of x?[-1,1]:[1])for(const b of z?[-1,1]:[1])
 out.push({p:new V(a*x/32,0,b*z/32),big,t:0})
 return out
}
function align(c,n,weight=1){
 let q=new Q().setFromUnitVectors(up(c),n)
 c.q.premultiply(new Q().slerp(q,weight)).normalize()
}
export class Match{
 constructor(opts={},event=()=>{}){
 this.o={mode:'duel',...opts};this.event=event;this.clock=opts.free||!+opts.minutes?Infinity:+opts.minutes*60
 this.score=[0,0];this.time=0;this.ot=false;this.cars=[];this.pads=pads()
 const add=(team,id)=>this.cars.push({team,id,name:id?'P'+id:['ACE','KITE','RIO','JET'][this.cars.length],stats:[0,0,0,0,0],p:new V(),v:new V(),q:new Q()})
 add(0,1)
 if(opts.duo)add(opts.mode==='coop'?0:1,2)
 if(!opts.free)for(let t of [0,1])while(this.cars.filter(c=>c.team===t).length<(this.o.mode==='duel'?1:2))add(t,0)
 this.reset()
 }
 reset(){
 let slots=[0,0]
 for(let c of this.cars){
 let i=slots[c.team]++,s=c.team?-1:1
 c.p.set(i?64*s:0,.62,s*(i?80:112));c.q.setFromAxisAngle(Y,c.team?Math.PI:0);c.v.setScalar(0)
 Object.assign(c,{fuel:this.o.free||this.o.unlimited?100:45,recover:0,hold:0,held:false,ground:true,lock:0,flip:0,jumps:0,think:0,input:{},boost:false,slide:false,air:0,prev:false,travel:0,hit:0,steer:0})
 }
 this.ball={p:new V(0,R,0),v:new V(),spin:new V(),q:new Q()}
 this.last=this.before=null;this.won=false;this.phase=this.o.free?'live':'kick';this.wait=3;this.pads.forEach(p=>p.t=0)
 }
 bot(c){
 const k=+this.o.difficulty||0,b=this.ball,s=c.team?-1:1
 if((c.think-=dt)>0)return c.input
 c.think=[.25,.105,.045][k]
 const distance=flat(b.p).distanceTo(flat(c.p)),lead=Math.min(distance/57,[.2,.57,1.1][k])
 let aim=b.p.clone().addScaledVector(b.v,lead)
 aim.x=clamp(aim.x,-121,121);aim.z=clamp(aim.z,-152,152)
 let wrong=(c.p.z-b.p.z)*s<-.3
 let mate=this.cars.find(m=>m!==c&&m.team===c.team)
 let defend=mate&&(mate.p.distanceTo(b.p)+(mate.p.z*s<b.p.z*s-3?10:0)<distance+(c.p.z*s<b.p.z*s-3?10:0))
 // Read the projected goal crossing before choosing between a challenge and cover.
 const incoming=b.v.z*s,remaining=L-s*b.p.z
 const eta=incoming>4?remaining/incoming:Infinity
 const crossX=b.p.x+b.v.x*eta
 const threat=eta>0&&eta<[1.35,2.3,3][k]&&abs(crossX)<G+4
 const deeper=!mate||s*(c.p.z-mate.p.z)>0||(c.p.z===mate.p.z&&this.cars.indexOf(c)<this.cars.indexOf(mate))
 const cover=threat&&(deeper||!wrong&&distance<20)
 if(cover){
  // Meet the shot ahead of the line. Fall back to the near post if beaten.
  const line=clamp(s*c.p.z-7,s*b.p.z,153)
  const intercept=wrong?eta:clamp((line-s*b.p.z)/incoming,0,eta)
  aim.set(clamp(b.p.x+b.v.x*intercept,-G+1,G-1),0,s*(wrong?154:line))
  defend=false
  c.think=Math.min(c.think,[.15,.075,.035][k])
 }else if(defend){
  aim.set(clamp(aim.x*.42,-23,23),0,s*clamp(aim.z*s+69,48,148))
 }else{
  let offset=flat(aim).sub(new V(0,0,-L*s)).normalize()
  aim.addScaledVector(offset,clamp((distance-3)*.33,0,5))
  if(wrong){
   aim.z=clamp(b.p.z+16*s,-152,152)
   aim.x=clamp(b.p.x+(c.p.x>b.p.x?1:-1)*7,-120,120)
  }else if(distance>5)aim.z=clamp(aim.z+2*s,-152,152)
 }
 if(!threat&&!defend&&c.fuel<15&&distance>15&&b.p.z*s<10){
 let pad=this.pads.filter(p=>!p.t&&p.big).sort((a,b)=>a.p.distanceTo(c.p)-b.p.distanceTo(c.p))[0]
 if(pad)aim.copy(pad.p)
 }
 aim.x+=(Math.random()-.5)*[5,1.3,.25][k]
 if(!cover&&!defend&&Math.abs(b.p.x)<1&&Math.abs(b.p.z)<2&&distance>4)aim.x+=(s*1.05)
 let dir=flat(aim.sub(c.p)),f=flat(forward(c)).normalize(),angle=Math.atan2(f.x*dir.z-f.z*dir.x,f.dot(dir))
 let aligned=abs(angle)<.36,speed=c.v.length(),high=b.p.y>4&&b.p.y<5+k*4&&distance<4+k*3&&k>0
 let jump=!wrong&&!defend&&aligned&&!c.prev&&(c.ground?(high||!cover&&distance<5&&speed>7):c.air>.13&&distance<3.9&&c.jumps===1&&!high)
 return c.input={gas:!c.ground&&high&&forward(c).y<.56?-1:dir.length()<2&&defend?0:abs(angle)>1.3&&speed>13?-.35:1,steer:clamp(angle*1.65,-1,1),slide:abs(angle)>1,boost:aligned&&(cover||!wrong&&!defend||defend&&dir.length()>42)&&(high&&!c.ground||(cover?dir.length()>6:distance>7)&&speed<[37,56,71][k]),jump}
 }
 drive(c,i){
 let {gas=0,steer=0,roll=0}=i,f=forward(c),n=up(c),speed=f.dot(c.v),jump=i.jump&&!c.prev
 c.prev=!!i.jump;c.steer=steer;c.lock-=dt;c.hit-=dt;c.slide=c.ground&&i.slide
 c.boost=!!(i.boost&&c.fuel>0)
 if(this.o.free||this.o.unlimited)c.fuel=100
 else if(c.boost)c.fuel=Math.max(0,c.fuel-33.333*dt)
 if(c.recover>0){
  c.recover=Math.max(0,c.recover-dt)
  let t=1-c.recover/.36
  c.q.slerpQuaternions(c.from,c.to,t*t*(3-2*t))
  c.p.y=.62+Math.sin(t*Math.PI)*.8
  c.ground=!c.recover;c.boost=false;return
 }
 if(c.ground){
 let side=f.clone().cross(n)
 c.v.addScaledVector(side,-side.dot(c.v)*(i.slide?1.9:11)*dt)
 let turn=(3.85-abs(speed)*.039)*(i.slide?1.55:1)*clamp(abs(speed)/5+.25,.25,1)
 rotate(c,Y,-steer*turn*(speed<-1?-1:1)*dt)
 if(speed*gas<0||abs(speed)<(gas>0?44:26))c.v.addScaledVector(f,gas*(speed*gas<0?100:50)*dt)
 c.v.multiplyScalar(1-dt*(gas?.24:1.32));c.travel+=speed*dt
 if(jump){
  c.v.addScaledVector(n,impulse);c.ground=false;c.jumps=1;c.lock=.09
  c.held=true;c.hold=0;c.air=0;this.event('jump',c)
 }
 }else{
 c.air+=dt
 if(!i.jump)c.held=false
 if(jump&&(c.jumps===0||c.jumps===1&&c.air<=1.25+c.hold)){
  c.jumps=2
  if(hypot(gas,steer)>.5){
   c.axis=new V(-gas,0,-steer).normalize();c.flip=.65
   const dir=new V(steer,0,-gas).normalize().applyQuaternion(c.q)
   c.v.addScaledVector(flat(dir).normalize(),15.625)
  }else c.v.addScaledVector(n,impulse)
  this.event('flip',c)
 }
 if(c.flip>0){
  rotate(c,c.axis,Math.min(dt,c.flip)*Math.PI*2/.65);c.flip-=dt
  if(c.flip<.5&&(c.flip>.44||c.v.y<0))c.v.y*=.65
 }else{
  rotate(c,X,-gas*dt*2.45);rotate(c,Y,-steer*dt*2.8);rotate(c,Z,-roll*dt*4)
 }
 }
 if(c.jumps===1){
  if(c.air<3*dt)c.v.addScaledVector(n,-325/32*dt)
  if(c.hold<.2-1e-6&&(c.held||c.air<3*dt)){
   c.v.addScaledVector(n,1458.333/32*dt);c.hold+=dt
  }
 }
 if(c.boost)c.v.addScaledVector(f,dt*31)
 c.v.y-=GRAV*dt;c.v.clampLength(0,71.875);c.p.addScaledVector(c.v,dt)
 let [d,normal]=boundary(c.p,.62)
 let stick=c.ground&&c.lock<=0&&d<.82&&(normal.y>.6||c.v.length()>7)
 if(d<.62||stick){
 c.p.addScaledVector(normal,.62-d)
 let vn=c.v.dot(normal)
 if(stick||vn<0)c.v.addScaledVector(normal,-vn)
 if(c.lock<=0&&(normal.y>.6||stick||n.dot(normal)>.25&&c.v.length()>7)){
 if(normal.y>.999&&n.y<.25&&!stick){
  c.from=c.q.clone();c.to=c.q.clone()
  const axis=flat(f).normalize()
  if(axis.lengthSq()<.01)axis.copy(Z)
  if(n.y<-.999)c.to.premultiply(new Q().setFromAxisAngle(axis,Math.PI))
  else c.to.premultiply(new Q().setFromUnitVectors(n,Y))
  c.recover=.36;c.ground=false;c.v.setScalar(0)
 }else{align(c,normal,n.dot(normal)>.992?1:.15);c.ground=true}
 c.air=0;c.jumps=0;c.flip=0
 }else c.ground=false
 }else c.ground=false
 if(c.p.y<5.15&&c.fuel<100)for(let pad of this.pads)if(!pad.t&&hypot(c.p.x-pad.p.x,c.p.z-pad.p.z)<(pad.big?6.5:4.5)){
 pad.t=pad.big?10:4;c.fuel=pad.big?100:Math.min(100,c.fuel+12);this.event('pad',c)
 }
 }
 touch(c,n){
 let b=this.ball,s=c.team?-1:1
 let save=b.p.z*s>96&&b.v.z*s>4&&abs(b.p.x+b.v.x*(L*s-b.p.z)/b.v.z)<G
 if(c.ground&&b.p.y<R+.45)n.setY(n.y*.235).normalize()
 const approach=Math.max(0,c.v.clone().sub(b.v).dot(n))
 const kick=approach*(1.06+.31*clamp(approach/55,0,1))
 b.v.addScaledVector(n,kick);b.v.clampLength(0,187.5)
 b.spin.addScaledVector(n.clone().cross(c.v),.36).clampLength(0,28)
 c.v.addScaledVector(n,-kick*.19)
 if(c.hit<=0&&kick>1){
 if(save&&b.v.z*s<0){c.stats[2]++;c.stats[4]+=50}
 if(b.v.z*s<-6&&abs(b.p.x+b.v.x*(-L*s-b.p.z)/b.v.z)<G){c.stats[3]++;c.stats[4]+=10}
 if(this.last!==c){this.before=this.last;this.last=c}
 c.hit=.2;this.event('hit',c,kick)
 }
 }
 step(inputs=[]){
 if(this.phase==='end')return
 if(this.phase!=='live'){
 if((this.wait-=dt)<=0){
 if(this.phase==='kick')this.phase='live'
 else if(this.won)this.phase='end'
 else this.reset()
 }
 return
 }
 this.time+=dt;this.clock=Math.max(0,this.clock-dt)
 this.pads.forEach(p=>p.t=Math.max(0,p.t-dt))
 for(let c of this.cars)this.drive(c,c.id?inputs[c.id-1]||{}:this.bot(c))
 for(let [i,c] of this.cars.entries())for(let a of this.cars.slice(i+1)){
 let n=a.p.clone().sub(c.p),d=n.length()
 if(d>=2.78)continue
 n.normalize();a.p.addScaledVector(n,(2.78-d)/2);c.p.addScaledVector(n,(d-2.78)/2)
 let v=c.v.clone().sub(a.v).dot(n)
 if(v>0){a.v.addScaledVector(n,v*.88);c.v.addScaledVector(n,-v*.88);if(v>5)this.event('crash',c)}
 }
 const b=this.ball
 // Nearest point on an oriented chassis. At max relative speed a step is shorter than R.
 b.v.y-=GRAV*dt;b.v.multiplyScalar(1-.031*dt);b.p.addScaledVector(b.v,dt)
 for(let c of this.cars){
  if(c.p.distanceToSquared(b.p)>36)continue
  const local=b.p.clone().sub(c.p).applyQuaternion(c.q.clone().invert())
  const nearest=new V(clamp(local.x,-1.36,1.36),clamp(local.y,-.62,.91),clamp(local.z,-2.18,2.18))
  const normal=local.sub(nearest),distance=normal.length()
  if(distance>=R)continue
  if(distance<1e-6)normal.copy(Y)
  normal.normalize().applyQuaternion(c.q)
  b.p.addScaledVector(normal,R-distance+.001)
  this.touch(c,normal)
 }
 let [d,n]=boundary(b.p,R)
 if(d<R){
 b.p.addScaledVector(n,R-d)
 let vn=b.v.dot(n)
 if(vn<0){
 if(vn<-5)this.event('bounce',b,-vn)
 b.v.addScaledVector(n,-vn*(vn<-.8?1.6:1))
 b.spin.lerp(n.clone().cross(b.v).multiplyScalar(1/R),.18);b.v.multiplyScalar(.998)
 }
 }
 if(b.p.y<=R+.001&&abs(b.v.y)<.3)b.v.multiplyScalar(Math.max(0,1-.98*dt/(b.v.length()||1)))
 b.spin.multiplyScalar(.999);b.q.premultiply(new Q().setFromAxisAngle(b.spin.clone().normalize(),b.spin.length()*dt))
 if(abs(b.p.z)>L+R&&abs(b.p.x)<G&&b.p.y<BAR){
 let team=b.p.z<0?0:1,c=this.last
 this.score[team]++;this.scorer=c?.team===team?c.name:team?'CORAL':'AZURE'
 if(c?.team===team){
 c.stats[0]++;c.stats[4]+=100
 if(this.before?.team===team){this.before.stats[1]++;this.before.stats[4]+=50}
 }
 this.won=!this.o.free&&(this.ot||+this.o.limit>0&&this.score[team]>=+this.o.limit||!this.clock&&this.score[0]!==this.score[1])
 this.phase='goal';this.wait=4;this.event('goal',b)
 }else if(!this.clock&&b.p.y<=R+.001){
 if(this.score[0]!==this.score[1])this.phase='end'
 else{this.ot=true;this.clock=Infinity;this.reset()}
 }
 }
}
