import {Performer,type Event} from './sound'
declare class AudioWorkletProcessor {port:MessagePort}
declare function registerProcessor(name:string,constructor:unknown):void
declare const sampleRate:number
declare const currentFrame:number
// The solver and the decimator run at fixed rates. Use a continuous interpolator
// only on devices which decline an explicit 48 kHz context.
class Column extends AudioWorkletProcessor {
  v:Performer
  l=new Float32Array(128);r=new Float32Array(128)
  phase=0
  left=0; right=0
  nextL=0; nextR=0
  ix=128
  pcm=new Float32Array(8192)
  pos=0
  frames=0
  trace=new Float32Array(512)
  expected=-1; gaps=0
  meterClock=0
  constructor(options:{processorOptions:{mod:WebAssembly.Module,keys:string[]}}){
    super()
    const {mod,keys}=options.processorOptions
    this.v=new Performer(mod,keys)
    this.port.onmessage=({data:m}:{data:Event})=>{
      if(m.type==='record'&&!m.value){
        if(this.pos)this.port.postMessage({pcm:this.pcm.slice(0,this.pos)})
        this.pos=0;this.port.postMessage({done:true})
      }
      this.v.event(m)
    }
    this.port.postMessage({ready:true})
  }
  process(_inputs:unknown,outputs:Float32Array[][]){
    const bus=outputs[0]
    if(!bus?.[0]||!bus[1])return true
    const l=bus[0],r=bus[1]
    if(this.expected>=0&&currentFrame!==this.expected)this.gaps++
    this.expected=currentFrame+l.length
    if(sampleRate===48000)this.v.run(l,r)
    else{
      for(let j=0;j<l.length;j++){
        this.phase+=48000/sampleRate
        while(this.phase>=1){
          this.phase-=1
          if(this.ix===128){this.ix=0;this.v.run(this.l,this.r)}
          this.left=this.nextL;this.right=this.nextR
          this.nextL=this.l[this.ix];this.nextR=this.r[this.ix++]
        }
        l[j]=this.left+(this.nextL-this.left)*this.phase
        r[j]=this.right+(this.nextR-this.right)*this.phase
      }
    }
    for(let j=0;j<l.length;j++){
      this.trace[this.frames++&511]=(l[j]+r[j])*.5
      if(this.v.capture){
        this.pcm[this.pos++]=l[j];this.pcm[this.pos++]=r[j]
        if(this.pos===this.pcm.length){
          this.port.postMessage({pcm:this.pcm})
          this.pos=0
        }
      }
    }
    this.meterClock+=l.length
    if(this.meterClock>=sampleRate/50||this.v.end){
      this.meterClock%=sampleRate/50
      // Restrict the message to sensor values. A view of the original
      // buffer can force structured clone to copy the entire WASM heap.
      this.port.postMessage({meters:this.v.read().slice(),trace:this.trace,frames:this.frames,ms:this.v.modelTime/48,ending:this.v.end,gaps:this.gaps})
      this.v.end=false
    }
    return true
  }
}
registerProcessor('sotto-column',Column)
