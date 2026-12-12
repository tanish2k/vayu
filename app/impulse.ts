import type {WasmVoice} from './sound'
import {transform} from './kernel.ts'

export type Peak={hz:number,z:number}
export type Response={magnitude:Float32Array,phase:Float32Array,peaks:Peak[],spacing:number}
type Probe=WasmVoice&{probe:(first:number)=>number}

// The worklet has its own instance, memory and controls. Only the
// instrument dimensions and the remotely solved bell cross this boundary.
export function measure(v:Probe,options:Float64Array,kernel:Float32Array|null):Response{
 v.init(1)
 const buf=v.memory.buffer
 if(options.length!==v.sizeOfPanel())throw Error('Panel mismatch')
 new Float64Array(buf,v.sliders(),options.length).set(options)
 v.commit()
 if(kernel){
    new Float32Array(buf,v.bank(),v.bankSize()).set(kernel)
    v.loadBell(1)
 }
 const bins=131072,sampleRate=96000,spacing=sampleRate/bins
 const signal=new Float64Array(2*bins)
 const n=v.probe(1)
 const x=new Float32Array(buf,v.samples(),n)
 for(let j=0;j<56;j++){
   if(j)v.probe(0)
   // Ease out the end of a measurement on very long pipes.
   for(let i=0;i<n;i++){
     const t=(j+i/n-51)/5
     signal[2*(j*n+i)]=x[i]*(t<=0?1:.5+.5*Math.cos(Math.PI*t))
   }
 }
 transform(signal)
 const len=Math.ceil(4250/spacing)
 const magnitude=new Float32Array(len),phase=new Float32Array(len)
 for(let j=0;j<len;j++){
    const a=signal[2*j],b=signal[2*j+1]
    magnitude[j]=Math.hypot(a,b)
    phase[j]=Math.atan2(b,a)
    if(!Number.isFinite(magnitude[j]))throw Error('Invalid response')
 }
 const peaks:Peak[]=[]
 const stride=Math.ceil(15/spacing)
 for(let j=stride+1;j<len-stride;j++){
    if(magnitude[j]<.07||magnitude[j-1]>=magnitude[j]||magnitude[j+1]>magnitude[j])continue
    const a=1/magnitude[j-1]**2,b=1/magnitude[j]**2,c=1/magnitude[j+1]**2
    const shift=.5*(a-c)/Math.max(1e-24,a-2*b+c)
    const hz=(j+shift)*spacing,z=1/Math.sqrt(Math.max(1e-16,b-shift*.25*(a-c)))
    const border=Math.max(magnitude[j-stride],magnitude[j+stride])
    if(z>border*1.032)peaks.push({hz,z})
 }
 return {magnitude,phase,peaks,spacing}
}
