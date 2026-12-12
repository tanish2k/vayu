import {wave} from './wave'
import type {Reprise} from './session'

onmessage=(e:MessageEvent<{module:WebAssembly.Module,score:Reprise}>)=>{
   try{
      const wav=wave(e.data.module,e.data.score,percent=>postMessage({percent}))
      postMessage({wav},{transfer:[wav]})
   }catch(error){
      postMessage({error:error instanceof Error?error.message:'Unable to render the score'})
   }
}
