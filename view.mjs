import {arrowPosition,drawArrow,notice,ballTrail,demolitionFX,suspension} from './effects.mjs'
let flight,demolitions
import * as T from './three.module.js'
import {car,cosmetic,football,stadium,mesh,teams,PI} from './models.mjs'
import {R,HALF,OFFSET,center,floorHeight,V,forward,clamp,boundary} from './physics.mjs'
const renderer=new T.WebGLRenderer({powerPreference:'high-performance'})
document.body.prepend(renderer.domElement)
const hud=document.querySelector('#hud'),ctx=hud.getContext('2d')
let scene,ball,cars,pads,ring,particles=[],cams,shadows=[],target,config,game
let screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
let fx=new T.ShaderMaterial({uniforms:{img:{},depth:{},px:{value:new T.Vector2()},aa:{},bloom:{},ao:{},blur:{}},
vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
fragmentShader:`varying vec2 v;
uniform sampler2D img,depth;
uniform vec2 px;
uniform float aa,bloom,ao,blur;
float lum(vec3 a){return dot(a,vec3(.299,.587,.114));}
void main(){
 vec3 c=texture2D(img,v).rgb;
 vec2 x=vec2(px.x,0.),y=vec2(0.,px.y);
 if(aa>0.){
 float a=lum(texture2D(img,v-x-y).rgb),b=lum(texture2D(img,v+x-y).rgb),d=lum(texture2D(img,v-x+y).rgb),e=lum(texture2D(img,v+x+y).rgb);
 vec2 dir=vec2(d+e-a-b,a+d-b-e);
 dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.03*(a+b+d+e)+.002),-5.,5.)*px;
 vec3 f=.5*(texture2D(img,v-dir*.166).rgb+texture2D(img,v+dir*.166).rgb);
 if(aa>1.)f=.5*f+.25*(texture2D(img,v-dir*.5).rgb+texture2D(img,v+dir*.5).rgb);
 c=mix(c,f,.78);}
 float z=texture2D(depth,v).x;
 if(ao>0.||bloom>0.)for(int i=0;i<8;i++){
 vec2 off=vec2(cos(float(i)*.7854),sin(float(i)*.7854))*px;
 if(bloom>0.)c+=max(vec3(0.),texture2D(img,v+off*5.).rgb-.87)*.03*bloom;
 if(ao>0.){float gap=z-texture2D(depth,v+off*4.).x;c*=1.-.028*smoothstep(.00004,.0006,gap)*(1.-smoothstep(.001,.012,gap));}
 }
 if(blur>0.)c=mix(c,texture2D(img,v+(v-.5)*.016).rgb,blur*.4);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`})
