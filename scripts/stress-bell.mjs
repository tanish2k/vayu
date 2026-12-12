// Deliberately include re-entrant and poorly matched ends.
import {calculate,maximum} from '../app/kernel.ts'
import {readFileSync} from 'node:fs'
const {exports:engine}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('build/exterior.wasm')))
let max=0,accepted=0,t=performance.now()
const total=+(process.argv[2]||60)
for(let i=1;i<=total;i++){
 const shape=[3,6,7,9,14,21,40].map((a,k)=>a+(Math.sin(i*i*.18*(k+1))*.5+.5)*[17,9,11,16,26,54,105][k])
 if(i%2)shape.sort((a,b)=>a-b)
 let size=Math.max(2.5,shape[6]*.028)
 try{
  const q=calculate(engine,shape,size)
  if(maximum(q.out)>1.0000001)throw Error('active')
  if(q.peak>1.02||q.ms>380)console.log(i,q.peak.toFixed(3),Math.round(q.ms),q.sub,shape.map(Math.round))
  max=Math.max(max,q.peak);accepted++
 }catch(e){console.log(i,e.message,shape.map(Math.round))}
}
console.log({accepted,total,max,avg:Math.round((performance.now()-t)/total)})
