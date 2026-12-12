// Compile a headless entry point from the very same TypeScript used by the browser.
import fs from 'node:fs'
import {build} from 'esbuild'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const source=`export * from "./app/instruments"
export {Performer} from "./app/sound"
export {measure} from "./app/impulse"
export * from "./app/geometry"
export {wav} from "./app/audio"`
const file=resolve('build/laboratory-'+process.pid+'.mjs')
await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'ts'},bundle:true,target:'node20',platform:'node',format:'esm',outfile:file})
const api=await import(pathToFileURL(file))
fs.unlinkSync(file)
export const {Performer,patches,pieces,idx,defaults,fromMap,keyName,noteHz,wav,measure,cupSurface,cupDepth,pipeSurface,hornMin}=api
export const keys=Object.keys(defaults)
export const wasm=new WebAssembly.Module(fs.readFileSync('build/voice.wasm'))
export function instrument(){return new Performer(wasm,keys)}
export function live(v,patch,pose={},seed=1023){
 const base=patches.find(p=>p.id===patch).body
 v.event({type:'reset',values:{...defaults,...base,...pose},seed})
}
export function stream(v,samples,quantum=128,meter){
 const out=new Float32Array(samples*2)
 const left=new Float32Array(quantum),right=new Float32Array(quantum)
 let countdown=960
 for(let pos=0;pos<samples;pos+=quantum){
   const size=Math.min(quantum,samples-pos)
   v.run(left,right,size)
   for(let i=0;i<size;i++){
      out[2*(pos+i)]=left[i]
      out[2*(pos+i)+1]=right[i]
   }
   if(meter&&(countdown-=size)<=0){
      countdown+=960
      meter(v.read(),pos+size)
   }
 }
 return out
}
export function perform(piece,quantum=128,meter){
 const player=instrument()
 player.event({type:'take',piece})
 const output=stream(player,piece.duration*48,quantum,meter)
 if(!player.end||player.scheduled||player.read()[22])throw Error('Unfinished or reset during '+piece.title)
 return output
}
export function stats(data){
 let peak=0,avg=0
 for(const x of data){
  if(!Number.isFinite(x))throw Error('Non-finite samples')
  peak=Math.max(peak,Math.abs(x));avg+=x*x
 }
 return {peak,rms:Math.sqrt(avg/data.length)}
}
