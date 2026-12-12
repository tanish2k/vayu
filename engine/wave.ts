import {Session,rate,type Reprise} from './session'

// Unnormalised 48 kHz, signed 24-bit stereo. Keep the model's headroom
// and differences in dynamics between takes. The monitor knob, pause
// fades and graphics do not enter the file.
export function wave(module:WebAssembly.Module,score:Reprise,progress?:(n:number)=>void){
   const end=score.duration
   if(!Number.isInteger(end)||end<=0||end>rate*600)throw new RangeError('Choose a score up to 10 minutes long')
   const size=end*6
   const buffer=new ArrayBuffer(44+size),header=new DataView(buffer),bytes=new Uint8Array(buffer)
   const four=(p:number,t:string)=>{for(let i=0;i<4;i++)bytes[p+i]=t.charCodeAt(i)}
   four(0,'RIFF')
   header.setUint32(4,36+size,true)
   four(8,'WAVE');four(12,'fmt ')
   header.setUint32(16,16,true)
   header.setUint16(20,1,true)
   header.setUint16(22,2,true)
   header.setUint32(24,rate,true)
   header.setUint32(28,rate*6,true)
   header.setUint16(32,6,true)
   header.setUint16(34,24,true)
   four(36,'data')
   header.setUint32(40,size,true)
   const voice=new Session(module)
   voice.send({type:'play',score})
   const a=new Float32Array(8192),b=new Float32Array(8192)
   let o=44
   const sample=(x:number)=>{
      const k=Math.round(Math.max(-1,Math.min(1,x))*8388607)
      bytes[o++]=k;bytes[o++]=k>>8;bytes[o++]=k>>16
   }
   let percent=0
   for(let i=0;i<end;i+=a.length){
      const n=Math.min(end-i,a.length)
      voice.render(a,b,n)
      if(voice.read()[22]>0)throw Error('The pressure limit interrupted this take')
      for(let j=0;j<n;j++){sample(a[j]);sample(b[j])}
      const v=Math.floor(100*(i+n)/end)
      if(v>percent){progress?.(v);percent=v}
   }
   return buffer
}
