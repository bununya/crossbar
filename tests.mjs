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

import {Recording,Playback,stamp,rate} from './replays.mjs'
import storeReplays from './replay-store.cjs'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('match replays round-trip through a fresh store for every player layout',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'cb-replay-'))
 try{
  for(const options of [{mode:'duel'},{mode:'teams'},{duo:true,mode:'duel'},{duo:true,mode:'teams'},{duo:true,mode:'coop'}]){
   const m=new Match({...options,minutes:3,arena:1})
   const looks=[{model:10},{model:9}],tape=new Recording(m,looks)
   looks[0].model=5
   for(let i=0;i<660;i++){m.step([{gas:1,boost:true,steer:.25}]);tape.capture(m)}
   tape.capture(m,true)
   const {meta,frames}=tape.finish()
   const id=await storeReplays(folder).save(meta,frames)
   const fresh=storeReplays(folder)
   assert.ok((await fresh.list()).some(r=>r.id===id))
   const pb=new Playback(await fresh.load(id))
   assert.equal(pb.meta.looks[0].model,10)
   assert.equal(pb.match.phase,'kick')
   const restored=pb.seek(pb.duration)
   assert.equal(restored.cars.length,m.cars.length)
   for(const [j,c] of m.cars.entries()){
    assert.ok(c.p.distanceTo(restored.cars[j].p)<.001)
    assert.ok(c.q.angleTo(restored.cars[j].q)<.002)
    close(c.fuel,restored.cars[j].fuel,.001)
    assert.equal(c.team,restored.cars[j].team)
   }
   assert.ok(m.ball.p.distanceTo(restored.ball.p)<.001)
   assert.deepEqual(m.score,restored.score)
   await fresh.remove(id);assert.equal((await fresh.list()).length,0)
  }
  await writeFile(join(folder,'broken.cbr'),'bad')
  assert.deepEqual(await storeReplays(folder).list(),[])
  await assert.rejects(storeReplays(folder).load('../package.json'))
 }finally{await rm(folder,{recursive:true,force:true})}
})
test('replay seeking respects goal cuts, overtime, demolitions and pause',()=>{
 const m=new Match({duo:true,mode:'duel'})
 m.phase='live'
 const tape=new Recording(m,[])
 m.cars[0].p.x=8;m.pads[0].t=2;tape.capture(m,true)
 m.cars[0].p.x=70;m.cars[0].demo=3;tape.capture(m,true)
 m.ball.p.set(0,5,-164);m.step();tape.capture(m)
 for(let i=0;i<490;i++){m.step();tape.capture(m)}
 m.phase='live';m.ot=true;m.clock=Infinity;m.ball.p.set(0,5,164);m.step();tape.capture(m)
 const pb=new Playback(tape.finish())
 close(pb.seek(.5/rate).cars[0].p.x,4)
 close(pb.seek(1.5/rate).cars[0].p.x,8)
 close(pb.match.pads[0].t,2)
 assert.equal(pb.seek(2/rate).cars[0].demo,3)
 assert.equal(pb.meta.goals.length,2);assert.ok(pb.duration<1.5)
 assert.deepEqual(pb.seek(pb.meta.goals[0].frame/rate).score,[1,0])
 assert.deepEqual(pb.seek(pb.duration).score,[1,1])
 assert.equal(pb.match.ot,true);assert.equal(pb.match.clock,Infinity)
 pb.seek(-4);pb.advance(1);assert.equal(pb.time,0)
 pb.speed=.25;pb.playing=true;pb.advance(1);close(pb.time,.25)
 pb.speed=4;pb.advance(1);assert.equal(pb.time,pb.duration);assert.equal(pb.playing,false)
 assert.equal(stamp(61.8),'1:01')
})
test('five minutes of 2v2 stay below 5 MB and preserve every sample',()=>{
 const m=new Match({mode:'teams'})
 m.phase='live';const tape=new Recording(m,[])
 for(let i=0;i<36000;i++){m.cars[0].travel=i;tape.capture(m)}
 const record=tape.finish()
 assert.equal(record.meta.frames,9001);assert.ok(record.frames.byteLength<5000000)
 const pb=new Playback(record)
 assert.equal(pb.duration,300);close(pb.seek(250).cars[0].travel,29999,.001)
})

