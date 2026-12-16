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
export const CORNER=43.455844
export const LIP=1.95,ARCH=4.1,BACK=187.5,BEND=3.75
// Ease the net floor into the sides behind the line, leaving the approach flat.
export function netRadius(z){
 const t=clamp((Math.abs(z)-L-LIP)/10,0,1)
 return BEND*t*t*(3-2*t)
}
export function rampRadius(x){
 const u=clamp((abs(x)-G-LIP)/(14-LIP),0,1)
 return 8*u*u*(3-2*u)
}
export function boundary(p,r){
 const x=abs(p.x),z=abs(p.z),sx=sign(p.x),sz=sign(p.z)
 // Clearance inside a rounded arch, swept through the lip and back net.
 if(z>L-12&&x<G+LIP+3&&p.y<BAR+LIP+3){
  const u=x-G+ARCH,v=p.y-BAR+ARCH
  const side=Math.max(0,u),top=Math.max(0,v),len=hypot(side,top)
  const gap=ARCH-(len||Math.max(u,v))
  const face=len?new V(-sx*side/len,-top/len,0):u>v?new V(-sx,0,0):new V(0,-1,0)
  let wall=gap
  if(z<L+LIP){
   const a=Math.max(0,gap+LIP),b=L+LIP-z
   wall=hypot(a,b)-LIP
   face.multiplyScalar(a);face.z=-sz*b;face.normalize()
  }else if(z>BACK-BEND){
   const a=Math.max(0,BEND-gap),b=z-BACK+BEND
   wall=BEND-hypot(a,b)
   face.multiplyScalar(a);face.z=-sz*b;face.normalize()
  }
  // At the rear, roll the entire lower cross section around the back bend.
  if(z>BACK-BEND&&p.y<BEND){
   const side=Math.max(0,x-G+BEND),back=z-BACK+BEND
   const delta=new V(-sx*side,BEND-p.y,-sz*back)
   return [BEND-delta.length(),delta.normalize()]
  }
  const rad=z>L+LIP?netRadius(z):rampRadius(x)
  if(rad>0&&wall<rad&&p.y<rad){
   face.multiplyScalar(rad-wall).addScaledVector(Y,rad-p.y)
   const clearance=rad-face.length()
   face.normalize()
   if(z>L+LIP&&z<L+LIP+10){
    const slope=(netRadius(z+.001)-netRadius(z-.001))*500
    face.z=sz*slope*(1-Math.abs(face.x)-face.y)
    face.normalize()
   }
   return [clearance,face]
  }
  return p.y<wall?[p.y,Y]:[wall,face]
 }
 const opening=x<=G-r&&p.y<=BAR-r
 const radius=p.y>H/2?8:rampRadius(x)
 const dx=x-W+CORNER,dz=z-L+CORNER
 const floor=Math.min(p.y,H-p.y)
 let wall=opening?W-x:Math.min(W-x,L-z)
 let normal=wall===W-x?new V(-sx,0,0):new V(0,0,-sz)
 if(dx>0&&dz>0){
  wall=CORNER-hypot(dx,dz)
  normal.set(-sx*dx,0,-sz*dz).normalize()
 }else if(!opening&&x<G&&p.y<BAR&&z<=L&&z>L-r){
  const side=G-x,top=BAR-p.y,edge=Math.min(side,top)
  wall=hypot(edge,L-z)
  normal.set(side<top?-sx*edge:0,side<top?0:-edge,-sz*(L-z)).normalize()
 }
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
// Crossbar uses 32 uu per unit, Y up and -Z forward. Fennec/Octane dimensions
// and collision margin from thecosmicskye/RocketGPU include/rocketgpu/rocketgpu.h.
export const HALF=new V(84.19941+2.5,36.159073+2.5,118.00738+2.5).divideScalar(64)
export const OFFSET=new V(0,20.754988,-13.87566).divideScalar(32)
export const center=c=>OFFSET.clone().applyQuaternion(c.q).add(c.p)
export const floorHeight=17.01/32
const extents=HALF.toArray()
const axes=c=>[X,Y,Z].map(v=>v.clone().applyQuaternion(c.q))
const span=(axes,n)=>extents.reduce((s,v,i)=>s+v*abs(axes[i].dot(n)),0)
// Separating axes of two oriented boxes, including edge vs edge contacts.
export function overlap(a,b){
 if(a.p.distanceToSquared(b.p)>49)return
 const A=axes(a),B=axes(b),d=center(b).sub(center(a))
 let depth=Infinity,normal
 for(const n of [...A,...B,...A.flatMap(u=>B.map(v=>u.clone().cross(v)))]){
  if(n.lengthSq()<1e-9)continue
  n.normalize()
  const gap=d.dot(n),penetration=span(A,n)+span(B,n)-abs(gap)
  if(penetration<=0)return
  if(penetration<depth){depth=penetration;normal=n.clone().multiplyScalar(gap<0?-1:1)}
 }
 return {depth,normal}
}
// Measured full-lock curvature in inverse uu, RLBot Useful Game Values.
export function curvature(v){
 v=abs(v)
 if(v<500)return .0069-5.84e-6*v
 if(v<1000)return .00561-3.26e-6*v
 if(v<1500)return .0043-1.95e-6*v
 if(v<1750)return .003025-1.1e-6*v
 return .0018-4e-7*v
}
export function throttle(v){
 v=abs(v)
 return v<1400?1600-1440*v/1400:Math.max(0,16*(1410-v))
}
function tires(c,speed,gas,steer,f,n){
 const v=speed*32,hand=c.hand,side=f.clone().cross(n)
 const a=c.boost?1:gas
 const braking=v*a<0,coast=abs(a)<.01
 let accel=throttle(v)*a
 if(braking||coast){
  const stop=braking?3500:525
  const decel=stop*(1-hand)
  accel=-sign(v)*Math.min(decel,abs(v)/dt)
  // Once braking reaches zero, use the remaining tick for drive torque.
  // Otherwise a tiny downhill roll cancels throttle every frame on a ramp.
  if(braking&&abs(v)<decel*dt)accel+=throttle(0)*a*(1-abs(v)/(decel*dt))
 }
 if(c.boost)accel+=2975/3
 const yaw=clamp(-steer*v*curvature(v)*(1+hand*.72),-3.65,3.65)*dt
 const lateral=c.v.dot(side)*Math.exp(-dt*(26-24.2*hand))
 c.v.addScaledVector(side,lateral-c.v.dot(side)).addScaledVector(f,accel*dt/32)
 // Normal grip carries momentum round the arc. Sliding rotates the chassis first.
 c.v.applyAxisAngle(n,yaw*(1-hand)*.89)
 rotate(c,Y,yaw)
 c.travel+=speed*dt
}
// Angular velocity in local axes, based on Sam Mish's aerial control measurements.
function airTurn(c,pitch,steer,roll){
 const w=c.omega
 if(c.pitchLock>0)pitch=0
 w.x-=dt*(12.146*pitch+2.7982*(1-abs(pitch))*w.x)
 w.y-=dt*(8.9196*steer+1.8865*(1-abs(steer))*w.y)
 w.z-=dt*(36.0796*roll+4.4717*w.z)
 w.clampLength(0,5.5)
 const rate=w.length()
 if(rate>1e-7)rotate(c,w.clone().divideScalar(rate),rate*dt)
}
function dodge(c,pitch,side,speed){
 const length=hypot(pitch,side)
 let front=pitch/length,right=side/length
 if(abs(front)<.1)front=0
 if(abs(right)<.1)right=0
 const reverse=front*(abs(speed)<100/32?1:sign(speed))<0
 const ratio=abs(speed)/71.875
 const nose=flat(forward(c)).normalize(),lateral=nose.clone().cross(Y)
 c.v.addScaledVector(nose,front*15.625*(reverse?(1+1.5*ratio)*16/15:1))
 c.v.addScaledVector(lateral,right*15.625*(1+.9*ratio))
 c.axis=new V(-front,0,-right).normalize()
 c.flip=.65;c.pitchLock=.95;c.omega.setScalar(0)
}
function flipStep(c,pitch){
 const t=.65-c.flip
 // Smooth torque onset and release, with opposite pitch cancelling the pitch component.
 const scale=u=>u-Math.sin(2*Math.PI*u)*.085
 const da=2*Math.PI*(scale(Math.min(1,(t+dt)/.65))-scale(t/.65))
 const a=c.axis.clone()
 if(a.x*pitch>0)a.x*=1-abs(pitch)
 const length=a.length()
 if(length>0)rotate(c,a.normalize(),da*length)
 c.omega.copy(a).multiplyScalar(da*length/dt)
 if(t>=.15&&(t<.21||c.v.y<0))c.v.y*=.65
 c.flip=Math.max(0,c.flip-dt)
 if(c.flip<1e-6){c.flip=0;c.omega.setScalar(0)}
}

function rebound(b,step,match){
 let [d,n]=boundary(b.p,R)
 if(d<R){
 b.p.addScaledVector(n,R-d)
 let vn=b.v.dot(n)
 if(vn<0){
 if(vn<-5&&match)match.event('bounce',b,-vn)
 // Contact-point slip gives backspin and topspin different rebounds.
 const normalImpulse=-vn*(vn<-.8?1.6:1)
 const slip=b.v.clone().addScaledVector(n,-vn).addScaledVector(b.spin.clone().cross(n),-R)
 const drag=slip.multiplyScalar(-1/3.5).clampLength(0,.35*normalImpulse)
 b.v.addScaledVector(n,normalImpulse).add(drag)
 b.spin.addScaledVector(n.clone().cross(drag),-2.5/R)
 }
 }
 if(b.p.y<=R+.001&&abs(b.v.y)<.3){
  let scale=Math.max(0,1-.98*step/(b.v.length()||1))
  b.v.multiplyScalar(scale);b.spin.multiplyScalar(scale)
 }
 b.v.clampLength(0,187.5);b.spin.clampLength(0,6);
}
// A short shared forecast includes spin, wall ricochets and rolling friction.
// Sample at 30 Hz and refresh between decisions, never mutating the live ball.
function forecast(m){
 if(m.path&&m.path.ball===m.ball&&m.time-m.path.at<.05&&m.path.v.distanceToSquared(m.ball.v)<9)return m.path
 const b={p:m.ball.p.clone(),v:m.ball.v.clone(),spin:m.ball.spin.clone()}
 const points=[]
 for(let i=1;i<=90;i++){
  b.v.y-=GRAV/30;b.v.multiplyScalar(.97**(1/30));b.p.addScaledVector(b.v,1/30)
  rebound(b,1/30)
  points.push(b.p.clone())
  if(abs(b.p.z)>L+R)break
 }
 return m.path={points,at:m.time,ball:m.ball,v:m.ball.v.clone()}
}
function angleTo(f,x,z){return Math.atan2(f.x*z-f.z*x,f.x*x+f.z*z)}
function intercept(c,points){
 const f=forward(c),speed=Math.max(0,c.v.dot(f))
 let best=Infinity,chosen
 for(let i=0;i<points.length;i++){
  const p=points[i],t=(i+1)/30,x=p.x-c.p.x,z=p.z-c.p.z
  const d=hypot(x,z),angle=abs(angleTo(f,x,z))
  const turn=Math.max(0,angle-.14)*.39
  const travel=Math.max(0,t-turn)
  const pace=Math.min(43+Math.min(26,c.fuel*.85),Math.max(0,speed*Math.cos(angle))+travel*(c.fuel>3?32:18))
  const miss=d-4-travel*pace
  const height=Math.max(0,p.y-Math.max(4,c.p.y+3)-Math.min(10,t*15))
  const cost=Math.max(0,miss)+height*3+t*8+turn*6
  if(cost<best){chosen={p,t,d};best=cost}
  if(miss<=0&&height===0)break
 }
 return chosen
}
function hardBot(m,c){
 const b=m.ball,s=c.team?-1:1,f=forward(c),speed=f.dot(c.v)
 const {points}=forecast(m),hit=intercept(c,points)
 const mate=m.cars.find(a=>a.team===c.team&&a!==c&&!a.demo)
 const foes=m.cars.filter(a=>a.team!==c.team&&!a.demo)
 const danger=points.find(p=>s*p.z>L-6&&abs(p.x)<G+2&&p.y<BAR+1)
 const dist=hypot(c.p.x-b.p.x,c.p.z-b.p.z)
 const nearest=Math.min(...foes.map(a=>a.p.distanceTo(b.p)))
 const pressure=nearest<19
 const behind=(c.p.z-b.p.z)*s
 const late=behind<-3&&dist>7
 const rank=a=>{
  const x=b.p.x-a.p.x,z=b.p.z-a.p.z
  return hypot(x,z)+abs(angleTo(forward(a),x,z))*10+clamp(s*z*1.6,0,55)+Math.max(0,a.p.y-3)
 }
 let support=false
 if(mate){
  const diff=rank(c)-rank(mate)
  let leader=m.chasers[c.team]
  if(!leader||abs(diff)>7)leader=diff<0||diff===0&&m.cars.indexOf(c)<m.cars.indexOf(mate)?c:mate
  // Take over for an idle human instead of waiting behind them.
  if(mate.id&&mate.v.lengthSq()<4&&mate.p.distanceTo(b.p)>12)leader=c
  m.chasers[c.team]=leader
  support=leader!==c
 }
 let aim=hit.p.clone(),guard=false
 if(danger){
  // Cut off the shot while still goal-side. If beaten, race to the crossing.
  if(late||s*hit.p.z>s*c.p.z+3||support)aim.set(clamp(danger.x,-G+1,G-1),danger.y,156*s)
  if(support&&s*c.p.z<s*mate.p.z&&dist>20)aim.x*=.55
 }else if(support||late||pressure&&dist>28&&s*b.p.z>0&&dist>nearest+15&&!mate){
  guard=true
  const line=clamp(Math.max(s*b.p.z,s*aim.z)+(support?90:45),support?75:40,145)
  const lead=clamp(b.p.x+b.v.x*.55,-110,110)
  aim.set(lead*clamp((159-line)/Math.max(15,163-s*b.p.z),.15,.82),0,s*line)
 }else{
  // Set up on the shooting side, then drive through the ball at contact.
  const keeper=foes.reduce((a,v)=>!a||v.p.z*s<a.p.z*s?v:a,null)
  const target=keeper&&s*keeper.p.z<-80?(keeper.p.x>0?-14:14):0
  const offset=flat(aim).sub(new V(target,0,-s*L)).normalize()
  const setup=clamp((hit.d-5)*.32,0,pressure?3:11)
  aim.addScaledVector(offset,setup)
  if(dist<12&&b.p.y<6)aim.lerp(b.p.clone().addScaledVector(b.v,.045),.75)
 }
 aim.x=clamp(aim.x,-124,124);aim.z=clamp(aim.z,-156,156)
 let dir=flat(aim).sub(flat(c.p)),d=dir.length()
 // Collect boost only when it lies on the route to the play.
 if(c.fuel<28&&!danger&&d>25&&dist>24){
  let best=0,pick
  for(const pad of m.pads){
   if(pad.t>0)continue
   const x=pad.p.x-c.p.x,z=pad.p.z-c.p.z,along=(x*dir.x+z*dir.z)/d
   const sideways=abs(x*dir.z-z*dir.x)/d
   const value=(pad.big?9:4)-sideways-along*.028
   if(along>6&&along<Math.min(60,d-11)&&sideways<along*.34&&value>best){best=value;pick=pad}
  }
  if(pick)dir=flat(pick.p).sub(flat(c.p))
 }
 const angle=angleTo(f,dir.x,dir.z),a=abs(angle)
 const reverse=a>2.12&&d<(guard?55:18)&&speed<12
 const steer=clamp((reverse?sign(angle)*Math.PI-angle:angle)*2.65,-1,1)
 const desired=guard?Math.min(68,Math.max(0,(d-1)*2.45)):hit.p.y>7&&hit.t>.5?clamp(d/hit.t,10,69):71
 const cap=Math.min(desired,a>1.45?19:a>.82?27:a>.48?40:72)
 const gas=guard&&d<3?0:reverse?-1:speed>cap+4?-1:1
 const aligned=a<.28
 const boost=aligned&&speed<cap-2&&d>6&&gas>0
 const toward=flat(b.p).sub(flat(c.p)).normalize()
 const closing=Math.max(0,toward.dot(c.v)-toward.dot(b.v))
 const eta=(dist-4)/Math.max(1,closing)
 const high=hit.p.y>5&&hit.p.y<14&&hit.t<.76&&d<38
 const commit=!guard&&behind>-3&&up(c).y>.8&&
  (high&&a<.48&&hit.t<clamp((hit.p.y-3)/12,.15,.74)||dist<16&&eta<.14&&closing>14&&b.p.y<6&&a<.44)
 if(c.ground){
  c.jumpTarget=commit?hit.p.y:0
  return {gas,steer,slide:!reverse&&a>1.06&&speed>15,boost,jump:commit&&!c.prev,nose:0}
 }
 const elevated=c.jumpTarget>5
 const hold=elevated&&c.air<.19
 const dodge=!guard&&!elevated&&eta<.09&&dist<10&&a<.6&&c.air>.065
 const lift=elevated&&c.air>.23&&(c.jumpTarget>8.5&&!!danger||b.p.y>10)
 const jump=hold||!c.prev&&c.jumps===1&&(dodge||lift)
 const pitch=clamp((f.y-(elevated&&c.air<.5?.4:0))*3+c.omega.x*.42,-1,1)
 return {gas:1,steer:jump&&!dodge?0:clamp(angle*1.4+c.omega.y*.45,-1,1),nose:jump?dodge?1:0:pitch,jump,boost:boost&&(!elevated||f.y>.18)}
}

// Enter at high speed, with a short grace period for small steering corrections.
const SUPER=2200/32
function speedState(c){
 const speed=c.v.length()
 if(speed>=SUPER)c.fastTime=.1
 else c.fastTime=speed<2100/32?0:Math.max(0,c.fastTime-dt)
 c.supersonic=c.fastTime>1e-6
}
function canDemo(c,other,normal,side){
 if(!c.supersonic||c.team===other.team)return false
 const f=forward(c)
 return f.dot(c.v)>65&&side*f.dot(normal)>.72&&side*c.v.dot(normal)>45
}
function spawn(c,x,z,fuel){
 c.p.set(x,floorHeight,z);c.q.setFromAxisAngle(Y,c.team?Math.PI:0);c.v.setScalar(0)
 Object.assign(c,{fuel,demo:0,fastTime:0,supersonic:false,resetContact:false,ceiling:0,jumpTarget:0,
  extra:0,omega:new V(),pitchLock:0,hand:0,boostTicks:0,recover:0,hold:0,held:false,
  ground:true,lock:0,flip:0,jumps:0,think:0,input:{},boost:false,slide:false,air:0,prev:false,travel:0,hit:0,steer:0})
}
function respawn(m,c){
 const s=c.team?-1:1
 // Prefer the back corner with the most space around the ball and cars.
 const space=x=>{
  const pos=new V(x,floorHeight,s*119)
  let gap=pos.distanceToSquared(m.ball.p)
  for(const a of m.cars)if(a!==c&&!a.demo)gap=Math.min(gap,pos.distanceToSquared(a.p))
  return gap
 }
 const x=space(72)>space(-72)?72:-72
 spawn(c,x,s*119,m.o.unlimited?100:100/3)
 m.event('respawn',c)
}
// Use the shared chassis wheelbase. Each tire must reach the ball within
// suspension travel, and one continuous touch can only restore one dodge.
function wheelContact(c,local){
 if(c.ground||c.flip>0||local.y>=-HALF.y||c.p.y<R+1)return false
 const farX=abs(local.x)+.98,farZ=abs(local.z)+1.17
 // Use the surface at first contact even if a fast hit penetrates this tick.
 const height=R+HALF.y-.69
 return farX*farX+farZ*farZ+height*height<=(R+.48)**2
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
 const swap=!this.o.free&&this.o.mode!=='duel'&&(this.score[0]+this.score[1])%2
 let slots=[0,0]
 for(let c of this.cars){
 const slot=slots[c.team]++,i=swap?1-slot:slot,s=c.team?-1:1
 c.notice=null
 c.kickAim=i?-4.65*s:0;c.jumpTarget=0
 spawn(c,i?64*s:0,s*(i?80:112),this.o.free||this.o.unlimited?100:100/3)
 if(i&&c.id&&!this.o.free)c.q.setFromAxisAngle(Y,Math.atan2(c.p.x,c.p.z))
 }
 this.ball={p:new V(0,R,0),v:new V(),spin:new V(),q:new Q()}
 // The diagonal spawn is closest. Commit one bot per side until first touch.
 this.kickoff=[0,1].map(team=>this.cars.filter(c=>!c.id&&c.team===team)
  .sort((a,b)=>a.p.lengthSq()-b.p.lengthSq())[0])
 this.chasers=[]
 this.kickoffEnd=this.time+3.5
 this.last=this.before=null;this.won=false;this.phase=this.o.free?'live':'kick';this.wait=3;this.pads.forEach(p=>p.t=0)
 }
 bot(c){
 const k=+this.o.difficulty||0,b=this.ball,s=c.team?-1:1
 if(!this.last&&this.time<this.kickoffEnd&&hypot(b.p.x,b.p.z)<.1&&b.v.lengthSq()<.1){
  if(this.kickoff[c.team]!==c)return {}
  const f=forward(c),dir=flat(b.p).sub(flat(c.p))
  dir.x+=c.kickAim
  const angle=Math.atan2(f.x*dir.z-f.z*dir.x,f.dot(dir))
  return {gas:1,steer:clamp(angle*3,-1,1),boost:true,jump:c.p.lengthSq()<81,nose:0}
 }
 if((c.think-=dt)>0)return c.input
 c.think=[.25,.105,.045][k]
 if(k===2)return c.input=hardBot(this,c)
 const distance=flat(b.p).distanceTo(flat(c.p)),lead=Math.min(distance/57,[.2,.57,1.1][k])
 let aim=b.p.clone().addScaledVector(b.v,lead)
 aim.x=clamp(aim.x,-121,121);aim.z=clamp(aim.z,-152,152)
 let wrong=(c.p.z-b.p.z)*s<-.3
 let mate=this.cars.find(m=>m!==c&&m.team===c.team&&!m.demo)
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
 c.ceiling=Math.max(0,c.ceiling-dt)
 c.prev=!!i.jump;c.steer+=clamp(steer-c.steer,-dt*(steer?9:13),dt*(steer?9:13));c.lock-=dt;c.hit-=dt;c.extra-=dt;c.slide=c.ground&&i.slide
 const pitch=clamp(i.nose??gas,-1,1)
 roll=clamp(roll,-1,1)
 c.hand=clamp(c.hand+(i.slide?5:-2)*dt,0,1)
 c.pitchLock=Math.max(0,c.pitchLock-dt)
 if(i.boost&&!c.boost&&c.fuel>0)c.boostTicks=c.ground?12:4
 c.boost=!!((i.boost||c.boostTicks>0)&&c.fuel>0)
 c.boostTicks=Math.max(0,c.boostTicks-1)
 if(this.o.free||this.o.unlimited)c.fuel=100
 else if(c.boost)c.fuel=Math.max(0,c.fuel-100/3*dt)
 if(c.recover>0){
  c.recover=Math.max(0,c.recover-dt)
  let t=1-c.recover/.36
  c.q.slerpQuaternions(c.from,c.to,t*t*(3-2*t))
  const [clear,face]=boundary(c.p,floorHeight)
  c.p.addScaledVector(face,floorHeight+Math.sin(t*Math.PI)*.8-clear)
  c.ground=!c.recover;c.boost=false;return
 }
 if(c.ground){
 tires(c,speed,gas,c.steer,f,n)
 if(jump){
  c.v.addScaledVector(n,impulse);c.ground=false;c.jumps=1;c.lock=.09
  c.held=true;c.hold=0;c.air=0;this.event('jump',c)
 }
 }else{
 c.air+=dt
 if(!i.jump)c.held=false
 if(jump&&c.ceiling>0&&c.jumps===0&&hypot(pitch,steer+roll)<=.5){
  // A neutral takeoff on contact starts an ordinary two-jump sequence.
  c.v.addScaledVector(n,impulse);c.ceiling=0;c.jumps=1;c.lock=.09
  c.held=true;c.hold=0;c.air=0;this.event('jump',c)
 }else if(jump&&(c.jumps===0||c.jumps===1&&c.air<=1.25+c.hold)){
  c.jumps=2
  const lateral=steer+roll
  if(hypot(pitch,lateral)>.5)dodge(c,pitch,lateral,speed)
  else c.v.addScaledVector(n,impulse)
  this.event('flip',c)
 }
 if(c.flip>0)flipStep(c,pitch)
 else airTurn(c,pitch,steer,roll)
 c.v.addScaledVector(f,dt*((c.boost?3175/3:0)+gas*200/3)/32)
 }
 if(c.jumps===1){
  if(c.air<3*dt)c.v.addScaledVector(n,-325/32*dt)
  if(c.hold<.2-1e-6&&(c.held||c.air<3*dt)){
   c.v.addScaledVector(n,1458.333/32*dt);c.hold+=dt
  }
 }
 c.v.y-=GRAV*dt;c.v.clampLength(0,71.875);c.p.addScaledVector(c.v,dt)
 let [d,normal]=boundary(c.p,floorHeight)
 const contact=n.dot(normal)
 const wheelSide=contact>.65&&normal.y>-.95
 // Maintain tire contact through the floor-to-wall transition even at walking
 // speed. A short suspension reach avoids alternating between air and ground.
 const stick=c.ground&&c.lock<=0&&d<.82&&(normal.y>.6||wheelSide)
 const ceiling=normal.y<=-.95&&contact>.84&&c.lock<=0&&d<(c.ground?.82:floorHeight+.001)
 if(ceiling){
  c.p.addScaledVector(normal,floorHeight-d)
  const vn=c.v.dot(normal)
  if(vn<0||c.ground)c.v.addScaledVector(normal,-vn)
  align(c,new V(0,-1,0))
  c.ground=false;c.jumps=0;c.air=0;c.hold=0;c.held=false;c.flip=0;c.pitchLock=0
  c.omega.setScalar(0);c.lock=.1;c.ceiling=.075
  this.event('reset',c)
 }else if(d<floorHeight||stick){
  c.p.addScaledVector(normal,floorHeight-d)
  const vn=c.v.dot(normal)
  if(stick||vn<0)c.v.addScaledVector(normal,-vn)
  const settled=c.v.length()<7&&normal.y>.08
  if(c.lock<=0&&(normal.y>.6||stick||wheelSide||settled)){
   if(contact<.25&&!stick&&(normal.y>.98||settled)){
    c.from=c.q.clone();c.to=c.q.clone()
    const axis=f.clone().addScaledVector(normal,-f.dot(normal)).normalize()
    if(axis.lengthSq()<.01)axis.copy(Z)
    if(contact<-.999)c.to.premultiply(new Q().setFromAxisAngle(axis,Math.PI))
    else c.to.premultiply(new Q().setFromUnitVectors(n,normal))
    c.recover=.36;c.ground=false;c.v.setScalar(0)
   }else{align(c,normal,contact>.95?1:.2);c.ground=true}
   c.air=0;c.jumps=0;c.flip=0;c.pitchLock=0;c.ceiling=0;c.omega.setScalar(0)
  }else c.ground=false
 }else c.ground=false
 // Keep a sideways chassis out of boards and posts. Ground ride height
 // is set by suspension, while other contacts use projected box extents.
 const mid=center(c)
 const [clear,face]=boundary(mid,Math.max(HALF.x,HALF.z))
 if(clear<2.5&&abs(face.y)<.01&&up(c).dot(face)<.8){
  const depth=span(axes(c),face)-clear
  if(depth>0){
   c.p.addScaledVector(face,depth)
   const incoming=c.v.dot(face)
   if(incoming<0)c.v.addScaledVector(face,-1.12*incoming)
  }
 }
 if(c.p.y<5.15&&c.fuel<100)for(let pad of this.pads)if(!pad.t&&hypot(c.p.x-pad.p.x,c.p.z-pad.p.z)<(pad.big?6.5:4.5)){
 pad.t=pad.big?10:4;c.fuel=pad.big?100:Math.min(100,c.fuel+12);this.event('pad',c)
 }
 }
 notify(c,text,priority=1){
  if(!c.id||this.o.free)return
  if(c.notice&&this.time-c.notice.time<.95&&priority<c.notice.priority)return
  if(c.notice?.text===text&&this.time-c.notice.time<.65)return
  c.notice={text,time:this.time,priority}
 }
 touch(c,n){
 let b=this.ball,s=c.team?-1:1
 let save=b.p.z*s>96&&b.v.z*s>4&&abs(b.p.x+b.v.x*(L*s-b.p.z)/b.v.z)<G
 // Rigid contact with a 6:1 car/ball mass ratio. Include the surface velocity
 // of both rotating bodies, then apply the additional centre-directed impulse.
 const arm=b.p.clone().addScaledVector(n,-R).sub(c.p)
 const relative=c.v.clone().sub(b.v)
 const surface=c.omega.clone().applyQuaternion(c.q).cross(arm).add(relative)
 surface.addScaledVector(b.spin.clone().cross(n),R)
 const closing=surface.dot(n)
 if(closing<=0)return
 const normalSpeed=closing*6/7
 const tangential=surface.addScaledVector(n,-closing).multiplyScalar(1/(3.5+1/6)).clampLength(0,2*normalSpeed)
 const transfer=n.clone().multiplyScalar(normalSpeed).add(tangential)
 b.v.add(transfer);c.v.addScaledVector(transfer,-1/6)
 b.spin.addScaledVector(n.clone().cross(tangential),-2.5/R)
 const speed=Math.min(4600,relative.length()*32)
 if(c.extra<=0&&relative.dot(n)>0&&closing>.02){
  const dir=b.p.clone().sub(c.p),nose=forward(c)
  dir.y*=.35
  dir.addScaledVector(nose,-.35*dir.dot(nose)).normalize()
  const scale=speed<500?.65:speed<2300?.65-(speed-500)/18000:.55-(speed-2300)/9200
  // Blunt the bonus shot impulse when cushioning the ball from below.
  // The rigid contact above still transfers momentum and spin. No attraction.
  let carry=0
  if(!c.ground&&c.flip<=0&&b.p.y>R+.25){
   const soft=clamp((19-closing)/10,0,1)
   const under=clamp((n.y-.08)/.42,0,1)
   const match=clamp((22-relative.length())/10,0,1)
   carry=soft*soft*(3-2*soft)*under*match
  }
  b.v.addScaledVector(dir,scale*speed/32*(1-carry))
  b.v.addScaledVector(n,.11*closing*carry)
  c.extra=2*dt
 }
 b.v.clampLength(0,187.5);b.spin.clampLength(0,6);c.v.clampLength(0,71.875)
 const kick=transfer.length()
 if(c.hit<=0&&kick>1){
 if(save&&b.v.z*s<0){c.stats[2]++;c.stats[4]+=50;this.notify(c,'SAVE  +50',3)}
 if(b.v.z*s<-6&&abs(b.p.x+b.v.x*(-L*s-b.p.z)/b.v.z)<G){c.stats[3]++;c.stats[4]+=10;this.notify(c,'SHOT ON GOAL  +10',2)}
 if(this.last!==c){this.before=this.last;this.last=c}
 c.hit=.2;this.event('hit',c,kick)
 }
 }
 step(inputs=[]){
 if(this.phase==='end')return
 if(this.phase!=='live'){
 if(this.phase==='goal'&&this.wait>2.9){
  for(const c of this.cars){
   c.v.y-=GRAV*dt;c.p.addScaledVector(c.v,dt)
   c.q.multiply(new Q().setFromAxisAngle(c.tumble,dt*5)).normalize()
   const [clear,n]=boundary(c.p,1.5)
   if(clear<1.5){
    c.p.addScaledVector(n,1.5-clear)
    c.v.addScaledVector(n,-1.55*Math.min(0,c.v.dot(n)))
   }
  }
 }
 if((this.wait-=dt)<=0){
 if(this.phase==='kick')this.phase='live'
 else if(this.won)this.phase='end'
 else this.reset()
 }
 return
 }
 this.time+=dt;this.clock=Math.max(0,this.clock-dt)
 this.pads.forEach(p=>p.t=Math.max(0,p.t-dt))
 for(const c of this.cars){
  if(c.demo>0){
   c.demo=Math.max(0,c.demo-dt)
   if(c.demo<1e-6)respawn(this,c)
   continue
  }
  this.drive(c,c.id?inputs[c.id-1]||{}:this.bot(c))
  speedState(c)
 }
 for(let [i,c] of this.cars.entries())for(let a of this.cars.slice(i+1)){
 if(c.demo||a.demo)continue
 const hit=overlap(c,a)
 if(!hit)continue
 const n=hit.normal
 const closing=c.v.clone().sub(a.v).dot(n)
 if(!this.o.free&&closing>6){
  const demoA=canDemo(c,a,n,1),demoC=canDemo(a,c,n,-1)
  if(demoA||demoC){
   for(const victim of [c,a]){
    if(!(victim===a?demoA:demoC))continue
    victim.demo=3;victim.v.setScalar(0)
    victim.boost=victim.slide=victim.supersonic=false
    this.chasers[victim.team]=null
    this.notify(victim===c?a:c,'DEMOLITION')
    this.event('demo',victim)
   }
   continue
  }
 }
 a.p.addScaledVector(n,hit.depth/2);c.p.addScaledVector(n,-hit.depth/2)
 if(closing>0){
  a.v.addScaledVector(n,closing*.88);c.v.addScaledVector(n,-closing*.88)
  if(closing>5)this.event('crash',c)
 }
 }
 const b=this.ball
 // Nearest point on an oriented chassis. At max relative speed a step is shorter than R.
 b.v.y-=GRAV*dt;b.v.multiplyScalar(.97**dt);b.p.addScaledVector(b.v,dt)
 for(let c of this.cars){
  if(c.demo)continue
  if(c.p.distanceToSquared(b.p)>42){c.resetContact=false;continue}
  const local=b.p.clone().sub(center(c)).applyQuaternion(c.q.clone().invert())
  const nearest=local.clone().clamp(HALF.clone().negate(),HALF)
  const normal=local.clone().sub(nearest),distance=normal.length()
  if(distance>R+.15)c.resetContact=false
  if(distance>=R)continue
  if(!c.resetContact&&wheelContact(c,local)){
   c.resetContact=true;c.jumps=0;c.held=false;c.hold=0;c.pitchLock=0
   this.event('reset',c)
  }
  if(distance<1e-6)normal.copy(Y)
  normal.normalize().applyQuaternion(c.q)
  b.p.addScaledVector(normal,R-distance+.001)
  this.touch(c,normal)
 }
 rebound(b,dt,this);b.q.premultiply(new Q().setFromAxisAngle(b.spin.clone().normalize(),b.spin.length()*dt))
 if(abs(b.p.z)>L+R&&abs(b.p.x)<G&&b.p.y<BAR){
 let team=b.p.z<0?0:1,c=this.last
 this.scoringTeam=team;this.assist=null
 this.score[team]++;this.scorer=c?.team===team?c.name:team?'ORANGE':'BLUE'
 if(c?.team===team){
 c.stats[0]++;c.stats[4]+=100
 if(this.before?.team===team){this.assist=this.before;this.before.stats[1]++;this.before.stats[4]+=50}
 }
 this.won=!this.o.free&&(this.ot||+this.o.limit>0&&this.score[team]>=+this.o.limit||!this.clock&&this.score[0]!==this.score[1])
 for(const [i,car] of this.cars.entries()){
  const away=car.p.clone().sub(b.p),distance=away.length()
  away.y=0
  if(away.lengthSq()<.01)away.z=-sign(b.p.z)
  car.v.copy(away.normalize()).multiplyScalar(32+44*Math.exp(-distance/65))
  car.v.y=21+14*Math.exp(-distance/85)
  car.tumble=new V(i%2?1:-1,.35,.7*sign(b.p.z)).normalize()
  car.ground=car.boost=car.slide=false
 }
 this.phase='goal';this.wait=4;this.event('goal',b)
 }else if(!this.clock&&b.p.y<=R+.001){
 if(this.score[0]!==this.score[1])this.phase='end'
 else{this.ot=true;this.clock=Infinity;this.reset()}
 }
 }
}
