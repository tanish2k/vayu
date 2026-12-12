// Estimate the response to real slide changes with fixed gestures.
import {trial} from './attack.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {Performer,gesture,body,names} from '../../build/vayu/sound.mjs'
const file=n=>'build/vayu/'+n
const candidate=JSON.parse(process.env.TRIM||'null')
if(isMainThread){
 const n=Number(process.env.VAYU_WORKERS||4)
 const group=Array.from({length:n},()=>[])
 let index=0
 for(let j=52;j<=82;j++)for(const level of [0,1,2]){
    const g=gesture(j,level)
    const mask=[g.valve1,g.valve2,g.valve3]
    const options=candidate?[candidate]:[[0,0,0,0],[2.4,0,0,0]]
    if(!candidate&&mask.some(x=>x))options.push([0,2,2,2])
    for(const delta of options)group[index++%n].push({note:j,level,mask,delta})
 }
 const blocks=await Promise.all(group.map(workerData=>new Promise((yes,no)=>{
    const w=new Worker(new URL(import.meta.url),{workerData})
    w.on('message',yes);w.on('error',no)
 })))
 const rows=blocks.flat().sort((a,b)=>a.note-b.note||a.level-b.level)
 writeFileSync(file((process.env.VAYU_TEST||'slide')+'.json'),JSON.stringify({body,rows},null,2)+'\n')
 console.log(rows.length,'trials',rows.filter(x=>x.fail||x.voiced<.7).length,'failures')
}else{
 const p=new Performer(new WebAssembly.Module(readFileSync(file('observer.wasm'))),names)
 const result=workerData.map(t=>{
    const [d,a,b,c]=t.delta
    const fixed=body.length-261*346200/96000-40
    const shape={...body,length:body.length+d,station:1-(1-body.station)*fixed/(fixed+d),
       loop1:body.loop1+a,loop2:body.loop2+b,loop3:body.loop3+c}
    return {...t,...trial(p,t.note,t.level,Number(process.env.SEED)||21577,shape)}
 })
 parentPort.postMessage(result)
}
