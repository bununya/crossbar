import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,up,R,dt,HALF,center,CORNER,boundary,rampRadius,overlap,curvature,forward,V,floorHeight} from './physics.mjs'
import {jumpEdge,tickInputs,clearJumps,read,keys,defaults} from './input.mjs'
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
test('double jump, recovery, wall ascent and ceiling release',()=>{
 let m=new Match({free:true}),c=m.cars[0]
 m.step([{jump:true}]);run(m,10);let v=c.v.y;m.step([{jump:true}]);assert(c.v.y>v)
 run(m,300);assert(c.ground)
 m.reset();c.q.setFromAxisAngle(up(c),-Math.PI/2);run(m,450,[{gas:1,nose:0,boost:true}])
 assert(c.p.y>58&&!c.ground&&up(c).y<-.9&&c.jumps===0);assert.equal(c.fuel,100)
 m.step([{jump:true,gas:1}]);assert(c.flip>0)
})
test('boost pads restore correct amounts and respawn',()=>{
 for(let big of [false,true]){
 let m=new Match({duo:true,mode:'duel'}),p=m.pads.find(p=>p.big===big),c=m.cars[0]
 m.phase='live';c.p.copy(p.p);c.p.y=.62;m.step()
 assert.equal(c.fuel,big?100:100/3+12);assert.equal(p.t,big?10:4)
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
 for(let model=0;model<11;model++)s.add(car({model,paint:'#4572ff',trim:'#ffee88',trail:'#00ffaa',finish:1,wheel:2,decal:1},0))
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
 c.ground=false;c.p.y=17.01/32;c.q.setFromAxisAngle(c.p.clone().set(0,0,1),Math.PI)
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
function close(value,expected,tolerance=.01){
 assert(Math.abs(value-expected)<tolerance, value+' vs '+expected)
}
function runway(){
 const m=new Match({free:true}),c=m.cars[0]
 c.p.set(23,floorHeight,90)
 return [m,c]
}
test('throttle, reverse, boost and braking use measured speed curves',()=>{
 for(let gas of [-1,1]){
  const [m,c]=runway()
  if(gas<0)c.p.z=-90
  run(m,120,[{gas}]);close(-gas*c.v.z*32,1002,3)
  run(m,300,[{gas}]);close(-gas*c.v.z*32,1410,1)
 }
 const [m,c]=runway()
 run(m,120,[{boost:true}]);close(-c.v.z*32,1614,4)
 run(m,120,[{boost:true}]);close(-c.v.z*32,2300)
 run(m,24);close(-c.v.z*32,2195)
 run(m,24,[{gas:-1}]);close(-c.v.z*32,1495)
})
test('full lock follows speed-dependent turn radii and never spins at rest',()=>{
 for(let v of [0,500,1000,1500,2000,2300]){
  const [m,c]=runway();c.v.z=-v/32;c.steer=1
  m.step([{steer:1}])
  close(Math.asin(forward(c).x),v*curvature(v)*dt,.000001)
 }
})
test('tap, held jump and double-jump apex in reference units',()=>{
 for(const [hold,second,target] of [[1,-1,94],[24,-1,241],[24,26,500]]){
  const [m,c]=runway();let peak=0
  for(let i=0;i<210;i++){m.step([{jump:i<hold||i===second}]);peak=Math.max(peak,c.p.y*32)}
  close(peak,target,3)
 }
})
test('aerial rotation ramps up, caps and damps after release',()=>{
 const [m,c]=runway();c.p.y=50;c.ground=false
 m.step([{nose:1}]);close(c.omega.x,-12.146/120)
 run(m,65,[{nose:1}]);close(c.omega.length(),5.5)
 run(m,38);assert(c.omega.length()<2.5)
})
test('controller trigger does not pitch or dodge without stick input',()=>{
 const [m,c]=runway();c.ground=false
 const before=navigator.getGamepads
 try{
  navigator.getGamepads=()=>[{axes:[0,0],buttons:Array.from({length:16},(_,i)=>({value:+(i===7||i===0)}))}]
  let input=read(defaults,m)
  assert.equal(input[0].gas,1);assert.equal(input[0].nose,0)
  m.step(input);assert.equal(c.flip,0);assert(c.v.y>8)
 }finally{navigator.getGamepads=before}
})
test('offset hitboxes rotate with the chassis and detect nose and side contacts',()=>{
 const m=new Match({free:true,duo:true}),[c,d]=m.cars
 c.q.identity();d.q.identity();c.p.set(0,floorHeight,0)
 close(center(c).z*32,-13.87566);close(center(c).y*32,37.765)
 close(2*HALF.z*32,120.507);close(2*HALF.x*32,86.699);close(2*HALF.y*32,38.659)
 d.p.set(0,floorHeight,-3.7);assert(overlap(c,d))
 d.p.set(2.75,floorHeight,0);assert(!overlap(c,d))
 c.q.setFromAxisAngle(new V(0,1,0),-Math.PI/2)
 close(center(c).x*32,13.87566);assert(overlap(c,d))
})
test('faster front impacts launch faster shots without exceeding spin cap',()=>{
 let last=0
 for(const speed of [500,1000,1410,2300]){
  const [m,c]=runway();c.p.set(0,floorHeight,4.75);c.v.z=-speed/32
  m.step([{gas:1}])
  assert(-m.ball.v.z>last&&m.ball.v.y>0);assert(m.ball.spin.length()<=6.00001)
  last=-m.ball.v.z
 }
})
test('floor impact converts slip to spin and retains 60 percent normal velocity',()=>{
 const [m]=runway();m.ball.p.y=R+.01;m.ball.v.set(10,-25,0)
 m.step();close(m.ball.v.y,15.1,.08)
 assert(m.ball.spin.z<0&&m.ball.v.x<10)
})
test('two keyboard taps inside a 30 FPS frame survive as separate jumps',()=>{
 const [m,c]=runway();clearJumps()
 for(let down of [true,false,true,false])jumpEdge(defaults,'Space',down)
 for(let n=0;n<4;n++)m.step(tickInputs([{jump:false}]))
 assert.equal(c.jumps,2);assert(c.v.y>16);assert.equal(c.prev,false)
})
test('a boost tap lasts twelve ticks and a new kickoff starts at one third',()=>{
 const m=new Match({duo:true}),c=m.cars[0];m.phase='live'
 close(c.fuel,100/3);m.step([{boost:true}]);run(m,11);close(c.fuel,30)
 m.step();assert(!c.boost)
})
test('aerial dodge expires after a jump but is retained after a free fall',()=>{
 for(const jumped of [true,false]){
  const [m,c]=runway()
  c.p.y=42;c.ground=false;c.jumps=jumped?1:0;c.air=1.51
  m.step([{jump:true,nose:1}]);assert.equal(c.flip>0,!jumped)
 }
})
test('aerial feathering keeps the nose close for two seconds without attracting a loose ball',()=>{
 for(let angle of [40,55,70])for(let closing of [1,3,8]){
  const m=new Match({free:true}),c=m.cars[0],b=m.ball
  c.p.set(0,14,30);c.ground=false;c.jumps=1;c.air=.4
  c.q.setFromAxisAngle(new V(1,0,0),angle*Math.PI/180)
  const f=forward(c)
  b.p.copy(center(c)).addScaledVector(f,HALF.z+R)
  b.v.set(0,5,-21);c.v.copy(b.v).addScaledVector(f,closing)
  for(let t=0;t<240;t++){
   m.step([{boost:t%30<21}])
   const gap=b.p.distanceTo(center(c).addScaledVector(f,HALF.z))-R
   assert(gap<.3&&b.p.y>R)
  }
  b.v.addScaledVector(f,16);run(m,30);assert(b.p.distanceTo(c.p)>8)
 }
})
test('air boost taps last four ticks, steering reversals pass through centre',()=>{
 const [m,c]=runway();c.ground=false;c.p.y=10
 m.step([{boost:true}]);run(m,3);assert(c.boost);m.step();assert(!c.boost)
 m.reset();run(m,15,[{steer:1,gas:1}]);m.step([{steer:-1,gas:1}])
 assert(c.steer>0);run(m,13,[{steer:-1,gas:1}]);assert(Math.abs(c.steer)<.1)
})
test('corner normals follow one continuous arc and ramps taper to zero at posts',()=>{
 for(let i=0;i<=40;i++){
  let a=i*Math.PI/80,x=Math.sin(a),z=Math.cos(a)
  let [distance,normal]=boundary(new V(128-CORNER+x*CORNER,12,160-CORNER+z*CORNER),R)
  close(distance,0);close(normal.x,-x);close(normal.z,-z)
 }
 close(rampRadius(27.89),0);close(rampRadius(42),8)
})

test('each bot team commits one attacker immediately at every kickoff',()=>{
 for(const difficulty of [0,1,2])for(const opts of [{},{mode:'teams'},{mode:'teams',duo:true},{mode:'coop',duo:true}]){
  const m=new Match({...opts,difficulty})
  for(let round=0;round<2;round++){
   if(round){m.phase='goal';m.wait=0;m.step();assert.equal(m.phase,'kick')}
   while(m.phase==='kick')m.step()
   m.step()
   const bots=m.cars.filter(c=>!c.id)
   for(const team of new Set(bots.map(c=>c.team)))
    assert.equal(bots.filter(c=>c.team===team&&c.boost).length,1)
   const attackers=bots.filter(c=>c.boost)
   for(let i=0;i<280&&!m.last;i++)m.step()
   assert.ok(m.last)
   for(const c of attackers)assert.ok(c.p.length()<6)
   for(const c of bots.filter(c=>!attackers.includes(c)))assert.ok(Math.abs(c.p.z)>100)
   m.step()
   assert.ok(bots.every(c=>c.think>0))
  }
 }
})

import setupUpdates from './updates.cjs'
import {EventEmitter} from 'node:events'
test('only explicit restart launches the interactive installer once after download',async()=>{
 const updater=new EventEmitter(),states=[],launches=[]
 let checks=0
 updater.checkForUpdates=async()=>{checks++;return {}}
 updater.quitAndInstall=(...args)=>launches.push(args)
 const ui=setupUpdates(updater,(...state)=>states.push(state))
 await ui.check()
 assert.equal(updater.autoDownload,true)
 assert.equal(updater.autoInstallOnAppQuit,false)
 assert.equal(updater.autoRunAppAfterInstall,false)
 updater.emit('update-available')
 updater.emit('download-progress',{percent:54.6})
 assert.deepEqual(states.at(-1),['downloading',54])
 await ui.check();ui.install()
 assert.equal(launches.length,0)
 updater.emit('update-downloaded')
 await ui.check()
 assert.equal(checks,1)
 assert.deepEqual(states.at(-1),['ready',100])
 ui.install();ui.install()
 assert.deepEqual(launches,[[false,false]])
})
test('download errors allow retry and never launch setup',async()=>{
 const updater=new EventEmitter()
 let state,launched=false
 updater.checkForUpdates=async()=>({downloadPromise:Promise.reject(Error('offline'))})
 updater.quitAndInstall=()=>{launched=true}
 const ui=setupUpdates(updater,s=>state=s)
 await ui.check();ui.install()
 assert.equal(state,'error');assert.equal(launched,false)
 updater.checkForUpdates=async()=>{updater.emit('update-not-available');return {}}
 await ui.check()
 assert.equal(state,'current')
})

test('even an easy bot contests a full boost straight kickoff',()=>{
 const m=new Match({difficulty:0})
 m.phase='live'
 run(m,271,[{gas:1,boost:true}])
 assert.ok(m.cars.every(c=>c.hit>0))
 assert.ok(Math.abs(m.ball.p.z)<3)
 run(m,330,[{gas:1,boost:true}])
 assert.deepEqual(m.score,[0,0])
})

test('unopposed straight and diagonal kickoffs stay below the bar',()=>{
 for(const duo of [false,true])for(const unlimited of [false,true])for(const difficulty of [0,1,2]){
  const m=new Match({duo,mode:duo?'coop':'duel',unlimited,difficulty})
  m.phase='live'
  // Leave the player in the match, but take them out of the shooting lane.
  for(const c of m.cars)if(c.id)c.p.x=75
  run(m,600)
  assert.deepEqual(m.score,[0,1])
  assert.ok(m.ball.p.y<12)
 }
})
test('a goal launches every car once, then the replay can be skipped',()=>{
 for(const sign of [-1,1]){
  const m=new Match({duo:true,mode:'teams'})
  m.phase='live';m.ball.p.set(0,5,sign*164);m.step()
  const poses=m.cars.map(c=>c.q.clone())
  for(const c of m.cars){
   assert.ok(c.v.y>0&&c.v.z*sign<0)
   assert.equal(c.ground,false)
  }
  run(m,80)
  m.cars.forEach((c,i)=>{assert.ok(c.p.y>5);assert.ok(c.q.angleTo(poses[i])>1)})
  assert.equal(m.score[0]+m.score[1],1)
  m.wait=0;m.step()
  assert.equal(m.phase,'kick')
  assert.ok(m.cars.every(c=>c.v.lengthSq()===0&&c.ground))
 }
})
import {G,L,BAR,ARCH,LIP,BACK,BEND} from './physics.mjs'
test('both goal lips, upper corners and back net follow their curved collision surfaces',()=>{
 for(const sign of [-1,1])for(let i=0;i<=16;i++){
  const a=i*Math.PI/32,x=Math.cos(a),y=Math.sin(a)
  for(const [p,n] of [
   [new V(G+LIP-LIP*y,10,sign*(L+LIP-LIP*x)),new V(-y,0,-sign*x)],
   [new V(G-ARCH+ARCH*x,BAR-ARCH+ARCH*y,sign*170),new V(-x,-y,0)],
   [new V(G-BEND+BEND*x,10,sign*(BACK-BEND+BEND*y)),new V(-x,0,-sign*y)]]){
   const [d,normal]=boundary(p,R)
   close(d,0);close(normal.distanceTo(n),0)
  }
 }
})
test('opposing cars can pinch a ball sideways and a wall squeeze can drive it along the boards',()=>{
 const m=new Match({free:true,duo:true})
 for(const [i,c] of m.cars.entries()){c.p.set(2.5,floorHeight,i?-7:7);c.v.z=i?69:-69}
 run(m,20,[{boost:true},{boost:true}])
 assert.ok(m.ball.v.x < -70)
 const wall=new Match({free:true}),c=wall.cars[0]
 wall.ball.p.set(128-R,16,0);c.p.set(118,15.8,3.75)
 c.q.setFromAxisAngle(new V(0,1,0),-Math.PI/2+.6);c.v.x=70;c.ground=false
 run(wall,25)
 assert.ok(wall.ball.v.z < -55)
})

test('Hard keeper defends angled ground shots and jumps to block lobs',()=>{
 let stopped=0,airborne=0
 for(const x of [-55,-25,0,25,55])for(const target of [-18,-9,0,9,18])
 for(const speed of [40,65])for(const vy of [0,17]){
  const m=new Match({difficulty:2}),keeper=m.cars[1]
  keeper.p.z=-142;keeper.fuel=45;m.phase='live'
  m.ball.p.set(x,R,-65);m.ball.v.set((target-x)*speed/95,vy,-speed)
  let blocked=false
  for(let i=0;i<360&&m.phase==='live';i++){
   m.step()
   if(!blocked&&m.last===keeper){
    blocked=true
    if(vy&&keeper.p.y>2)airborne++
   }
  }
  if(blocked&&!m.score[0])stopped++
 }
 assert.ok(stopped>=85,'blocked '+stopped+' of 100')
 assert.ok(airborne>=25,'airborne blocks '+airborne)
})
test('Hard teammates share a bounce forecast and cover an idle player',()=>{
 const m=new Match({mode:'teams',difficulty:2})
 m.phase='live';m.ball.p.set(116,16,0);m.ball.v.set(45,0,15)
 const [player,mate,a,b]=m.cars
 player.p.set(100,floorHeight,34);mate.p.set(0,floorHeight,110)
 const start=m.ball.p.clone(),velocity=m.ball.v.clone()
 m.bot(mate);m.bot(a)
 const path=m.path
 m.bot(b)
 assert.equal(m.chasers[0],mate)
 assert.equal(m.chasers[1],a)
 assert.equal(m.path,path)
 assert.ok(path.points[20].x<116)
 assert.deepEqual(m.ball.p,start);assert.deepEqual(m.ball.v,velocity)
 m.reset();assert.equal(m.chasers.length,0)
})

test('supersonic speed requires a fast entry and has a short exit grace period',()=>{
 const m=new Match({free:true}),c=m.cars[0]
 c.v.z=-67;m.step([{gas:1}]);assert.equal(c.supersonic,false)
 c.v.z=-70;m.step([{gas:1}]);assert.equal(c.supersonic,true)
 c.v.z=-67;run(m,10,[{gas:1}]);assert.equal(c.supersonic,true)
 run(m,3,[{gas:1}]);assert.equal(c.supersonic,false)
 c.v.z=-70;m.step([{gas:1}]);c.v.z=-60;m.step();assert.equal(c.supersonic,false)
})
function impact(speed=71,ally=false,offset=0){
 const events=[],m=new Match({duo:true},t=>events.push(t))
 const [a,b]=m.cars
 m.phase='live';a.p.set(30,floorHeight,10);b.p.set(30+offset,floorHeight,5)
 if(ally)b.team=a.team
 a.v.z=-speed
 run(m,2,[{gas:1}])
 return {m,a,b,events}
}
test('opponent demolition removes collisions and respawns after three seconds with fresh boost',()=>{
 const {m,a,b,events}=impact()
 assert.equal(a.demo,0);assert.ok(b.demo>2.97)
 assert.equal(events.filter(t=>t==='demo').length,1)
 a.p.set(60,floorHeight,0);a.v.setScalar(0)
 b.stats[0]=2
 const old=b.p.clone()
 m.ball.p.copy(old);m.ball.p.y=R
 run(m,2,[{},{boost:true,gas:1,jump:true}])
 assert.equal(b.p.distanceTo(old),0);assert.equal(m.last,null)
 m.ball.p.set(-72,R,-119)
 while(b.demo>dt+.00001)m.step()
 assert.ok(b.demo>0)
 m.step();assert.equal(b.demo,0);assert.equal(b.p.x,72);assert.equal(b.p.z,-119)
 close(b.fuel,100/3);assert.equal(b.stats[0],2);assert.equal(b.jumps,0)
 assert.equal(events.filter(t=>t==='respawn').length,1)
})
test('teammates, low-speed bumps and side swipes cannot demolish',()=>{
 for(const {a,b,events} of [impact(71,true),impact(51),impact(71,false,2.66)]){
  assert.equal(a.demo+b.demo,0);assert.equal(events.includes('demo'),false)
 }
})
test('only a centered four-wheel aerial touch restores a spent dodge',()=>{
 for(const [tilt,offset,expected] of [[Math.PI,0,true],[Math.PI,1.2,false],[0,0,false]]){
  const events=[],m=new Match({free:true},t=>events.push(t)),c=m.cars[0]
  c.p.set(0,15,0);c.ground=false;c.jumps=2;c.air=2
  c.q.setFromAxisAngle(new V(0,0,1),tilt)
  const place=()=>{m.ball.p.copy(center(c)).add(new V(offset,HALF.y+R-.025,0));m.ball.v.copy(c.v)}
  place();m.step()
  assert.equal(c.jumps===0,expected)
  if(expected){
   place();m.step([{jump:true}]);assert.equal(c.jumps,2)
   assert.equal(events.filter(t=>t==='reset').length,1)
   m.step();m.step([{jump:true,gas:1}]);assert.equal(c.flip,0)
  }
 }
})
