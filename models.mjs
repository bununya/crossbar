import panels from './panels.mjs'
import * as T from './three.module.js'
import {mergeGeometries,mergeVertices} from './BufferGeometryUtils.js'
import {V,R,G,L,W,BAR,CORNER,rampRadius,netRadius,LIP,ARCH,BACK,BEND} from './physics.mjs'
export const teams=['#1685ff','#ff851b'],PI=Math.PI
const cube=new T.BoxGeometry(),cache=new Map()
function mat(color){
 if(color.isMaterial)return color
 if(!cache.has(color))cache.set(color,new T.MeshStandardMaterial({color,roughness:.69}))
 return cache.get(color)
}
export function mesh(g,geo,color,x=0,y=0,z=0){
 let o=new T.Mesh(geo,mat(color));o.position.set(x,y,z);g.add(o);return o
}
const panelCache=new Map()
function panel(body,name,material,x,y,z,sx=1,sy=1,sz=1){
 if(!panelCache.has(name)){
  const [points,normals,indices]=panels[name],geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setIndex(indices);panelCache.set(name,geo)
 }
 const obj=mesh(body,panelCache.get(name),material,x,y,z)
 obj.scale.set(sx,sy,sz)
 return obj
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
 for(let k of Object.keys(geo.attributes))if(!['position','normal'].includes(k)&&!(k==='uv'&&o.material.map))geo.deleteAttribute(k)
 let a=groups.get(o.material)||[];a.push(geo);groups.set(o.material,a);g.remove(o)
 }
 for(let [m,a] of groups)mesh(g,mergeGeometries(a),m)
}
const black=0x101928,silver=0xbcccd5
const lit=color=>new T.MeshBasicMaterial({color})
// Round the shoulders of each section and ease through the profile breaks.
// The straight portions stay straight so the body still meets the fitted trim.
function hull(g,m,rows){
 const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
 const profile=[rows[0]]
 for(let i=1;i<rows.length-1;i++){
  const a=rows[i-1],b=rows[i],c=rows[i+1]
  const left=blend(b,a,Math.min(.3,.14/(b[0]-a[0])))
  const right=blend(b,c,Math.min(.3,.14/(c[0]-b[0])))
  for(let j=0;j<=3;j++){
   const t=j/3
   profile.push(blend(blend(left,b,t),blend(b,right,t),t))
  }
 }
 profile.push(rows.at(-1))
 const rings=profile.map(([z,w,b,t])=>{
  const ring=[],h=t-b
  for(let corner=0;corner<4;corner++){
   const top=corner===1||corner===2,s=corner<2?-1:1
   const rx=Math.min(w*(top?.235:.145),h*.92)
   const ry=Math.min(top?.145:.095,h*.44)
   for(let k=0;k<=5;k++){
    const angle=(-1-corner-k/5)*PI/2
    ring.push(new V(s*(w-rx)+rx*Math.cos(angle),(top?t-ry:b+ry)+ry*Math.sin(angle),z))
   }
  }
  return ring
 })
 const points=[],normals=[],indices=[],N=rings[0].length
 for(let i=0;i<rings.length;i++){
  const row=rings[i]
  for(let j=0;j<N;j++){
   const p=row[j],next=(j+1)%N,prev=(j+N-1)%N
   const around=row[next].clone().sub(p).normalize().add(p.clone().sub(row[prev]).normalize())
   const along=new V()
   if(i)along.add(p.clone().sub(rings[i-1][j]).normalize())
   if(i+1<rings.length)along.add(rings[i+1][j].clone().sub(p).normalize())
   points.push(...p.toArray());normals.push(...along.cross(around).normalize().toArray())
   if(i){
    const a=i*N+j,b=i*N+next
    indices.push(a-N,a,b,a-N,b,b-N)
   }
  }
 }
 // Split the cap normals so headlights and tail panels have a crisp edge.
 for(const i of [0,rings.length-1]){
  const start=points.length/3
  for(const p of rings[i]){points.push(...p.toArray());normals.push(0,0,i?1:-1)}
  for(let j=1;j<N-1;j++)indices.push(start,start+j+(i?1:0),start+j+(i?0:1))
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 geo.setIndex(indices);mesh(g,geo,m)
}
function tireShape(r,width){
 const w=width/2,b=Math.min(.063,w*.4)
 const profile=[[r*.66,-w],[r-b,-w],[r-b*.38,-w+b*.1],[r-b*.1,-w+b*.4],[r,-w+b]]
 return new T.LatheGeometry([...profile,...profile.slice().reverse().map(([x,y])=>[x,-y])].map(([x,y])=>new T.Vector2(x,y)),28)
}
function paintFinish(o){
 const [roughness,metalness,coat]=[[.88,.03,0],[.2,.14,0],[.3,.52,0],[.48,.28,0],[.16,.3,1],[.13,.76,0],[.27,.36,.7]][o.finish]||[.2,.14,0]
 const values={color:o.paint,roughness,metalness,envMapIntensity:1.38}
 return coat?new T.MeshPhysicalMaterial({...values,clearcoat:coat,clearcoatRoughness:.12,iridescence:o.finish===6?.8:0}):new T.MeshStandardMaterial(values)
}
// Tiny repeating rubber texture. The sidewalls and brake faces use fixed
// swatches in the same atlas, so each wheel only needs two draws.
function rubberMaterial(){
 const w=128,h=128,pixels=new Uint8Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const d=Math.abs(y-64),line=(x+Math.floor(d*.98))%32
  let value=d>47?36:d<2||Math.abs(d-30)<2||line<4?16:46
  if(y<6)value=74
  if(y>121)value=21
  pixels.set([value,value+2,value+6,255],4*(y*w+x))
 }
 const map=new T.DataTexture(pixels,w,h)
 map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true
 return new T.MeshStandardMaterial({map,roughness:.83})
}
function wheelFinish(hub,r,width,s,rubber){
 const tire=tireShape(r,width),uv=tire.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*8,[.09,.09,.1,.12,.17,.83,.88,.9,.91,.91][i%10])
 mesh(hub,tire,rubber).rotation.z=PI/2
 function disk(rad,depth,off,v){
  const geo=new T.CylinderGeometry(rad,rad,depth,24),uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,.5,v)
  mesh(hub,geo,rubber,off,0,0).rotation.z=PI/2
 }
 disk(r*.7,width-.07,0,.98)
 disk(r*.535,.012,s*(width/2-.026),.02)
 disk(.077,.023,s*(width/2+.022),.98)
}
function buildWheel(hub,r,width,s,o,metal,rubber){
 hub.userData={radius:r,ride:hub.position.y}
 const x=s*(width/2+.014),k=o.wheel||0
 wheelFinish(hub,r,width,s,rubber)
 mesh(hub,new T.CylinderGeometry(.046,.046,.027,12),metal,x+s*.014,0,0).rotation.z=PI/2
 const ring=(radius,thick)=>{mesh(hub,new T.TorusGeometry(radius,thick,5,28),metal,x,0,0).rotation.y=PI/2}
 ring(.69*r,.022)
 const spokes=[6,8,5,5,10,3,7][k]
 if(k===4)ring(.49*r,.013)
 for(let i=0;i<spokes;i++){
  const a=i*2*PI/spokes
  const at=(d,b)=>new V(x-s*(.68-d)*.024,d*r*Math.cos(b),d*r*Math.sin(b))
  const fork=k===3||k===5
  const bend=k===6?.33:k===2?.16:0
  bar(hub,metal,at(.12,a),at(fork?.37:.68,a+bend),k===4?.024:k===5?.083:.049)
  if(fork)for(const dir of [-1,1])bar(hub,metal,at(.34,a),at(.68,a+dir*(k===5?.45:.21)),.037)
 }
 batch(hub)
}
function topper(body,o,y,z,accent){
 const k=o.topper
 if(!k)return
 const c=new T.MeshStandardMaterial({color:o.cap||'#ffbe48',roughness:.31,metalness:.24})
 const cylinder=(m,a,b,h,dy)=>mesh(body,new T.CylinderGeometry(a,b,h,18),m,0,y+dy,z)
 if(k!==5)cylinder(black,.22,.25,.065,.02)
 if(k===1){
  const verts=[],index=[]
  for(let j=0;j<64;j++){
   const a=j*PI/32,t=(1+Math.cos(a*8))*.5
   const height=.19+t*t*(.128+.055*Math.cos(4*a))
   for(const [r,h] of [[.29,.035],[.32+t*.043,height],[.29+t*.043,height],[.26,.035]])verts.push(r*Math.sin(a),h,r*Math.cos(a))
   for(let k=0;k<3;k++){
    const v=j*4+k,w=(v+4)%256
    index.push(v,w,w+1,v,w+1,v+1)
   }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(index);geo.computeVertexNormals()
  mesh(body,geo,c,0,y,z)
  mesh(body,new T.TorusGeometry(.298,.025,6,32),c,0,y+.063,z).rotation.x=PI/2
  for(let i=0;i<8;i++){
   const a=i*PI/4
   mesh(body,new T.OctahedronGeometry(.054),accent,.313*Math.sin(a),y+.16,z+.313*Math.cos(a))
  }
 }else if(k===2){
  cylinder(c,.43,.43,.05,.074);cylinder(c,.29,.255,.45,.31);cylinder(accent,.274,.263,.094,.16)
  mesh(body,new T.TorusGeometry(.28,.018,6,24),c,0,y+.53,z).rotation.x=PI/2
 }else if(k===3){
  for(const s of [-1,1]){
   const ear=mesh(body,new T.SphereGeometry(1,12,8),c,s*.17,y+.33,z)
   ear.scale.set(.112,.37,.092);ear.rotation.z=-s*.21
   const inner=mesh(body,new T.SphereGeometry(1,10,6),accent,s*.18,y+.36,z-.058)
   inner.scale.set(.064,.241,.048);inner.rotation.z=ear.rotation.z
  }
 }else if(k===4){
  cylinder(c,.29,.26,.075,.09);cylinder(c,.05,.235,.48,.36)
  cylinder(accent,.111,.145,.085,.40);cylinder(accent,.168,.20,.08,.26)
 }else if(k===5){
  const halo=new T.Group()
  halo.name='Halo';body.add(halo);halo.position.set(0,y+.46,z);halo.userData.rest=y+.46
  const glow=lit(o.cap||'#ffbe48')
  mesh(halo,new T.TorusGeometry(.39,.036,8,40),glow).rotation.x=PI/2
  mesh(halo,new T.TorusGeometry(.39,.012,5,40),lit(0xfff8d5),0,.026,0).rotation.x=PI/2
  return glow
 }else{
  const path=new T.Shape()
  path.moveTo(-.35,0);path.quadraticCurveTo(-.29,.25,-.38,.51)
  path.quadraticCurveTo(-.06,.46,.36,0);path.closePath()
  mesh(body,new T.ExtrudeGeometry(path,{depth:.09,bevelSegments:2,bevelSize:.022,bevelThickness:.028,curveSegments:8}),c,-.045,y+.05,z).rotation.y=PI/2
 }
 return c
}
function stripe(g,m,x,a,b,w=.086){
 const delta=b[0]-a[0],rise=b[1]-a[1]
 box(g,m,x,(a[1]+b[1])/2,(a[0]+b[0])/2,w,.006,Math.hypot(delta,rise)+.002).rotation.x=-Math.atan2(rise,delta)
}
function details(body,o,paint,accent,top,z,waist,deck,l,buggy){
 const cap=topper(body,o,top,z,accent)
 const lamps=lit(0xff3831)
 for(const s of [-1,1]){
  if(!buggy){
   // Recessed rocker panels and a crease below the window sill.
   bar(body,black,new V(s*(waist+.003),deck-.111,-.68),new V(s*(waist+.014),deck-.054,.63),.023)
   box(body,black,s*(waist+.016),deck-.146,.34,.034,.038,.18)
   panel(body,"sill",paint,s*(waist+.038),-.238,0).rotation.y=-s*PI/2
   box(body,black,s*.69,-.244,-l-.062,.35,.09,.043)
  }
  if(o.decal===3||o.decal===4){
   const x=s*(buggy?.88:waist+.033)
   for(let j=0;j<(o.decal===3?3:1);j++){
    const start=-.42+.22*j
    bar(body,accent,new V(x,-.135,start),new V(x,deck-.115,start+.24),.084)
   }
   if(o.decal===4)bar(body,accent,new V(x,-.134,-.56),new V(x,-.134,.58),.077)
  }
  for(let j=0;j<2;j++)box(body,black,s*(.10+j*.105),-.25,l+.03,.034,.15,.218)
 }
 box(body,lamps,0,deck-.165,l+.079,.29,.029,.023)
 return cap
}
export function car(o,team){
 if(o.model>=6)return racer(o,team) 
 const root=new T.Group(),body=new T.Group(),wheels=[],jets=[]
 root.scale.setScalar(1.12);root.add(body)
 const rubber=rubberMaterial()
 const rimPaint=new T.MeshStandardMaterial({color:o.rim||'#c8d5e2',metalness:.52,roughness:.28})
 let k=o.model,l=[1.99,2.05,1.87,1.6,2.12,1.94][k],h=[.32,.58,.43,.38,.23,.54][k],top=[.85,1.26,1.05,.97,.69,1.18][k]
 let paint=paintFinish(o),trim=new T.MeshStandardMaterial({color:o.trim})
 let windowMat=new T.MeshStandardMaterial({color:0x294764,roughness:.15,metalness:.48,envMapIntensity:1.55})
 hull(body,paint,[[-l,.87,-.29,h-.18],[-l+.43,1.04,-.31,h-.055],[-.7,1.06,-.32,h],[.8,1.07,-.32,h],[l-.25,1.04,-.27,h+.015],[l,.94,-.21,h-.04]])
 let end=[1.44,.52,1.66,1.38,1.56,1.82][k],start=[-.34,-.64,-.59,-.62,-.12,-.83][k]
 hull(body,windowMat,[[-1,.87,h-.13,h+.025],[start,.75,h-.045,top],[end-.35,.76,h-.045,top],[end,.87,h-.07,h+.04]])
 panel(body,"roof",paint,0,top-.018,(start+end-.35)/2,1,1,end-.35-start)
 if(k===1)box(body,black,0,h+.025,1.21,1.65,.05,1.13)
 for(let s of [-1,1]){
 for(let z of [start,end-.35])bar(body,paint,new V(s*.82,h,z),new V(s*.68,top,z),.075)
 box(body,black,s*1.051,-.19,0,.09,.15,1.67)
 box(body,trim,s*1.065,.01,0,.055,.11,1.75)
 box(body,black,s*.993,h+.043,-.54,.18,.06,.08)
 panel(body,"mirror",paint,s*1.067,h+.083,-.54,s,1,1)
 panel(body,"lamp",black,s*.64,h-.278,-l-.036,1,1,1)
 box(body,lit(0xe5f6ff),s*.64,h-.272,-l-.084,.38,.052,.021)
 box(body,black,s*.55,-.151,-l-.053,.39,.081,.073)
 box(body,black,s*.55,-.17,l,.38,.24,.14)
 if([0,2,4].includes(k))box(body,black,s*.64,h+.15,l-.21,.09,.31,.12)
 if(o.decal===1||o.decal===2){
 let x=o.decal===1?.19*s:.56*s
 box(body,trim,x,top+.034,(start+end-.35)/2,.185,.012,end-.35-start)
 stripe(body,trim,x,[-l,h-.176],[-l+.43,h-.05],.185)
 stripe(body,trim,x,[-l+.43,h-.05],[-1,h-.01],.185)
 box(body,trim,x,h-.175,l+.018,.19,.23,.023)
 }
 let jet=mesh(root,new T.ConeGeometry(.16,1,9),lit(o.trail),s*.55,-.16,l+.56);jet.rotation.x=PI/2;jets.push(jet)
 for(let a of [-1,1]){
 let hub=new T.Group(),r=k===1?.49:.413;hub.position.set(s*1.005,r-.62,a*l*.618);root.add(hub)
 buildWheel(hub,r,.32,s,o,rimPaint,rubber);wheels.push(hub)
 }
 }
 box(body,black,0,-.21,-l,.91,.18,.08)
 panel(body,"splitter",black,0,-.307,-l-.04)
 panel(body,"diffuser",black,0,-.274,l+.018)
 box(body,lit(teams[team]),0,.02,l+.036,.53,.145,.04)
 if([0,2,4].includes(k))panel(body,"wing",trim,0,h+.32,l-.22)
 // Model-specific details stay inside a shared driving envelope.
 if(k===0)for(let x of [-.87,.87])box(body,black,x,h+.38,l-.22,.06,.22,.45)
 if(k===1)for(let x of [-.94,.94])box(body,paint,x,h+.12,1.24,.16,.24,1.43)
 if(k===2&&!o.topper)box(body,black,0,top+.09,.1,.62,.14,.54)
 if(k===3)box(body,paint,0,top,1.14,1.72,.09,.38)
 if(k===4){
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
  for(let z of [-1,1]){
   let arch=mesh(body,new T.TorusGeometry(k===1?.535:.462,.058,6,28,PI),[1,5].includes(k)?black:paint,x*1.054,(k===1?.49:.413)-.62,z*l*.618)
   arch.rotation.y=PI/2
  }
 }
 for(let j=-2;j<=2;j++)box(body,black,j*.155,-.258,l-.04,.042,.17,.4)
 
 const cap=details(body,o,paint,trim,top+[.034,.034,.034,.034,.034,.195][k],(start+end-.35)/2,1.06,h,l,false)
 batch(body);root.traverse(m=>{if(m.isMesh)m.castShadow=true})
 return finishCar(root,wheels,jets,body,paint,trim,rimPaint,cap,o,windowMat)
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
// Cross-sections share the same centres and radii as boundary().
function goalShell(scene,g,s,color,steps,glass,night){
 steps=Math.min(steps,14)
 const cx=G-ARCH,cy=BAR-ARCH,net=[],shell=[],corners=[]
 const line=(a,b)=>net.push(...a.toArray(),...b.toArray())
 const strip=(a,b,data)=>{
  for(let i=1;i<a.length;i++)
   for(const p of [a[i-1],a[i],b[i],a[i-1],b[i],b[i-1]])data.push(...p.toArray())
 }
 const panel=(data,material)=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3))
  const smooth=mergeVertices(geo)
  smooth.computeVertexNormals();material.side=T.DoubleSide;mesh(g,smooth,material)
 }
 const footSteps=8
 function profile(r,z,foot=false){
  const inset=ARCH-r
  const radius=z>BACK-BEND?Math.max(0,BEND-inset):netRadius(z)
  const base=z>BACK-BEND?BEND:radius
  const side=a=>{
   const row=[]
   if(foot)for(let i=0;i<footSteps;i++){
    const t=i*PI/(2*footSteps)
    row.push(new V(a*(cx+r-radius+radius*Math.sin(t)),base-radius*Math.cos(t),s*z))
   }
   for(let i=0;i<7;i++)row.push(new V(a*(cx+r),base+(cy-base)*i/7,s*z))
   for(let i=0;i<=steps;i++){
    let t=i*PI/(2*steps)
    row.push(new V(a*(cx+r*Math.cos(t)),cy+r*Math.sin(t),s*z))
   }
   return row
  }
  const row=side(-1)
  for(let i=1;i<22;i++)row.push(new V(cx*(i/11-1),cy+r,s*z))
  return row.concat(side(1).reverse())
 }
 let last=profile(ARCH+LIP,L)
 for(let a of [-1,1]){
  const tip=new V(a*(G+LIP),BAR+LIP,s*L)
  for(let i=0;i<steps;i++)for(const t of [i,i+1]){
   if(t===i)corners.push(...tip.toArray())
   const angle=t*PI/(2*steps)
   corners.push(a*(cx+(ARCH+LIP)*Math.cos(angle)),cy+(ARCH+LIP)*Math.sin(angle),s*L)
  }
 }
 panel(corners,glass)
 for(let i=1;i<=steps;i++){
  const angle=i*PI/(2*steps)
  const row=profile(ARCH+LIP*(1-Math.sin(angle)),L+LIP*(1-Math.cos(angle)))
  strip(last,row,shell);last=row
 }
 panel(shell,new T.MeshStandardMaterial({color:0x142339,roughness:.36,metalness:.33}))
 const edge=profile(ARCH+LIP-.15,L+.015)
 mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(edge),edge.length*2,.109,6,false),lit(color))
 const rim=new T.TubeGeometry(new T.CatmullRomCurve3(last),last.length*2,.16,8,false)
 mesh(g,rim,lit(color))
 last=profile(ARCH,L+LIP,true)
 const floor=[],inner=[],baseTrim=[]
 const extend=(row,cross)=>{
  const tail=row.length-1
  for(const j of [0,tail-footSteps])strip(last.slice(j,j+footSteps+1),row.slice(j,j+footSteps+1),floor)
  strip(last.slice(footSteps,-footSteps),row.slice(footSteps,-footSteps),inner)
  const a=last[0],b=row[0]
  if(Math.abs(b.z)>BACK-BEND){
   strip([last[tail],a],[row[tail],b],floor)
   for(let j=-10;j<=10;j++){
    line(new V(cx*j/11,a.y+.022,a.z),new V(cx*j/11,b.y+.022,b.z))
   }
  }
  for(const j of [footSteps,tail-footSteps]){
   const band=v=>[new V(v.x*.999,v.y,v.z),new V(v.x*.999,v.y+.15,v.z)]
   strip(band(last[j]),band(row[j]),baseTrim)
  }
  for(let i=0;i<row.length;i++){
   if(i%2===0&&i>=footSteps&&i<=tail-footSteps)line(last[i],row[i])
   if(cross&&i>footSteps&&i<row.length-footSteps)line(row[i-1],row[i])
  }
  last=row
 }
 for(let i=1;i<=12;i++)extend(profile(ARCH,L+LIP+(BACK-BEND-L-LIP)*i/12,true),i%2===0)
 for(let i=1;i<=steps;i++){
  const t=i*PI/(2*steps)
  extend(profile(ARCH-BEND*(1-Math.cos(t)),BACK-BEND+BEND*Math.sin(t),true),i%4===0||i===steps)
 }
 panel(floor,new T.MeshStandardMaterial({color:night?0x244558:0x25755b,roughness:.85}))
 for(let j=footSteps;j<last.length/2-1;j++){
  const k=last.length-1-j
  strip([last[j],last[k]],[last[j+1],last[k-1]],inner)
  if(j>=footSteps+7+steps-1)break
 }
 panel(inner,new T.MeshBasicMaterial({color:0x102844,transparent:true,opacity:.22,depthWrite:false}))
 strip([last[0],last.at(-1)],[last[0].clone().add(new V(0,.15,0)),last.at(-1).clone().add(new V(0,.15,0))],baseTrim)
 panel(baseTrim,lit(color))
 const depth=s*BACK
 for(let i=-11;i<=11;i++)line(new V(cx*i/11,BEND,depth),new V(cx*i/11,BAR-BEND,depth))
 for(let i=footSteps;i<=footSteps+7;i++)line(last[i],last[last.length-1-i])
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(net,3))
 scene.add(new T.LineSegments(geo,new T.LineBasicMaterial({color,transparent:true,opacity:.64})))
 box(g,night?0x244558:0x25755b,0,-.11,s*(L+BACK)/2,2*(G+LIP),.22,BACK-L)
}

