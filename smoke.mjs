export async function run({api,o,start,home,show,demo,get}){
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const snap=async n=>{await wait(600);api.snapshot(n);await wait(400)}
 const key=(code,down=true)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
 await snap('menu')
 show('garage');demo();await snap('garage')
 Object.assign(o,{duo:true,mode:'duel',free:true});start()
 key('KeyW');key('ArrowUp');key('ShiftLeft');key('ArrowLeft');await wait(680)
 if(get().cars.some(c=>c.v.length()<1))throw Error('Concurrent input failed');console.log('two players',get().cars.map(c=>[c.v.length(),c.p.z,c.p.x].join(',')).join(' / '))
 await snap('split')
 for(let k of ['KeyW','ArrowUp','ShiftLeft','ArrowLeft'])key(k,false)
 for(let i of [1,2]){Object.assign(o,{duo:false,free:false,arena:i,mode:'teams',limit:1});start();get().wait=0;await wait(440)}
 await snap('solo')
 get().ball.p.set(0,2,-46.5);await wait(250);console.log('goal',get().phase);key('Space');await wait(400);if(get().phase!=='end')throw Error('Goal failed');console.log('ended',get().phase);await snap('end')
}
