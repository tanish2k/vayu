import {calculate} from './kernel.ts'
import type {FieldEngine} from './field.ts'
declare const FIELD64:string
const code=Uint8Array.from(atob(FIELD64),v=>v.charCodeAt(0))
const engine=new WebAssembly.Instance(new WebAssembly.Module(code)).exports as unknown as FieldEngine

self.onmessage=({data:{profile,key,fine,epoch}})=>{
 const end=profile[6]
 const target=fine?Math.max(1.32,end*.0128):Math.max(2.85,end*.023)
 for(const scale of [1,1.12,.925,1.32]){
  try{
   const q=calculate(engine,profile,target*scale)
   self.postMessage({key,epoch,fine,...q},{transfer:[q.out.buffer]})
   return
  }catch(e){
   if(scale===1.32)self.postMessage({key,epoch,fine,error:String(e)})
  }
 }
}