export function stadium(scene,o){
 let g=new T.Group(),night=o.arena===1,beach=o.arena===2
 scene.add(g)
 let mist=night?0x524883:beach?0xbdeaff:0xffd7ad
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
 const stripes=night?['#19434b','#1c5154']:beach?['#20836e','#288974']:['#246c50','#2c7755']
 for(let i=0;i<18;i++){c.fillStyle=stripes[i%2];c.fillRect(0,5*i,52,5.02)}
 c.fillStyle='#ffffff06'
 for(let i=0;i<10;i+=2)c.fillRect(i*5.2,0,5.2,90)
 for(const end of [0,90]){
  c.beginPath();c.ellipse(26,end,15.3,19.6,0,0,2*PI)
  c.strokeStyle=teams[end?0:1]+'a8';c.lineWidth=.19;c.stroke()
  for(let j=0;j<7;j++){
   c.fillStyle=teams[end?0:1]+'28';c.fillRect(17+j*2.75,end?86:0,1.65,4)
  }
 }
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
 // A single repeating patch follows each viewport. Reuse the pitch texture
 // so tips over painted markings inherit their colour.
 if(o.grass){
  const count=[12000,24000,40000][o.detail]
  const blades=new T.InstancedBufferGeometry()
  blades.setAttribute('position',new T.Float32BufferAttribute([-.034,0,0,.034,0,0,0,1,0],3))
  const seed=new Float32Array(count*4)
  for(let i=0;i<seed.length;i++)seed[i]=Math.random()
  blades.setAttribute('seed',new T.InstancedBufferAttribute(seed,4))
  blades.instanceCount=count
  const grass=new T.ShaderMaterial({
   side:T.DoubleSide,uniforms:{turf:{value:turf},time:{value:0}},
   vertexShader:`
   attribute vec4 seed;
   uniform float time;
   varying vec2 uvField;
   varying float light;
   void main(){
    vec2 base=mod(seed.xy*34.-cameraPosition.xz+17.,34.)-17.;
    vec2 p=cameraPosition.xz+base;
    float a=seed.z*6.283185;
    float tip=position.y;
    float fade=1.-smoothstep(10.,16.8,length(base));
    float y=tip*(.07+.12*seed.w)*fade;
    if(abs(p.x)>120.||abs(p.y)>152.||abs(p.x)+abs(p.y)>240.)y=-1.;
    uvField=vec2(.5+p.x/256.,.5-p.y/320.);
    p+=vec2(cos(a),sin(a))*position.x+vec2(.035*sin(time*1.7+p.y*.6)+.044,.023)*tip;
    light=.55+.32*seed.z+.62*tip;
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,y,p.y,1.);
   }`,
   fragmentShader:`
   varying vec2 uvField;
   varying float light;
   uniform sampler2D turf;
   void main(){
    gl_FragColor=vec4(texture2D(turf,uvField).rgb*light,1.);
    #include <colorspace_fragment>
   }`
  })
  const patch=mesh(scene,blades,grass)
  patch.name='Grass';patch.frustumCulled=false
 }
 const board=texture(1024,128,c=>{
  c.fillStyle='#101d32';c.fillRect(0,0,1024,128)
  c.font='italic 900 96px Arial';c.textAlign='center'
  c.fillStyle='#f5fbff';c.fillText('CROSSBAR',512,98)
 })
 let ad=lit(0xffffff);ad.map=board;ad.polygonOffset=true;ad.polygonOffsetFactor=-1;ad.polygonOffsetUnits=-2
 const litWhite=lit(0xfffacd)
 // Round field corners and progressively flatten the turf into the goal line.
 const steps=[10,16,22][o.detail],segments=[14,24,36][o.detail]
 const ring=(d,y)=>{
  const v=[],r=CORNER-d
  for(let q=0;q<4;q++){
   const sx=q<2?1:-1,sz=q===0||q===3?1:-1
   const taper=j=>{
    const x=G+LIP+(14-LIP)*j/steps,rad=rampRadius(x)
    const inset=y>=8?d:y>=rad?0:rad-Math.sqrt(Math.max(0,2*rad*y-y*y))
    v.push([sx*x,y,sz*(L-inset)])
   }
   if(q%2===0)for(let j=0;j<=steps;j++)taper(j)
   for(let j=0;j<=segments;j++){
    const a=(q+j/segments)*PI/2
    v.push([sx*(W-CORNER)+r*Math.sin(a),y,sz*(L-CORNER)+r*Math.cos(a)])
   }
   if(q%2)for(let j=steps;j>=0;j--)taper(j)
  }
  return v
 }
 // One tiled honeycomb sheet wrapped around the perimeter, one across the ceiling.
 const lattice=texture(384,222,(c,w,h)=>{
  c.fillStyle=night?'#2137632c':'#548cb11f';c.fillRect(0,0,w,h)
  c.lineWidth=2.3;c.strokeStyle=night?'#91caff88':'#e1f7ff85'
  for(let i=-1;i<4;i++)for(let j=-1;j<3;j++){
   c.beginPath()
   for(let k=0;k<6;k++){
    const t=k*PI/3
    c.lineTo(i*192+128*Math.cos(t),j*222+(i%2)*111+128*Math.sin(t))
   }
   c.closePath();c.stroke()
  }
 })
 lattice.wrapS=lattice.wrapT=T.RepeatWrapping
 const sheet=new T.MeshBasicMaterial({map:lattice,transparent:true,opacity:.59,depthWrite:false,side:T.DoubleSide})
 const walls=[],coords=[]
 const skin=(lo,hi,material,open=true)=>{
  const data=[],a=ring(...lo),b=ring(...hi)
  let distance=0
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length
   const start=distance
   distance+=Math.hypot(a[i][0]-a[j][0],a[i][2]-a[j][2])
   if(open&&a[i][0]*a[j][0]<0)continue
   if(material===sheet){
    for(const [pt,d] of [[a[i],start],[a[j],distance],[b[j],distance],[a[i],start],[b[j],distance],[b[i],start]]){
     walls.push(...pt);coords.push(d/30,pt[1]/17.32)
    }
    continue
   }
   data.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i])
  }
  if(!data.length)return
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3));geo.computeVertexNormals()
  material.side=T.DoubleSide;mesh(g,geo,material)
 }
 const ramp=new T.MeshStandardMaterial({color:night?0x244558:0x25755b})
 for(let i=0;i<steps;i++){
  const point=j=>[8-8*Math.sin(j*PI/2/steps),8-8*Math.cos(j*PI/2/steps)]
  let a=point(i),b=point(i+1)
  skin(a,b,i/steps<.64?ramp:mat(0x192f45))
  skin([a[0],64-a[1]],[b[0],64-b[1]],mat(0x213650),false)
 }
 skin([0,8],[0,11],mat(black));skin([0,11],[0,11.22],lit(0xffefc8))
 skin([0,55],[0,56],lit(0xa6d8ff),false)
 const glass=new T.MeshBasicMaterial({color:0x8dceff,transparent:true,opacity:.08,depthWrite:false})
 skin([0,11.22],[0,BAR+LIP],sheet);skin([0,BAR+LIP],[0,55],sheet,false)
 const lid=ring(8,64)
 for(let i=0;i<lid.length;i++)for(const p of [[0,64,0],lid[i],lid[(i+1)%lid.length]]){
  walls.push(...p);coords.push(p[0]/36,p[2]/20.785)
 }
 const cage=new T.BufferGeometry()
 cage.setAttribute('position',new T.Float32BufferAttribute(walls,3));cage.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
 mesh(scene,cage,sheet).name='Honeycomb'
 const accent=lit(night?0xb7a1ff:beach?0x64fff1:0xffd997)
 skin([0,54.3],[0,54.5],accent,false)
 for(let s of [-1,1]){
  let color=teams[s===1?0:1]
  goalShell(scene,g,s,color,steps,glass,night)
  for(let a of [-1,1]){
   for(let j=0;j<5;j++)mesh(scene,new T.PlaneGeometry(20.8,2.7),ad,a*127.77,9.48,s*(11.5+j*23)).rotation.y=-a*PI/2
   box(g,color,a*(G+LIP+84)/2,10.96,s*159.9,84-G-LIP,.35,.25)
  }
  for(let j=0;j<8+o.detail*4;j++){
   box(g,j%2?0x354867:0x20334e,s*(134+j*2),10+j*1.35,0,2.01,1.5,258)
   if(o.detail)for(let i=0;i<92;i++)box(g,[0xffbf65,0xdee5ed,0x557091,0x141832][i%4],s*(134+j*2),11+j*1.35,Math.random()*252-126,.9,.6+Math.random()*1.5,1.3)
  }
  const upper=8+o.detail*4
  for(const j of [2,upper-1]){
   box(g,accent,s*(133+j*2),10.51+j*1.35,0,.28,.26,258)
   box(g,black,s*(133+j*2),10.04+j*1.35,0,.31,.65,258)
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

 if(night)for(let z=-144;z<=144;z+=48){
 let curve=new T.QuadraticBezierCurve3(new V(-140,54,z),new V(0,94,z),new V(140,54,z))
 mesh(scene,new T.TubeGeometry(curve,20,.62,5,false),black)
 }
}
// Separate silhouettes for the open-wheel, grand touring and rally bodies.
function racer(o,team){
 const root=new T.Group(),body=new T.Group(),wheels=[],jets=[]
 root.scale.setScalar(1.12);root.add(body)
 const rubber=rubberMaterial()
 const rimPaint=new T.MeshStandardMaterial({color:o.rim||'#c8d5e2',metalness:.52,roughness:.28})
 const fennec=o.model===9,octane=o.model===10
 const buggy=o.model===6||octane,hatch=o.model===8||fennec
 const paint=paintFinish(o)
 const glass=new T.MeshStandardMaterial({color:0x294764,roughness:.15,metalness:.48,envMapIntensity:1.55})
 const alloy=mat(silver),accent=new T.MeshStandardMaterial({color:o.trim}),led=lit(0xeaffff),red=lit(0xff3020),flame=lit(o.trail)
 if(hatch)root.scale.set(1.145,1.12,.99)
 if(octane)root.scale.set(1.07,1.12,1.015)
 const l=buggy?1.77:hatch?1.84:2.1
 const deck=octane?.29:fennec?.44:buggy?.33:hatch?.49:.25,roof=octane?.96:fennec?.98:buggy?1.03:hatch?.93:.72
 const nose=buggy?.46:hatch?.94:.97,waist=buggy?.76:1.06
 const front=octane?-.49:fennec?-.28:buggy?-.31:hatch?-.32:-.14,rear=octane?.43:fennec?1.36:buggy?.51:hatch?1.24:.66
 const width=octane?.59:fennec?.91:buggy?.56:hatch?.86:.74
 if(octane){
  hull(body,paint,[[-l,.39,-.23,.045],[-1.28,.54,-.27,.245],[-.72,.78,-.29,.49],[.19,.87,-.28,.49],[.73,.78,-.24,.42],[1.56,.56,-.17,.33],[l,.45,-.12,.26]])
  hull(body,glass,[[-1.19,.53,.21,.31],[front,.55,.34,.91],[rear,.55,.35,.91],[.91,.59,.36,.5]])
  hull(body,black,[[.55,.51,.4,.65],[.87,.52,.39,.77],[1.38,.48,.29,.58]])
  for(let i=-3;i<=3;i++)box(body,alloy,i*.079,.015,-l-.077,.023,.18,.028).rotation.x=.13
 }else{
 hull(body,paint,[[-l,nose,-.24,deck-.19],[-l+.27,nose+.09,-.28,deck-.11],[-.85,waist,-.32,deck],[.48,waist,-.32,deck+.025],[l-.35,buggy?.67:1.095,-.31,deck+.07],[l,buggy?.61:1,-.24,deck]])
 hull(body,glass,[[-.97,width+.04,deck-.04,deck+.04],[front,width-.06,deck-.02,roof-.04],[rear,width-.06,deck,roof-.04],[l-.14,width+.04,deck,deck+.11]])
 }
 hull(body,paint,[[front-.04,width-.08,roof-.075,roof+.035],[front+.17,width,roof-.09,roof+.08],[rear,width,roof-.07,roof+.055],[rear+.1,width-.05,roof-.1,roof+.025]])
 box(body,black,0,-.25,-l,2*nose+.14,.14,.16)
 box(body,black,0,deck-.27,-l-.025,nose*1.94,.24,.08)
 if(!buggy){
  for(let i=0;i<3;i++)box(body,black,0,-.171+.051*i,-l-.085,1.01,.023,.063)
  box(body,paint,0,-.202,-l-.059,1.92,.077,.116)
  panel(body,"splitter",black,0,-.322,-l-.079)
  panel(body,"diffuser",black,0,-.268,l+.024)
 }
 box(body,black,0,-.225,l,buggy?1.23:1.98,.21,.14)
 box(body,lit(teams[team]),0,deck-.1,l+.025,.52,.075,.06)
 for(let s of [-1,1]){
  const point=(x,y,z)=>new V(x*s,y,z)
  const rail=(m,a,b,r)=>bar(body,m,point(...a),point(...b),r)
  if(!octane)rail(paint,[width+.04,deck,-.97],[width-.045,roof,front],.067)
  if(!octane)rail(paint,[width-.045,roof,rear],[width+.045,deck+.07,l-.14],hatch?.145:.088)
  if(!octane&&!fennec)rail(black,[width,deck,.28],[width-.045,roof,.32],.061)
  rail(paint,[waist+(buggy?.084:0),-.21,-.67],[waist+(buggy?.084:0),-.21,.67],.115)
  rail(accent,[waist+(buggy?.143:.059),-.21,-.63],[waist+(buggy?.143:.059),-.21,.63],.031)
  if(octane){
   rail(black,[.548,.465,-.73],[.555,.464,.67],.042)
   rail(paint,[.57,.29,-1.19],[.54,.94,front],.093)
   rail(paint,[.55,.94,rear],[.64,.39,.89],.12)
   // One continuous rolled panel per wheel, with a slim inner return.
   for(const z of [-1.18,1.18]){
    const path=new T.Shape()
    path.absarc(0,0,.647,.65,PI-.65,false)
    path.absarc(0,0,.59,PI-.65,.65,true)
    path.closePath()
    const geo=new T.ExtrudeGeometry(path,{depth:.4,bevelEnabled:true,bevelSize:.014,bevelThickness:.015,bevelSegments:2,curveSegments:10})
    mesh(body,geo,paint,s*1.035-.2,-.095,z).rotation.y=PI/2
   }
  }
  if(fennec){
   rail(black,[1.063,-.14,.24],[1.067,.34,.44],.031)
   rail(paint,[.945,.47,.69],[.865,.97,.79],.092)
  }
  if(o.decal===1||o.decal===2){
   const x=s*(o.decal===1?.13:width*(octane?.53:.66))
   if(octane){
    stripe(body,accent,x,[-l,.049],[-1.28,.249])
    stripe(body,accent,x,[-1.28,.249],[-1.175,.297])
   }else{
   stripe(body,accent,x,[-l,deck-.185],[-l+.27,deck-.105])
   stripe(body,accent,x,[-l+.27,deck-.105],[-.945,deck-.008])
   }
   stripe(body,accent,x,[front+.17,roof+.084],[rear,roof+.059])
  }
  const r=buggy?.525:hatch?.47:.445
  for(let a of [-1,1]){
   const z=a*(buggy?1.18:hatch?1.16:1.32),x=buggy?1.035:.97
   let hub=new T.Group();hub.position.set(s*x,r-.62,z);root.add(hub);wheels.push(hub)
   buildWheel(hub,r,.43,s,o,rimPaint,rubber)
   if(buggy){
    rail(alloy,[.4,-.24,z-.24],[1,-.08,z],.083)
    rail(black,[.38,.05,z+.3],[1,-.08,z],.105)
   }
   if(octane)continue
   const fender=mesh(body,new T.TorusGeometry(r+.071,buggy?.052:.078,6,28,buggy?1.88:PI),buggy?paint:black,s*(buggy?.96:1.079),r-.62,z)
   fender.rotation.order='YXZ';fender.rotation.y=PI/2;fender.rotation.z=buggy?.63:0
  }
  if(fennec){
   panel(body,"lamp",black,s*.69,.176,-l-.076,1.11,1.72,1.2)
   box(body,led,s*.68,-.094,-l-.1,.27,.033,.027)
   box(body,led,s*.68,.211,-l-.137,.39,.03,.025)
   for(let j=0;j<3;j++)box(body,j===2?led:alloy,s*(.542+.113*j),.152,-l-.137,.073,.055,.026)
   box(body,led,s*.86,.151,-l-.12,.035,.121,.025)
  }else if(buggy||hatch){
   const x=octane?.36:buggy?.32:.73
   mesh(body,new T.CylinderGeometry(.148,.148,.115,20),black,x*s,deck-.235,-l-.065).rotation.x=PI/2
   mesh(body,new T.CylinderGeometry(.106,.106,.12,20),alloy,x*s,deck-.235,-l-.078).rotation.x=PI/2
   mesh(body,new T.TorusGeometry(.106,.012,5,20),led,x*s,deck-.235,-l-.142)
   mesh(body,new T.CylinderGeometry(.069,.069,.025,16),black,x*s,deck-.235,-l-.135).rotation.x=PI/2
   mesh(body,new T.SphereGeometry(.047,10,6),led,x*s,deck-.235,-l-.13)
  }else{
   rail(led,[.44,.07,-l-.066],[.91,.07,-l-.066],.058)
   rail(led,[.91,.07,-l-.066],[1.065,.18,-l+.35],.05)
  }
  if(buggy){
   const side=octane?.865:.767
   for(let j=0;j<3;j++){
    const z=.11+j*.115
    rail(black,[side+.015,-.061,z-.055],[side-.004,.179,z+.038],.042)
   }
   rail(black,[.46,.12,1.08],[.65,1.09,1.69],.085)
   rail(alloy,[.55,.21,1.61],[.65,1.08,1.69],.065)
   box(body,paint,s*1.02,1.09,1.69,.064,.32,.57).rotation.x=.18
  }else{
   panel(body,"mirror",paint,s*1.05,deck+.068,-.553,s,1,1)
  }
  const ex=buggy?.335:.58
  if(!hatch)box(body,red,s*(buggy?.44:.69),deck-.093,l+.036,buggy?.25:.52,.085,.052)
  for(const [r,d,m] of [[.17,.16,alloy],[.127,.19,black],[.072,.2,flame]])mesh(body,new T.CylinderGeometry(r,r,d,18),m,s*ex,-.09,l+.063).rotation.x=PI/2
  const jet=mesh(root,new T.ConeGeometry(.18,1,12),flame,s*ex,-.09,l+.55);jet.rotation.x=PI/2;jets.push(jet)
 }
 if(buggy){
  panel(body,"wing",paint,0,1.1,1.69)
  box(body,accent,0,1.13,1.894,1.36,.032,.051)
  if(!octane)for(let j=0;j<5;j++)box(body,black,0,.87-.102*j,.84+.14*j,.97,.052,.145)
 }else if(hatch){
  for(const s of [-1,1]){
   box(body,black,s*.68,.23,l+.027,.61,.225,.072)
   box(body,red,s*.68,.27,l+.074,.535,.06,.024)
  }

  panel(body,"wing",paint,0,roof+.063,1.47,.935,.86,.92)
  for(let i=-2;i<=2;i++)box(body,black,i*.142,deck-.25,-l-.077,.058,.18,.027)
 }else{
  panel(body,"wing",paint,0,.41,1.98,1.05,1,.8)
  for(let j=0;j<4;j++)box(body,black,0,.224+j*.022,-1.66+j*.133,.65,.06,.083)
 }
 if(buggy){
  for(let j=0;j<4;j++)box(body,alloy,0,.695-j*.045,.94+.105*j,.75,.035,.062)
  for(const s of [-1,1]){
   bar(body,alloy,new V(.23*s,-.25,-l-.116),new V(.23*s,.04,-l-.117),.042)
   bar(body,black,new V(.46*s,.66,.88),new V(.61*s,.29,1.31),.061)
  }
  box(body,alloy,0,-.246,-l-.11,1.09,.048,.045)
 }else{
  for(const s of [-1,1]){
   bar(body,black,new V(s*(width+.025),deck+.04,-.855),new V(s*(width+.025),deck+.085,rear),.039)
   box(body,black,s*1.05,deck+.073,-.456,.193,.078,.015)
  }
 }
 const cap=details(body,o,paint,accent,roof+.073,(front+rear)/2,waist,deck,l,buggy)
 batch(body);root.traverse(a=>{if(a.isMesh)a.castShadow=true})
 return finishCar(root,wheels,jets,body,paint,accent,rimPaint,cap,o,glass)
}

function finishCar(root,wheels,jets,body,paint,trim,rimPaint,cap,o,glass){
 // Bake window gradients and lower panel shading once, with no extra draw passes.
 for(const obj of body.children){
  if(obj.material!==paint&&obj.material!==glass)continue
  const pane=obj.material===glass
  const geo=obj.geometry,pos=geo.attributes.position,norm=geo.attributes.normal
  geo.computeBoundingBox()
  const {min,max}=geo.boundingBox
  const tints=new Float32Array(3*pos.count)
  for(let i=0;i<pos.count;i++){
   const h=(pos.getY(i)-min.y)/(max.y-min.y)
   const sky=Math.max(0,norm.getY(i))
   const f=pane?.11+.98*h*h+.34*sky:.42+.5*Math.min(1,h*2.1)+.08*sky
   tints.set([f,f,f],3*i)
  }
  geo.setAttribute('color',new T.BufferAttribute(tints,3));obj.material.vertexColors=true
 }
 const paints={rim:[rimPaint],cap:cap?[cap]:[],paint:[paint],trim:[trim],trail:jets.map(j=>j.material)}
 root.traverse(a=>{if(a.isMesh&&cache.get(a.material.color.getHex())!==a.material)a.material.userData.owned=true})
 const ribbon=new T.Color(o.ribbon||o.trail)
 paints.ribbon=[{color:ribbon}]
 return Object.assign(root,{wheels,jets,body,paints,ribbon,halo:body.getObjectByName('Halo')})
}

// Standalone catalogue items share the same materials and geometry as the full build.
export function cosmetic(key,o){
 const g=new T.Group()
 if(key==='topper'){
  topper(g,o,0,0,new T.MeshStandardMaterial({color:o.trim}))
 }else if(key==='wheel'){
  buildWheel(g,.5,.43,1,o,new T.MeshStandardMaterial({color:o.rim,metalness:.52,roughness:.28}),rubberMaterial())
 }else if(key==='finish'){
  mesh(g,new T.SphereGeometry(.53,40,24),paintFinish(o))
 }else if(key==='decal'){
  const ink=lit(o.trim)
  if(o.decal===1||o.decal===2){
   for(const side of [-1,1])box(g,ink,side*(o.decal===1?.105:.43),0,0,.135,.97,.025).rotation.z=-.21
  }else if(o.decal===3){
   for(const x of [-.32,0,.32])box(g,ink,x,0,0,.168,.88,.025).rotation.z=-.45
  }else if(o.decal===4){
   bar(g,ink,new V(-.8,-.29,0),new V(.78,-.29,0),.12)
   bar(g,ink,new V(-.57,-.29,0),new V(-.16,.38,0),.12)
  }
 }
 g.traverse(a=>{if(a.isMesh&&cache.get(a.material.color.getHex())!==a.material)a.material.userData.owned=true})
 return g
}
