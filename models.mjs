import * as T from './three.module.js'
import {mergeGeometries} from './BufferGeometryUtils.js'
import {V,R,G,L,W,BAR,CORNER,rampRadius,LIP,ARCH,BACK,BEND} from './physics.mjs'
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
// Round the shoulders of each section and ease through the profile breaks.
// The straight portions stay straight so the body still meets the fitted trim.
function hull(g,m,rows){
 const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
 const profile=[rows[0]]
 for(let i=1;i<rows.length-1;i++){
  const a=rows[i-1],b=rows[i],c=rows[i+1]
  const left=blend(b,a,Math.min(.3,.14/(b[0]-a[0])))
  const right=blend(b,c,Math.min(.3,.14/(c[0]-b[0])))
  for(let j=0;j<=4;j++){
   const t=j/4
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
 return new T.LatheGeometry([...profile,...profile.slice().reverse().map(([x,y])=>[x,-y])].map(([x,y])=>new T.Vector2(x,y)),36)
}
export function car(o,team){
 if(o.model>=6)return racer(o,team) 
 const root=new T.Group(),body=new T.Group(),wheels=[],jets=[]
 root.scale.setScalar(1.12);root.add(body)
 let k=o.model,l=[1.99,2.05,1.87,1.6,2.12,1.94][k],h=[.32,.58,.43,.38,.23,.54][k],top=[.85,1.26,1.05,.97,.69,1.18][k]
 let paint=new T.MeshStandardMaterial({color:o.paint,roughness:[.88,.19,.33][o.finish],metalness:[0,.12,.48][o.finish]}),trim=new T.MeshStandardMaterial({color:o.trim})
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
 let tire=mesh(hub,tireShape(r,.32),black);tire.rotation.z=PI/2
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
   let arch=mesh(body,new T.TorusGeometry(k===1?.535:.462,.058,10,32,PI),[1,5].includes(k)?black:paint,x*1.054,(k===1?.49:.413)-.62,z*l*.618)
   arch.rotation.y=PI/2
  }
 }
 for(let j=-2;j<=2;j++)box(body,black,j*.155,-.258,l-.04,.042,.17,.4)
 
 batch(body);root.traverse(m=>{if(m.isMesh)m.castShadow=true})
 return finishCar(root,wheels,jets,body,paint,trim)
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
 const cx=G-ARCH,cy=BAR-ARCH,net=[],shell=[],corners=[]
 const line=(a,b)=>net.push(...a.toArray(),...b.toArray())
 const strip=(a,b,data)=>{
  for(let i=1;i<a.length;i++)
   for(const p of [a[i-1],a[i],b[i],a[i-1],b[i],b[i-1]])data.push(...p.toArray())
 }
 const panel=(data,material)=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3))
  geo.computeVertexNormals();material.side=T.DoubleSide;mesh(g,geo,material)
 }
 function profile(r,z){
  const side=a=>{
   const row=[]
   for(let i=0;i<7;i++)row.push(new V(a*(cx+r),cy*i/7,s*z))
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
 panel(shell,new T.MeshStandardMaterial({color,roughness:.4,metalness:.22}))
 const rim=new T.TubeGeometry(new T.CatmullRomCurve3(last),last.length*2,.16,8,false)
 mesh(g,rim,lit(color))
 const extend=(row,cross)=>{
  for(let i=0;i<row.length;i++){
   if(i<7||i>=row.length-7||i%2===0)line(last[i],row[i])
   if(cross&&i)line(row[i-1],row[i])
  }
  last=row
 }
 for(let i=1;i<=10;i++)extend(profile(ARCH,L+LIP+(BACK-BEND-L-LIP)*i/10),true)
 for(let i=1;i<=steps;i++){
  const t=i*PI/(2*steps)
  extend(profile(ARCH-BEND*(1-Math.cos(t)),BACK-BEND+BEND*Math.sin(t)),i%4===0||i===steps)
 }
 const depth=s*BACK
 for(let i=-11;i<=11;i++)line(new V(cx*i/11,0,depth),new V(cx*i/11,BAR-BEND,depth))
 for(let i=0;i<=7;i++)line(last[i],last[last.length-1-i])
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(net,3))
 scene.add(new T.LineSegments(geo,new T.LineBasicMaterial({color,transparent:true,opacity:.64})))
 box(g,night?0x244558:0x25755b,0,-.11,s*(L+BACK)/2,2*(G+LIP),.22,BACK-L)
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
 const skin=(lo,hi,material,open=true)=>{
  const data=[],a=ring(...lo),b=ring(...hi)
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length
   if(open&&a[i][0]*a[j][0]<0)continue
   data.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i])
  }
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
 skin([0,11.22],[0,BAR+LIP],glass);skin([0,BAR+LIP],[0,55],glass,false)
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
// Separate silhouettes for the open-wheel, grand touring and rally bodies.
function racer(o,team){
 const root=new T.Group(),body=new T.Group(),wheels=[],jets=[]
 root.scale.setScalar(1.12);root.add(body)
 const fennec=o.model===9,octane=o.model===10
 const buggy=o.model===6||octane,hatch=o.model===8||fennec
 const paint=new T.MeshStandardMaterial({color:o.paint,roughness:[.76,.21,.32][o.finish],metalness:[.04,.25,.55][o.finish]})
 const glass=new T.MeshStandardMaterial({color:0x122339,roughness:.1,metalness:.42})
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
 box(body,black,0,-.225,l,buggy?1.23:1.98,.21,.14)
 box(body,lit(teams[team]),0,deck-.1,l+.025,.52,.075,.06)
 for(let s of [-1,1]){
  const point=(x,y,z)=>new V(x*s,y,z)
  const rail=(m,a,b,r)=>bar(body,m,point(...a),point(...b),r)
  if(!octane)rail(paint,[width+.04,deck,-.97],[width-.045,roof,front],.067)
  if(!octane)rail(paint,[width-.045,roof,rear],[width+.045,deck+.07,l-.14],hatch?.145:.088)
  if(!octane)rail(black,[width,deck,.28],[width-.045,roof,.32],.061)
  rail(paint,[waist,-.21,-.67],[waist,-.21,.67],.115)
  rail(accent,[waist+.059,-.21,-.63],[waist+.059,-.21,.63],.031)
  if(octane){
   rail(paint,[.57,.29,-1.19],[.54,.94,front],.093)
   rail(paint,[.55,.94,rear],[.64,.39,.89],.12)
   // One continuous rolled panel per wheel, with a slim inner return.
   for(const z of [-1.18,1.18]){
    const path=new T.Shape()
    path.absarc(0,0,.647,.65,PI-.65,false)
    path.absarc(0,0,.59,PI-.65,.65,true)
    path.closePath()
    const geo=new T.ExtrudeGeometry(path,{depth:.4,bevelEnabled:true,bevelSize:.014,bevelThickness:.015,bevelSegments:2,curveSegments:18})
    mesh(body,geo,paint,s*1.035-.2,-.095,z).rotation.y=PI/2
   }
  }
  if(fennec){
   rail(black,[1.065,-.14,.24],[1.069,.38,.5],.075)
   rail(paint,[.94,.47,.88],[.87,.97,.88],.087)
  }
  if(o.decal){
   const x=o.decal===1?.13:width*(octane?.53:.66)
   if(octane){
    rail(accent,[x,.059,-l],[x,.26,-1.28],.054)
    rail(accent,[x,.26,-1.28],[x,.325,-1.14],.054)
   }else{
   rail(accent,[x,deck-.175,-l],[x,deck-.094,-l+.27],.068)
   rail(accent,[x,deck-.094,-l+.27],[x,deck+.016,-.94],.068)
   }
   rail(accent,[x,roof+.09,front+.15],[x,roof+.065,rear],.068)
  }
  const r=buggy?.525:hatch?.47:.445
  for(let a of [-1,1]){
   const z=a*(buggy?1.18:hatch?1.16:1.32),x=buggy?1.035:.97
   let hub=new T.Group();hub.position.set(s*x,r-.62,z);root.add(hub);wheels.push(hub)
   const rim=(m,radius,length)=>mesh(hub,new T.CylinderGeometry(radius,radius,length,32),m).rotation.z=PI/2
   mesh(hub,tireShape(r,.43),0x11151c).rotation.z=PI/2;rim(o.wheel===1?0xe9af51:alloy,r*.74,.445);rim(black,r*.625,.45);rim(accent,.093,.485)
   for(let j=0;j<5+o.wheel;j++){
    let a=j*PI/(5+o.wheel)
    box(hub,[alloy,0xe9af51,0x435672][o.wheel],s*.23,0,0,.022,.04,r*1.34).rotation.x=a
   }
   if(buggy){
    rail(alloy,[.4,-.24,z-.24],[1,-.08,z],.083)
    rail(black,[.38,.05,z+.3],[1,-.08,z],.105)
   }
   batch(hub)
   if(octane)continue
   const fender=mesh(body,new T.TorusGeometry(r+.071,buggy?.052:.078,10,32,buggy?1.88:PI),buggy?paint:black,s*(buggy?.96:1.079),r-.62,z)
   fender.rotation.order='YXZ';fender.rotation.y=PI/2;fender.rotation.z=buggy?.63:0
  }
  if(fennec){
   box(body,black,s*.69,.176,-l-.065,.53,.22,.095)
   box(body,led,s*.68,.203,-l-.12,.39,.077,.025)
   box(body,led,s*.86,.151,-l-.12,.035,.121,.025)
  }else if(buggy||hatch){
   const x=octane?.36:buggy?.32:.73
   mesh(body,new T.CylinderGeometry(.148,.148,.115,20),black,x*s,deck-.235,-l-.065).rotation.x=PI/2
   mesh(body,new T.CylinderGeometry(.104,.104,.12,20),led,x*s,deck-.235,-l-.08).rotation.x=PI/2
  }else{
   rail(led,[.44,.07,-l-.066],[.91,.07,-l-.066],.058)
   rail(led,[.91,.07,-l-.066],[1.065,.18,-l+.35],.05)
  }
  if(buggy){
   rail(black,[.46,.12,1.08],[.65,1.09,1.69],.085)
   rail(alloy,[.55,.21,1.61],[.65,1.08,1.69],.065)
   box(body,paint,s*1.02,1.09,1.69,.064,.32,.57).rotation.x=.18
  }else{
   box(body,paint,s*1.04,deck+.06,-.55,.28,.135,.18)
  }
  const ex=buggy?.335:.58
  if(!hatch)box(body,red,s*(buggy?.44:.69),deck-.093,l+.036,buggy?.25:.52,.085,.052)
  for(const [r,d,m] of [[.17,.16,alloy],[.127,.19,black],[.072,.2,flame]])mesh(body,new T.CylinderGeometry(r,r,d,18),m,s*ex,-.09,l+.063).rotation.x=PI/2
  const jet=mesh(root,new T.ConeGeometry(.18,1,12),flame,s*ex,-.09,l+.55);jet.rotation.x=PI/2;jets.push(jet)
 }
 if(buggy){
  box(body,paint,0,1.1,1.69,2.06,.077,.48).rotation.x=.18
  box(body,accent,0,1.145,1.91,2.09,.075,.062)
  if(!octane)for(let j=0;j<5;j++)box(body,black,0,.87-.102*j,.84+.14*j,.97,.052,.145)
 }else if(hatch){
  for(const s of [-1,1]){
   box(body,black,s*.68,.23,l+.027,.61,.225,.072)
   box(body,red,s*.68,.27,l+.074,.535,.06,.024)
  }

  box(body,paint,0,roof+.065,1.47,1.86,.095,.42)
  for(let i=-2;i<=2;i++)box(body,black,i*.142,deck-.25,-l-.077,.058,.18,.027)
 }else{
  box(body,paint,0,.39,1.98,2.16,.097,.28).rotation.x=.24
  for(let j=0;j<4;j++)box(body,black,0,.224+j*.022,-1.66+j*.133,.65,.06,.083)
 }
 batch(body);root.traverse(a=>{if(a.isMesh)a.castShadow=true})
 return finishCar(root,wheels,jets,body,paint,accent)
}

function finishCar(root,wheels,jets,body,paint,trim){
 const paints={paint:[paint],trim:[trim],trail:jets.map(j=>j.material)}
 root.traverse(a=>{if(a.isMesh&&cache.get(a.material.color.getHex())!==a.material)a.material.userData.owned=true})
 return Object.assign(root,{wheels,jets,body,paints})
}