mesh(screen,new T.PlaneGeometry(2,2),fx)
export function resize(){
 if(!config)return
 let s=Math.min(devicePixelRatio,config.res/innerWidth)*config.scale/100
 hud.width=innerWidth;hud.height=innerHeight
 let w=Math.round(innerWidth*s/2)*2,h=Math.round(innerHeight*s/2)*2
 renderer.setSize(w,h,false);target?.dispose()
 target=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h)})
 fx.uniforms.img.value=target.texture;fx.uniforms.depth.value=target.depthTexture;fx.uniforms.px.value.set(1/w,1/h)
}
window.addEventListener('resize',resize)
export let orbit=0
export function rotate(n,angle){orbit=angle==null?orbit+n:angle-.79}
function label(txt,x,y,size,color='white',bg=false){
 ctx.font='italic 900 '+size+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 if(bg){let w=ctx.measureText(txt).width+18;ctx.fillStyle='#081727da';ctx.fillRect(x-w/2,y-size*.79,w,size*1.58)}
 ctx.shadowColor='#041222ad';ctx.shadowBlur=4;ctx.fillStyle=color;ctx.fillText(txt,x,y);ctx.shadowBlur=0
}
function nameplates(m,cam,own,w,h,u,b,bx,by,back){
 const radius=back?0:R*h/(2*Math.tan(cam.fov*PI/360)*Math.max(1,cam.position.distanceTo(b.p)))
 const occupied=[]
 ctx.save()
 for(const [k,a] of cars.entries()){
  if(k===own||!a.visible)continue
  const dist=cam.position.distanceTo(a.position)
  const fade=clamp((dist-18)/130,0,1)
  const size=Math.max(8,(11-3*fade)*u)
  const [x,top,behind]=project(a.position.clone().add(new V(0,1.6,0)),cam,w,h)
  const y=top-size*.95
  if(behind||x<0||x>w||y<0||y>h)continue
  const c=m.cars[k]
  ctx.font='700 '+size+'px "Segoe UI", Arial, sans-serif'
  const half=ctx.measureText(c.name).width/2+size*.42
  const clearance=back?100:Math.hypot(Math.max(0,Math.abs(x-bx)-half),Math.max(0,Math.abs(y-by)-size*.68))-radius
  if(clearance<=0||occupied.some(r=>Math.abs(x-r.x)<half+r.half&&Math.abs(y-r.y)<size*1.55))continue
  occupied.push({x,y,half})
  ctx.globalAlpha=(.92-.57*fade)*clamp(clearance/(size*1.65),0,1)
  ctx.fillStyle='#061322ba';ctx.beginPath();ctx.roundRect(x-half,y-size*.69,half*2,size*1.38,size*.31);ctx.fill()
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=c.team?'#ffb16e':'#81c6ff'
  ctx.fillText(c.name,x,y+.5)
 }
 ctx.restore()
}
// Two tapered ribbons per car, sharing one dynamic mesh and draw call.
function speedTrails(car){
 const geo=new T.BufferGeometry(),positions=new T.BufferAttribute(new Float32Array(24*3),3)
 const indices=[],colors=[]
 for(const base of [0,12])for(let j=0;j<6;j++){
  const k=base+j*2,t=1-j/5
  colors.push(t,t,t,t,t,t)
  if(j)indices.push(k-2,k-1,k,k,k-1,k+1)
 }
 geo.setAttribute('position',positions.setUsage(T.DynamicDrawUsage))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices)
 const ribbon=mesh(scene,geo,new T.MeshBasicMaterial({color:car.ribbon,vertexColors:true,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,opacity:.83,depthWrite:false}))
 ribbon.frustumCulled=false;ribbon.visible=false
 const path=[],offset=new V(),point=new V()
 return (active,delta)=>{
  if(!active){path.length=0;ribbon.visible=false;return}
  if(delta>0){
   path.unshift({p:car.position.clone(),q:car.quaternion.clone(),age:0})
   for(let j=1;j<path.length;j++)path[j].age+=delta
   while(path.length>2&&path.at(-2).age>.115)path.pop()
  }
  ribbon.visible=path.length>1
  if(!ribbon.visible)return
  for(let j=0;j<6;j++){
   const time=Math.min(path.at(-1).age,j*.023)
   let n=1
   while(n<path.length-1&&path[n].age<time)n++
   const a=path[n-1],b=path[n],mix=(time-a.age)/(b.age-a.age)
   for(let side=0;side<2;side++)for(let edge=0;edge<2;edge++){
    const x=side?1.04:-1.04,y=-.2+(edge?1:-1)*(.12-j*.02)
    point.set(x,y,1.4).applyQuaternion(a.q).add(a.p)
    offset.set(x,y,1.4).applyQuaternion(b.q).add(b.p)
    point.lerp(offset,mix)
    positions.setXYZ(side*12+2*j+edge,point.x,point.y,point.z)
   }
  }
  positions.needsUpdate=true
 }
}
let trails=[]
let boxes=[],sphereLines
function buildOverlay(m){
 boxes=[];sphereLines=null
 if(!config.hitboxes)return
 function line(geometry,color){
  const mat=new T.LineBasicMaterial({color,transparent:true,opacity:.94,depthTest:false,depthWrite:false,fog:false})
  const wire=new T.LineSegments(geometry,mat)
  wire.renderOrder=1000;scene.add(wire)
  return wire
 }
 const cube=new T.BoxGeometry(HALF.x*2,HALF.y*2,HALF.z*2)
 const edges=new T.EdgesGeometry(cube);cube.dispose()
 boxes=m.cars.map(()=>line(edges,0xffed52))
 const vertices=[]
 for(let axis=0;axis<3;axis++)for(let j=0;j<64;j++)for(let step=0;step<2;step++){
  const p=[0,0,0],angle=(j+step)*PI/32
  p[(axis+1)%3]=Math.cos(angle)*R;p[(axis+2)%3]=Math.sin(angle)*R
  vertices.push(...p)
 }
 sphereLines=line(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3)),0x73ffff)
}