import {applyLayout,controlPresets,assignPad,setBinding} from './input.mjs'
import {goalClip} from './replays.mjs'

test('controller on the left and WASD on the right stay independent through pad swaps',()=>{
 const before=navigator.getGamepads,players=structuredClone(defaults)
 const [pad,wasd]=controlPresets()
 const gamepad=button=>({axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({value:+(i===button)}))})
 try{
  navigator.getGamepads=()=>[gamepad(0),gamepad(1)]
  applyLayout(players,0,pad.layout);applyLayout(players,1,wasd.layout)
  keys.add('KeyW');keys.add('ShiftLeft')
  let [a,b]=read(players)
  assert.ok(a.jump&&!a.gas&&!a.boost&&b.gas&&b.boost&&!b.jump)
  keys.clear()
  applyLayout(players,1,pad.layout)
  assert.deepEqual(players.map(p=>p.pad),[0,1])
  assignPad(players,0,1)
  assert.deepEqual(players.map(p=>p.pad),[1,0])
  assert.ok(read(players)[0].boost&&read(players)[1].jump)
  setBinding(players,0,'buttons',4,1)
  assert.equal(players[1].buttons[4],0)
  assert.ok(read(players).every(p=>p.jump))
  navigator.getGamepads=()=>[null,gamepad(1)]
  assert.ok(read(players)[0].jump&&!read(players)[1].jump)
  setBinding(players,0,'buttons',4,null);assert.ok(!read(players)[0].jump)
  applyLayout(players,1,wasd.layout)
  setBinding(players,1,'keys',0,null);keys.add('KeyW')
  assert.equal(read(players)[1].gas,0)
  assert.equal(wasd.layout.keys[0],'KeyW')
 }finally{navigator.getGamepads=before;keys.clear()}
})
test('slow cars can accelerate out of the curved wall transition on both sides',()=>{
 for(const side of [1,-1])for(const angle of [.25,.75,1.12,1.46]){
  const m=new Match({free:true}),c=m.cars[0]
  const n=new V(-side*Math.sin(angle),Math.cos(angle),0)
  c.p.set(120*side,8,0).addScaledVector(n,-(8-floorHeight))
  c.q.setFromAxisAngle(new V(0,1,0),-side*Math.PI/2)
  c.q.premultiply(c.q.clone().setFromUnitVectors(new V(0,1,0),n))
  c.ground=false
  run(m,12);assert.ok(c.ground)
  const start=c.p.clone()
  run(m,100,[{gas:1,nose:0}])
  assert.ok(c.p.distanceTo(start)>5&&c.v.length()>7)
  assert.ok(boundary(c.p,floorHeight)[0]>=floorHeight-.002)
 }
})
test('wheel-first ceiling contact restores a delayed flip or a jump then dodge',()=>{
 for(const mode of ['late','jump','roof']){
  const m=new Match({free:true}),c=m.cars[0]
  c.p.set(0,63.4,0);c.v.y=16;c.ground=false;c.jumps=2
  if(mode!=='roof')c.q.setFromAxisAngle(new V(0,0,1),Math.PI)
  m.step()
  if(mode==='roof'){assert.equal(c.jumps,2);continue}
  assert.equal(c.jumps,0)
  if(mode==='late')run(m,188)
  else{m.step([{jump:true}]);assert.equal(c.jumps,1);assert.ok(c.v.y<0);run(m,10)}
  m.step([{jump:true,nose:1}]);assert.ok(c.flip>0)
 }
})
test('goal and match clips can be renamed, reopened and deleted separately',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'cb-library-'))
 try{
  const m=new Match({duo:true,mode:'duel',minutes:3,arena:0}),t=new Recording(m,[])
  for(const s of [-1,1]){
   m.phase='live'
   for(let i=0;i<1200;i++){m.step();t.capture(m)}
   m.ball.p.set(0,5,164*s)
   for(let i=0;i<500;i++){m.step();t.capture(m)}
  }
  const db=storeReplays(folder),full=t.finish(),clip=goalClip(t,1)
  assert.equal(clip.meta.goals.length,1);assert.deepEqual(clip.meta.score,[1,1])
  assert.ok(clip.meta.frames<=rate*10)
  const a=await db.save(full.meta,full.frames),b=await db.save(clip.meta,clip.frames)
  await db.rename(a,'Our match');await db.rename(b,'Last second goal')
  const reopened=storeReplays(folder),rows=await reopened.list()
  assert.equal(rows.find(r=>r.kind==='match').name,'Our match')
  assert.equal(rows.find(r=>r.kind==='goal').name,'Last second goal')
  await reopened.remove(a)
  const pb=new Playback(await reopened.load(b))
  assert.equal(pb.seek(pb.duration).phase,'goal')
  await reopened.remove(b);assert.deepEqual(await reopened.list(),[])
 }finally{await rm(folder,{recursive:true,force:true})}
})

