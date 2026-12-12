// npm run vayu and node vayu/tools/lab.mjs sound produce the two inputs.
import {readFileSync,writeFileSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {Performer,gesture,body,defaults,names} from '../../build/vayu/sound.mjs'
const file=n=>'build/vayu/'+n
const models={base:'data/voice.wasm',straight:file('straight.wasm'),return:file('observer.wasm')}
const median=x=>x.slice().sort((a,b)=>a-b)[x.length>>1]
const cents=(hz,n)=>1200*Math.log2(hz/440)+(69-n)*100
const tasks=[]
const dynamic=process.argv.includes('--full')?[0,.25,.5,.75,1,1.25,1.5,1.75,2]:[0,1,2]
const trials=process.argv.includes('--full')?4:1
const peak=arr=>Math.max(...arr.map(x=>Math.abs(x)))
if(isMainThread){
 const n=Math.max(1,Math.min(Number(process.env.VAYU_WORKERS)||10,availableParallelism()-2))
 for(let j=52;j<=82;j++)for(const v of dynamic)for(let k=0;k<trials;k++)tasks.push([j,v,21577+3124*k])
 const group=Array.from({length:n},()=>[])
 for(let i=0;i<tasks.length;i++)group[i%n].push(tasks[i])
 const blocks=await Promise.all(group.map(workerData=>new Promise((yes,no)=>{
   const w=new Worker(new URL(import.meta.url),{workerData})
   w.on('message',yes);w.on('error',no)
 })))
 const rows=blocks.flat().sort((a,b)=>a.note-b.note||a.v-b.v||a.seed-b.seed)
 const end=process.env.VAYU_TEST|| (process.argv.includes('--full')?'full':'quick')
 writeFileSync(file('compare-'+end+'.json'),JSON.stringify({models,rows},null,2)+'\n')
 let different=rows.filter(q=>q.straight.hash!==q.base.hash)
 console.log(rows.length,'independent attacks, hashes changed with sensors:',different.length)
 for(const k of Object.keys(models)){
   const list=rows.map(r=>r[k])
   for(const q of [15,25,50,100]){
      const failed=list.filter(x=>Math.abs(x.cents)>q||x.voiced<.7)
      console.log(k,q,'cent and incorrect register outliers:',failed.length)
   }
   console.log(k,'median abs cents',median(list.map(x=>Math.abs(x.cents))).toFixed(2),'safety trips',list.reduce((v,x)=>v+x.fail,0),'peak',peak(list.map(x=>x.peak)).toFixed(3))
 }
 let changed=rows.filter(r=>Math.abs(r.base.cents-r.return.cents)>4||r.return.voiced<.7)
 console.log('Changed >4 cents or unvoiced:',changed.length)
 console.table(changed.slice(0,17).map(r=>({note:r.note,v:r.v,base:r.base.cents,out:r.return.cents,voiced:r.return.voiced})))
 if(different.length||rows.some(x=>x.return.fail))process.exitCode=1
}else{
 const p=Object.fromEntries(Object.entries(models).map(([key,path])=>[key,new Performer(new WebAssembly.Module(readFileSync(path)),names)]))
 function trial(engine,n,v,seed){
    const {e}=engine
    const values={...defaults,...body,...gesture(n,v),reflex:1}
    const l=new Float32Array(240),r=l.slice()
    const bits=new Uint32Array(l.buffer)
    let hash=0,hz=[],valid=0,bins=0,peak=0,fail=0
    engine.stopped=true
    engine.event({type:'reset',values,seed,touch:n})
    if(e.both)e.both(v<=1?1:0)
    for(let i=1;i<=232;i++){
       engine.run(l,r)
       for(let j=0;j<l.length;j+=8)hash=Math.imul(65599,hash)^bits[j]
       if(i%4===0){
          const m=engine.read()
          peak=Math.max(peak,m[14]);fail=m[22]
          if(i>84){
            bins++
            if(m[15]>0&&m[160+names.length]>.83){hz.push(m[15]);valid++}
          }
       }
    }
    return {hash,cents:hz.length?+cents(median(hz),n).toFixed(3):9999,voiced:+(valid/bins).toFixed(3),peak:+peak.toFixed(3),fail}
 }
 const rows=[]
 for(const [note,v,seed] of workerData){
    const entry={note,v,seed}
    for(const k of Object.keys(p))entry[k]=trial(p[k],note,v,seed)
    rows.push(entry)
 }
 parentPort.postMessage(rows)
}
