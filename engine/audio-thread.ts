// 48 kHz hardware-independent solver. Motor messages are timestamped at
// the render boundary. Recordings contain motor actions and a seed only.
import {Session,type Message,type Reprise,type Mute,type Move,rate} from './session'
import type {FrameData} from './sensors'

declare class AudioWorkletProcessor{port:MessagePort}
declare const sampleRate:number
declare const currentFrame:number
declare function registerProcessor(name:string,processor:unknown):void

export type Note={
 type:'arm'
 seed:number
 mute?:Mute
 values:Reprise['base']
}|{type:'done'}|{type:'listen',value:boolean}
class Musician extends AudioWorkletProcessor{
 private model:Session
 private time=0
 private expected=-1
 private drops=0
 private lead=0
 private frame=0
 private tape?:Reprise
 private capture=false
 private chunk=new Float32Array(4096)
 private offset=0
 private l=new Float32Array(128)
 private r=new Float32Array(128)
 private k=128
 private x=0
 private l0=0
 private l1=0
 private r0=0
 private r1=0
 private epoch=0
 constructor(params:{processorOptions:{module:WebAssembly.Module,seed:number,values:Reprise['base']}}){
   super()
   const p=params.processorOptions
   const voice=this.model=new Session(p.module)
   voice.send({type:'reset',seed:p.seed,values:p.values})
   // Enter the DSP and projection code once, before releasing the audio
   // clock. No preview samples or previous random state survive this.
   voice.render(this.l,this.r)
   voice.read()
   voice.v.active=false
   voice.send({type:'reset',seed:p.seed,values:p.values})
   this.port.onmessage=({data:q}:{data:(Message|Note)&{epoch?:number}})=>{
      if(q.epoch!==undefined)this.epoch=q.epoch
      if(q.type==='listen'){
        if(!q.value&&this.offset)this.port.postMessage({pcm:this.chunk.slice(0,this.offset)})
        this.offset=0;this.capture=q.value
      }else if(q.type==='arm'){
        this.tape={base:q.values,title:'My performance',seed:q.seed,duration:0,moves:[],automatic:voice.automatic}
        if(q.mute){this.tape.mute=q.mute;this.tape.recital=true}
        voice.send({type:'reset',seed:q.seed,values:{...q.values},mute:q.mute})
        if(!voice.v.holding)voice.v.fade=0
      }else if(q.type==='done')this.finish()
      else{
        if((q.type==='pose'||q.type==='breathe')&&this.tape){
          const at=voice.v.holding?0:voice.time
          this.tape.moves.push([at,q.type==='pose'?q:{type:'pose',values:{},ventilate:q.value}])
        }
        if(q.type==='play'||q.type==='reset'){
           if(this.tape)this.finish()
           this.k=128
        }
        voice.send(q)
      }
   }
   this.port.postMessage({ready:true})
 }
 private finish(){
   if(!this.tape)return
   const at=this.model.v.holding?0:this.model.time
   const release:Move={type:'pose',values:{pressure:0,inhale:0,seal:0,valve1:0,valve2:0,valve3:0},touch:0}
   this.tape.moves.push([at,release])
   this.tape.duration=at+Math.round(1.03*rate)
   this.port.postMessage({score:this.tape});this.tape=undefined
 }
 process(_:unknown,outputs:Float32Array[][]){
   const pair=outputs[0]
   if(!pair||pair.length<2)return true
   const [left,right]=pair
   const n=left.length
   const v=this.model
   if(this.expected>=0&&currentFrame!==this.expected){
      this.drops++
      this.port.postMessage({underrun:currentFrame-this.expected,at:v.time,frame:currentFrame,expected:this.expected})
   }
   this.expected=currentFrame+n
   if(rate===sampleRate)v.render(left,right)
   else for(let i=0;i<n;i++){
      this.x+=rate/sampleRate
      while(this.x>=1){
         this.x--
         if(this.k===128){v.render(this.l,this.r);this.k=0}
         this.l0=this.l1;this.r0=this.r1;this.l1=this.l[this.k];this.r1=this.r[this.k++]
      }
      left[i]=this.l0+(this.l1-this.l0)*this.x
      right[i]=this.r0+(this.r1-this.r0)*this.x
   }
   if(this.capture)for(let i=0;i<n;i++){
      this.chunk[this.offset++]=left[i]
      this.chunk[this.offset++]=right[i]
      if(this.offset===this.chunk.length){
        this.port.postMessage({pcm:this.chunk});this.offset=0
      }
   }
   if(this.tape&&!v.v.holding&&v.time>=180*rate)this.finish()
   this.time+=n
   const fps=v.paused||v.ended?15:v.idle?45:96
   if(this.time*fps>=sampleRate){
     this.time%=sampleRate/fps
     if(!v.v.holding){
       const sensors=v.read().slice()
       const packet:FrameData={epoch:this.epoch,sensors,frames:v.time,drops:this.drops,replay:!!v.score,end:v.ended,held:v.paused}
       const ring=v.e.ringing?.()
       if(ring)packet.ringing=new Float32Array(v.e.memory.buffer,ring,96).slice()
       const meters=v.measures()
       if(meters)packet.meters=meters
       this.port.postMessage(packet,meters?[sensors.buffer,meters.buffer]:[sensors.buffer])
     }
   }
   return true
 }
}
registerProcessor('sotto-wind',Musician)
