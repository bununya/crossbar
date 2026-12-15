import {rate,stamp,Playback} from './replays.mjs'
import {clamp} from './physics.mjs'

export function viewer(record,main,leave,toast){
 const pb=new Playback(record)
 const buttons=['cinema','ball',...pb.match.cars.map((_,i)=>String(i)),'free']
 const labels=['Cinematic','Ball',...pb.match.cars.map(c=>c.name),'Free camera']
 const speeds=[.25,.5,1,1.5,2,4]
 main.className='theater'
 main.innerHTML=`<div class="transport">
 <div class="rail"><input aria-label="Seek" type="range" id="seek" min="0" max="${pb.duration}" step="any" value="0"><div id="markers"></div></div>
 <nav><button id="leave">Back</button><button id="run" class="hot">Pause</button>
 <button id="prev" title="Previous goal">‹ Goal</button><button id="next" title="Next goal">Goal ›</button>
 <output id="elapsed"></output>
 <select id="speed" aria-label="Playback speed">${speeds.map(x=>'<option value="'+x+'">'+x+'×</option>').join('')}</select>
 <select id="cam" aria-label="Camera">${buttons.map((x,i)=>'<option value="'+x+'">'+labels[i]+'</option>').join('')}</select>
 <button id="clip" title="Capture silent WebM video">Record clip</button>
 <button id="hide" title="Hide controls (H)">Hide</button></nav>
 <div class="tip"></div></div>`
 const $=s=>main.querySelector(s),rail=$('#seek'),cam=$('#cam'),speed=$('#speed')
 speed.value='1'
 const goals=pb.meta.goals.map(g=>g.frame/rate)
 let capture=null,lastGoal=-1
 function stopClip(){
  if(!capture)return
  const r=capture;capture=null
  if(r.state!=='inactive')r.stop()
  $('#clip').textContent='Record clip'
 }
 function clip(){
  if(capture)return stopClip()
  if(pb.time>=pb.duration)seek(0)
  const surface=document.createElement('canvas'),world=document.querySelector('canvas:not(#hud)'),hud=document.querySelector('#hud')
  surface.width=world.width;surface.height=world.height
  const ctx=surface.getContext('2d'),chunks=[]
  let stream
  try{
   stream=surface.captureStream(30)
   const recorder=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:6500000})
   recorder.paint=()=>{ctx.drawImage(world,0,0,surface.width,surface.height);ctx.drawImage(hud,0,0,surface.width,surface.height)}
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   recorder.onstop=()=>{
    stream.getTracks().forEach(t=>t.stop())
    if(!chunks.length)return toast('No video captured')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}))
    a.download='Crossbar-'+Date.now()+'.webm';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   }
   recorder.onerror=()=>{stopClip();toast('Video capture failed')}
   recorder.start(1000);capture=recorder;pb.playing=true
   $('#clip').textContent='Stop clip';toast('Recording silent video')
  }catch{stream?.getTracks().forEach(t=>t.stop());toast('Video capture unavailable')}
 }
 function seek(time){
  pb.seek(time);pb.cut=pb.resetTrails=true
 }
 function toggle(){
  if(pb.time>=pb.duration)seek(0)
  pb.playing=!pb.playing
 }
 function goal(index){
  if(!goals.length)return
  lastGoal=clamp(index,0,goals.length-1)
  seek(goals[lastGoal]-3);pb.playing=true
 }
 function skip(direction){
  const i=goals.findIndex(t=>t>pb.time+.05)
  const next=i<0?goals.length:i
  const lead=lastGoal>=0&&pb.time>=Math.max(0,goals[lastGoal]-3)&&pb.time<=goals[lastGoal]+.1
  goal(lead?lastGoal+direction:direction>0?next:next-1)
 }
 function camera(value){
  pb.camera=cam.value=value
  if(value==='free')pb.rig=null
  $('.tip').textContent=value==='free'?'Drag to look  ·  WASD to move  ·  Q and E for height  ·  Shift to accelerate':'Space to pause  ·  Arrows to seek  ·  C for camera  ·  H to hide'
 }
 function hide(){
  pb.clean=!pb.clean
  main.classList.toggle('clean',pb.clean)
  if(pb.clean)toast('H to show controls · R to toggle recording')
 }
 function exit(){stopClip();leave()}
 for(const [i,g] of pb.meta.goals.entries()){
  const mark=document.createElement('button')
  mark.className='marker '+(g.team?'orange':'blue')
  mark.title=stamp(goals[i])+'  '+g.scorer
  mark.style.left=100*goals[i]/(pb.duration||1)+'%'
  mark.onclick=()=>goal(i);$('#markers').append(mark)
 }
 $('#prev').disabled=$('#next').disabled=!goals.length
 $('#prev').onclick=()=>skip(-1);$('#next').onclick=()=>skip(1)
 $('#leave').onclick=exit;$('#run').onclick=toggle
 $('#hide').onclick=hide;$('#clip').onclick=clip
 cam.onchange=()=>camera(cam.value);speed.onchange=()=>pb.speed=+speed.value
 rail.oninput=()=>{lastGoal=-1;seek(+rail.value)}
 $('.transport').onclick=e=>e.stopPropagation()
 $('.transport').onchange=e=>e.stopPropagation()
 camera('cinema')
 pb.key=code=>{
  if(code==='Escape')exit()
  if(code==='Space'||code==='Enter')toggle()
  if(code==='ArrowLeft'||code==='ArrowRight'){lastGoal=-1;seek(pb.time+(code==='ArrowLeft'?-5:5))}
  if(code==='KeyC')camera(buttons[(buttons.indexOf(pb.camera)+1)%buttons.length])
  if(code==='KeyH')hide()
  if(code==='KeyR')clip()
  if(code==='BracketLeft'||code==='BracketRight')skip(code==='BracketLeft'?-1:1)
  if(code==='ArrowUp'||code==='ArrowDown'){
   speed.selectedIndex=clamp(speed.selectedIndex+(code==='ArrowUp'?1:-1),0,speeds.length-1);pb.speed=+speed.value
  }
 }
 pb.drag=e=>{
  if(pb.camera==='free'&&pb.rig&&e.buttons&&e.target===main){
   pb.rig.yaw-=e.movementX*.004
   pb.rig.pitch=clamp(pb.rig.pitch-e.movementY*.004,-1.52,1.52)
  }
 }
 pb.show=()=>{if(pb.clean)hide()}
 pb.refresh=()=>{
  if(!rail.matches(':active'))rail.value=pb.time
  const text=stamp(pb.time)+'  ·  '+stamp(pb.duration)
  if($('#elapsed').textContent!==text)$('#elapsed').textContent=text
  const label=pb.playing?'Pause':pb.time>=pb.duration?'Replay':'Play'
  if($('#run').textContent!==label)$('#run').textContent=label
  if(capture){
   capture.paint()
   if(!pb.playing)stopClip()
  }
 }
 return pb
}