import {numberClips} from './replays.mjs'
test('clip numbers survive deletion and renaming and count separately by tab',()=>{
 const rows=[{id:'b',kind:'goal'},{id:'a',kind:'goal'},{id:'m',kind:'match'}]
 const state=numberClips(rows)
 assert.deepEqual(rows.map(r=>r.title),['Clip 2','Clip 1','Clip 1'])
 rows.splice(1,1)
 rows[1].name='Final'
 rows.unshift({id:'c',kind:'goal'})
 const next=numberClips(rows,JSON.parse(JSON.stringify(state)))
 assert.deepEqual(rows.map(r=>r.title),['Clip 3','Clip 2','Final'])
 assert.equal(next.ids.a,undefined)
})

import {arrowPosition,ballTrail,demolitionFX} from './effects.mjs'
import {PerspectiveCamera} from './three.module.js'
test('consecutive goals swap both pairs of teammates without changing player identity or duel slots',()=>{
 for(const opts of [{mode:'teams'},{mode:'teams',duo:true},{mode:'coop',duo:true},{mode:'duel',duo:true}]){
  const m=new Match(opts),initial=m.cars.map(c=>c.p.clone()),roster=[...m.cars]
  for(let round=1;round<=3;round++){
   m.phase='live';m.ball.p.set(0,R,round===2?164:-164);m.step()
   assert.equal(m.phase,'goal');m.wait=0;m.step()
   assert.equal(m.phase,'kick')
   m.cars.forEach((c,i)=>{
    assert.equal(c,roster[i])
    const mate=roster.findIndex(a=>a.team===c.team&&a!==c)
    assert.deepEqual(c.p,initial[round%2&&mate>=0?mate:i])
    if(c.id)assert.ok(forward(c).dot(c.p.clone().normalize())<-.99)
   })
  }
 }
})
test('ball arrow follows each camera, including rear quadrants and directly below',()=>{
 const cam=new PerspectiveCamera(70,2,.1,500)
 const arrow=p=>arrowPosition(p,cam,800,400,1)
 assert.equal(arrow(new V(0,0,-20)),null)
 assert.ok(arrow(new V(-10,0,10))[0]<400)
 assert.ok(arrow(new V(10,0,10))[0]>400)
 assert.ok(arrow(new V(0,-20,-1))[1]>200)
 assert.ok(arrow(new V(0,20,-1))[1]<200)
 assert.equal(arrow(new V(0,0,20))[2],Math.PI/2)
 cam.rotateY(Math.PI);cam.updateMatrixWorld()
 assert.equal(arrow(new V(0,0,20)),null)
})
test('ball streak builds at speed, clears at low speed and never spans a replay cut',()=>{
 const scene=new Scene(),trail=ballTrail(scene),obj=scene.children[0],b={p:new V(),v:new V(0,80,0)}
 trail(b,0,false);b.p.y+=9;trail(b,0,false);assert.ok(obj.visible)
 assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
 trail(b,0,true);assert.ok(!obj.visible)
 b.p.z=120;trail(b,1,false);assert.ok(!obj.visible)
 b.p.y+=7;trail(b,1,false);assert.ok(obj.visible)
 b.v.y=25;trail(b,1,false);assert.ok(!obj.visible)
})
test('save has priority over a simultaneous shot and demolition credits the attacker',()=>{
 const m=new Match({duo:true}),c=m.cars[0]
 c.p.set(0,1,130);c.v.z=-30;m.ball.p.set(0,R,126);m.ball.v.z=30
 m.touch(c,new V(0,0,-1))
 assert.equal(c.notice.text,'SAVE  +50')
 m.time+=1.5;c.hit=0;c.v.z=-40;m.ball.v.setScalar(0)
 m.touch(c,new V(0,0,-1));assert.equal(c.notice.text,'SHOT ON GOAL  +10')
 m.reset();assert.equal(c.notice,null)
 assert.equal(impact().a.notice.text,'DEMOLITION')
})
test('simultaneous demolition clouds have independent lifetimes and clear on seek',()=>{
 const original=globalThis.document
 try{
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})}
  const scene=new Scene(),fx=demolitionFX(scene,1)
  fx.fire(new V());fx.step(.6);fx.fire(new V(12,0,0));fx.step(.55)
  assert.equal(scene.children.filter(a=>a.visible).length,1)
  fx.step(0,true);assert.ok(scene.children.every(a=>!a.visible))
 }finally{if(original)globalThis.document=original;else delete globalThis.document}
})

