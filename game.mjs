import {Match,dt} from './physics.mjs'
import {catalogue,updatePreview,build,draw,rotate,burst} from './view.mjs'
import {jumpEdge,tickInputs,clearJumps,read,keys,pads,names,defaults,tracking} from './input.mjs'
import {wake,audio,sound} from './sound.mjs'
const $=s=>document.querySelector(s),main=$('main'),api=window.desktop,test=new URLSearchParams(location.search).get('test')==='1'
const preset=k=>({shadows:k,textures:k,reflections:k,particles:k,aa:k,ao:k===2,bloom:k,detail:k,scale:[70,85,100][k],quality:k})
const car=i=>({model:i?6:8,paint:i?'#ff851b':'#1486ff',trim:'#fff0ca',trail:'#ffb52d',finish:1,wheel:0,decal:1})
let data={o:{...preset(1),hitboxes:false,grass:false,free:false,duo:false,mode:'duel',arena:0,minutes:3,limit:0,difficulty:1,split:0,unlimited:false,distance:8.5,height:3.35,angle:3,fov:65,stiffness:12,shake:40,invert:false,res:1920,display:0,fps:60,sync:true,motion:false,counter:false,master:65,engines:55,effects:78,crowd:48,ui:55,updates:true},players:structuredClone(defaults),looks:[car(0),car(1)],slots:[[],[]]}
try{Object.assign(data,JSON.parse(localStorage.crossbar1))}catch{}
let {o,players,looks,slots}=data,screen='home',player=0,tab=0,game,preview,capture,update='',actions=[],history=[],acc=0,tick=0,paused=false,dirty=false
let save=()=>{if(!test)localStorage.crossbar1=JSON.stringify(data)}
const arenas=['Summit Stadium','Metro Dome','Coastal Park'],tabs=['Gameplay','Controls','Camera','Graphics','Audio']
let timer
function toast(t){$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2700)}
function action(f){return actions.push(f)-1}
function btn(t,f,cl=''){return '<button class="'+cl+'" data-id="'+action(f)+'">'+t+'</button>'}
function select(t,obj,key,list,after=()=>{}){
 return '<label>'+t+'<select data-id="'+action(e=>{let a=list[e.selectedIndex];obj[key]=Array.isArray(a)?a[0]:e.selectedIndex;after();save();render(true)})+'">'+list.map((a,i)=>'<option '+(obj[key]===(Array.isArray(a)?a[0]:i)?'selected':'')+'>'+(Array.isArray(a)?a[1]:a)+'</option>').join('')+'</select></label>'
}
const bool=(t,k,obj=o)=>select(t,obj,k,[[true,'On'],[false,'Off']])
function slider(t,obj,key,min,max,step=1){
 return '<label>'+t+'<span><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+obj[key]+'" data-id="'+action(e=>{e.nextSibling.textContent=obj[key]=+e.value;save()})+'"><output>'+obj[key]+'</output></span></label>'
}
function show(s){clearJumps();screen=s;capture=null;keys.clear();render()}
function display(){api.display(o.display,o.res,o.sync)}
function demo(){
 preview=new Match({...o,free:true,duo:false})
 preview.cars[0].p.set(0,17.01/32,6);preview.ball.p.set(-14,2.85,-18)
 let j=screen==='garage'?player:0
 preview.cars[0].team=j;build(preview,o,[looks[j]])
}
function home(){game=null;paused=false;show('home');demo()}
function start(){
 history=[];tick=acc=0;paused=false
 game=new Match({...o},(t,c,p)=>{sound(o,t,p);burst(t,c)})
 tracking.fill(true);build(game,o,looks);show('live')
}
function back(){
 if(capture){capture=null;render();return}
 if(screen==='live'){paused=true;show('pause')}
 else if(screen==='pause'){if(dirty){build(game,o,looks);dirty=false}paused=false;show('live')}
 else if(screen==='settings'&&game)show('pause')
 else if(screen!=='home')home()
}
let downloaded=0
function check(){api.check()}
api.onUpdate((status,percent)=>{
 update=status;downloaded=percent
 const el=$('[data-update]')
 if(!el)return
 el.textContent=updateLabel()
 el.classList.toggle('hot',status==='ready')
})
function updateLabel(){
 return ({checking:'Checking…',current:'Up to date',downloading:'Downloading '+downloaded+'%',ready:'Restart and install',installing:'Installing…',unsupported:'Windows only',error:'Update failed • Retry'})[update]||'Check for updates'
}
function updates(){
 return '<button data-update class="'+(update==='ready'?'hot':'')+'" data-id="'+action(()=>update==='ready'?api.install():check())+'">'+updateLabel()+'</button>'
}
function switchPlayer(){return '<nav>'+[0,1].map(i=>btn('Player '+(i+1),()=>{player=i;render();if(screen==='garage')updatePreview(looks[player],player)},player===i?'on':'')).join('')+'</nav>'}
function setup(){
 let s=select('Local players',o,'duo',[[false,'Solo'],[true,'Split screen']],()=>{if(!o.duo&&o.mode==='coop')o.mode='duel'})
 if(!o.free)s+=select('Teams',o,'mode',[['duel',o.duo?'1v1 • Versus':'1v1 • Bot'],['teams',o.duo?'2v2 • Rivals':'2v2 • Bots'],...(o.duo?[['coop','2v2 • Co-op']]:[])])
 s+=select('Arena',o,'arena',arenas,demo)
 if(o.duo)s+=select('Split',o,'split',['Vertical','Horizontal'])
 if(!o.free){
 if(!(o.duo&&o.mode==='duel'))s+=select('Bots',o,'difficulty',['Easy','Medium','Hard'])
 s+=select('Length',o,'minutes',[1,3,5,10,0].map(n=>[n,n?n+' min':'Unlimited']))+slider('Goal limit • 0 off',o,'limit',0,20)+bool('Infinite boost','unlimited')
 }
 return s+btn(o.free?'Start free play':'Start match',start,'hot')
}
const chassis=['Veloce','Ridge','Switch','Pico','Strata','Atlas','Kestrel','Tempest','Forge','Fennec','Octane']
function garage(){
 const a=looks[player],photos=catalogue()
 const refresh=()=>updatePreview(a,player)
 let s=switchPlayer()+'<div class="catalogue">'+chassis.map((name,i)=>
  btn('<img draggable="false" alt="" src="'+photos[i]+'">'+name,()=>{
   a.model=i;save();refresh();render(true)
  },a.model===i?'selected':'')).join('')+'</div>'
 s+='<div class="swatches">'
 for(let [k,t] of [['paint','Primary'],['trim','Accent'],['trail','Exhaust']])s+='<label>'+t+'<input type="color" data-color="'+k+'" value="'+a[k]+'"></label>'
 s+='</div>'+select('Finish',a,'finish',['Matte','Gloss','Metallic'],refresh)+select('Wheels',a,'wheel',['Alloy','Bronze','Carbon'],refresh)+select('Livery',a,'decal',['Clean','Twin stripe','Outboard'],refresh)
 for(let i=0;i<2;i++)s+='<div class="row">'+btn('Save '+(i+1),()=>{slots[player][i]={...a};save();toast('Preset saved');render(true)})+btn(slots[player][i]?'Load '+(i+1):'Empty',()=>{if(slots[player][i]){looks[player]={...slots[player][i]};save();updatePreview(looks[player],player);render(true)}})+'</div>'
 return s
}
function bind(kind,v){
 if(!capture||kind!==capture.kind)return
 let p=players[player],j=capture.j
 if(players.some((pl,i)=>(i===player||kind==='keys'||p.pad===pl.pad)&&pl[kind].some((a,k)=>a===v&&!(i===player&&k===j)&&!(j===11&&k===11)))){toast('Already assigned');return}
 p[kind][j]=v;capture=null;save();render(true)
}
function controls(){
 let p=players[player]
 return switchPlayer()+select('Controller',p,'pad',['Pad 1','Pad 2','Keyboard only'],()=>{if(p.pad<2&&players[1-player].pad===p.pad)players[1-player].pad=2})+
 '<p id="test"></p><table><tr><th>Action</th><th>Keyboard</th><th>Gamepad</th></tr>'+names.map((n,j)=>'<tr><td>'+n+'</td>'+['keys','buttons'].map(kind=>'<td>'+btn(capture?.j===j&&capture.kind===kind?'Press input…':kind==='keys'?p.keys[j].replace(/^Key/,''):'Button '+p.buttons[j],()=>{capture={kind,j};render(true)})+'</td>').join('')+'</tr>').join('')+'</table>'+
 slider('Steering %',p,'steering',30,180)+slider('Aerial %',p,'aerial',30,180)+slider('Deadzone %',p,'deadzone',0,45)+bool('Hold ball camera','hold',p)+btn('Reset both players',()=>{data.players=players=structuredClone(defaults);save();render(true)})
}
function graphics(){
 let s=select('Preset',o,'quality',['Low','Medium','High'],()=>Object.assign(o,preset(o.quality)))+select('Display',o,'display',['Fullscreen','Borderless','Windowed'],display)+select('Resolution',o,'res',[960,1280,1600,1920,2560,3840].map(n=>[n,n+' × '+n*9/16]),display)+slider('Render scale %',o,'scale',50,120,5)+select('FPS cap',o,'fps',[30,60,90,120,144,165,240,0].map(n=>[n,n||'Unlimited']))+select('VSync • restart',o,'sync',[[true,'On'],[false,'Off']],display)+bool('FPS counter','counter')+bool('Show hitboxes','hitboxes')+bool('Realistic grass','grass')+bool('Motion blur','motion')+bool('Ambient occlusion','ao')
 for(let [k,t] of Object.entries({shadows:'Shadows',textures:'Pitch texture',reflections:'Reflections',particles:'Particles',aa:'Anti-aliasing',bloom:'Bloom',detail:'Stadium detail'}))s+=select(t,o,k,k==='aa'?['Off','FXAA','FXAA High']:['textures','particles','detail'].includes(k)?['Low','Medium','High']:['Off','Medium','High'])
 return s
}
function settings(){
 let s='<nav>'+tabs.map((t,i)=>btn(t,()=>{tab=i;capture=null;render()},tab===i?'on':'')).join('')+'</nav>'
 if(tab===0)s+=select('Split screen',o,'split',['Vertical','Horizontal'])+bool('Unlimited boost • next match','unlimited')+bool('Automatic updates','updates')+updates()
 if(tab===1)s+=controls()
 if(tab===2)s+=slider('Distance',o,'distance',4,13,.5)+slider('Height',o,'height',1,7,.25)+slider('Aim height',o,'angle',-8,18)+slider('Field of view',o,'fov',48,100)+slider('Stiffness',o,'stiffness',3,30)+slider('Shake %',o,'shake',0,100)+bool('Invert vertical look','invert')
 if(tab===3){s+=graphics();dirty=true}
 if(tab===4)for(let k of ['master','engines','effects','crowd','ui'])s+=slider(k==='ui'?'Interface':k[0].toUpperCase()+k.slice(1),o,k,0,100)
 return s
}
function render(keep=false){
 let scroll=keep?$('section')?.scrollTop:0,idx=keep?document.activeElement?.dataset.id:null
 actions=[];main.className=['settings','pause','end'].includes(screen)?'wide':screen
 if(screen==='live'){main.innerHTML='';return}
 let s=''
 if(screen==='home')s='<h1>CROSS<i>BAR</i></h1>'+btn('Play',()=>{o.free=false;show('play')},'hot')+btn('Free play',()=>{o.free=true;show('play')})+btn('Garage',()=>{player=0;show('garage');demo()})+btn('Settings',()=>show('settings'))+btn('Quit',()=>api.quit())+'<footer>v0.6.0<br>'+updates()+'</footer>'
 else if(screen==='end'){
 s+='<h2>'+(game.score[0]>game.score[1]?'Blue':'Orange')+' wins &nbsp; '+game.score.join(' – ')+'</h2><table><tr><th>Driver</th><th>Goals</th><th>Assists</th><th>Saves</th><th>Shots</th><th>Score</th></tr>'+game.cars.map(c=>'<tr><td style="color:'+(c.team?'#ffab52':'#59beff')+'">'+c.name+'</td>'+c.stats.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')+'</table>'+btn('Rematch',start,'hot')+btn('Main menu',home)
 }else if(screen==='pause')s+='<h2>Paused</h2>'+btn('Resume',back,'hot')+btn('Restart match',start)+btn('Settings',()=>show('settings'))+btn('Main menu',home)
 else s+='<h2>'+(screen==='play'?(o.free?'Free play':'Match setup'):screen)+'</h2>'+({play:setup,garage,settings})[screen]()+btn('Back',back)
 main.innerHTML='<section>'+s+'</section>'
 if(idx!=null)$('[data-id="'+idx+'"]')?.focus({preventScroll:true})
 $('section').scrollTop=scroll||0
}
main.onclick=e=>{if(e.target.matches('button')){wake();sound(o,'ui');actions[e.target.dataset.id]()}}
function colorChange(el){
 const k=el.dataset.color
 looks[player][k]=el.value
 updatePreview(looks[player],player,true)
}
main.oninput=e=>{if(e.target.dataset.color)colorChange(e.target)}
main.onchange=e=>{
 if(e.target.dataset.color){colorChange(e.target);save()}
 else actions[e.target.dataset.id]?.(e.target)
}
window.onpointermove=e=>{if(screen==='garage'&&e.buttons&&e.target===main)rotate(e.movementX*.012)}
function nav(key){
 let a=[...main.querySelectorAll('button,select,input')],el=document.activeElement,j=a.indexOf(el)
 if(key==='Escape')back()
 else if(key==='ArrowDown'||key==='ArrowUp')a[(j<0?0:j+(key==='ArrowDown'?1:-1)+a.length)%a.length]?.focus()
 else if(key==='Enter'||key==='Space'){if(j<0)a[0]?.click();else el.click()}
 else if(j>=0&&['ArrowLeft','ArrowRight'].includes(key)){
 let d=key==='ArrowLeft'?-1:1
 if(el.tagName==='SELECT')el.selectedIndex=Math.max(0,Math.min(el.length-1,el.selectedIndex+d))
 else if(el.type==='range')el.stepUp(d)
 else return
 el.dispatchEvent(new Event('change',{bubbles:true}))
 }
}
window.onkeydown=e=>{
 if(screen==='live'&&game.phase==='goal'&&!e.repeat){e.preventDefault();game.wait=0;return}
 if(e.metaKey)return
 e.preventDefault();wake();keys.add(e.code)
 if(e.repeat)return
 if(capture){if(e.code==='Escape'&&capture.j!==11){capture=null;render(true)}else bind('keys',e.code);return}
 if(screen==='live'){
 if(game.phase==='live')jumpEdge(players,e.code,true)
 if(players.some(p=>p.keys[11]===e.code))back()

 }else if(e.code!=='Tab')nav(e.code)
}
window.onkeyup=e=>{
 if(screen==='live'&&game.phase==='live'&&keys.has(e.code))jumpEdge(players,e.code,false)
 keys.delete(e.code)
}
window.onblur=()=>{keys.clear();if(!test&&screen==='live')back()}
window.ongamepadconnected=()=>toast('Controller connected')
window.ongamepaddisconnected=()=>{if(screen==='live')back();toast('Controller disconnected')}
let prevButtons=new Set()
function poll(){
 let next=new Set()
 for(let [i,g] of pads().entries())g.buttons.forEach((b,j)=>{
 if(!b.pressed)return
 let id=i+'/'+j;next.add(id)
 if(prevButtons.has(id))return
 wake()
 if(capture)bind('buttons',j)
 else if(screen==='live'){
 if(game.phase==='goal')game.wait=0
 else if(players.some(p=>p.pad===i&&p.buttons[11]===j))back()
 }else nav(({0:'Enter',1:'Escape',12:'ArrowUp',13:'ArrowDown',14:'ArrowLeft',15:'ArrowRight',9:'Escape'})[j])
 })
 prevButtons=next
 let el=$('#test')
 if(el)el.textContent=[...keys,...Array.from(next,id=>{
  const [pad,button]=id.split('/')
  return 'P'+(+pad+1)+' Button '+button
 })].join(' + ')||'Test input'
}
let lastDraw=0,last=0,nextFrame=0,frames=0,lastFps=0
function loop(now){
 requestAnimationFrame(loop)
 const renderFrame=now+.35>=nextFrame
 if(renderFrame)nextFrame=o.fps?Math.max(now-1,nextFrame||now)+1000/o.fps:0
 let delta=Math.min(.125,(now-last)/1000);last=now;if(renderFrame)frames++
 if(now-lastFps>=1000){$('#fps').textContent=o.counter?Math.round(frames*1000/(now-lastFps))+' FPS':'';frames=0;lastFps=now}
 poll();let live=screen==='live',inputs=live?read(players,game):[]
 if(live){
 acc+=delta
 while(acc>=dt){
 let was=game.phase
 game.step(tickInputs(inputs));acc-=dt
 if(game.phase==='live'&&tick++%4===0){history.push([...game.cars,game.ball].map(c=>({...c,p:c.p.clone(),q:c.q.clone()})));if(history.length>90)history.shift()}
 if(was==='goal'&&game.phase!=='goal')history=[]
 if(game.phase==='end'){show('end');break}
 }
 }
 if(!renderFrame)return
 delta=Math.min(.125,(now-lastDraw)/1000);lastDraw=now
 audio(o,live?game.cars[0]:null)
 let replay=game?.phase==='goal'&&game.wait<2.9?history[Math.floor(history.length*(1-game.wait/2.9))]:null
 draw(game&&!live?0:delta,!game,inputs,replay,screen==='garage')
}
home();display();requestAnimationFrame(loop)
if(!test){
 if(o.updates)check()
 setInterval(()=>{if(o.updates)check()},4*60*60*1000)
}
if(test)import('./smoke.mjs').then(({run})=>run({api,o,start,home,show,demo,get:()=>game}))
