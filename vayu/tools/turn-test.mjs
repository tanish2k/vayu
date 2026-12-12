// The only change in the first paired run is the bell boundary condition.
// Optional 2nd argument DEVICE adds measured slide and action settings.
import {trial} from './attack.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {Performer,brass,defaults,names} from '../../build/vayu/sound.mjs'
const root='build/vayu/'
const labels=process.argv.slice(2)
const levels=process.env.FULL?[0,.25,.5,.75,1,1.25,1.5,1.75,2]:[0,1,2]
const seeds=Number(process.env.TRIALS||1)
if(isMainThread){
  const n=Math.max(1,Math.min(Number(process.env.VAYU_WORKERS||9),availableParallelism()-1))
  const packets=Array.from({length:n},()=>[])
  let i=0
  for(const shape of labels)for(let note=52;note<=82;note++)for(const v of levels)for(let j=0;j<seeds;j++){
     packets[i++%n].push({note,v,seed:21577+j*3124,shape})
  }
  const list=(await Promise.all(packets.map(workerData=>new Promise((yes,no)=>{
      const w=new Worker(new URL(import.meta.url),{workerData})
      w.on('message',yes);w.on('error',no)
  })))).flat().sort((a,b)=>a.note-b.note||a.v-b.v||a.seed-b.seed)
  for(const key of labels){
     const rows=list.filter(x=>x.shape===key)
     writeFileSync(root+'turn-'+key+'-trial'+(process.env.LABEL||'')+'.json',JSON.stringify({rows})+'\n')
     const cents=rows.map(x=>x.cents).sort((a,b)=>a-b)
     const abs=cents.map(Math.abs).sort((a,b)=>a-b)
     const fail=rows.filter(x=>x.fail||x.voiced<.7||Math.abs(x.cents)>80)
     const q=(a,p=.5)=>a[Math.floor(p*(a.length-1))]
     console.log(key,rows.length,fail.length,'fail, signed',q(cents), 'abs median',q(abs),'95%',q(abs,.95),'peak',q(abs,1))
     console.log('    ',rows.filter(x=>x.v===1&&x.seed===21577).map(x=>Math.round(x.cents)).join(' '))
  }
}else{
  const module=new WebAssembly.Module(readFileSync('engine/native/observer.wasm'))
  const pool=new Map()
  const result=[]
  for(const t of workerData){
    const {note,v,seed,shape}=t
    if(!pool.has(shape)){
       const p=new Performer(module,names)
       let geom={...brass}
       if(shape!=='fixed'){
          const path=root+'turn-'+shape
          const bank=readFileSync(path+'.dat')
          const report=JSON.parse(readFileSync(path+'-report.json'))
          p.event({type:'field',kernel:new Float32Array(bank.buffer,bank.byteOffset,bank.byteLength/4)})
          report.profile.forEach((r,i)=>geom['b'+(i+5)]=r)
       }
       if(process.env.DEVICE)Object.assign(geom,JSON.parse(process.env.DEVICE)[shape])
       pool.set(shape,[p,geom])
    }
    const [p,geom]=pool.get(shape)
    result.push({...t,...trial(p,note,v,seed,geom)})
  }
  parentPort.postMessage(result)
}
