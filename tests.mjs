import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,up,R,dt} from './physics.mjs'
import {read,keys,defaults} from './input.mjs'
import {car,football,stadium} from './models.mjs'
import {Scene} from './three.module.js'
const run=(m,n,input=[])=>{for(let i=0;i<n;i++)m.step(input)}
test('all team arrangements',()=>{
 for(let [duo,mode,teams] of [[false,'duel','01'],[false,'teams','0011'],[true,'duel','01'],[true,'teams','0101'],[true,'coop','0011']]){
 let m=new Match({duo,mode});assert.equal(m.cars.map(c=>c.team).join(''),teams)
 assert.equal(m.cars.filter(c=>c.id).length,duo?2:1)
 }
})
test('shared keyboard with independent steering and boost',()=>{
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[]}})
 let m=new Match({duo:true,mode:'duel',minutes:1});m.phase='live'
 for(let k of ['KeyW','ShiftLeft','ArrowUp','ArrowLeft'])keys.add(k)
 for(let i=0;i<63;i++)m.step(read(defaults,m))
 let [a,b]=m.cars;assert(a.p.z<108&&b.p.z>-111&&Math.abs(b.p.x)>.1);assert(a.fuel<b.fuel);keys.clear()
})
test('double jump, recovery, sustained wall and ceiling ride',()=>{
 let m=new Match({free:true}),c=m.cars[0]
 m.step([{jump:true}]);run(m,10);let v=c.v.y;m.step([{jump:true}]);assert(c.v.y>v)
 run(m,300);assert(c.ground)
 m.reset();c.q.setFromAxisAngle(up(c),-Math.PI/2);run(m,450,[{gas:1,boost:true}])
 assert(c.p.y>63&&up(c).y<-.9);assert.equal(c.fuel,100)
})
test('boost pads restore correct amounts and respawn',()=>{
 for(let big of [false,true]){
 let m=new Match({duo:true,mode:'duel'}),p=m.pads.find(p=>p.big===big),c=m.cars[0]
 m.phase='live';c.p.copy(p.p);c.p.y=.62;m.step()
 assert.equal(c.fuel,big?100:57);assert.equal(p.t,big?10:4)
 c.p.set(0,.62,24);run(m,(big?10:4)*120+1);assert.equal(p.t,0)
 }
})
test('goal mouth and post rejection at full speed',()=>{
 for(let x of [0,26.8,56]){
 let m=new Match({duo:true,mode:'duel',limit:1});m.phase='live';m.ball.p.set(x,3,-152);m.ball.v.z=-48;run(m,39)
 assert.equal(m.score[0],x===0?1:0)
 if(!x){m.wait=0;m.step();assert.equal(m.phase,'end')}
 else assert(m.ball.p.z>=-160)
 }
})
test('last airborne play, overtime, sudden death',()=>{
 let m=new Match({minutes:1,duo:true,mode:'duel'});m.phase='live';m.clock=dt;m.ball.p.y=5;m.step()
 assert(!m.ot);run(m,120);assert(m.ot);run(m,370);m.ball.p.set(0,3,164);m.step();assert(m.won)
})
test('simulated matches stay bounded at all difficulties',()=>{
 for(let difficulty of [0,1,2]){
 let m=new Match({difficulty,mode:'teams',minutes:3})
 for(let i=0;i<21600;i++){m.step([{gas:1,steer:Math.sin(i/275),boost:i%315<80,jump:i%256===0}])
 for(let c of [...m.cars,m.ball])assert(c.p.length()<206&&c.p.y>=-.2&&c.p.y<65)
 }
 }
})
test('procedural meshes and all arenas construct with finite geometry',()=>{
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})})})}
 let s=new Scene();s.add(football())
 for(let model=0;model<9;model++)s.add(car({model,paint:'#4572ff',trim:'#ffee88',trail:'#00ffaa',finish:1,wheel:2,decal:1},0))
 for(let arena=0;arena<3;arena++)stadium(s,{arena,grass:arena>0,detail:arena,shadows:arena,textures:arena})
 s.traverse(a=>{if(a.geometry)assert(a.geometry.attributes.position.array.every(Number.isFinite))})
})
test('pad layout has six full boosts and 28 unique small pads',()=>{
 const m=new Match()
 assert.equal(m.pads.filter(p=>p.big).length,6)
 assert.equal(m.pads.filter(p=>!p.big).length,28)
 assert.equal(new Set(m.pads.map(p=>p.p.toArray().join())).size,34)
})
test('holding jump extends lift, directional dodge consumes the second jump',()=>{
 const height=n=>{
  let m=new Match({free:true}),c=m.cars[0]
  run(m,n,[{jump:true}]);run(m,48-n)
  return c.p.y
 }
 assert(height(24)>height(1)+2)
 const m=new Match({free:true}),c=m.cars[0]
 run(m,24,[{jump:true}]);run(m,5);m.step([{jump:true,steer:1}])
 assert(c.flip>0&&c.v.x>15);run(m,2);m.step([{jump:true}]);assert.equal(c.jumps,2)
})
test('inverted landing recovers progressively',()=>{
 let m=new Match({free:true}),c=m.cars[0]
 c.ground=false;c.q.setFromAxisAngle(c.p.clone().set(0,0,1),Math.PI)
 m.step();assert(up(c).y<-.99);run(m,22);assert(Math.abs(up(c).y)<.12);run(m,25);assert(up(c).y>.99)
})
test('glancing contact has no bonus kick and a light tap rolls to a stop',()=>{
 let m=new Match({free:true}),c=m.cars[0]
 c.v.x=42;m.touch(c,c.p.clone().set(0,0,-1));assert.equal(m.ball.v.length(),0)
 m.ball.v.x=1;run(m,120);assert(m.ball.v.length()<.05)
})
test('diagonal drives ascend the bevel in all four corners',()=>{
 for(let s of [-1,1])for(let a of [-1,1]){
 let m=new Match({free:true}),c=m.cars[0]
 c.p.set(88*s,.62,120*a);c.q.setFromAxisAngle(up(c),Math.atan2(-s,-a))
 run(m,165,[{gas:1,boost:true}]);assert(c.p.y>6&&c.ground)
 }
})
test('a modest off-centre front hit reaches the ball and moves it',()=>{
 const m=new Match({free:true}),c=m.cars[0]
 c.p.set(1.7,.62,4.6);c.v.z=-12;m.step([{gas:1}])
 assert(m.ball.v.z < -10)
})
test('a keeper blocks a central shot even at low boost',()=>{
 const m=new Match({mode:'duel',difficulty:2}),keeper=m.cars[1]
 m.phase='live';keeper.p.set(0,.62,-145);keeper.fuel=3
 m.ball.p.set(0,R,-90);m.ball.v.z=-44
 run(m,210)
 assert.equal(keeper.stats[2],1);assert.equal(m.score[0],0)
})
test('the grass setting controls blades and sideline boards stay separated',()=>{
 for(const grass of [false,true]){
  let scene=new Scene();stadium(scene,{arena:0,shadows:0,textures:0,detail:0,grass})
  assert.equal(!!scene.getObjectByName('Grass'),grass)
  for(const side of [-1,1]){
   const boards=scene.children.filter(a=>a.isMesh&&a.geometry.type==='PlaneGeometry'&&a.position.x*side>120).sort((a,b)=>a.position.z-b.position.z)
   assert.equal(boards.length,10)
   for(let i=1;i<boards.length;i++)assert(boards[i].position.z-boards[i-1].position.z>boards[i].geometry.parameters.width)
  }
 }
})
