export async function run({api,o,start,home,show,demo,get}){
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async (check,label)=>{
  const deadline=performance.now()+25000
  while(!check()){
   if(performance.now()>deadline)throw Error(label+' timed out in '+(get()?.phase??'menu'))
   await wait(50)
  }
 }
 const snap=async n=>{await wait(600);api.snapshot(n);await wait(400)}
 const key=(code,down=true)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
 await snap('menu')
 show('settings')
 if(!document.querySelector('main.wide section > h2 + nav'))throw Error('Classic settings missing')
 document.querySelectorAll('section > nav button')[1].click()
 if(!document.querySelector('.layouts .remove'))throw Error('Preset deletion missing')

 show('garage');demo()
 const cards=()=>Array.from(document.querySelectorAll('.catalogue button'))
 if(cards().length!==11)throw Error('Missing garage previews')
 await Promise.all(cards().map(b=>b.querySelector('img').decode()))
 for(let i of [0,6,8,9,10]){
  cards()[i].click()
  if(!cards()[i].classList.contains('selected'))throw Error('Chassis selection failed')
 }
 for(const picker of document.querySelectorAll('[data-color]')){
  picker.value='#55ccaa';picker.dispatchEvent(new Event('input',{bubbles:true}))
 }
 const part=label=>Array.from(document.querySelectorAll('.parts button')).find(b=>b.textContent===label).click()
 for(const [key,count] of [['Rims',7],['Topper',7],['Livery',5],['Paint',7]]){
  part(key)
  if(cards().length!==count)throw Error(key+' missing')
  const images=cards().map(c=>c.querySelector('img'))
  await Promise.all(images.map(i=>i.decode()))
  if(new Set(images.map(i=>i.src)).size!==count)throw Error(key+' duplicate thumbnails')
 }
 part('Topper');cards()[5].click()
 await snap('garage')
 show('career')
 if(!document.querySelector('.driver')||!document.querySelector('progress'))throw Error('Missing career')

 Object.assign(o,{hitboxes:true,grass:true,duo:true,mode:'duel',free:true,scale:50,shadows:0,reflections:0});start()
 key('KeyW');key('ArrowUp');key('ShiftLeft');key('ArrowLeft');await until(()=>get().cars.length===2&&get().cars.every(c=>c.v.length()>1),'Both players moving')
 if(get().cars.some(c=>c.v.length()<1))throw Error('Concurrent input failed');console.log('two players',get().cars.map(c=>[c.v.length(),c.p.z,c.p.x].join(',')).join(' / '))
 key('Space');key('Space',false)
 await until(()=>get().cars[0].jumps===1,'Short keyboard jump')
 await snap('split')
 for(let k of ['KeyW','ArrowUp','ShiftLeft','ArrowLeft'])key(k,false)
 for(let i of [1,2]){Object.assign(o,{hitboxes:false,grass:false,duo:false,free:false,arena:i,mode:'teams',limit:1});start();get().wait=0;await until(()=>get().phase==='live','Kickoff')}
 await snap('solo')
 get().ball.p.set(0,2,-164);await until(()=>get().phase==='goal','Scoring');console.log('goal',(get()?.phase??'menu'));await until(()=>get().wait<2.85,'Replay');key('KeyJ');await until(()=>get().phase==='end','Match end');if(get().phase!=='end')throw Error('Goal failed');console.log('ended',(get()?.phase??'menu'))
 const click=text=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent===text).click()
 if(!document.querySelector('.award'))throw Error('Missing XP')
 click('Main menu');click('Replays')
 await until(()=>document.querySelector('.watch'),'Saved match')
 document.querySelector('.watch').click()
 await until(()=>document.querySelector('#cam'),'Replay player')
 const camera=document.querySelector('#cam')
 for(const mode of ['ball','0','free','cinema']){
  camera.value=mode;camera.dispatchEvent(new Event('change'));await wait(110)
 }
 document.querySelector('.marker').click()
 await until(()=>document.querySelector('#elapsed')?.textContent,'Replay rendering')
 key('Escape');key('Escape',false)
 await until(()=>document.querySelector('.watch'),'Replay list')
 click('Goal clips')
 await until(()=>document.querySelector('.watch'),'Saved goal clip')
 document.querySelector('.watch').click()
 await until(()=>document.querySelectorAll('.marker').length===1,'Individual goal')
 await snap('end')
}
