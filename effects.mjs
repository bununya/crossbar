import * as T from './three.module.js'
import {V,clamp,R} from './physics.mjs'

// Work in camera space so looking behind never reverses the horizontal cue.
export function arrowPosition(p,cam,w,h,u,banner=false){
 const v=p.clone().applyMatrix4(cam.matrixWorldInverse)
 const half=-v.z*Math.tan(cam.fov*Math.PI/360)
 if(v.z<0&&Math.abs(v.x)<=half*w/h&&Math.abs(v.y)<=half)return null
 const dx=v.x,dy=v.z>=0?Math.max(v.z*.66,1):-v.y
 const top=46*clamp(Math.min(w/1050,h/690),.64,1.85)+(banner?62:21)*u
 const t=Math.min((w*.5-29*u)/(Math.abs(dx)||1e-8),(h*.5-(dy<0?top:37*u))/(Math.abs(dy)||1e-8))
 let x=w*.5+t*dx,y=h*.5+t*dy
 // Clear the boost dial in the lower right.
 const dial=149*clamp(Math.min(w/935,h/615),.58,1.95)
 if(x>w-dial&&y>h-dial)y=h-dial
 return [x,y,Math.atan2(dy,dx)]
}
export function drawArrow(ctx,at,u){
 if(!at)return
 ctx.save();ctx.translate(at[0],at[1]);ctx.rotate(at[2]);ctx.scale(u,u)
 ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#101928ba'
 ctx.fillStyle='#ffcd55';ctx.shadowBlur=5;ctx.shadowColor='#0009'
 ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-9,-10);ctx.lineTo(-4,0);ctx.lineTo(-9,10);ctx.closePath()
 ctx.stroke();ctx.fill();ctx.restore()
}

export function notice(ctx,text,w,h,u,age,duration,team,large=false){
 if(!text||age<0||age>=duration)return
 const fade=Math.min(1,age/.09,(duration-age)/.32)
 const size=(large?25:16)*u
 ctx.save();ctx.translate(w/2,(large?h*.255:46*clamp(Math.min(w/1050,h/690),.64,1.85)+26*u)-size*.45*(1-fade))
 ctx.globalAlpha=.84*fade
 ctx.font='italic 800 '+size+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 const width=Math.min(w*.84,ctx.measureText(text).width+size*2)
 const tint=team===1?'#ffa557':'#79ceff'
 const g=ctx.createLinearGradient(-width/2,0,width/2,0)
 for(const x of [0,.24,.76,1])g.addColorStop(x,x===0||x===1?'#06132600':'#061326a8')
 ctx.fillStyle=g;ctx.fillRect(-width/2,-size*.85,width,size*1.7)
 ctx.fillStyle=tint;ctx.fillRect(-size*1.15,size*.8,2.3*size,2*u)
 ctx.fillStyle='#fff4cf';ctx.shadowColor='#020e23';ctx.shadowBlur=4
 ctx.fillText(text,0,0,width-size);ctx.restore()
}

// A single tapered mesh follows the last fraction of a second of flight.
// Store distance-spaced samples so the length is independent of display FPS.
export function ballTrail(scene){
 const count=28,sides=8,points=Array.from({length:count},()=>new V())
 const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(count*sides*3),3)
 const colors=[],indices=[]
 for(let i=0;i<count;i++)for(let j=0;j<sides;j++){
  const a=i*sides+j,b=i*sides+(j+1)%sides
  if(i)indices.push(a-sides,b-sides,a,a,b-sides,b)
  colors.push(1,1,1,(1-i/(count-1))**1.45)
 }
 geo.setIndex(indices);geo.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
 const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
 mat.forceSinglePass=true
 const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh)
 const axis=new V(),side=new V(),up=new V(),offset=new V()
 let n=0
 return (b,team,cut)=>{
  const speed=b.v.length(),power=clamp((speed-38)/48,0,1)
  if(cut||!power||n&&points[0].distanceTo(b.p)>26){mesh.visible=false;n=0;return}
  if(!n){points[0].copy(b.p);points[1].copy(b.p);n=2}
  while(points[1].distanceTo(b.p)>=1.2){
   n=Math.min(count,n+1)
   for(let i=n-1;i>1;i--)points[i].copy(points[i-1])
   points[1].lerp(b.p,1.2/points[1].distanceTo(b.p))
  }
  points[0].copy(b.p)
  mat.color.set(team===0?'#3daaff':team===1?'#ff9134':'#c9edff')
  mat.opacity=.12+.23*power
  const length=speed*.145
  let d=0,k=0
  for(let i=0;i<n;i++){
   if(i)d+=points[i].distanceTo(points[i-1])
   axis.subVectors(points[Math.max(0,i-1)],points[Math.min(i+1,n-1)])
   if(axis.lengthSq()<.0001)axis.copy(b.v)
   axis.normalize()
   if(!i||Math.abs(axis.dot(up))>.99){
    if(Math.abs(axis.y)>.99)up.set(1,0,0);else up.set(0,1,0)
   }
   side.crossVectors(axis,up).normalize();up.crossVectors(side,axis)
   const radius=R*.52*power*(1-Math.min(1,d/length))*(1-i/(n-1))
   for(let j=0;j<sides;j++){
    const a=j*2*Math.PI/sides
    offset.copy(points[i]).addScaledVector(side,Math.cos(a)*radius).addScaledVector(up,Math.sin(a)*radius)
    pos.setXYZ(i*sides+j,offset.x,offset.y,offset.z)
   }
   k=i
   if(d>=length)break
  }
  geo.setDrawRange(0,k*sides*6);pos.needsUpdate=true;mesh.visible=d>R*.8
 }
}

