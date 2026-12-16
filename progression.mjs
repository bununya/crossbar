export const validName=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9 _-]{0,15}$/.test(value)
export const driverName=(p,i)=>p.nickname||p.name||'P'+(i+1)
export const fields=['matches','wins','goals','assists','saves','seconds']
export const empty=()=>Object.fromEntries(fields.map(k=>[k,0]))
export const sum=(a,b,sign=1)=>Object.fromEntries(fields.map(k=>[k,a[k]+sign*b[k]]))
export const total=p=>sum(p.local,p.other)
export const xp=s=>s.seconds+150*s.wins+50*s.goals
export const level=s=>1+Math.floor(xp(s)/1000)
export const newDriver=()=>({device:crypto.randomUUID().replaceAll('-',''),local:empty(),other:empty()})
export function complete(m,profiles){
 if(m.o.free||m.phase!=='end'||m.awards)return
 m.awards=[]
 for(const c of m.cars){
  if(!c.id)continue
  const profile=profiles[c.id-1]
  const [goals,assists,saves]=c.stats
  const earned={goals,assists,saves,seconds:Math.round(m.time),wins:Number(m.score[c.team]>m.score[1-c.team]),matches:1}
  const before=level(total(profile))
  profile.local=sum(profile.local,earned)
  const after=level(total(profile))
  m.awards.push({id:c.id,before,after,xp:xp(earned)})
 }
}
export function mergeCloud(profile,sent,response){
 if(!/^\w+-[\dA-F]{7}$/.test(response.name)||!fields.every(k=>Number.isSafeInteger(response.stats[k])&&response.stats[k]>=sent[k]))throw Error('Invalid cloud response')
 profile.other=sum(response.stats,sent,-1)
 if(!profile.renamePending)profile.nickname=validName(response.nickname)?response.nickname:null
 profile.name=response.name
 profile.token=response.token
 profile.synced=sent.matches
}
