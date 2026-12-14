import {Vector3 as V,Quaternion as Q} from './three.core.js'
export {V,Q}
export const dt=1/120, R=1.27, Y=new V(0,1,0), clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const {abs,sign,hypot}=Math, flat=v=>new V(v.x,0,v.z)
export const forward=c=>new V(0,0,-1).applyQuaternion(c.q),up=c=>Y.clone().applyQuaternion(c.q)
const rotate=(c,a,n)=>c.q.multiply(new Q().setFromAxisAngle(a,n)).normalize()
const X=new V(1,0,0),Z=new V(0,0,1)
// Inward contact normal of a rounded box. The goal mouth opens into a second volume.
export function boundary(p,r){
 let x=abs(p.x),z=abs(p.z),y=p.y-10, inGoal=(z>45.01&&x<9&&p.y<7)||x<=9-r&&p.y<=7-r&&z>41
 if(inGoal){
 let d=[9-x,7-p.y,p.y,51-z],i=d.indexOf(Math.min(...d))
 return [d[i], [new V(-sign(p.x),0,0),new V(0,-1,0),Y,new V(0,0,-sign(p.z))][i]]
 }
 let a=x-21,b=abs(y)-5,h=z-40
 // ease from the rounded back wall into a flat goal line
 let blend=clamp((x-9)/5,0,1)
 if(y<0&&x<14&&z>40){
 let flatD=45-z
 if(flatD<=5-Math.max(a,b))return [flatD,new V(0,0,-sign(p.z))]
 h*=blend
 }
 let m=Math.max(a,b,h)
 if(m<=0)return [5-m,m===a?new V(-sign(p.x),0,0):m===b?new V(0,-sign(y),0):new V(0,0,-sign(p.z))]
 let n=new V(-sign(p.x)*Math.max(0,a),-sign(y)*Math.max(0,b),-sign(p.z)*Math.max(0,h))
 return [5-n.length(),n.normalize()]
}
function align(c,n,weight=1){
 let q=new Q().setFromUnitVectors(up(c),n)
 c.q.premultiply(new Q().slerp(q,weight)).normalize()
}
export class Match{
 constructor(opts={},event=()=>{}){
 this.o={mode:'duel',...opts};this.event=event;this.clock=opts.free||!+opts.minutes?Infinity:+opts.minutes*60
 this.score=[0,0];this.time=0;this.ot=false;this.cars=[];this.pads=[]
 for(let x of [-21,-11,0,11,21])for(let z of [-33,-17,0,17,33])if(x||z)this.pads.push({p:new V(x,0,z),big:abs(x)==21&&z%33===0,t:0})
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
 c.p.set(i?9*s:0,.62,s*(i?31:24));c.q.setFromAxisAngle(Y,c.team?Math.PI:0);c.v.setScalar(0)
 Object.assign(c,{fuel:this.o.free||this.o.unlimited?100:45,ground:true,lock:0,flip:0,jumps:0,think:0,input:{},boost:false,slide:false,air:0,prev:false,travel:0,hit:0,steer:0})
 }
 this.ball={p:new V(0,R,0),v:new V(),spin:new V(),q:new Q()}
 this.last=this.before=null;this.won=false;this.phase=this.o.free?'live':'kick';this.wait=3;this.pads.forEach(p=>p.t=0)
 }
 bot(c){
 const k=+this.o.difficulty||0,b=this.ball,s=c.team?-1:1
 if((c.think-=dt)>0)return c.input
 c.think=[.25,.105,.045][k]
 const distance=flat(b.p).distanceTo(flat(c.p)),lead=Math.min(distance/28,[.2,.57,1.1][k])
 let aim=b.p.clone().addScaledVector(b.v,lead)
 aim.x=clamp(aim.x,-23,23);aim.z=clamp(aim.z,-42,42)
 let wrong=(c.p.z-b.p.z)*s<-.3
 let mate=this.cars.find(m=>m!==c&&m.team===c.team)
 let defend=mate&&(mate.p.distanceTo(b.p)+(mate.p.z*s<b.p.z*s-3?10:0)<distance+(c.p.z*s<b.p.z*s-3?10:0))
 if(defend){aim.set(clamp(aim.x*.55,-10,10),0,s*clamp(aim.z*s+19,8,39))}
 else{
 let offset=flat(aim).sub(new V(0,0,-45*s)).normalize()
 aim.addScaledVector(offset,clamp((distance-3)*.33,0,5))
 if(s*b.v.z>5&&b.p.z*s>22&&c.p.z*s>b.p.z*s)aim.x=clamp(b.p.x+b.v.x*lead,-10,10)
 }
 if(wrong&&!defend){
 aim.z=clamp(b.p.z+8*s,-42,42)
 aim.x=clamp(b.p.x+(c.p.x>b.p.x?1:-1)*5,-22,22)
 }else if(!defend&&distance>5){
 aim.z=clamp(aim.z+2*s,-42,42)
 }
 if(c.fuel<15&&distance>15&&b.p.z*s<10){
 let pad=this.pads.filter(p=>!p.t&&p.big).sort((a,b)=>a.p.distanceTo(c.p)-b.p.distanceTo(c.p))[0]
 if(pad)aim.copy(pad.p)
 }
 aim.x+=(Math.random()-.5)*[5,1.3,.25][k]
 if(!defend&&Math.abs(b.p.x)<1&&Math.abs(b.p.z)<2&&distance>4)aim.x+=(s*1.05)
 let dir=flat(aim.sub(c.p)),f=flat(forward(c)).normalize(),angle=Math.atan2(f.x*dir.z-f.z*dir.x,f.dot(dir))
 let aligned=abs(angle)<.36,speed=c.v.length(),high=b.p.y>2.35&&b.p.y<5+k*4&&distance<4+k*3&&k>0
 let jump=!wrong&&!defend&&aligned&&!c.prev&&(c.ground?(high||distance<5&&speed>7):c.air>.13&&distance<3.9&&c.jumps===1&&!high)
 return c.input={gas:!c.ground&&high&&forward(c).y<.56?-1:dir.length()<2&&defend?0:abs(angle)>1.3&&speed>13?-.35:1,steer:clamp(angle*1.65,-1,1),slide:abs(angle)>1,boost:aligned&&!wrong&&!defend&&(high&&!c.ground||distance>7&&speed<[15,24,34][k]),jump}
 }
 drive(c,i){
 let {gas=0,steer=0,roll=0}=i,f=forward(c),n=up(c),speed=f.dot(c.v),jump=i.jump&&!c.prev
 c.prev=!!i.jump;c.steer=steer;c.lock-=dt;c.hit-=dt;c.slide=c.ground&&i.slide
 c.boost=!!(i.boost&&c.fuel>0)
 if(this.o.free||this.o.unlimited)c.fuel=100
 else if(c.boost)c.fuel=Math.max(0,c.fuel-30*dt)
 if(c.ground){
 let side=f.clone().cross(n)
 c.v.addScaledVector(side,-side.dot(c.v)*(i.slide?1.9:11)*dt)
 let turn=(3.25-abs(speed)*.047)*(i.slide?1.55:1)*clamp(abs(speed)/5+.25,.25,1)
 rotate(c,Y,-steer*turn*(speed<-1?-1:1)*dt)
 if(speed*gas<0||abs(speed)<(gas>0?22:12))c.v.addScaledVector(f,gas*(speed*gas<0?43:24)*dt)
 c.v.multiplyScalar(1-dt*(gas?.24:1.32));c.travel+=speed*dt
 if(jump){c.v.addScaledVector(n,9.7);c.ground=false;c.jumps=1;c.lock=.16;this.event('jump',c)}
 }else{
 c.air+=dt
 if(jump&&c.jumps<2&&c.air<1.55){
 c.jumps=2
 if(abs(gas)+abs(steer)>.28){
 c.axis=new V(-gas,0,-steer).normalize();c.flip=.48
 c.v.addScaledVector(new V(steer,0,-gas).normalize().applyQuaternion(c.q),10);c.v.y+=2
 }else c.v.addScaledVector(n,9)
 this.event('flip',c)
 }
 if(c.flip>0){rotate(c,c.axis,Math.min(dt,c.flip)*Math.PI*2/.48);c.flip-=dt}
 else{
 rotate(c,X,-gas*dt*2.45);rotate(c,Y,-steer*dt*2.8);rotate(c,Z,-roll*dt*4)
 if(!roll&&!gas&&c.air>.7)align(c,Y,.045)
 }
 }
 if(c.boost)c.v.addScaledVector(f,dt*33)
 c.v.y-=21*dt;c.v.clampLength(0,35);c.p.addScaledVector(c.v,dt)
 let [d,normal]=boundary(c.p,.62)
 let stick=c.ground&&c.lock<=0&&d<.82&&(normal.y>.6||c.v.length()>7)
 if(d<.62||stick){
 c.p.addScaledVector(normal,.62-d)
 let vn=c.v.dot(normal)
 if(stick||vn<0)c.v.addScaledVector(normal,-vn)
 if(c.lock<=0&&(normal.y>.6||stick||n.dot(normal)>.25&&c.v.length()>7)){
 align(c,normal,stick?1:.27);c.ground=true;c.air=0;c.jumps=0;c.flip=0
 }else c.ground=false
 }else c.ground=false
 if(c.p.y<2&&c.fuel<100)for(let pad of this.pads)if(!pad.t&&pad.p.distanceTo(c.p)<(pad.big?2.15:1.55)){
 pad.t=pad.big?10:4;c.fuel=pad.big?100:Math.min(100,c.fuel+12);this.event('pad',c)
 }
 }
 touch(c,n,power){
 let b=this.ball,s=c.team?-1:1
 let save=b.p.z*s>28&&b.v.z*s>4&&abs(b.p.x+b.v.x*(45*s-b.p.z)/b.v.z)<9
 let kick=Math.max(0,c.v.clone().sub(b.v).dot(n))*1.42+power*.27
 if(c.ground&&b.p.y<1.6)n.setY(n.y*.46).normalize();b.v.addScaledVector(n,kick);b.v.y+=kick*.073;b.v.clampLength(0,48)
 b.spin.addScaledVector(n.clone().cross(c.v),.36).clampLength(0,28)
 c.v.addScaledVector(n,-kick*.12)
 if(c.hit<=0&&kick>1){
 if(save&&b.v.z*s<0){c.stats[2]++;c.stats[4]+=50}
 if(b.v.z*s<-6&&abs(b.p.x+b.v.x*(-45*s-b.p.z)/b.v.z)<9){c.stats[3]++;c.stats[4]+=10}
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
 if(d>=2.45)continue
 n.normalize();a.p.addScaledVector(n,(2.45-d)/2);c.p.addScaledVector(n,(d-2.45)/2)
 let v=c.v.clone().sub(a.v).dot(n)
 if(v>0){a.v.addScaledVector(n,v*.88);c.v.addScaledVector(n,-v*.88);if(v>5)this.event('crash',c)}
 }
 const b=this.ball
 // Swept sphere against car capsules in relative motion, then resolve the stadium.
 let old=b.p.clone()
 b.v.y-=15*dt;b.v.multiplyScalar(1-.062*dt);b.p.addScaledVector(b.v,dt)
 for(let c of this.cars)for(let offset of [-.88,0,.88]){
 let center=c.p.clone().addScaledVector(forward(c),offset),rel=old.clone().sub(center).addScaledVector(c.v,dt),move=b.p.clone().sub(center).sub(rel)
 let t=clamp(-rel.dot(move)/(move.lengthSq()||1),0,1),n=rel.addScaledVector(move,t)
 if(n.lengthSq()<(R+.86)**2){
 n.normalize();b.p.copy(center).addScaledVector(n,R+.861);this.touch(c,n,c.v.length());break
 }
 }
 let [d,n]=boundary(b.p,R)
 if(d<R){
 b.p.addScaledVector(n,R-d)
 let vn=b.v.dot(n)
 if(vn<0){
 if(vn<-5)this.event('bounce',b,-vn)
 b.v.addScaledVector(n,-vn*(vn<-.8?1.71:1))
 b.spin.lerp(n.clone().cross(b.v).multiplyScalar(1/R),.18);b.v.multiplyScalar(.998)
 }
 }
 b.spin.multiplyScalar(.999);b.q.premultiply(new Q().setFromAxisAngle(b.spin.clone().normalize(),b.spin.length()*dt))
 if(abs(b.p.z)>45+R&&abs(b.p.x)<9&&b.p.y<7){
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
