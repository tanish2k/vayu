// Execute the full loop on changing, sometimes deliberately poor, geometries.
// Node 22+ with --experimental-strip-types.
import {calculate,maximum} from '../app/kernel.ts'
import {readFileSync,writeFileSync} from 'node:fs'
import {live,instrument,fromMap,stream} from '../scripts/kit.mjs'
import assert from 'node:assert/strict'
const {exports:engine}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('build/exterior.wasm')))
const voice=instrument()
live(voice,'bb',{airway:1,glottis:32,fieldModel:1,pressure:2500})
const logs=[]
const rest=!process.argv.includes('--no-breath')
const total=+(process.argv[2]||120)
for(let i=1;i<=total;i++){
 if(rest&&i%15===1&&i>1){
  voice.event({type:'pose',values:{pressure:0,inhale:1},touch:-2})
  stream(voice,72000)
  voice.event({type:'pose',values:{pressure:0,inhale:0}})
  stream(voice,8160)
 }
 const shape=[3,6,7,9,14,21,40].map((a,k)=>a+(Math.sin(i*i*.18*(k+1))*.5+.5)*[17,9,11,16,26,54,105][k])
 if(i%2)shape.sort((a,b)=>a-b)
 const size=Math.max(2.5,shape[6]*.028)
 const q=calculate(engine,shape,size)
 const g=maximum(q.out)
 assert.ok(g<1)
 const values=fromMap([58,65,60,70,74,67,64,55][i%8],i%3,.92)
 shape.forEach((r,j)=>values['b'+(5+j)]=r)
 voice.event({type:'field',kernel:q.out})
 voice.event({type:'pose',values,touch:58})
 const y=stream(voice,14016)
 const met=voice.read()
 const peak=y.reduce((a,b)=>Math.max(a,Math.abs(b)),0)
 const rms=Math.sqrt(y.reduce((a,b)=>a+b*b,0)/y.length)
 assert.ok(peak<=.75001&&Number.isFinite(rms)&&met[22]===0,'Numerical fault at trial '+i)
 logs.push({i,shape,g,peak,rms,litres:met[3],pitch:met[15],solve:q.ms,initial:q.peak})
 if(i%20===0)console.log('Trial',i,'resets',met[22])
}
const result={trials:logs.length,resets:voice.read()[22],peak:Math.max(...logs.map(x=>x.peak)),lowestVolume:Math.min(...logs.map(x=>x.litres)),maxReflection:Math.max(...logs.map(x=>x.g)),quiet:logs.filter(x=>x.rms<.001).length}
console.log(result)
const trial=rest?'coupled':'exhausted'
writeFileSync('build/'+trial+'.json',JSON.stringify(logs))
if(total===120){
 if(rest)assert.equal(result.quiet,0)
 else {
   // Available pressure falls smoothly below 10.4% of vital capacity.
   // The supply need not reach zero to fall below the oscillation threshold.
   assert.ok(result.quiet>10&&result.lowestVolume<.1)
   assert.ok(logs.every(x=>x.rms>=.001||x.litres<.104*4.5))
 }
}
writeFileSync('docs/results/'+trial+'.json',JSON.stringify(result,null,2)+'\n')