// Reuse one pool per arena. Each impact has its own world-space origin.
export function demolitionFX(scene,quality){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96
 const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48)
 g.addColorStop(0,'#fff');g.addColorStop(.42,'#ffffffcf');g.addColorStop(1,'#ffffff00')
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96)
 const map=new T.CanvasTexture(canvas)
 const pools=Array.from({length:4},()=>{
  const root=new T.Group();scene.add(root);root.visible=false
  const clouds=Array.from({length:7+quality*4},(_,i)=>{
   const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,blending:i%2?T.NormalBlending:T.AdditiveBlending}))
   sprite.renderOrder=i%2?2:3
   root.add(sprite)
   return {sprite,dir:new V()}
  })
  const wave=new T.Mesh(new T.RingGeometry(.94,1,40),new T.MeshBasicMaterial({color:0xffdb89,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  wave.rotation.x=-Math.PI/2;root.add(wave)
  return {root,clouds,wave,age:2}
 })
 let cursor=0
 return {
  fire(p){
   const pool=pools[cursor++%pools.length]
   pool.root.position.copy(p);pool.age=0;pool.root.visible=true
   pool.clouds.forEach(({dir},i)=>{
    dir.randomDirection().multiplyScalar(i?3+Math.random()*4:0);dir.y=Math.abs(dir.y)*.75
   })
  },
  step(dt,clear){
   for(const pool of pools){
    const {root,clouds,wave}=pool
    if(!root.visible)continue
    const t=pool.age+=dt
    if(clear||t>1.1){root.visible=false;continue}
    wave.scale.setScalar(1+17*(1-Math.exp(-5*t)));wave.material.opacity=Math.max(0,.85-t*2.4)
    clouds.forEach(({sprite,dir},i)=>{
     const smoke=i%2,life=smoke?1.1:i?.46:.26
     sprite.visible=t<life
     if(!sprite.visible)return
     const k=t/life
     sprite.position.copy(dir).multiplyScalar(1-Math.exp(-7*t));sprite.position.y+=t*(smoke?6:2)
     sprite.scale.setScalar(i?4+8*Math.sqrt(k):13+9*k)
     sprite.material.color.set(smoke?0x202638:i?0xff5711:0xffecac)
     sprite.material.opacity=smoke?Math.sin(Math.PI*Math.sqrt(k))*.72:(1-k)**1.6
    })
   }
  }
 }
}

// Visual suspension only. Keep contact points and gameplay collision boxes unchanged.
export function suspension(a,c,dt,reset=false){
 const velocity=a.userData.localVelocity??=new V()
 const q=a.userData.inverse??=new T.Quaternion()
 velocity.copy(c.v).applyQuaternion(q.copy(c.q).invert())
 const speed=-velocity.z
 if(reset||!a.userData.springs)a.userData.springs={speed,ground:c.ground,vy:velocity.y,drop:0,compression:0,rate:0,roll:0,pitch:0,steer:0}
 const s=a.userData.springs
 if(dt>0){
  const response=1-Math.exp(-12*dt)
  if(c.ground&&!s.ground)s.rate=-clamp(-s.vy*.088,.4,3.1)
  const pitch=c.ground?clamp((speed-s.speed)/dt*.00078,-.047,.037):0
  const roll=c.ground?-c.steer*clamp(Math.abs(speed)/45,0,1)*.058:0
  s.pitch+=(pitch-s.pitch)*response;s.roll+=(roll-s.roll)*response
  s.steer+=(c.steer-s.steer)*(1-Math.exp(-24*dt))
  s.drop+=((c.ground?0:.09)-s.drop)*response
  const step=Math.min(.1,dt),n=Math.ceil(step*120),h=step/n
  for(let i=0;i<n;i++){
   s.rate+=(-335*s.compression-22*s.rate)*h
   s.compression=clamp(s.compression+s.rate*h,-.085,.04)
  }
  s.speed=speed;s.vy=velocity.y;s.ground=c.ground
 }
 a.body.position.y=s.compression+s.drop*.18
 a.body.rotation.set(s.pitch,0,s.roll)
 for(const w of a.wheels){
  w.position.y=w.userData.ride-s.drop
  w.rotation.order='YXZ'
  w.rotation.x=-c.travel/(w.userData.radius*a.scale.y)
  w.rotation.y=w.position.z<0?-s.steer*.445:0
 }
}
