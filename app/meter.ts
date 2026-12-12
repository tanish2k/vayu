import {measure} from './impulse'
let voice:Parameters<typeof measure>[0]
self.onmessage=({data:{epoch,code,options,kernel}})=>{
 try{
   if(!voice){
     const raw=Uint8Array.from(atob(code),ch=>ch.charCodeAt(0))
     voice=new WebAssembly.Instance(new WebAssembly.Module(raw)).exports as unknown as typeof voice
     voice._initialize()
   }
   const out=measure(voice,options,kernel)
   self.postMessage({epoch,out},{transfer:[out.magnitude.buffer,out.phase.buffer]})
 }catch(e){self.postMessage({epoch,error:String(e)})}
}