// Generate the catalogue images once, using the actual garage meshes.
const previews=new Map()
function releaseCar(a){
 a.traverse(o=>{
  if(!o.isMesh)return
  o.geometry.dispose()
  if(o.material.userData.owned){o.material.map?.dispose();o.material.dispose()}
 })
}
export function catalogue(key,look,options,team){
 const sample={wheel:look.rim,topper:[look.cap,look.trim],finish:look.paint,decal:look.trim,saved:options}
 const signature=JSON.stringify([key,team,sample[key]??{...look,[key]:null}])
 if(previews.has(signature))return previews.get(signature)
 const photos=[]
 const studio=new T.Scene(),cam=new T.OrthographicCamera(-3.1,3.1,1.55,-1.55,.01,50)
 const light=new T.DirectionalLight(0xfff2db,2.65)
 light.position.set(5,7,-3);studio.add(light,new T.HemisphereLight(0xeaf5ff,0x9ca2bd,2.3))
 cam.position.set(6,3.3,-8);cam.lookAt(0,.24,0)
 if(key==='wheel'){cam.position.set(6,1,-1);cam.lookAt(0,0,0);cam.zoom=2.24}
 if(key==='decal'){cam.position.set(0,0,6);cam.lookAt(0,0,0);cam.zoom=2.34}
 if(key==='topper'){cam.position.set(2,2.8,-6);cam.lookAt(0,0,0);cam.zoom=2.95}
 if(key==='finish'){cam.lookAt(0,0,0);cam.zoom=2.4;studio.environment=scene?.environment||null;studio.environmentIntensity=.84}
 cam.updateProjectionMatrix()
 const w=240,h=120,rt=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace})
 const last=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),old=renderer.getClearColor(new T.Color())
 const pixels=new Uint8Array(w*h*4),cv=document.createElement('canvas')
 cv.width=w;cv.height=h
 const ctx=cv.getContext('2d'),frame=ctx.createImageData(w,h)
 renderer.setRenderTarget(rt);renderer.setClearColor(0x11243c,1)
 try{
  for(let i=0;i<options.length;i++){
   const spec=key==='saved'?options[i]:{...look,[key]:i}
   if(!spec){photos.push('');continue}
   if(key==='model'){spec.topper=0;spec.decal=0}
   if(key==='wheel')spec.rim=['#bcccd5','#e3a958','#435672'][i]||look.rim
   const a=key==='model'||key==='saved'?car(spec,team):cosmetic(key,spec)
   if(key==='topper'&&i)a.position.sub(new T.Box3().setFromObject(a).getCenter(new V()))
   for(const jet of a.jets||[])jet.visible=false
   studio.add(a);renderer.render(studio,cam)
   renderer.readRenderTargetPixels(rt,0,0,w,h,pixels)
   for(let y=0;y<h;y++)frame.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4)
   ctx.putImageData(frame,0,0)
   if(!i&&(key==='topper'||key==='decal')){
    ctx.strokeStyle='#8da5be';ctx.lineWidth=5
    ctx.beginPath();ctx.arc(120,60,32,0,2*PI);ctx.moveTo(97,83);ctx.lineTo(143,37);ctx.stroke()
   }
   photos.push(cv.toDataURL())
   studio.remove(a);releaseCar(a)
  }
 }finally{renderer.setClearColor(old,alpha);renderer.setRenderTarget(last);rt.dispose()}
 if(previews.size>=12)previews.delete(previews.keys().next().value)
 previews.set(signature,photos)
 return photos
}
export function updatePreview(look,team,colorOnly=false){
 if(!game||game.cars.length!==1)return
 if(colorOnly){
  for(const [key,materials] of Object.entries(cars[0].paints))
   for(const m of materials)m.color.set(look[key])
 }else{
  const old=cars[0]
  cars[0]=car(look,team);scene.remove(old);releaseCar(old);scene.add(cars[0])
  game.cars[0].team=team
 }
}

