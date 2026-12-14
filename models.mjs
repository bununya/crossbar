import * as T from './three.module.js'
import {mergeGeometries} from './BufferGeometryUtils.js'
import {V,R} from './physics.mjs'
export const teams=['#189dff','#ff5436'],PI=Math.PI
const cube=new T.BoxGeometry(),cache=new Map()
function mat(color){
 if(color.isMaterial)return color
 if(!cache.has(color))cache.set(color,new T.MeshStandardMaterial({color,roughness:.69}))
 return cache.get(color)
}
export function mesh(g,geo,color,x=0,y=0,z=0){
 let o=new T.Mesh(geo,mat(color));o.position.set(x,y,z);g.add(o);return o
}
function box(g,c,x,y,z,w,h,d){let o=mesh(g,cube,c,x,y,z);o.scale.set(w,h,d);return o}
function bar(g,c,a,b,w){
 let v=b.clone().sub(a),o=box(g,c,0,0,0,w,w,v.length())
 o.position.lerpVectors(a,b,.5);o.quaternion.setFromUnitVectors(new V(0,0,1),v.normalize());return o
}
export function batch(g){
 const groups=new Map()
 for(let o of [...g.children]){
 if(!o.isMesh)continue
 o.updateMatrix()
 const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
 geo.applyMatrix4(o.matrix)
 for(let k of Object.keys(geo.attributes))if(!['position','normal'].includes(k))geo.deleteAttribute(k)
 let a=groups.get(o.material)||[];a.push(geo);groups.set(o.material,a);g.remove(o)
 }
 for(let [m,a] of groups)mesh(g,mergeGeometries(a),m)
}
const black=0x101928,silver=0xbcccd5
const lit=color=>new T.MeshBasicMaterial({color})
function hull(g,m,rows){
 let vertices=[],last
 for(let [z,w,b,t] of rows){
 let ring=[[-w*.86,b],[-w,b+.09],[-w,t-.1],[-w*.78,t],[w*.78,t],[w,t-.1],[w,b+.09],[w*.86,b]].map(([x,y])=>[x,y,z])
 for(let i=0;i<8;i++){
 let j=(i+1)%8
 if(last)vertices.push(...last[i],...ring[i],...ring[j],...last[i],...ring[j],...last[j])
 if(!last||z===rows.at(-1)[0])vertices.push(0,(t+b)/2,z,...ring[i],...ring[j])
 }
 last=ring
 }
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();m.side=T.DoubleSide;mesh(g,geo,m)
}
export function car(o,team){
 const root=new T.Group(),body=new T.Group(),wheels=[],jets=[]
 root.add(body)
 let k=o.model,l=[1.99,2.05,1.87,1.6,2.12,1.94][k],h=[.32,.58,.43,.38,.23,.54][k],top=[.85,1.26,1.05,.97,.69,1.18][k]
 let paint=new T.MeshStandardMaterial({color:o.paint,roughness:[.88,.19,.33][o.finish],metalness:[0,.12,.48][o.finish]}),trim=mat(o.trim)
 let windowMat=new T.MeshStandardMaterial({color:0x193047,roughness:.11,metalness:.35})
 hull(body,paint,[[-l,.87,-.29,h-.18],[-l+.43,1.04,-.31,h-.055],[-.7,1.06,-.32,h],[.8,1.07,-.32,h],[l-.25,1.04,-.27,h+.015],[l,.94,-.21,h-.04]])
 let end=[1.44,.52,1.66,1.38,1.56,1.82][k],start=[-.34,-.64,-.59,-.62,-.12,-.83][k]
 hull(body,windowMat,[[-1,.87,h-.13,h+.025],[start,.75,h-.045,top],[end-.35,.76,h-.045,top],[end,.87,h-.07,h+.04]])
 box(body,paint,0,top,(start+end-.35)/2,1.28,.06,end-.35-start)
 if(k===1)box(body,black,0,h+.025,1.21,1.65,.05,1.13)
 for(let s of [-1,1]){
 for(let z of [start,end-.35])bar(body,paint,new V(s*.82,h,z),new V(s*.68,top,z),.075)
 box(body,black,s*1.051,-.19,0,.09,.15,1.67)
 box(body,trim,s*1.065,.01,0,.055,.11,1.75)
 box(body,paint,s*1.07,h+.08,-.54,.26,.12,.22)
 box(body,lit(0xfff9ce),s*.64,h-.28,-l-.01,.44,.095,.04)
 box(body,lit(0xff3526),s*.61,h-.17,l+.01,.55,.105,.04)
 box(body,black,s*.55,-.17,l,.38,.24,.14)
 if([0,2,4].includes(k))box(body,black,s*.64,h+.15,l-.21,.09,.31,.12)
 if(o.decal){
 let x=o.decal===1?.19*s:.56*s
 box(body,trim,x,top+.034,(start+end-.35)/2,.185,.012,end-.35-start)
 bar(body,trim,new V(x,h-.166,-l),new V(x,h-.034,-l+.43),.05).scale.x=.18
 bar(body,trim,new V(x,h-.034,-l+.43),new V(x,h+.017,-.87),.05).scale.x=.18
 box(body,trim,x,h-.175,l+.018,.19,.23,.023)
 }
 let jet=mesh(root,new T.ConeGeometry(.16,1,9),lit(o.trail),s*.55,-.16,l+.56);jet.rotation.x=PI/2;jets.push(jet)
 for(let a of [-1,1]){
 let hub=new T.Group(),r=k===1?.49:.413;hub.position.set(s*1.005,r-.62,a*l*.618);root.add(hub)
 mesh(hub,new T.CylinderGeometry(.095,.095,.398,12),trim).rotation.z=PI/2
 let tire=mesh(hub,new T.CylinderGeometry(r,r,.32,24),black);tire.rotation.z=PI/2
 mesh(hub,new T.CylinderGeometry(r*.72,r*.72,.335,20),o.wheel===2?0x252e37:silver).rotation.z=PI/2
 mesh(hub,new T.CylinderGeometry(r*.56,r*.56,.35,20),black).rotation.z=PI/2
 for(let j=0;j<3+o.wheel;j++)box(hub,o.wheel===1?0xe3a958:silver,s*.18,0,0,.04,.047,r*1.32).rotation.x=j*PI/(3+o.wheel)
 batch(hub);wheels.push(hub)
 }
 }
 box(body,black,0,-.21,-l,.91,.18,.08)
 box(body,black,0,-.31,-l+.05,1.91,.075,.25)
 box(body,lit(teams[team]),0,.02,l+.036,.53,.145,.04)
 if([0,2,4].includes(k))box(body,trim,0,h+.32,l-.22,2.16,.085,.35)
 // Model-specific details stay inside a shared driving envelope.
 if(k===0)for(let x of [-.87,.87])box(body,black,x,h+.38,l-.22,.06,.22,.45)
 if(k===1)for(let x of [-.94,.94])box(body,paint,x,h+.12,1.24,.16,.24,1.43)
 if(k===2)box(body,black,0,top+.09,.1,.62,.14,.54)
 if(k===3)box(body,paint,0,top,1.14,1.72,.09,.38)
 if(k===4){
  for(let x of [-.83,.83])for(let j=0;j<4;j++)box(body,black,x,h+.03,.4+j*.18,.38,.046,.09)
  box(body,black,0,-.26,-l,2.15,.09,.21)
 }
 if(k===5){
  for(let x of [-.59,.59])box(body,black,x,top+.095,.26,.09,.13,2.24)
  for(let z of [-.64,.23,1.1])box(body,silver,0,top+.16,z,1.46,.065,.075)
  for(let x of [-.48,-.24,0,.24,.48])box(body,lit(0xfff8df),x,top+.25,-.68,.21,.14,.12)
 }
 for(let x of [-1,1]){
  box(body,black,.67*x,h-.185,l+.018,.71,.18,.055)
  for(let j=0;j<3;j++)box(body,lit(0xff3730),x*(.47+.18*j),h-.17,l+.053,.13,.077,.03)
  mesh(body,new T.CylinderGeometry(.125,.14,.19,16),silver,x*.55,-.16,l+.05).rotation.x=PI/2
  mesh(body,new T.CylinderGeometry(.096,.1,.2,16),black,x*.55,-.16,l+.06).rotation.x=PI/2
  for(let j=0;j<3;j++)box(body,black,x*1.074,.14-j*.08,.43,.036,.045,.39).rotation.x=-.17
  for(let z of [-1,1]){
   let arch=mesh(body,new T.TorusGeometry(k===1?.535:.462,.058,6,18,PI),[1,5].includes(k)?black:paint,x*1.054,(k===1?.49:.413)-.62,z*l*.618)
   arch.rotation.y=PI/2
  }
 }
 for(let j=-2;j<=2;j++)box(body,black,j*.155,-.258,l-.04,.042,.17,.4)
 
 if(k===2)for(let x of [-.36,-.12,.12,.36])mesh(body,new T.CylinderGeometry(.1,.1,.13,10),lit(0xfff4ce),x,.11,-l-.07).rotation.x=PI/2
 batch(body);root.traverse(m=>{if(m.isMesh)m.castShadow=true})
 return Object.assign(root,{wheels,jets,body})
}
export function football(){
 let g=new T.Group();g.scale.setScalar(R/1.27);mesh(g,new T.SphereGeometry(1.27*.99,36,24),0xf4efe2)
 let ico=new T.IcosahedronGeometry(1),pos=ico.attributes.position,seen=new Set()
 for(let i=0;i<pos.count;i++){
 let n=new V().fromBufferAttribute(pos,i),key=n.toArray().join()
 if(seen.has(key))continue
 seen.add(key)
 let face=mesh(g,new T.CylinderGeometry(.42,.45,.07,5),black,...n.clone().multiplyScalar(1.225).toArray())
 face.quaternion.setFromUnitVectors(new V(0,1,0),n)
 mesh(g,new T.CylinderGeometry(.17,.17,.08,5),lit(0xffba44),...n.clone().multiplyScalar(1.23).toArray()).quaternion.copy(face.quaternion)
 }
 for(let i=0;i<pos.count;i+=3)for(let j=0;j<3;j++){
 let a=new V().fromBufferAttribute(pos,i+j),b=new V().fromBufferAttribute(pos,i+(j+1)%3)
 for(let k=0;k<7;k++)bar(g,0x536274,a.clone().lerp(b,k/7).normalize().multiplyScalar(1.26),a.clone().lerp(b,(k+1)/7).normalize().multiplyScalar(1.26),.024)
 }
 batch(g);g.children.forEach(m=>m.castShadow=true);return g
}
function texture(w,h,draw){
 let a=document.createElement('canvas');a.width=w;a.height=h;draw(a.getContext('2d'),w,h)
 let t=new T.CanvasTexture(a);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
export function stadium(scene,o){
 let g=new T.Group(),night=o.arena===1,beach=o.arena===2
 scene.add(g)
 let mist=night?0x726899:beach?0xbdeaff:0xffcfac
 scene.fog=new T.FogExp2(mist,.0019)
 let sky=texture(16,512,c=>{
 let grad=c.createLinearGradient(0,0,0,512)
 grad.addColorStop(0,night?'#0a1129':'#21538d');grad.addColorStop(.38,night?'#20264e':beach?'#54bfff':'#aa9ac1');grad.addColorStop(.5,'#'+mist.toString(16));grad.addColorStop(1,'#475769')
 c.fillStyle=grad;c.fillRect(0,0,16,512)
 })
 mesh(scene,new T.SphereGeometry(520,32,32),new T.MeshBasicMaterial({map:sky,side:T.BackSide,fog:false}))
 mesh(g,new T.SphereGeometry(19,24,16),lit(night?0xd2e5ff:0xfff6c8),-96,100,-325)
 let sun=new T.DirectionalLight(night?0xccdcff:0xffebd3,night?1.65:2.1)
 sun.position.set(-142,255,-158);scene.add(sun,new T.HemisphereLight(0xf1f7ff,0xb2a7a2,night?1.42:1.91))
 sun.castShadow=!!o.shadows;sun.shadow.mapSize.setScalar(o.shadows===2?2048:1024)
 Object.assign(sun.shadow.camera,{left:-219,right:219,top:219,bottom:-219,near:40,far:650});sun.shadow.bias=-.0005
 let w=[512,1024,2048][o.textures]
 let turf=texture(w,w*2,(c,w,h)=>{
 c.scale(w/52,h/90)
 for(let i=0;i<18;i++){c.fillStyle=i%2?'#277b60':'#2b8467';c.fillRect(0,5*i,52,5.02)}
 for(let i=0;i<w*75;i++){c.fillStyle=i%2?'#ffffff15':'#00182b20';c.fillRect(Math.random()*52,Math.random()*90,.06,.12)}
 c.strokeStyle='#e3eee0';c.lineWidth=.17;c.strokeRect(3,3,46,84);c.fillStyle='#e3eee0';c.fillRect(3,44.9,46,.2)
 c.beginPath();c.ellipse(26,45,5.7,7.89,0,0,2*PI);c.stroke()
 for(let j=0;j<2;j++){
 c.strokeStyle=teams[1-j];c.lineWidth=.36;c.strokeRect(16,j?76:0,20,14)
 c.fillStyle=teams[1-j]+'45';c.fillRect(16,j?76:0,20,14)
 c.fillStyle='#ffffffa0'
 for(let x of [6,46])for(let y=9;y<42;y+=8){c.beginPath();c.moveTo(x-1,j?90-y:y);c.lineTo(x,j?91-y:y-1);c.lineTo(x+1,j?90-y:y);c.stroke()}
 }
 })
 let pitch=mesh(scene,new T.PlaneGeometry(256,320),new T.MeshStandardMaterial({map:turf,roughness:.96}))
 pitch.rotation.x=-PI/2;pitch.receiveShadow=true
 const board=texture(1024,96,c=>{c.fillStyle='#101d32';c.fillRect(0,0,1024,96);c.fillStyle='#ffcf54';c.font='italic 900 65px Arial';c.fillText('///    CROSSBAR',42,71);c.fillStyle='#f0f4ef';c.fillText('CROSSBAR',620,71)})
 let ad=lit(0xffffff);ad.map=board
 const litWhite=lit(0xfffacd)
 // Build continuous bevels by intersecting each offset edge with its neighbour.
 const edge=(d)=>{const x=128-d,z=160-d,k=252-Math.SQRT2*d,a=k-x,b=k-z
 return [[28,z],[b,z],[x,a],[x,-a],[b,-z],[28,-z],[-28,-z],[-b,-z],[-x,-a],[-x,a],[-b,z],[-28,z]]}
 const skin=(lo,hi,material,open=true)=>{
  let data=[]
  const ring=([inset,y])=>edge(inset).map(([x,z])=>[x,y,z])
  let a=ring(lo),b=ring(hi)
  for(let i=0;i<a.length;i++){
   if(open&&(i===5||i===11))continue
   let j=(i+1)%a.length
   data.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i])
  }
  let geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3));geo.computeVertexNormals()
  material.side=T.DoubleSide;mesh(g,geo,material)
 }
 let ramp=new T.MeshStandardMaterial({color:night?0x244558:0x25755b})
 const steps=[8,14,22][o.detail]
 for(let i=0;i<steps;i++){
  const point=j=>[8-8*Math.sin(j*PI/2/steps),8-8*Math.cos(j*PI/2/steps)]
  let a=point(i),b=point(i+1)
  skin(a,b,i/steps<.64?ramp:mat(0x192f45))
  skin([a[0],64-a[1]],[b[0],64-b[1]],mat(0x213650),false)
 }
 skin([0,8],[0,11],mat(black));skin([0,11],[0,11.22],lit(0xffefc8))
 skin([0,55],[0,56],lit(0xa6d8ff),false)
 const glass=new T.MeshBasicMaterial({color:0x8dceff,transparent:true,opacity:.08,depthWrite:false})
 skin([0,11.22],[0,20],glass);skin([0,20],[0,55],glass,false)
 for(let s of [-1,1]){
  let color=teams[s===1?0:1]
  for(let a of [-1,1]){
   box(g,color,a*28,10,s*160,.65,20.6,.65)
   box(g,color,a*28,20,s*173.75,.48,.48,27.5)
   box(g,color,a*28,.08,s*173.75,.38,.2,27.5)
   // Close the vertical ends of the curved turf beside the post.
   for(let j=0;j<steps;j++){
    let y=8-8*Math.cos(j*PI/2/steps),top=8-8*Math.cos((j+1)*PI/2/steps),d=8-8*Math.sin(j*PI/2/steps)
    box(g,black,a*28.04,(top+y)/2,s*(160-d/2),.12,top-y+.02,d+.01)
   }
   for(let j=0;j<5;j++)mesh(scene,new T.PlaneGeometry(36,2.7),ad,a*127.92,9.48,s*(22+j*22)).rotation.y=-a*PI/2
   box(g,color,a*60,10.96,s*159.9,64,.35,.25)
   for(let j=0;j<=10;j++)box(g,color,a*28,j*2,s*173.75,.075,.075,27.5)
   for(let j=1;j<14;j++)box(g,color,a*28,10,s*(160+2*j),.075,20,.075)
  }
  box(g,color,0,20,s*160,56.6,.65,.65);box(g,0x203750,0,-.11,s*173.75,56,.22,27.5)
  for(let j=-14;j<=14;j++){
   box(g,color,j*2,10,s*187.5,.075,20,.075)
   box(g,color,j*2,20,s*173.75,.075,.075,27.5)
  }
  for(let j=0;j<=10;j++)box(g,color,0,j*2,s*187.5,56,.075,.075)
  for(let j=0;j<8+o.detail*4;j++){
   box(g,j%2?0x354867:0x20334e,s*(134+j*2),10+j*1.35,0,2.01,1.5,258)
   if(o.detail)for(let i=0;i<92;i++)box(g,[0xffbf65,0xdee5ed,0x557091,0x141832][i%4],s*(134+j*2),11+j*1.35,Math.random()*252-126,.9,.6+Math.random()*1.5,1.3)
  }
  for(let z of [-110,-48,48,110]){
   box(g,black,s*142,24,z,1,48,1)
   box(g,black,s*142,47,z,2,6,19)
   for(let j=-3;j<=3;j++)box(g,litWhite,s*140.9,47,z+j*2.5,.2,4.8,2)
  }
 }
 for(let i=0;i<42;i++){
 let a=2*PI*i/42,x=Math.cos(a)*246,z=Math.sin(a)*280,h=40+Math.random()*81
 if(night){
 box(g,i%2?0x21304b:0x323a62,x,h/2,z,8,h,8)
 for(let y=4;y<h;y+=2)box(g,i%3?0x989acf:0xeac07d,x,y,z,8.05,.26,8.05)
 }else if(beach){
 if(i===0)box(g,0x228fbb,0,-1,0,700,.2,700)
 x*=.83;z*=.83;h*=.39
 bar(g,0x915137,new V(x,0,z),new V(x+2,h,z),.45)
 for(let j=0;j<8;j++){
 let leaf=mesh(g,new T.ConeGeometry(.85,6,5),j%2?0x35984c:0x21794a,x+2+2.4*Math.cos(j),h,z+2.4*Math.sin(j))
 leaf.quaternion.setFromUnitVectors(new V(0,1,0),new V(Math.cos(j),-.2,Math.sin(j)).normalize())
 }
 }else{
 mesh(g,new T.ConeGeometry(49,h*1.5,6),[0x535073,0x7e6686,0x916e82][i%3],x,h*.55,z)
 mesh(g,new T.ConeGeometry(12.75,h*.38,6),0xffe7d7,x,h*1.115,z)
 }
 }
 batch(g)
 let grid=new T.GridHelper(320,32,0xb9d5e2,0xd9eafa);grid.position.y=64;grid.scale.x=.8;grid.material.transparent=true;grid.material.opacity=.12;scene.add(grid)
 if(night)for(let z=-144;z<=144;z+=48){
 let curve=new T.QuadraticBezierCurve3(new V(-140,54,z),new V(0,94,z),new V(140,54,z))
 mesh(scene,new T.TubeGeometry(curve,20,.62,5,false),black)
 }
}
