let ac,noise,master,engine,wind,tires,crowd
function hiss(freq,q=1){
 let source=ac.createBufferSource(),filter=ac.createBiquadFilter(),gain=ac.createGain()
 source.buffer=noise;source.loop=true;filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=q;gain.gain.value=0
 source.connect(filter).connect(gain).connect(master);source.start()
 return {source,filter,gain:gain.gain}
}
export function wake(){
 if(ac){if(ac.state==='suspended')ac.resume();return}
 ac=new AudioContext();master=ac.createGain();master.gain.value=.35;master.connect(ac.destination)
 noise=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate)
 let a=noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
 engine=[hiss(100,6),hiss(220,4)];wind=hiss(440,.75);tires=hiss(1670,3);crowd=hiss(870,.87)
}
export function audio(o,c){
 if(!ac)return
 if(c?.demo)c=null
 let t=ac.currentTime,s=c?c.v.length()/35:0
 const set=(a,n)=>a.setTargetAtTime(n,t,.055)
 set(master.gain,o.master/100)
 engine.forEach((a,i)=>{set(a.filter.frequency,(78+s*145+s*56%18)*(1+i*1.04));set(a.gain,c?o.engines*(.0025+s*.004):0)})
 set(wind.gain,c?.boost?o.effects*.003:0);set(tires.gain,c?.slide?o.effects*s*.002:0);set(crowd.gain,c?o.crowd*.00046:0)
}
export function sound(o,type,power=15){
 if(!ac)return
 if(type==='goal')sound(o,'blast')
 let [f,end,d,v]=({demo:[380,48,.53,1.7],reset:[2300,840,.16,.4],respawn:[360,1200,.22,.33],blast:[240,37,.85,2.2],ui:[1800,440,.065,.18],hit:[230,48,.28,1.35],bounce:[155,55,.21,.6],pad:[500,2100,.13,.21],goal:[450,1200,2.6,.57],jump:[120,700,.19,.5],flip:[740,110,.34,.58],crash:[500,50,.35,.86]})[type]||[]
 if(!f)return
 let a=hiss(f,type==='goal'?.55:2),t=ac.currentTime
 a.filter.frequency.exponentialRampToValueAtTime(end,t+d)
 let level=o[type==='ui'?'ui':type==='goal'?'crowd':'effects']/100*v*Math.min(1.4,power/15)
 a.gain.linearRampToValueAtTime(level,t+(type==='goal'?.27:.006));a.gain.exponentialRampToValueAtTime(.0001,t+d);a.source.stop(t+d+.02)
}
