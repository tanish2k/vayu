import {rate,type Move,type Reprise,keys} from './session'
import type {Pose} from './sound'

const format='sotto.wind.1'
const controls=new Set(keys)

export function storeScore(b:Reprise){
   return JSON.stringify({format,...b})
}
// A take can only specify finite, known control values. The C++ boundary
// enforces the physical limits as it does during real-time performance.
export function readScore(data:string):Reprise{
  const fail=()=>{throw new Error('Choose a Sotto gesture file')}
  if(data.length>32*1024*1024)fail()
  const q=JSON.parse(data) as Reprise&{format?:string}
  if(!q||q.format!==format||!Number.isSafeInteger(q.duration)||q.duration<=0||q.duration>rate*600||
     !Number.isSafeInteger(q.seed)||Math.abs(q.seed)>4294967295||
     typeof q.title!=='string'||q.title.length>144||!Array.isArray(q.moves)||q.moves.length>200000)fail()
  const pose=(src:Pose)=>{
    if(!src||typeof src!=='object'||Array.isArray(src))fail()
    const out:Pose={}
    for(const [k,x] of Object.entries(src)){
      if(!controls.has(k)||!Number.isFinite(x)||Math.abs(x)>1e6)fail()
      out[k]=x
    }
    return out
  }
  const base=pose(q.base)
  if(keys.some(k=>!(k in base))||base.capacity<=0)fail()
  let prev=0
  const moves:[number,Move][]=q.moves.map(row=>{
    if(!Array.isArray(row)||row.length!==2)fail()
    const [at,c]=row
    if(!Number.isSafeInteger(at)||at<prev||at>=q.duration||!c||c.type!=='pose')fail()
    const m:Move={type:'pose',values:pose(c.values)}
    if(m.values.capacity!==undefined&&m.values.capacity<=0)fail()
    if(c.initial===true)m.initial=true
    if(c.touch!==undefined){
       if(!Number.isInteger(c.touch)||c.touch< -2||c.touch>127)fail()
       m.touch=c.touch
    }
    if(typeof c.ventilate==='boolean')m.ventilate=c.ventilate
    prev=at
    return [at,m]
  })
  return {title:q.title,seed:q.seed,base,duration:q.duration,moves,automatic:q.automatic!==false}
}
