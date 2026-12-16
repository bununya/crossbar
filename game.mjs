import {validName,driverName,newDriver,complete,mergeCloud,total,xp,level} from './progression.mjs'
import {Recording,numberClips,goalClip} from './replays.mjs'
import {viewer} from './viewer.mjs'
import {Match,dt} from './physics.mjs'
import {catalogue,updatePreview,build,draw,rotate,burst} from './view.mjs'
import {controlPresets,applyLayout,assignPad,setBinding,jumpEdge,tickInputs,clearJumps,read,keys,pads,names,defaults,tracking} from './input.mjs'
import {wake,audio,sound} from './sound.mjs'
const $=s=>document.querySelector(s),main=$('main'),api=window.desktop,test=new URLSearchParams(location.search).get('test')==='1'
const preset=k=>({shadows:k,textures:k,reflections:k,particles:k,aa:k,ao:k===2,bloom:k,detail:k,scale:[70,85,100][k],quality:k})
const car=i=>({model:i?6:8,paint:i?'#ff851b':'#1486ff',trim:'#fff0ca',trail:'#ffb52d',finish:1,wheel:0,decal:1})
let data={o:{...preset(1),record:true,hitboxes:false,grass:false,free:false,duo:false,mode:'duel',arena:0,minutes:3,limit:0,difficulty:1,split:0,unlimited:false,distance:8.5,height:3.35,angle:3,fov:65,stiffness:12,shake:40,invert:false,res:1920,display:0,fps:60,sync:true,motion:false,counter:false,master:65,engines:55,effects:78,crowd:48,ui:55,updates:true},players:structuredClone(defaults),looks:[car(0),car(1)],slots:[[],[]]}
try{Object.assign(data,JSON.parse(localStorage.crossbar1))}catch{}
if(!data.controls){
 data.controls=controlPresets()
 data.players.forEach((layout,i)=>{
  if(JSON.stringify(layout)!==JSON.stringify(defaults[i]))data.controls.push({name:'Player '+(i+1)+' original',layout:structuredClone(layout)})
 })
}
if(!data.presetVersion){
 data.controls.slice(0,3).forEach((slot,i)=>slot.builtin=i)
 data.presetVersion=1
}
let deletingPreset=null
data.drivers??=[newDriver(),newDriver()]
data.o.record??=true
for(const look of [...data.looks,...data.slots.flat()].filter(Boolean)){
 look.topper??=0;look.cap??='#ffbb42';look.ribbon??=look.trail
 look.rim??=['#bcccd5','#e3a958','#435672'][look.wheel]||'#bcccd5'
}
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
function show(s){deletingPreset=null;clearJumps();screen=s;capture=null;keys.clear();render()}
function display(){api.display(o.display,o.res,o.sync)}
function demo(){
 preview=new Match({...o,free:true,duo:false})
 preview.cars[0].p.set(0,17.01/32,6);preview.ball.p.set(-14,2.85,-18)
 let j=screen==='garage'?player:0
 preview.cars[0].team=j;build(preview,o,[looks[j]])
}
let tape,watch,entries=[],confirmDelete=null,pending=Promise.resolve(),lastMatch,clipTab='match'
function writeReplay(record){
 pending=pending.then(()=>api.saveReplay(record.meta,record.frames)).catch(()=>toast('Could not save replay. Check disk space.'))
}
function saveGoal(){
 if(!tape||!tape.meta.goals.length||tape.saved===tape.meta.goals.length)return
 tape.saved=tape.meta.goals.length
 writeReplay(goalClip(tape,tape.saved-1))
}
function archive(partial){
 if(!tape)return
 saveGoal()
 if(!partial){lastMatch=tape.finish();writeReplay(lastMatch)}
 tape=null
}
async function library(){
 watch=null;game=null;lastMatch=null;paused=false;confirmDelete=null
 entries=null;show('replays');demo()
 await pending
 try{entries=await api.listReplays();data.clipNumbers=numberClips(entries,data.clipNumbers);save()}catch{entries=[];toast('Could not read replays')}
 if(screen==='replays')render()
}
async function watchMatch(record){
 try{
  const source=typeof record==='string'?await api.loadReplay(record):record
  if(!['replays','end'].includes(screen))return
  const pb=viewer(source,main,library,toast)
  build(pb.match,{...o,arena:pb.meta.options.arena},pb.meta.looks)
  keys.clear();clearJumps();game=null;lastMatch=null;screen='viewer';watch=pb
 }catch{toast('Could not open this replay');library()}
}
function replayList(){
 const tabs='<nav>'+['match','goal'].map(kind=>btn(kind==='match'?'Match clips':'Goal clips',()=>{
  clipTab=kind;confirmDelete=null;render()
 },clipTab===kind?'on':'')).join('')+'</nav>'
 if(!entries)return tabs+'<p>Loading…</p>'
 const rows=entries.filter(r=>r.kind===clipTab)
 if(!rows.length)return tabs+'<p>'+(clipTab==='goal'?'Score a goal to save a highlight.':'Finish a match to watch it here.')+'</p>'
 return tabs+'<div class="matches">'+rows.map(r=>{
  const title=r.name||r.title
  const rename=()=>askName('Rename clip',title,async name=>{
   try{await api.renameReplay(r.id,name);r.name=name;if(screen==='replays')render(true)}
   catch{toast('Could not rename clip')}
  })
  return '<div class="match">'+btn('<span>'+escapeText(title)+'</span>',()=>watchMatch(r.id),'watch')+
   (confirmDelete===r.id?btn('Delete?',async()=>{try{await api.removeReplay(r.id);entries=entries.filter(v=>v.id!==r.id);confirmDelete=null;if(screen==='replays')render(true)}catch{toast('Could not delete replay')}},'danger')+btn('Cancel',()=>{confirmDelete=null;render(true)}):btn('Rename',rename)+btn('Delete',()=>{confirmDelete=r.id;render(true)}))+'</div>'
 }).join('')+'</div>'
}
let ranks=null,rankError=false
const pendingSync=new Set(),syncErrors=new Map()
function showCode(p){
 api.career('show',{token:p.token}).then(code=>{
  if(screen!=='career')return
  const dialog=document.createElement('dialog')
  dialog.innerHTML='<h2>Private link code</h2><p>Save this code somewhere safe. Anyone with it can use this driver. On your other PC choose Career → Link driver.</p><input readonly aria-label="Private link code"><button>Close</button>'
  const field=dialog.querySelector('input')
  field.value=code.match(/.{4}/g).join('-')
  dialog.querySelector('button').onclick=()=>dialog.close()
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog);dialog.showModal();field.select()
 }).catch(()=>toast('Could not unlock the link code'))
}
async function syncDriver(i,op='sync',code){
 const p=data.drivers[i]
 if(test||pendingSync.has(i)||(!p.token&&op==='sync'))return
 pendingSync.add(i);syncErrors.delete(i)
 const sent={...p.local},nickname=op==='create'||p.renamePending?p.nickname:undefined
 if(screen==='career')render(true)
 try{
  const result=await api.career(op,{nickname,stats:sent,token:p.token,device:p.device,code,otherDriver:data.drivers[1-i].name})
  if(result.nickname===nickname||op==='link')p.renamePending=false
  mergeCloud(p,sent,result);save()
  if(op==='create'&&player===i)showCode(p)
 }catch(e){
  syncErrors.set(i,/Already linked/.test(e.message)?'Other player already linked':/link code/.test(e.message)?'Check your link code':'Sync unavailable • progress saved locally')
 }finally{
  pendingSync.delete(i)
  if(screen==='career')render(true)
  if(p.token&&sent.matches!==p.local.matches)syncDriver(i)
 }
}
function progress(p){
 const stats=total(p),points=xp(stats)
 return '<div class="level"><strong>LV '+level(stats)+'</strong><progress max="1000" value="'+points%1000+'"></progress><span>'+points%1000+' / 1,000 XP</span></div>'
}
function career(){
 const i=player,p=data.drivers[i],stats=total(p)
 const link=()=>askName('Link driver','',v=>syncDriver(i,'link',v.toLowerCase().replace(/[\s-]/g,'')))
 const rename=()=>askName('Driver name',driverName(p,i),value=>{
  if(!validName(value)){toast('Use 1–16 letters, numbers, spaces, _ or -');return}
  p.nickname=value;p.renamePending=!!p.token
  save();render(true);if(p.token)syncDriver(i)
 },p.token?'Your name will be public. Use a nickname.':'Use a nickname. It becomes public if you enable sync.')
 const grid=[['Matches',stats.matches],['Wins',stats.wins],['Goals',stats.goals],['Assists',stats.assists],['Saves',stats.saves],['Time',Math.floor(stats.seconds/60)+'m '+stats.seconds%60+'s']]
 return switchPlayer()+'<div class="driver"><h3>'+escapeText(driverName(p,i))+'</h3>'+(pendingSync.has(i)?'':btn('Rename',rename))+'</div>'+progress(p)+
 '<div class="totals">'+grid.map(([k,v])=>'<div>'+v+'<span>'+k+'</span></div>').join('')+'</div>'+
 '<p>Finish matches to earn 1 XP per second, 50 per goal and 150 per win.</p>'+
 (pendingSync.has(i)?'<p>Syncing…</p>':'<div class="row">'+(p.token?btn('Sync now',()=>syncDriver(i))+btn('Show link code',()=>showCode(p)):
 btn('Create driver',()=>syncDriver(i,'create'))+btn('Link driver',link))+'</div>')+
 '<p>'+ (syncErrors.get(i)||(p.token?(p.synced===p.local.matches?'Synced • '+xp(stats)+' total XP':'Waiting to sync'):'Optional cloud sync uploads match totals and shows your driver name, level and XP publicly. Linking adds this slot’s stats to the linked driver and uses its name.'))+'</p>'+
 btn('Global leaderboard',leaderboard,'hot')
}
async function leaderboard(){
 ranks=null;rankError=false;show('board')
 try{ranks=await api.career('board');if(!Array.isArray(ranks))throw Error()}
 catch{rankError=true}
 if(screen==='board')render()
}
function board(){
 return '<h2>Global standings</h2>'+btn('Back to career',()=>show('career'))+
 (rankError?btn('Offline • Try again',leaderboard):!ranks?'<p>Loading…</p>':!ranks.length?'<p>No ranked drivers yet. Link a driver and finish a match to join.</p>':
 '<table><tr><th>Rank</th><th>Driver</th><th>Level</th><th>XP</th></tr>'+ranks.slice(0,100).map((r,i)=>'<tr class="'+(data.drivers.some(d=>(d.nickname||d.name)===r.name)?'mine':'')+'"><td>'+(i+1)+'</td><td>'+escapeText(r.name)+'</td><td>'+Number(r.level)+'</td><td>'+Number(r.xp)+'</td></tr>').join('')+'</table>')
}
function home(){archive(true);lastMatch=null;game=null;paused=false;show('home');demo()}
function start(){
 archive(true);lastMatch=null
 history=[];tick=acc=0;paused=false
 game=new Match({...o},(t,c,p)=>{sound(o,t,p);burst(t,c)})
 for(const c of game.cars)if(c.id)c.name=driverName(data.drivers[c.id-1],c.id-1)
 tape=!o.free&&o.record!==false?new Recording(game,looks):null
 tracking.fill(true);build(game,o,looks);show('live')
}
function back(){
 if(capture){capture=null;render();return}
 if(screen==='live'){paused=true;show('pause')}
 else if(screen==='pause'){if(dirty){build(game,o,looks);dirty=false}paused=false;show('live')}
 else if(screen==='board')show('career')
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
function switchPlayer(){return '<nav>'+[0,1].map(i=>btn('Player '+(i+1)+(screen==='settings'&&o.duo?' · '+(o.split===0?['Left','Right']:['Top','Bottom'])[i]:''),()=>{capture=null;deletingPreset=null;player=i;render();if(screen==='garage')updatePreview(looks[player],player)},player===i?'on':'')).join('')+'</nav>'}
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
let category='model'
const groups={
 model:['Body',chassis],finish:['Paint',['Matte','Gloss','Metallic','Satin','Clear coat','Chrome','Pearlescent']],
 wheel:['Rims',['Alloy','Bronze','Carbon','Split five','Turbine','Tripod','Vortex']],
 decal:['Livery',['Clean','Twin stripe','Outboard','Slashes','Circuit']],
 topper:['Topper',['None','Crown','Top hat','Bunny ears','Traffic cone','Halo','Shark fin']],
 trail:['Boost'],ribbon:['Trail'],saved:['Presets']
}
const palette=['#ffa52a','#fff5cc','#fe3636','#ff48b5','#9356ff','#487fff','#42ecff','#3eeaac','#baff50']
const shades=['Amber','Ivory','Flare','Candy','Violet','Cobalt','Ice','Mint','Lime']
function garage(){
 const a=looks[player],key=category
 const colors=fields=>'<div class="swatches">'+fields.map(([k,t])=>'<label>'+t+'<input type="color" data-color="'+k+'" value="'+a[k]+'"></label>').join('')+'</div>'
 let s=switchPlayer()+'<nav class="parts">'+Object.entries(groups).map(([k,[t]])=>btn(t,()=>{
  category=k;rotate(0,k==='trail'||k==='ribbon'?2.92:k==='wheel'?1.53:k==='decal'?1.21:.79);render()
 },key===k?'on':'')).join('')+'</nav>'
 if(key==='saved'){
  const photos=catalogue(key,a,[slots[player][0],slots[player][1]],player)
  for(let i=0;i<2;i++){
   const slot=slots[player][i]
   s+='<div class="slot">'+(slot?'<img alt="" src="'+photos[i]+'">':'<span>Empty</span>')+'<div>'+
    btn('Save '+(i+1),()=>{slots[player][i]={...a};save();toast('Preset saved');render(true)})+
    (slot?btn('Load '+(i+1),()=>{looks[player]={...slot};save();updatePreview(looks[player],player);category='model';render()}):'')+'</div></div>'
  }
  return s
 }
 const paletteTab=key==='trail'||key==='ribbon',options=groups[key][1]||shades
 const photos=paletteTab?[]:catalogue(key,a,options,player)
 s+='<div class="catalogue">'+options.map((name,i)=>{
  const value=paletteTab?palette[i]:i
  const preview=paletteTab?'<span class="sample '+key+'" style="color:'+value+'"></span>':'<img draggable="false" alt="" src="'+photos[i]+'">'
  return btn(preview+name,()=>{
   a[key]=value
   if(key==='wheel'&&i<3)a.rim=['#bcccd5','#e3a958','#435672'][i]
   save();updatePreview(a,player);render(true)
  },a[key]===value?'selected':'')
 }).join('')+'</div>'
 const choices={model:[['paint','Body color']],finish:[['paint','Primary'],['trim','Accent']],wheel:[['rim','Rim color']],decal:[['trim','Accent']],topper:[['cap','Topper color']],trail:[['trail','Boost color']],ribbon:[['ribbon','Trail color']]}
 return s+colors(choices[key])
}
function escapeText(value){
 const el=document.createElement('span');el.textContent=String(value);return el.innerHTML
}
function askName(title,value,accept,hint=''){
 capture=null
 const dialog=document.createElement('dialog')
 dialog.innerHTML='<form method="dialog"><h2>'+title+'</h2><input type="text" aria-label="Name" maxlength="48" required><div class="row"><button type="button">Cancel</button><button class="hot">Save</button></div></form>'
 document.body.append(dialog)
 const input=dialog.querySelector('input')
 if(hint){
  const help=document.createElement('p');help.textContent=hint;input.before(help)
  input.maxLength=16;input.setAttribute('aria-label','Driver name')
 }
 if(title==='Link driver'){
  input.type='password';input.autocomplete='off';input.placeholder='Private link code'
  input.setAttribute('aria-label','Private link code')
 }
 input.value=value
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  if(input.value.trim()){dialog.close();accept(input.value.trim())}
 }
 dialog.onclose=()=>dialog.remove()
 keys.clear();dialog.showModal();input.select()
}
function bind(kind,v){
 if(!capture||kind!==capture.kind)return
 if(!setBinding(players,player,kind,capture.j,v)){toast('Key used by the other player');return}
 capture=null;save();render(true)
}
function controls(){
 const p=players[player]
 const saved=data.controls
 function choose(layout){
  capture=null;applyLayout(players,player,layout)
  const connected=pads(),chosen=players[player].pad
  if(chosen<2&&!connected[chosen]&&connected[1-chosen]&&players[1-player].pad===2)assignPad(players,player,1-chosen)
  clearJumps();save();render(true)
 }
 function store(){
  askName('Save preset','',name=>{
   saved.push({name,layout:structuredClone(p)});save();render(true)
  })
 }
 const pair=()=>{
  const pad=players.find(p=>p.pad===0)||players[player]
  const keyboard=players.find(p=>p.keys.slice(0,4).join()===defaults[0].keys.slice(0,4).join())||defaults[0]
  players[player]={...structuredClone(pad),pad:0,keys:names.map(()=>null)}
  players[1-player]={...structuredClone(keyboard),pad:2}
  capture=null;clearJumps();save();render(true)
 }
 const quick=()=>{[players[0],players[1]]=[players[1],players[0]];capture=null;clearJumps();save();render(true)}
 const active=layout=>JSON.stringify({...layout,pad:layout.pad===2?2:0})===JSON.stringify({...p,pad:p.pad===2?2:0})
 let s=switchPlayer()+'<div class="row">'+btn('Swap player controls',quick)+btn('Pad 1 → P'+(player+1)+' · WASD → P'+(2-player),pair)+btn('Save as preset',store)+'</div><div class="layouts">'
 s+=saved.map(slot=>{
  const remove=()=>{saved.splice(saved.indexOf(slot),1);deletingPreset=null;save();render(true)}
  const edit=btn('Rename',()=>askName('Rename preset',slot.name,name=>{slot.name=name;save();render(true)}),'rename')+
   (slot.builtin==null?btn('Update',()=>{slot.layout=structuredClone(p);save();toast('Preset updated');render(true)},'rename'):'')+
   btn('Delete',()=>{capture=null;deletingPreset=slot;render(true)},'remove')
  const confirm=btn('Cancel',()=>{deletingPreset=null;render(true)},'rename')+btn('Delete?',remove,'remove')
  return '<div>'+btn(escapeText(slot.name),()=>{deletingPreset=null;choose(slot.layout)},active(slot.layout)?'on':'')+
   '<div class="tools">'+(deletingPreset===slot?confirm:edit)+'</div></div>'
 }).join('')+'</div>'
 const missing=controlPresets().map((slot,builtin)=>({...slot,builtin})).filter(d=>!saved.some(s=>s.builtin===d.builtin))
 if(missing.length)s+=btn('Restore defaults',()=>{saved.unshift(...missing);deletingPreset=null;save();render(true)},'restore')
 const choice={pad:p.pad}
 s+=select('Controller',choice,'pad',['Pad 1','Pad 2','Keyboard only'],()=>{capture=null;assignPad(players,player,choice.pad)})
 s+='<p id="test"></p><p>Click a binding, then press Shift + Esc to clear it.</p><table><tr><th>Action</th><th>Keyboard</th><th>Gamepad</th></tr>'
 s+=names.map((n,j)=>'<tr><td>'+n+'</td>'+['keys','buttons'].map(kind=>{
  const value=p[kind][j]
  const text=value==null?'Unbound':kind==='keys'?value.replace(/^Key/,''):'Button '+value
  return '<td>'+btn(capture?.j===j&&capture.kind===kind?'Press input…':escapeText(text),()=>{capture={kind,j};render(true)})+'</td>'
 }).join('')+'</tr>').join('')+'</table>'
 return s+slider('Steering %',p,'steering',30,180)+slider('Aerial %',p,'aerial',30,180)+slider('Deadzone %',p,'deadzone',0,45)+bool('Hold ball camera','hold',p)+btn('Reset both players',()=>{capture=null;data.players=players=structuredClone(defaults);save();render(true)})
}
function graphics(){
 let s=select('Preset',o,'quality',['Low','Medium','High'],()=>Object.assign(o,preset(o.quality)))+select('Display',o,'display',['Fullscreen','Borderless','Windowed'],display)+select('Resolution',o,'res',[960,1280,1600,1920,2560,3840].map(n=>[n,n+' × '+n*9/16]),display)+slider('Render scale %',o,'scale',50,120,5)+select('FPS cap',o,'fps',[30,60,90,120,144,165,240,0].map(n=>[n,n||'Unlimited']))+select('VSync • restart',o,'sync',[[true,'On'],[false,'Off']],display)+bool('FPS counter','counter')+bool('Show hitboxes','hitboxes')+bool('Realistic grass','grass')+bool('Motion blur','motion')+bool('Ambient occlusion','ao')
 for(let [k,t] of Object.entries({shadows:'Shadows',textures:'Pitch texture',reflections:'Reflections',particles:'Particles',aa:'Anti-aliasing',bloom:'Bloom',detail:'Stadium detail'}))s+=select(t,o,k,k==='aa'?['Off','FXAA','FXAA High']:['textures','particles','detail'].includes(k)?['Low','Medium','High']:['Off','Medium','High'])
 return s
}
function settings(){
 let s='<nav>'+tabs.map((t,i)=>btn(t,()=>{tab=i;deletingPreset=null;capture=null;render()},tab===i?'on':'')).join('')+'</nav>'
 if(tab===0)s+=select('Split screen',o,'split',['Vertical','Horizontal'])+bool('Unlimited boost • next match','unlimited')+bool('Save match replays','record')+bool('Automatic updates','updates')+updates()
 if(tab===1)s+=controls()
 if(tab===2)s+=slider('Distance',o,'distance',4,13,.5)+slider('Height',o,'height',1,7,.05)+slider('Aim height',o,'angle',-8,18)+slider('Field of view',o,'fov',48,100)+slider('Stiffness',o,'stiffness',3,30)+slider('Shake %',o,'shake',0,100)+bool('Invert vertical look','invert')
 if(tab===3){s+=graphics();dirty=true}
 if(tab===4)for(let k of ['master','engines','effects','crowd','ui'])s+=slider(k==='ui'?'Interface':k[0].toUpperCase()+k.slice(1),o,k,0,100)
 return s
}
function render(keep=false){
 let scroll=keep?$('section')?.scrollTop:0,idx=keep?document.activeElement?.dataset.id:null
 actions=[];main.className=['settings','pause','end','replays','career','board'].includes(screen)?'wide':screen
 if(screen==='live'){main.innerHTML='';return}
 let s=''
 if(screen==='home')s='<h1>CROSS<i>BAR</i></h1>'+btn('Play',()=>{o.free=false;show('play')},'hot')+btn('Free play',()=>{o.free=true;show('play')})+btn('Garage',()=>{player=0;category='model';show('garage');demo()})+btn('Career',()=>{player=0;show('career');data.drivers.forEach((p,i)=>syncDriver(i))})+btn('Replays',library)+btn('Settings',()=>show('settings'))+btn('Quit',()=>api.quit())+'<footer>v0.7.6<br>'+updates()+'</footer>'
 else if(screen==='board')s=board()
 else if(screen==='career')s='<h2>Career</h2>'+career()+btn('Back',home)
 else if(screen==='replays')s='<h2>Replays</h2>'+replayList()+btn('Back',home)
 else if(screen==='end'){
 s+='<h2>'+(game.score[0]>game.score[1]?'Blue':'Orange')+' wins &nbsp; '+game.score.join(' – ')+'</h2><table><tr><th>Driver</th><th>Goals</th><th>Assists</th><th>Saves</th><th>Shots</th><th>Score</th></tr>'+game.cars.map(c=>'<tr><td style="color:'+(c.team?'#ffab52':'#59beff')+'">'+escapeText(c.name)+'</td>'+c.stats.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')+'</table>'+(game.awards||[]).map(a=>'<div class="award">'+escapeText(driverName(data.drivers[a.id-1],a.id-1))+' &nbsp; +'+a.xp+' XP'+(a.after>a.before?' &nbsp; Level up!':'')+progress(data.drivers[a.id-1])+'</div>').join('')+btn('Rematch',start,'hot')+(lastMatch?btn('Watch replay',()=>watchMatch(lastMatch)):'')+btn('Main menu',home)
 }else if(screen==='pause')s+='<h2>Paused</h2>'+btn('Resume',back,'hot')+btn('Restart match',start)+btn('Settings',()=>show('settings'))+btn('Main menu',home)
 else s+='<h2>'+(screen==='play'?(o.free?'Free play':'Match setup'):screen)+'</h2>'+({play:setup,garage,settings})[screen]()+btn('Back',back)
 main.innerHTML='<section>'+s+'</section>'
 if(idx!=null)$('[data-id="'+idx+'"]')?.focus({preventScroll:true})
 $('section').scrollTop=scroll||0
}
main.onclick=e=>{const b=e.target.closest('button[data-id]');if(b){wake();sound(o,'ui');actions[b.dataset.id]()}}
function colorChange(el){
 const k=el.dataset.color
 looks[player][k]=el.value
 updatePreview(looks[player],player,true)
}
main.oninput=e=>{
 if(e.target.dataset.color)colorChange(e.target)
 if(screen==='settings'&&e.target.type==='range')e.target.nextSibling.textContent=e.target.value
}
main.onchange=e=>{
 if(e.target.dataset.color){colorChange(e.target);save();if(screen==='garage')render(true)}
 else actions[e.target.dataset.id]?.(e.target)
}
main.ondblclick=()=>watch?.show()
window.onpointermove=e=>{if(watch)return watch.drag(e);if(screen==='garage'&&e.buttons&&e.target===main)rotate(e.movementX*.012)}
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
 if($('dialog[open]'))return
 if(screen==='live'&&game.phase==='goal'&&!e.repeat){e.preventDefault();game.wait=0;return}
 if(e.metaKey)return
 e.preventDefault();wake();keys.add(e.code)
 if(e.repeat)return
 if(watch)return watch.key(e.code)
 if(capture){
 if(e.code==='Escape'&&e.shiftKey){bind(capture.kind,null);return}
 if(e.code==='ShiftLeft'||e.code==='ShiftRight'){capture.shift=e.code;return}
 if(e.code==='Escape'&&(capture.kind==='buttons'||capture.j!==11)){capture=null;render(true)}else bind('keys',e.code);return}
 if(screen==='live'){
 if(game.phase==='live')jumpEdge(players,e.code,true)
 if(players.some(p=>p.keys[11]===e.code)||e.code==='Escape'&&!players.some(p=>p.keys.includes('Escape')))back()

 }else if(e.code!=='Tab')nav(e.code)
}
window.onkeyup=e=>{
 if(capture&&capture.shift===e.code)bind('keys',e.code)
 if(screen==='live'&&game.phase==='live'&&keys.has(e.code))jumpEdge(players,e.code,false)
 keys.delete(e.code)
}
window.onblur=()=>{keys.clear();if(watch)watch.playing=false;if(!test&&screen==='live')back()}
window.ongamepadconnected=()=>toast('Controller connected')
window.ongamepaddisconnected=e=>{if(screen==='live'&&players.slice(0,game.o.duo?2:1).some(p=>p.pad<2&&p.pad===e.gamepad.index))back();toast('Controller disconnected')}
let prevButtons=new Set()
function poll(){
 let next=new Set()
 const connected=pads()
 for(let [i,g] of connected.entries())g?.buttons.forEach((b,j)=>{
 if(!b.pressed)return
 let id=i+'/'+j;next.add(id)
 if(i>=2||prevButtons.has(id)||$('dialog[open]'))return
 wake()
 if(watch)watch.key(({0:'Space',1:'Escape',2:'KeyC',3:'KeyH',4:'BracketLeft',5:'BracketRight',12:'ArrowUp',13:'ArrowDown',14:'ArrowLeft',15:'ArrowRight'})[j])
 else if(capture){if(players[player].pad===i)bind('buttons',j)}
 else if(screen==='live'){
 if(game.phase==='goal')game.wait=0
 else if(players.some(p=>p.pad===i&&p.buttons[11]===j))back()
 }else nav(({0:'Enter',1:'Escape',12:'ArrowUp',13:'ArrowDown',14:'ArrowLeft',15:'ArrowRight',9:'Escape'})[j])
 })
 prevButtons=next
 let el=$('#test')
 if(el)el.textContent=[...connected.map((g,i)=>g?'Pad '+(i+1)+' connected':'').filter(Boolean),...keys,...Array.from(next,id=>{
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
 if(was==='goal'&&(game.phase!=='goal'||game.wait<2.9))saveGoal()
 if(tape&&game.phase!=='end')tape.capture(game)
 if(game.phase==='live'&&tick++%4===0){history.push([...game.cars,game.ball].map(c=>({...c,p:c.p.clone(),q:c.q.clone()})));if(history.length>90)history.shift()}
 if(was==='goal'&&game.phase!=='goal')history=[]
 if(game.phase==='end'){if(tape&&was==='live')tape.capture(game,true);complete(game,data.drivers);save();archive(false);show('end');data.drivers.forEach((p,i)=>syncDriver(i));break}
 }
 }
 if(!renderFrame)return
 delta=Math.min(.125,(now-lastDraw)/1000);lastDraw=now
 if(watch){
  const before=watch.time
  watch.cameraDelta=delta
  const oldPhase=watch.match.phase
  const oldHits=watch.match.cars.map(c=>[c.hit,c.demo])
  watch.advance(delta)
  if(watch.time>before&&!watch.cut){
   if(oldPhase!=='goal'&&watch.match.phase==='goal')sound(o,'goal')
   watch.match.cars.forEach((c,i)=>{
    if(c.demo&&!oldHits[i][1]){sound(o,'demo');burst('demo',c)}
    else if(c.hit>oldHits[i][0]+.01){sound(o,'hit');burst('hit',c)}
   })
  }
  const elapsed=watch.time-before
  audio(o,watch.playing?watch.match.cars[Number(watch.camera)||0]:null)
  draw(elapsed,false,keys,null,false,watch)
  watch.refresh()
  return
 }
 audio(o,live?game.cars[0]:null)
 let replay=game?.phase==='goal'&&game.wait<2.9?history[Math.floor(history.length*(1-game.wait/2.9))]:null
 draw(game&&!live?0:delta,!game,inputs,replay,screen==='garage',null,category)
}
home();display();requestAnimationFrame(loop)
if(!test){
 data.drivers.forEach((p,i)=>syncDriver(i))
 if(o.updates)check()
 setInterval(()=>{if(o.updates)check()},4*60*60*1000)
}
if(test)import('./smoke.mjs').then(({run})=>run({api,o,start,home,show,demo,get:()=>game}))