import {netRadius} from './physics.mjs'
import {suspension} from './effects.mjs'
test('lower net, back floor and compound corners meet on both goals',()=>{
 for(const side of [-1,1])for(const sign of [-1,1]){
  for(const z of [L+LIP+1,168,178,BACK-BEND]){
   const rad=netRadius(z)
   for(let j=0;j<=12;j++){
    const t=j*Math.PI/24
    const p=new V(side*(G-rad+rad*Math.sin(t)),rad*(1-Math.cos(t)),z*sign)
    const [d,n]=boundary(p,R)
    close(d,0);close(n.length(),1)
   }
  }
  for(let j=0;j<=16;j++){
   const t=j*Math.PI/32
   for(const vertical of [1,-1]){
    const normal=new V(-side*Math.cos(t)*.6,vertical*Math.cos(t)*.8,-sign*Math.sin(t))
    const p=new V(side*(G-BEND),BEND,sign*(BACK-BEND)).addScaledVector(normal,-BEND)
    if(vertical<0)p.set(side*(G-ARCH),BAR-ARCH,sign*(BACK-BEND)).add(new V(side*.6,.8,0).multiplyScalar(ARCH-BEND)).addScaledVector(normal,-BEND)
    const [d,n]=boundary(p,R)
    close(d,0);close(n.distanceTo(normal),0)
   }
  }
 }
})
const customLook={paint:'#386daa',trim:'#fdcb93',trail:'#ff60a8',ribbon:'#bb3311',cap:'#ff9900',rim:'#d3f3ff',wheel:3,finish:2,topper:1,decal:1,model:9}
test('all bodies support new finishes, topper anchors, independent tint and two draws per wheel',()=>{
 for(let model=0;model<11;model++){
  const o={...customLook,model,wheel:model%7,finish:(model+2)%7,topper:1+model%6,decal:model%5}
  const a=car(o,0)
  for(const [key,materials] of Object.entries(a.paints)){
   assert.ok(materials.length)
   for(const m of materials)assert.equal('#'+m.color.getHexString(),o[key])
  }
  for(const w of a.wheels)assert.equal(w.children.length,2)
  a.traverse(v=>{if(v.isMesh)assert.ok(v.geometry.attributes.position.array.every(Number.isFinite))})
 }
})
test('suspension extends in air, compresses and settles on landing without moving hitbox',()=>{
 const a=car(customLook,0),m=new Match({free:true}),c=m.cars[0],start=c.p.clone()
 suspension(a,c,dt,true)
 c.ground=false;c.v.y=-28
 for(let j=0;j<35;j++)suspension(a,c,dt)
 assert.ok(a.wheels.every(w=>w.position.y<w.userData.ride-.06))
 c.ground=true;c.v.y=0
 for(let j=0;j<8;j++)suspension(a,c,dt)
 assert.ok(a.body.position.y<-.02)
 for(let j=0;j<120;j++)suspension(a,c,dt)
 close(a.body.position.y,0,.001);assert.deepEqual(start,c.p)
})