export function build(m,o,looks){
 if(scene){scene.traverse(a=>{a.geometry?.dispose();if(a.material){a.material.map?.dispose();a.material.dispose()}a.shadow?.dispose()});scene.environment?.dispose()}
 scene=new T.Scene();blast=null;config=o;game=m;particles=[];shadows=[];orbit=0
 renderer.shadowMap.enabled=!!o.shadows;renderer.shadowMap.type=T.PCFShadowMap
 stadium(scene,o);grass=scene.getObjectByName('Grass');initTracks();buildOverlay(m)
 if(o.reflections){
 let a=document.createElement('canvas');a.width=(o.reflections||1)*256;a.height=a.width/2
 let c=a.getContext('2d'),grad=c.createLinearGradient(0,0,0,a.height)
 ;['#395f96','#e0f2ff','#122139','#273934'].forEach((s,i)=>grad.addColorStop([0,.47,.51,1][i],s))
 c.fillStyle=grad;c.fillRect(0,0,a.width,a.height)
 c.fillStyle='#ffffff'
 for(let x=0;x<a.width;x+=a.width/6)c.fillRect(x,a.height*.21,a.width*.12,a.height*.09)
 c.fillStyle='#192238'
 for(let x=0;x<a.width;x+=a.width/4)c.fillRect(x,a.height*.34,a.width*.083,a.height*.12)
 let t=new T.CanvasTexture(a);t.mapping=T.EquirectangularReflectionMapping;scene.environment=t;scene.environmentIntensity=.64
 }
 cars=m.cars.map(c=>{let a=car(c.id?looks[c.id-1]:{...looks[0],paint:teams[c.team],model:c.team?8:6,trail:teams[c.team]},c.team);scene.add(a);return a})
 trails=cars.map(speedTrails)
 ball=football();scene.add(ball)
 flight=ballTrail(scene);demolitions=demolitionFX(scene,o.particles)
 for(let i=0;i<=cars.length;i++){
 let a=mesh(scene,new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x051728,transparent:true,opacity:.34,depthWrite:false}));a.rotation.x=-PI/2;shadows.push(a)
 }
 ring=mesh(scene,new T.RingGeometry(3.12,3.26,36),new T.MeshBasicMaterial({color:0xfffbee}));ring.rotation.x=-PI/2
 const halo=document.createElement('canvas');halo.width=halo.height=96
 const brush=halo.getContext('2d'),gradient=brush.createRadialGradient(48,48,0,48,48,48)
 gradient.addColorStop(0,'#ffb33c60');gradient.addColorStop(.43,'#ffc45a');gradient.addColorStop(1,'#ff9b1800')
 brush.fillStyle=gradient;brush.fillRect(0,0,96,96)
 const glowMap=new T.CanvasTexture(halo);glowMap.colorSpace=T.SRGBColorSpace
 pads=m.pads.map(p=>{
 let r=p.big?3.1:1.68,t=mesh(scene,new T.RingGeometry(r*.62,r,20),new T.MeshBasicMaterial({color:0xffc248}),p.p.x,.19,p.p.z);t.rotation.x=-PI/2
 t.glow=mesh(t,new T.PlaneGeometry(r*3.7,r*3.7),new T.MeshBasicMaterial({map:glowMap,transparent:true,blending:T.AdditiveBlending,depthWrite:false}),0,0,.01)
 if(p.big)t.gem=mesh(t,new T.OctahedronGeometry(1.1),new T.MeshBasicMaterial({color:0xffcc43}),0,0,.85)
 return t})
 cams=[0,1].map(()=>new T.PerspectiveCamera(65,1,.09,900))
 resize()
}
let tracks,cursor,previous,meters,scorePulse,lastScore
function initTracks(){
 tracks=mesh(scene,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x102126,transparent:true,opacity:.55,depthWrite:false}))
 scene.remove(tracks)
 tracks=new T.InstancedMesh(tracks.geometry,tracks.material,600)
 tracks.frustumCulled=false;tracks.count=0;scene.add(tracks)
 previous=new Map();cursor=0;meters=[];scorePulse=[0,0];lastScore=[0,0]
}
function skid(c){
 if(!c.slide||!c.ground||c.p.y>.69||c.v.length()<4){previous.delete(c);return}
 const f=forward(c),side=f.clone().cross(new V(0,1,0)),last=previous.get(c)
 const axle=c.p.clone().addScaledVector(f,-.86)
 if(last&&last[0].distanceTo(axle)<.25)return
 if(last&&last[0].distanceTo(axle)<9)for(let s of [-1.12,1.12]){
  const a=last[0].clone().addScaledVector(last[1],s),b=axle.clone().addScaledVector(side,s)
  const strip=new T.Object3D()
  strip.position.lerpVectors(a,b,.5);strip.position.y=.033
  strip.rotation.order='YXZ';strip.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);strip.rotation.x=-PI/2
  strip.scale.set(.315,a.distanceTo(b)+.085,1);strip.updateMatrix()
  tracks.setMatrixAt(cursor,strip.matrix);cursor=(cursor+1)%600
  tracks.count=Math.min(600,tracks.count+1);tracks.instanceMatrix.needsUpdate=true
 }
 previous.set(c,[axle,side])
}
function digits(text,x,y,size,color='#fff',weight=600){
 ctx.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif'
 ctx.textAlign='left';ctx.textBaseline='alphabetic'
 const m=ctx.measureText(text)
 ctx.fillStyle=color
 ctx.fillText(text,x+(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
}
function overlay(m,c,i,w,h,clock,delta){
 // Scale with each viewport so the score stays compact in horizontal splits.
 const scale=clamp(Math.min(w/1050,h/690),.64,1.85)
 ctx.save();ctx.translate(w/2,0);ctx.scale(scale,scale)
 const bar=ctx.createLinearGradient(0,0,0,45)
 bar.addColorStop(0,'#030a16ed');bar.addColorStop(1,'#061323ba')
 ctx.fillStyle=bar;ctx.fillRect(-51,0,102,43)
 ctx.fillStyle='#ffffff44';ctx.fillRect(-51,42,102,1)
 digits(clock,0,21,clock.length>4?25:29,'#fff',500)
 for(let j=0;j<2;j++){
  const dir=j?1:-1,pulse=scorePulse[j]
  const wash=ctx.createLinearGradient(0,0,0,46)
  wash.addColorStop(0,j?'#cf5206':'#0a4ab9')
  wash.addColorStop(.93,teams[j]);wash.addColorStop(1,j?'#ffbe66':'#70ceff')
  ctx.beginPath();ctx.moveTo(dir*51,0);ctx.lineTo(dir*104,0)
  ctx.lineTo(dir*98,40);ctx.quadraticCurveTo(dir*97,46,dir*92,46)
  ctx.lineTo(dir*51,46);ctx.closePath()
  ctx.fillStyle=wash;ctx.fill()
  if(pulse){ctx.globalAlpha=.32*pulse;ctx.fillStyle='#fff';ctx.fill();ctx.globalAlpha=1}
  const score=String(m.score[j])
  digits(score,dir*75,22,(score.length===1?33:score.length===2?25:18)*(1+.11*pulse))
 }
 ctx.restore()
 if(!c)return
 const a=meters[i]??={level:c.fuel,prev:c.fuel,flash:0}
 if(c.fuel>a.prev)a.flash=1
 a.prev=c.fuel;a.flash=Math.max(0,a.flash-delta*2.7)
 a.level+=(c.fuel-a.level)*(1-Math.exp(-delta*(c.fuel>a.level?11:32)))
 const k=clamp(Math.min(w/935,h/615),.58,1.95)
 ctx.save();ctx.translate(w-83*k,h-82*k);ctx.scale(k,k)
 const face=ctx.createRadialGradient(0,0,5,0,0,59)
 face.addColorStop(0,'#0814209c');face.addColorStop(.74,'#07111dd6');face.addColorStop(1,'#261a0ae0')
 ctx.fillStyle=face;ctx.beginPath();ctx.arc(0,0,59,0,2*PI);ctx.fill()
 const start=PI*.74,sweep=PI*1.52
 const arc=(r,lo,hi,width,paint)=>{
  if(hi<=lo)return
  ctx.beginPath();ctx.arc(0,0,r,start+sweep*lo,start+sweep*hi)
  ctx.lineWidth=width;ctx.strokeStyle=paint;ctx.stroke()
 }
 const warm=ctx.createLinearGradient(-53,20,50,-20)
 warm.addColorStop(0,'#ff7415');warm.addColorStop(.5,'#ffac22');warm.addColorStop(1,'#ffe391')
 const fill=clamp(a.level/100,0,1)
 arc(58,0,1,1.4,'#ffc36999')
 arc(50,0,1,10,'#ffffff24')
 arc(50,0,fill,10,warm)
 for(let j=1;j<20;j++){
  const x=j/20
  arc(50,x-.0025,x+.0025,11,'#100f19b8')
 }
 arc(42,0,1,1,'#ffffff42')
 arc(42,0,fill,1.6,'#fff1b7')
 if(a.flash){ctx.globalAlpha=a.flash;arc(60+(1-a.flash)*5,0,1,2,'#ffe694');ctx.globalAlpha=1}
 digits(Math.round(a.level),0,-2,36+2*a.flash,fill<.1?'#ff9851':'#ffda89',500)
 digits('BOOST',0,29,10,'#ffbe54',700)
 ctx.restore()
}

let grass
function animatePads(m,t){
 pads.forEach((a,i)=>{
  const k=m.pads[i].t
  a.visible=k<.25
  if(!a.visible)return
  const fade=Math.max(.01,1-k*4)
  a.scale.setScalar(fade)
  a.glow.material.opacity=.36*fade
  if(a.gem)a.gem.position.z=1.6+.12*Math.sin(3*t)
 })
}
let shake=0
const bits=new T.BoxGeometry(.12,.12,.27)
let blast
function explode(p){
 const tint=teams[p.z<0?0:1],count=64*(config.particles+1)
 const light=color=>new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
 const core=mesh(scene,new T.SphereGeometry(1,24,16),light(0xfff4db))
 const wave=mesh(scene,new T.RingGeometry(.955,1,72),light(tint))
 const sparks=new T.InstancedMesh(bits,light(0xffffff),count)
 sparks.frustumCulled=false;scene.add(sparks)
 const velocities=[]
 for(let i=0;i<count;i++){
  const v=new V().randomDirection()
  v.z=-Math.sign(p.z)*Math.abs(v.z)
  v.y=Math.abs(v.y)*.84
  velocities.push(v.multiplyScalar(14+Math.random()*49))
  sparks.setColorAt(i,new T.Color(i%5?tint:0xfff5dd))
 }
 for(const a of [core,wave,sparks])a.position.copy(p)
 blast={core,wave,sparks,velocities,dummy:new T.Object3D()}
}
function animateBlast(m){
 if(!blast)return
 const {core,wave,sparks,velocities,dummy}=blast,t=4-m.wait
 if(m.phase!=='goal'||t>=1.1){
  scene.remove(core,wave,sparks)
  core.geometry.dispose();wave.geometry.dispose();sparks.dispose()
  for(const a of [core,wave,sparks])a.material.dispose()
  blast=null;return
 }
 core.scale.setScalar(2.9+10*(1-Math.exp(-6*t)))
 core.material.opacity=.88*Math.max(0,1-t*2.4)**2
 wave.position.z=Math.sign(m.ball.p.z)*(159-20*t)
 wave.scale.setScalar(3+42*t);wave.material.opacity=Math.max(0,1-t*1.35)
 sparks.material.opacity=1-t/1.1
 for(const [i,v] of velocities.entries()){
  dummy.position.copy(v).multiplyScalar(t*(1-.29*t))
  dummy.position.y-=10*t*t
  dummy.quaternion.setFromUnitVectors(axisZ,dirScratch.copy(v).normalize())
  dummy.scale.set(1.6,1.6,3+v.length()*.13);dummy.updateMatrix()
  sparks.setMatrixAt(i,dummy.matrix)
 }
 sparks.instanceMatrix.needsUpdate=true
}
const axisZ=new V(0,0,1),dirScratch=new V()
export function burst(type,c){
 if(type==='goal'){shake=.85;explode(c.p);return}
 if(type==='demo'||type==='reset'||type==='respawn'){
  const demo=type==='demo'
  if(demo){shake=.48;demolitions.fire(c.p)}
  const count=demo?20+config.particles*10:8
  for(let i=0;i<count;i++){
   const part=mesh(scene,bits,demo?(i%3?0xffb434:0xfff5c7):0x83edff)
   part.position.copy(c.p);part.v=new V().randomDirection().multiplyScalar((demo?23:5)*(.5+Math.random()))
   part.v.y=Math.abs(part.v.y)+2;part.life=demo?.55:.23
   if(demo){
    part.scale.set(.68,.68,4+Math.random()*8)
    part.quaternion.setFromUnitVectors(new V(0,0,1),part.v.clone().normalize())
    part.spark=true
   }else part.scale.setScalar(1.25)
   particles.push(part)
  }
  return
 }
 if(type==='hit')shake=.26
 if(type!=='hit'&&type!=='jet')return
 for(let i=0;i<(type==='jet'?1:4)*(1+config.particles);i++){
 let o=mesh(scene,bits,type==='jet'?cars[game.cars.indexOf(c)].jets[0].material:0xffcb45)
 o.position.copy(c.p);o.v=new V(Math.random()-.5,Math.random(),Math.random()-.5).multiplyScalar(5)
 if(type==='jet'){o.position.addScaledVector(forward(c),-2);o.v.addScaledVector(forward(c),-6)}
 o.life=.34;particles.push(o)
 }
}
function project(p,cam,w,h){
 let t=p.clone().project(cam);return [(1+t.x)*w/2,(1-t.y)*h/2,t.z>1||t.z<0]
}
// Playback has its own camera and clock. Seeking never advances the simulation.
export function replayCamera(pb,cam,keys,delta){
 const m=pb.match,b=m.ball.p,mode=pb.camera,eye=cam.position
 const previousEye=eye.clone()
 const focus=b.clone()
 if(mode==='free'){
  if(!pb.rig){
   const z=b.z>100?-1:1
   pb.rig={pos:new V(b.x,Math.min(57,b.y+12),b.z+34*z),yaw:z<0?PI:0,pitch:-.34}
  }
  const rig=pb.rig
  cam.rotation.set(rig.pitch,rig.yaw,0,'YXZ')
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  const move=new V(axis('KeyD','KeyA'),0,axis('KeyS','KeyW')).applyQuaternion(cam.quaternion)
  move.y+=axis('KeyE','KeyQ')
  rig.pos.addScaledVector(move.clampLength(0,1),delta*(keys.has('ShiftLeft')?90:32))
  eye.copy(rig.pos)
 }else if(mode==='ball'){
  const v=m.ball.v
  const heading=new V(v.x,0,v.z)
  if(heading.lengthSq()<4)heading.set(0,0,b.z>0?1:-1)
  eye.copy(b).addScaledVector(heading.normalize(),-20);eye.y+=8
 }else if(mode==='cinema'){
  const side=b.x>0?1:-1
  // Keep a consistent sideline across midfield and tighten on goal approaches.
  const end=Math.abs(b.z)>112
  const flank=Math.floor(pb.time/9)%2?1:-1
  eye.set(clamp(b.x+flank*(end?29:47),-114,114),Math.min(53,b.y+(end?17:26)),b.z*.76+Math.sin(pb.time*.42)*11)
  if(Math.abs(eye.x-b.x)<10)eye.x=b.x-side*25
 }else{
  const c=m.cars[Number(mode)]
  const heading=forward(c);heading.y=0;heading.normalize()
  eye.copy(c.p).addScaledVector(heading,-config.distance);eye.y+=config.height
  focus.copy(c.p).addScaledVector(heading,3);focus.y+=config.angle*.1
  if(c.demo){eye.copy(b);eye.y+=18;eye.z+=25;focus.copy(b)}
 }
 const cut=mode==='cinema'?Math.floor(pb.time/9):0
 if(mode!=='free'&&!pb.resetTrails&&pb.lastMode===mode&&pb.lastCut===cut&&eye.distanceToSquared(previousEye)<80*80){
  eye.lerp(previousEye,Math.exp(-(pb.playing?delta:0)*(mode==='ball'?8:14)))
 }
 pb.lastMode=mode;pb.lastCut=cut
 for(let i=0;i<3;i++){
  const [d,n]=boundary(eye,.5)
  if(d<.5)eye.addScaledVector(n,.5-d)
 }
 if(mode==='free')pb.rig.pos.copy(eye)
 else cam.lookAt(focus)
 cam.ready=false
}

export function draw(delta,preview,inputs,replay,garage=false,pb=null,category=null){
 const o=config,m=game,t=pb?pb.time:performance.now()/1000,W=hud.width,H=hud.height
 ctx.clearRect(0,0,W,H)
 let b=replay?.at(-1)||m.ball
 const cut=!!pb?.cut||m.phase==='kick'||preview
 demolitions.step(delta,cut||!!replay)
 flight(b,m.last?.team,cut||m.phase==='goal'&&!replay)
 if(pb){
  if(pb.cut){
   tracks.count=cursor=0;previous.clear()
   for(const p of particles)scene.remove(p)
   particles=[]
   if(blast)animateBlast({wait:0,phase:'live'})
   pb.cut=false
  }
  if(m.phase==='goal'&&!blast&&m.wait>2.9)explode(b.p)
 }
 animateBlast(m)
 ball.visible=ring.visible=m.phase!=='goal'||!!replay
 if(sphereLines){sphereLines.visible=ball.visible;sphereLines.position.copy(b.p)}
 ball.position.copy(b.p);ball.quaternion.copy(b.q);ring.position.set(b.p.x,.04,b.p.z)
 for(let j=0;j<2;j++){
 scorePulse[j]=m.score[j]!==lastScore[j]?1:Math.max(0,scorePulse[j]-delta*2.4)
 lastScore[j]=m.score[j]
 }
 if(m.phase==='kick'){tracks.count=cursor=0;previous.clear()}
 shake*=Math.exp(-delta*6)
 cars.forEach((a,i)=>{
 let c=replay?.[i]||m.cars[i];a.position.copy(c.p).add(new V(0,.6944-floorHeight,OFFSET.z).applyQuaternion(c.q));a.quaternion.copy(c.q)
 a.visible=!c.demo
 if(pb?.resetTrails)trails[i](false,0)
 trails[i](a.visible&&c.supersonic&&m.phase==='live'&&!preview,delta)
 if(boxes[i])boxes[i].visible=a.visible
 if(!a.visible){previous.delete(c);a.userData.springs=null;return}
 if(boxes[i]){boxes[i].position.copy(center(c));boxes[i].quaternion.copy(c.q)}
 if(!preview&&!replay&&delta)skid(c)
 if(a.halo){
  a.halo.position.y=a.halo.userData.rest+.046*Math.sin(t*2.9)
  a.halo.rotation.z=.056*Math.sin(t*1.8)
 }
 suspension(a,c,delta,!!pb?.resetTrails||m.phase==='kick'||!!c.demo)
 for(const j of a.jets){
  j.visible=garage&&category==='trail'||c.boost
  j.userData.base??=j.position.z-.5
  j.scale.y=garage?1.65+.23*Math.sin(t*12):1.55+.38*Math.sin(t*53)+.24*Math.sin(t*89)
  j.position.z=j.userData.base+j.scale.y*.5
  j.position.y=a.body.position.y+(j.userData.ride??=j.position.y)-a.body.rotation.x*j.userData.base
 }
 if(c.boost&&!replay&&delta)burst('jet',c)
 })
 shadows.forEach((a,i)=>{let p=(cars[i]||ball).position;a.visible=!!o.shadows&&(cars[i]||ball).visible;a.position.set(p.x,.021,p.z);a.scale.setScalar(i===cars.length?1:1.56);a.material.opacity=.35/(1+p.y*.24)})
 animatePads(m,t)
 if(grass)grass.material.uniforms.time.value=t
 particles=particles.filter(a=>{a.position.addScaledVector(a.v,delta);if(a.spark)a.scale.z*=Math.exp(-delta*4);else a.rotation.x+=delta*8;a.v.y-=delta*17;if((a.life-=delta)<=0){scene.remove(a);return false}return true})
 let split=!pb&&!preview&&!replay&&m.o.duo,vert=split&&o.split===0,w=W/(vert?2:1),h=H/(split&&!vert?2:1)
 let rw=target.width*w/W,rh=target.height*h/H
 const direct=!o.aa&&!o.ao&&!o.bloom&&!o.motion
 renderer.setRenderTarget(direct?null:target);renderer.setScissorTest(true)
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=!!o.shadows
 for(let i=0;i<(split?2:1);i++){
 let cam=cams[i],c=m.cars[i],v=inputs[i]||{},speed=c.v.length()/72
 cam.aspect=w/h;cam.fov=preview?34:o.fov+speed*6;cam.clearViewOffset()
 if(pb){
 cam.fov=pb.camera==='cinema'?53:o.fov
 replayCamera(pb,cam,inputs,pb.cameraDelta)
 pb.resetTrails=false
 }else if(preview){
 let angle=orbit+(garage?.79:.84+Math.sin(t*.19)*.24)
 const radius=garage?Math.max(9.6,16.3/cam.aspect):8.5
 cam.position.set(Math.sin(angle)*radius,garage?2.85:2.58,-Math.cos(angle)*radius).add(c.p)
 cam.lookAt(c.p.clone().add(new V(0,garage?.29:.16,0)));cam.setViewOffset(w,h,-w*.193,0,w,h)
 }else if(m.phase==='goal'&&!replay){
 const sign=Math.sign(b.p.z),age=4-m.wait
 cam.position.set(b.p.x*.35+12,12+10*age,sign*(130-27*age))
 cam.lookAt(b.p.x*.7,6,sign*153);cam.ready=false
 }else if(c.demo&&!replay){
 const sign=c.team?-1:1
 cam.position.set(b.p.x*.6,24,clamp(b.p.z+sign*43,-154,154))
 cam.lookAt(b.p);cam.ready=false
 }else if(replay){
 cam.position.set(32,20,Math.sign(m.ball.p.z)*120);cam.lookAt(b.p);cam.ready=false
 }else{
 let f=forward(c);f.y=0;if(f.lengthSq()<.0001)f.copy(cam.heading||new V(0,0,-1));f.normalize()
 if(v.ball&&!v.rear){let d=b.p.clone().sub(c.p);d.y=0;if(d.length()>1.5)f.copy(d.normalize())}
 if(v.rear)f.negate()
 // Orbit through a ball-camera reversal instead of cutting through the car.
 if(cam.ready&&cam.heading&&!v.rear){
  const turn=Math.atan2(cam.heading.z*f.x-cam.heading.x*f.z,cam.heading.dot(f))
  f.copy(cam.heading).applyAxisAngle(new V(0,1,0),clamp(turn,-delta*6,delta*6))
 }
 cam.heading=f.clone()
 let pos=c.p.clone().addScaledVector(f,-o.distance-speed*1.5)
 pos.y+=o.height
 if(v.look){pos.sub(c.p).applyAxisAngle(new V(0,1,0),-v.look*1.65).add(c.p)}
 pos.y=clamp(pos.y+(v.pitch||0)*3*(o.invert?-1:1),.65,63.4)
 for(let j=0;j<3;j++){let [d,n]=boundary(pos,.35);if(d<.35)pos.addScaledVector(n,.35-d)}
 let dest=c.p.clone().addScaledVector(f,3);dest.y+=o.angle*.1+(v.ball?clamp((b.p.y-c.p.y)*.55,0,6):0)
 if(!cam.ready){cam.position.copy(pos);cam.aim=dest;cam.ready=true}
 let smooth=1-Math.exp(-delta*o.stiffness)
 cam.position.lerp(pos,smooth);cam.aim.lerp(dest,smooth);cam.position.y+=shake*o.shake*.01*(Math.random()-.5)
 cam.lookAt(cam.aim)
 }
 cam.updateProjectionMatrix()
 let x=vert?i*rw:0,y=split&&!vert?(1-i)*rh:0
 if(!direct){
  target.viewport.set(x,y,rw,rh);target.scissor.set(x,y,rw,rh);target.scissorTest=true;renderer.setRenderTarget(target)
 }else{renderer.setViewport(x,y,rw,rh);renderer.setScissor(x,y,rw,rh)}
 renderer.render(scene,cam)
 if(preview){
  if(garage&&category==='ribbon'){
   for(const side of [-1,1]){
    const p=new V(side*1.04,-.2,1.45).applyQuaternion(c.q).add(c.p)
    const start=project(p,cam,w,h),end=project(p.addScaledVector(forward(c),-3),cam,w,h)
    const grad=ctx.createLinearGradient(start[0],start[1],end[0],end[1])
    const color='#'+cars[0].ribbon.getHexString()
    grad.addColorStop(0,color);grad.addColorStop(1,color+'00')
    ctx.save();ctx.strokeStyle=grad;ctx.shadowColor=color;ctx.shadowBlur=13;ctx.lineWidth=h*.013
    ctx.beginPath();ctx.moveTo(...start.slice(0,2));ctx.lineTo(...end.slice(0,2));ctx.stroke();ctx.restore()
   }
  }
  continue
 }
 if(pb){
  if(!pb.clean){
   const clock=m.ot?'OT':!isFinite(m.clock)?'∞':Math.floor(Math.ceil(m.clock)/60)+':'+String(Math.ceil(m.clock)%60).padStart(2,'0')
   overlay(m,null,0,w,h,clock,delta)
   if(m.phase==='goal')notice(ctx,m.scorer+' SCORES',w,h,1,4-m.wait,1.35,b.p.z<0?0:1,true)
   if(m.phase==='kick')label(Math.ceil(m.wait),w/2,h*.36,48,'#ffcf54')
  }
  continue
 }
 if(replay){label('REPLAY',W/2,H-35,17,'#fff',true);continue}
 ctx.save();ctx.translate(vert?i*w:0,split&&!vert?i*h:0);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 let u=clamp(Math.min(w/630,h/410),.68,1.35)
 let [bx,by,back]=project(b.p,cam,w,h)
 if(m.phase!=='goal')nameplates(m,cam,i,w,h,u,b,bx,by,back)
 if(m.phase==='live')drawArrow(ctx,arrowPosition(b.p,cam,w,h,u,c.notice&&m.time-c.notice.time<1.4),u)
 let clock=m.ot?'OT':!isFinite(m.clock)?'∞':Math.floor(Math.ceil(m.clock)/60)+':'+String(Math.ceil(m.clock)%60).padStart(2,'0')
 overlay(m,c,i,w,h,clock,delta)
 if(c.demo&&m.phase==='live')label(Math.ceil(c.demo),w/2,h*.77,26*u,'#ffcf54')
 if(m.phase==='kick')label(Math.ceil(m.wait),w/2,h*.36,(63+15*(m.wait%1)**4)*u,'#ffcf54')
 if(m.phase==='live'&&c.notice)notice(ctx,c.notice.text,w,h,u,m.time-c.notice.time,1.4,c.team)
 if(m.phase==='goal'){
  const message=m.scorer+' SCORES'+(m.assist===c?'   ·   ASSIST +50':'')
  notice(ctx,message,w,h,u,4-m.wait,1.14,m.scoringTeam,true)
 }
 ctx.restore()
 }
 renderer.setRenderTarget(null);renderer.setScissorTest(false);renderer.setViewport(0,0,target.width,target.height)
 for(let key of ['aa','ao','bloom'])fx.uniforms[key].value=+o[key]
 fx.uniforms.blur.value=o.motion?m.cars[0].v.length()/72:0
 if(!direct)renderer.render(screen,ortho)
 if(split){ctx.fillStyle='#101727';ctx.fillRect(vert?w-2:0,vert?0:h-2,vert?4:W,vert?H:4)}
}
