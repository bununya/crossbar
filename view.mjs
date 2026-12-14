import * as T from './three.module.js'
import {car,football,stadium,mesh,teams,PI} from './models.mjs'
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
export function rotate(n){orbit+=n}
function label(txt,x,y,size,color='white',bg=false){
 ctx.font='italic 900 '+size+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 if(bg){let w=ctx.measureText(txt).width+18;ctx.fillStyle='#081727da';ctx.fillRect(x-w/2,y-size*.79,w,size*1.58)}
 ctx.shadowColor='#041222ad';ctx.shadowBlur=4;ctx.fillStyle=color;ctx.fillText(txt,x,y);ctx.shadowBlur=0
}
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

export function build(m,o,looks){
 if(scene){scene.traverse(a=>{a.geometry?.dispose();if(a.material){a.material.map?.dispose();a.material.dispose()}a.shadow?.dispose()});scene.environment?.dispose()}
 scene=new T.Scene();config=o;game=m;particles=[];shadows=[];orbit=0
 renderer.shadowMap.enabled=!!o.shadows;renderer.shadowMap.type=T.PCFShadowMap
 stadium(scene,o);grass=scene.getObjectByName('Grass');initTracks();makeMotes(m);buildOverlay(m)
 if(o.reflections){
 let a=document.createElement('canvas');a.width=o.reflections*256;a.height=a.width/2
 let c=a.getContext('2d'),grad=c.createLinearGradient(0,0,0,a.height)
 ;['#749bd1','#ffffee','#1b253f','#568a63'].forEach((s,i)=>grad.addColorStop([0,.47,.51,1][i],s))
 c.fillStyle=grad;c.fillRect(0,0,a.width,a.height)
 if(o.reflections===2){c.fillStyle='white';for(let x=0;x<512;x+=38)c.fillRect(x,83,21,12)}
 let t=new T.CanvasTexture(a);t.mapping=T.EquirectangularReflectionMapping;scene.environment=t;scene.environmentIntensity=.47
 }
 cars=m.cars.map(c=>{let a=car(c.id?looks[c.id-1]:{...looks[0],paint:teams[c.team],model:c.team?8:6,trail:teams[c.team]},c.team);scene.add(a);return a})
 ball=football();scene.add(ball)
 for(let i=0;i<=cars.length;i++){
 let a=mesh(scene,new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x051728,transparent:true,opacity:.34,depthWrite:false}));a.rotation.x=-PI/2;shadows.push(a)
 }
 ring=mesh(scene,new T.RingGeometry(3.12,3.26,36),new T.MeshBasicMaterial({color:0xfffbee}));ring.rotation.x=-PI/2
 pads=m.pads.map(p=>{
 let r=p.big?3.1:1.68,t=mesh(scene,new T.RingGeometry(r*.62,r,20),new T.MeshBasicMaterial({color:0xffc248}),p.p.x,.19,p.p.z);t.rotation.x=-PI/2
 if(p.big)mesh(t,new T.OctahedronGeometry(1.1),new T.MeshBasicMaterial({color:0xffcc43}),0,0,.85)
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
function panel(x,y,w,h,r,color){
 ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w,h,r);ctx.fillStyle=color;ctx.fill()
}
function digits(value,x,y,size,color='#fff'){
 ctx.font='900 '+size+'px Arial';ctx.textAlign='left';ctx.textBaseline='alphabetic'
 let m=ctx.measureText(value);ctx.fillStyle=color
 ctx.fillText(value,x+(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
}
function overlay(m,c,i,w,h,u,clock,replay,delta){
 ctx.save();ctx.translate(w/2,33*u);ctx.scale(u,u)
 panel(0,2,198,43,12,'#02091255');panel(0,0,198,43,12,'#091728f7')
 digits(clock,0,0,21)
 for(let j=0;j<2;j++){
  let x=j?73:-73,q=scorePulse[j]
  panel(x,0,46,35,8,j?'#d6462e':'#0973d7')
  digits(m.score[j],x,0,(m.score[j]>9?19:24)*(1+.19*q))
 }
 ctx.restore()
 if(replay)return
 let a=meters[i]??={level:c.fuel,prev:c.fuel,flash:0}
 if(c.fuel>a.prev)a.flash=1
 a.prev=c.fuel;a.flash=Math.max(0,a.flash-delta*2.7)
 a.level+=(c.fuel-a.level)*(1-Math.exp(-delta*(c.fuel>a.level?11:32)))
 ctx.save();ctx.translate(w-67*u,h-65*u);ctx.scale(u,u)
 ctx.beginPath();ctx.arc(0,0,45,0,PI*2);ctx.fillStyle='#071626d9';ctx.fill()
 ctx.lineCap='round'
 const arc=(r,end,col,width)=>{ctx.beginPath();ctx.arc(0,0,r,2.34,2.34+4.745*end);ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke()}
 arc(39,1,'#3c4e60',6);arc(39,a.level/100,a.level>20?'#ffcc4e':'#ff6147',6)
 digits(Math.round(a.level),0,-3,26+3*a.flash)
 digits('BOOST',0,22,9,'#ffdb7c')
 if(a.flash){ctx.globalAlpha=a.flash;arc(47+8*(1-a.flash),1,'#ffe697',2)}
 ctx.restore()
}

// All active boost motes share a draw call, including in split screen.
let motes,grass
function makeMotes(m){
 const count=m.pads.length*24
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
   void main(){
    vec4 eye=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*eye;
    gl_PointSize=clamp(265./max(.1,-eye.z),2.,19.);
   }`,
  fragmentShader:`
   void main(){
    float d=length((gl_PointCoord-.5)*vec2(3.,2.));
    gl_FragColor=vec4(1.,.55+.36*max(0.,1.-d*2.),.12,1.-smoothstep(.05,1.,d));
   }`
 })
 motes=new T.Points(geo,material);motes.frustumCulled=false;scene.add(motes)
}
function animatePads(m,t){
 const attr=motes.geometry.attributes.position
 let index=0
 pads.forEach((a,i)=>{
  let p=m.pads[i],k=p.t,r=p.big?3.1:1.68
  a.visible=k<.25
  if(!a.visible)return
  const scale=Math.max(.01,1-k*4)
  a.scale.setScalar(scale*(1+.042*Math.sin(t*4+i)));a.rotation.z=t
  if(a.children.length)a.children[0].position.z=1.6+.24*Math.sin(3*t)
  const count=(p.big?12:5)+config.particles*(p.big?6:3)
  for(let j=0;j<count;j++){
   const life=(t*.74+j*.618+i*.37)%1,angle=j*2.4+t*1.9+i,d=r*(.88-life*.6)*scale
   attr.setXYZ(index++,p.p.x+d*Math.cos(angle),.18+life*scale*(p.big?4:1.85),p.p.z+d*Math.sin(angle))
  }
 })
 attr.needsUpdate=true;motes.geometry.setDrawRange(0,index)
}

let shake=0
const bits=new T.BoxGeometry(.12,.12,.27)
export function burst(type,c){
 if(type==='hit'||type==='goal')shake=type==='goal'?.85:.26
 if(!['hit','goal','jet','pad'].includes(type))return
 let goal=type==='goal'
 for(let i=0;i<(goal?75:type==='jet'?1:4)*(1+config.particles);i++){
 let o=mesh(scene,bits,type==='jet'?cars[game.cars.indexOf(c)].jets[0].material:goal?teams[i%2]:0xffcb45)
 o.position.copy(c.p);o.v=new V(Math.random()-.5,Math.random(),Math.random()-.5).multiplyScalar(goal?22:5)
 if(goal)o.v.z=-Math.sign(c.p.z)*Math.random()*22
 if(type==='jet'){o.position.addScaledVector(forward(c),-2);o.v.addScaledVector(forward(c),-6)}
 o.life=goal?1.65:.34;particles.push(o)
 }
}
function project(p,cam,w,h){
 let t=p.clone().project(cam);return [(1+t.x)*w/2,(1-t.y)*h/2,t.z>1||t.z<0]
}
export function draw(delta,preview,inputs,replay){
 const o=config,m=game,t=performance.now()/1000,W=hud.width,H=hud.height
 ctx.clearRect(0,0,W,H)
 let b=replay?.at(-1)||m.ball
 if(sphereLines)sphereLines.position.copy(b.p)
 ball.position.copy(b.p);ball.quaternion.copy(b.q);ring.position.set(b.p.x,.04,b.p.z)
 for(let j=0;j<2;j++){
 scorePulse[j]=m.score[j]!==lastScore[j]?1:Math.max(0,scorePulse[j]-delta*2.4)
 lastScore[j]=m.score[j]
 }
 if(m.phase==='kick'){tracks.count=cursor=0;previous.clear()}
 shake*=Math.exp(-delta*6)
 cars.forEach((a,i)=>{
 let c=replay?.[i]||m.cars[i];a.position.copy(c.p).add(new V(0,.6944-floorHeight,OFFSET.z).applyQuaternion(c.q));a.quaternion.copy(c.q)
 if(boxes[i]){boxes[i].position.copy(center(c));boxes[i].quaternion.copy(c.q)}
 if(!preview&&!replay&&delta)skid(c)
 a.wheels.forEach(w=>{w.rotation.order='YXZ';w.rotation.x=-c.travel*2.11;w.rotation.y=w.position.z<0?-c.steer*.41:0})
 a.body.position.y=c.ground?Math.sin(c.travel*2)*.018:-.065
 a.body.rotation.z=-c.steer*.045
 for(let j of a.jets){j.visible=c.boost;j.scale.y=.7+Math.random()*1.8}
 if(c.boost&&!replay&&delta)burst('jet',c)
 })
 shadows.forEach((a,i)=>{let p=(cars[i]||ball).position;a.visible=!!o.shadows;a.position.set(p.x,.021,p.z);a.scale.setScalar(i===cars.length?1:1.56);a.material.opacity=.35/(1+p.y*.24)})
 animatePads(m,t)
 if(grass)grass.material.uniforms.time.value=t
 particles=particles.filter(a=>{a.position.addScaledVector(a.v,delta);a.rotation.x+=delta*8;a.v.y-=delta*17;if((a.life-=delta)<=0){scene.remove(a);return false}return true})
 let split=!preview&&m.o.duo,vert=split&&o.split===0,w=W/(vert?2:1),h=H/(split&&!vert?2:1)
 let rw=target.width*w/W,rh=target.height*h/H
 const direct=!o.aa&&!o.ao&&!o.bloom&&!o.motion
 renderer.setRenderTarget(direct?null:target);renderer.setScissorTest(true)
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=!!o.shadows
 for(let i=0;i<(split?2:1);i++){
 let cam=cams[i],c=m.cars[i],v=inputs[i]||{},speed=c.v.length()/72
 cam.aspect=w/h;cam.fov=preview?34:o.fov+speed*6;cam.clearViewOffset()
 if(preview){
 let angle=orbit+.84+Math.sin(t*.19)*.24
 cam.position.set(Math.sin(angle)*8.5,2.58,-Math.cos(angle)*8.5).add(c.p)
 cam.lookAt(c.p.clone().add(new V(0,.16,0)));cam.setViewOffset(w,h,-w*.193,0,w,h)
 }else if(replay){
 cam.position.set(32,20,Math.sign(m.ball.p.z)*120);cam.lookAt(b.p);cam.ready=false
 }else{
 let f=forward(c);f.y=0;f.normalize()
 if(v.ball&&!v.rear){let d=b.p.clone().sub(c.p);d.y=0;if(d.length()>1.5)f.copy(d.normalize())}
 if(v.rear)f.negate()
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
 if(preview)continue
 ctx.save();ctx.translate(vert?i*w:0,split&&!vert?i*h:0);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 let u=clamp(Math.min(w/630,h/410),.68,1.35)
 cars.forEach((a,k)=>{if(i===k)return;let [x,y,back]=project(a.position.clone().add(new V(0,2.38,0)),cam,w,h);if(!back)label(m.cars[k].name,x,y,12*u,teams[m.cars[k].team],true)})
 let [bx,by,back]=project(b.p,cam,w,h)
 if(back||bx<0||bx>w||by<0||by>h)label(back?'▼ BALL':bx<0?'◀ BALL':bx>w?'BALL ▶':'▲ BALL',back?w/2:clamp(bx,60,w-60),back?h-42:clamp(by,46,h-35),15*u,'#ffe184',true)
 let clock=m.ot?'OT':!isFinite(m.clock)?'∞':Math.floor(Math.ceil(m.clock)/60)+':'+String(Math.ceil(m.clock)%60).padStart(2,'0')
 overlay(m,c,i,w,h,u,clock,replay,delta)
 if(m.phase==='kick')label(Math.ceil(m.wait),w/2,h*.36,(63+15*(m.wait%1)**4)*u,'#ffcf54')
 if(m.phase==='goal')label(replay?'REPLAY    /    SPACE TO SKIP':m.scorer+' SCORES',w/2,h*.26,(22+6*Math.max(0,m.wait-3.55))*u,'#ffe280',true)
 ctx.restore()
 }
 renderer.setRenderTarget(null);renderer.setScissorTest(false);renderer.setViewport(0,0,target.width,target.height)
 for(let key of ['aa','ao','bloom'])fx.uniforms[key].value=+o[key]
 fx.uniforms.blur.value=o.motion?m.cars[0].v.length()/72:0
 if(!direct)renderer.render(screen,ortho)
 if(split){ctx.fillStyle='#101727';ctx.fillRect(vert?w-2:0,vert?0:h-2,vert?4:W,vert?H:4)}
}
