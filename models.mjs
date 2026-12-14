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
 let k=o.model,l=[1.99,2.05,1.87,1.6][k],h=[.32,.58,.43,.38][k],top=[.85,1.26,1.05,.97][k]
 let paint=new T.MeshStandardMaterial({color:o.paint,roughness:[.88,.19,.33][o.finish],metalness:[0,.12,.48][o.finish]}),trim=mat(o.trim)
 let windowMat=new T.MeshStandardMaterial({color:0x193047,roughness:.11,metalness:.35})
 hull(body,paint,[[-l,.87,-.29,h-.18],[-l+.43,1.04,-.31,h-.055],[-.7,1.06,-.32,h],[.8,1.07,-.32,h],[l-.25,1.04,-.27,h+.015],[l,.94,-.21,h-.04]])
 let end=k===1?.52:l-.26,start=k===1?-.64:-.34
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
 if(k!==1)box(body,black,s*.64,h+.15,l-.21,.09,.31,.12)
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
 if(k!==1)box(body,trim,0,h+.32,l-.22,2.16,.085,.35)
 if(k===2)for(let x of [-.36,-.12,.12,.36])mesh(body,new T.CylinderGeometry(.1,.1,.13,10),lit(0xfff4ce),x,.11,-l-.07).rotation.x=PI/2
 batch(body);root.traverse(m=>{if(m.isMesh)m.castShadow=true})
 return Object.assign(root,{wheels,jets,body})
}
export function football(){
 let g=new T.Group();mesh(g,new T.SphereGeometry(R*.99,36,24),0xf4efe2)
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
 scene.fog=new T.FogExp2(mist,.006)
 let sky=texture(16,512,c=>{
 let grad=c.createLinearGradient(0,0,0,512)
 grad.addColorStop(0,night?'#0a1129':'#21538d');grad.addColorStop(.38,night?'#20264e':beach?'#54bfff':'#aa9ac1');grad.addColorStop(.5,'#'+mist.toString(16));grad.addColorStop(1,'#475769')
 c.fillStyle=grad;c.fillRect(0,0,16,512)
 })
 mesh(scene,new T.SphereGeometry(185,32,32),new T.MeshBasicMaterial({map:sky,side:T.BackSide,fog:false}))
 mesh(g,new T.SphereGeometry(7,24,16),lit(night?0xd2e5ff:0xfff6c8),-33,27,-101)
 let sun=new T.DirectionalLight(night?0xccdcff:0xffebd3,night?1.65:2.1)
 sun.position.set(-26,45,-27);scene.add(sun,new T.HemisphereLight(0xf1f7ff,0xb2a7a2,night?1.42:1.91))
 sun.castShadow=!!o.shadows;sun.shadow.mapSize.setScalar(o.shadows===2?2048:1024)
 Object.assign(sun.shadow.camera,{left:-60,right:60,top:60,bottom:-60,near:.1,far:150});sun.shadow.bias=-.0005
 let w=[512,1024,2048][o.textures]
 let turf=texture(w,w*2,(c,w,h)=>{
 c.scale(w/52,h/90)
 for(let i=0;i<18;i++){c.fillStyle=i%2?'#277b60':'#2b8467';c.fillRect(0,5*i,52,5.02)}
 for(let i=0;i<w*75;i++){c.fillStyle=i%2?'#ffffff15':'#00182b20';c.fillRect(Math.random()*52,Math.random()*90,.06,.12)}
 c.strokeStyle='#e3eee0';c.lineWidth=.17;c.strokeRect(3,3,46,84);c.fillStyle='#e3eee0';c.fillRect(3,44.9,46,.2)
 c.beginPath();c.arc(26,45,8,0,2*PI);c.stroke()
 for(let j=0;j<2;j++){
 c.strokeStyle=teams[1-j];c.lineWidth=.36;c.strokeRect(12,j?76:0,28,14)
 c.fillStyle=teams[1-j]+'45';c.fillRect(12,j?76:0,28,14)
 c.fillStyle='#ffffffa0'
 for(let x of [6,46])for(let y=9;y<42;y+=8){c.beginPath();c.moveTo(x-1,j?90-y:y);c.lineTo(x,j?91-y:y-1);c.lineTo(x+1,j?90-y:y);c.stroke()}
 }
 })
 let pitch=mesh(scene,new T.PlaneGeometry(52,90),new T.MeshStandardMaterial({map:turf,roughness:.96}))
 pitch.rotation.x=-PI/2;pitch.receiveShadow=true
 const board=texture(1024,96,c=>{c.fillStyle='#101d32';c.fillRect(0,0,1024,96);c.fillStyle='#ffcf54';c.font='italic 900 65px Arial';c.fillText('///    CROSSBAR',42,71);c.fillStyle='#f0f4ef';c.fillText('APEX   07',644,71)})
 let ad=lit(0xffffff);ad.map=board
 for(let s of [-1,1]){
 let color=teams[s===1?0:1]
 for(let j=0;j<12;j++){
 let a=j*PI/24,b=a+PI/24
 for(let end of [0,1]){
 let start=end?40:21,mid=(a+b)/2
 let x=s*(start+5*Math.sin(mid)),y=5-5*Math.cos(mid)
 for(let side of end?[-1,1]:[0]){
 let ramp=box(g,j<5?0x327962:0x273e52,end?side*17.5:x,y,end?x:0,end?17:.68,.08,end?.68:80)
 if(end)ramp.rotation.x=-s*mid
 else ramp.rotation.z=s*mid
 }
 }
 }
 for(let i=-2;i<=2;i++)mesh(scene,new T.PlaneGeometry(15.85,1.48),ad,s*25.92,5.55,i*16).rotation.y=-s*PI/2
 box(g,black,s*26,5.6,0,.15,1.65,81)
 box(g,0xf6e7c4,s*26,6.5,0,.18,.1,81)
 for(let a of [-1,1]){
 box(g,color,a*9,3.5,s*45,.5,7.3,.5)
 box(g,color,a*9,7,s*48,.28,.28,6)
 box(g,black,a*17.4,5.6,s*45,16.8,1.7,.19)
 box(g,color,a*17.4,6.5,s*45,16.8,.15,.25)
 for(let j=0;j<8;j++)box(g,color,a*9,j,s*48,.045,.045,6)
 }
 box(g,color,0,7,s*45,18.5,.5,.5);box(g,0x243a50,0,-.1,s*48,18,.2,6)
 for(let j=-9;j<=9;j++)box(g,color,j,3.5,s*51,.055,7,.055)
 for(let j=0;j<=7;j++)box(g,color,0,j,s*51,18,.055,.055)
 for(let j=0;j<4+o.detail*3;j++){
 box(g,j%2?0x394e68:0x263951,s*(28+j),5+j*.57,0,1,.75,97)
 if(o.detail)for(let i=0;i<80;i++)box(g,[0xf9b766,0xdee5ed,0x557091,0x141832][i%4],s*(28+j),5.57+j*.57,Math.random()*92-46,.4,.4+Math.random()*.5,.42)
 }
 for(let z of [-38,-16,16,38]){
 box(g,black,s*29,10,z,.31,20,.31)
 box(g,black,s*29,19,z,.52,2,6)
 for(let j=-3;j<=3;j++)box(g,0xfffacd,s*28.65,19,z+j*.8,.25,1.48,.63)
 }
 }
 for(let i=0;i<42;i++){
 let a=2*PI*i/42,x=Math.cos(a)*79,z=Math.sin(a)*85,h=10+Math.random()*26
 if(night){
 box(g,i%2?0x21304b:0x323a62,x,h/2,z,8,h,8)
 for(let y=4;y<h;y+=2)box(g,i%3?0x989acf:0xeac07d,x,y,z,8.05,.26,8.05)
 }else if(beach){
 if(i===0)box(g,0x228fbb,0,-1,0,250,.2,250)
 x*=.69;z*=.68;h*=.53
 bar(g,0x915137,new V(x,0,z),new V(x+2,h,z),.45)
 for(let j=0;j<8;j++){
 let leaf=mesh(g,new T.ConeGeometry(.85,6,5),j%2?0x35984c:0x21794a,x+2+2.4*Math.cos(j),h,z+2.4*Math.sin(j))
 leaf.quaternion.setFromUnitVectors(new V(0,1,0),new V(Math.cos(j),-.2,Math.sin(j)).normalize())
 }
 }else{
 mesh(g,new T.ConeGeometry(19,h*1.5,6),[0x535073,0x7e6686,0x916e82][i%3],x,h*.55,z)
 mesh(g,new T.ConeGeometry(4.95,h*.38,6),0xffe7d7,x,h*1.115,z)
 }
 }
 batch(g)
 let grid=new T.GridHelper(100,20,0xb9d5e2,0xd9eafa);grid.position.y=20;grid.scale.x=.52;grid.material.transparent=true;grid.material.opacity=.15;scene.add(grid)
 if(night)for(let z=-40;z<=40;z+=10){
 let curve=new T.QuadraticBezierCurve3(new V(-29,17,z),new V(0,35,z),new V(29,17,z))
 mesh(scene,new T.TubeGeometry(curve,16,.18,5,false),black)
 }
}