import {newDriver,complete,mergeCloud,total,xp,level} from './progression.mjs'
test('career awards only completed games once and keeps split player scores separate',()=>{
 const p=[newDriver(),newDriver()],m=new Match({duo:true})
 m.cars[0].stats=[3,0,1,4,390];m.cars[1].stats=[1,2,3,4,220]
 m.score=[3,1];m.time=730;m.phase='live';complete(m,p)
 assert.equal(total(p[0]).matches,0)
 m.phase='end';complete(m,p);complete(m,p)
 assert.equal(xp(total(p[0])),1030);assert.equal(level(total(p[0])),2)
 assert.equal(total(p[1]).wins,0);assert.equal(total(p[1]).assists,2)
 assert.equal(total(p[1]).saves,3);assert.equal(total(p[0]).matches,1)
 const practice=new Match({free:true});practice.phase='end';complete(practice,p)
 assert.equal(total(p[0]).matches,1)
})
test('cloud totals include offline matches and do not double on repeat sync',()=>{
 const p=newDriver();p.local.matches=2
 const sent={...p.local};p.local.matches++
 const response={name:'Bolt-1ABC456',stats:{...sent,matches:5},token:'test'}
 mergeCloud(p,sent,response);mergeCloud(p,sent,response)
 assert.equal(total(p).matches,6)
 assert.throws(()=>mergeCloud(p,sent,{...response,stats:{...sent,matches:0}}))
})
test('halo floats above the roof and has no support stem',()=>{
 const a=car({...customLook,topper:5},0)
 assert.ok(a.halo&&a.halo.position.y>1.4)
 assert.ok(a.halo.children.every(o=>o.geometry.type==='TorusGeometry'))
})
import {driverName,validName} from './progression.mjs'
import {cosmetic} from './models.mjs'
test('custom driver names follow recorded matches, not subsequent profile edits',()=>{
 const m=new Match({duo:true}),p=newDriver()
 p.nickname='Blue 76';m.cars[0].name=driverName(p,0)
 const tape=new Recording(m,[])
 p.nickname='New Name'
 const pb=new Playback(tape.finish())
 assert.equal(pb.match.cars[0].name,'Blue 76')
 assert.equal(pb.match.cars[1].name,'P2')
 assert.equal(validName('<tag>'),false)
 assert.equal(validName('a'.repeat(17)),false)
 assert.ok(validName('S1-Race_5'))
})
test('item previews are standalone models without chassis or exhaust',()=>{
 for(const [key,n] of Object.entries({topper:7,wheel:7,finish:7,decal:5})){
  for(let i=0;i<n;i++){
   const obj=cosmetic(key,{...customLook,[key]:i})
   assert.ok(!obj.body&&!obj.jets)
   if(i>0)assert.ok(obj.children.length>0)
   obj.traverse(child=>{if(child.geometry)assert.ok(child.geometry.attributes.position.array.every(Number.isFinite))})
  }
 }
})
