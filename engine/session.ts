import {Performer,type Event,type Pose,type WasmVoice} from './sound'
import {defaults} from './hands'
import {Prism,type Sends} from './prism'

export type Move=Extract<Event,{type:'pose'}>&{ventilate?:boolean}
export const mutes=['straight','cup','harmon'] as const
export type Mute=typeof mutes[number]
export type Reprise={
 mute?:Mute
 title:string,seed:number,base:Pose,duration:number,moves:[number,Move][],automatic?:boolean,prism?:Sends,recital?:boolean
}
type Reset=Extract<Event,{type:'reset'}>&{mute?:Mute}
export type Message=Move|Reset|Extract<Event,{type:'volume'}>|
  {type:'view',value:boolean}|{type:'monitor',value:boolean}|{type:'play',score:Reprise}|
  {type:'pause',value:boolean}|{type:'breathe',value:boolean}|{type:'solo',value:boolean}
export interface Sensor extends WasmVoice{
 mute?(model:number):number
 ringing?():number
 recital(active:number):void
 both(active:number):void
 sensorCount():number
 metering(active:number):number
 measure():number
}
export const rate=48000
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const rise=(x:number)=>{x=clamp(x);return x*x*(3-2*x)}
// A relaxed breath. Air uses the nasal branch rather than the trumpet.
// Inspiration works against the measured volume. It remains possible to
// take an intentional deep breath with Shift.
export function ventilation(t:number,seconds:number,level:number){
 const phase=seconds/4.87
 const u=phase-Math.floor(phase)
 const amount=rise(t/.61)
 const want=clamp((.843-level)*5.48)
 const restore=clamp((.604-level)*4.2)
 const inhale=rise(u/.102)*(1.-rise((u-.23)/.168))
 const exhale=rise((u-.418)/.098)*(1.-rise((u-.533)/.381))
 const variation=1.+.074*Math.sin(phase*2.45)+.04*Math.sin(phase*4.43)
 const h=amount*want*(.233+.319*restore)*inhale*variation
 const p=amount*(1.-restore)*exhale*variation*87.
 return [h,p,amount]
}
export const keys=Object.keys(defaults)
export class Session{
  v:Performer
  e:Sensor
  score?:Reprise
  paused=false
  automatic=true
  idle=false
  resting=true
  private relax=0
  private nextBreath=0
  private move=0
  private stopAt=0
  private gain=1
  private target=1
  private current:Pose={}
  private points=0
  private pending:Move[]=[]
  private scriptedBreath?:boolean
  private period=0
  private insert?:Prism
  private nextInsert?:Prism
  private prepareRecital=false
  private prepareMute=0
  constructor(module:WebAssembly.Module){
    this.v=new Performer(module,keys)
    this.e=this.v.e as Sensor
    const count=this.e.sensorCount()
    this.v.meters=new Float32Array(this.e.memory.buffer,this.e.snapshot(),count)
    this.e.both(0)
  }
  get time(){return this.v.modelTime}
  get ended(){return !!this.score&&!this.v.holding&&this.time>=this.stopAt}
  read(){return this.v.read()}
  measures(){
    if(!this.points)return
    return new Float32Array(this.e.memory.buffer,this.e.measure(),this.points).slice()
  }
  send(m:Message){
    if(m.type==='play'){
       const b=m.score
       this.send({type:'reset',values:{...b.base},seed:b.seed,mute:b.mute})
       if(!this.v.holding)this.v.fade=0
       this.scriptedBreath=b.automatic
       this.score=b
       this.prepareRecital=!!b.recital||!!b.mute
       this.nextInsert=b.prism?.length?new Prism(b.prism):undefined
       this.stopAt=b.duration
    }else if(m.type==='solo')this.nextInsert?.isolate(m.value)
    else if(m.type==='view')this.e.both(+m.value)
    else if(m.type==='monitor'){
       const n=this.e.metering(+m.value)
       this.points=m.value?n:0
    }else if(m.type==='volume')this.v.event(m)
    else if(m.type==='breathe'){
       this.automatic=m.value
       if(!m.value&&this.resting)this.normal()
    }else if(m.type==='pause'){
       this.paused=m.value;this.target=m.value?0:1
    }else if(m.type==='reset'){
       const insert=m.mute===undefined?0:1+mutes.indexOf(m.mute)
       if(m.mute!==undefined&&(!insert||!this.e.mute))throw Error('This take needs a compatible bell insert')
       this.scriptedBreath=undefined
       this.nextInsert=undefined
       this.prepareRecital=!!insert
       this.prepareMute=insert
       this.score=undefined;this.move=0;this.paused=false;this.target=1;this.pending.length=0
       this.resting=!m.values.pressure&&!m.values.inhale&&!m.values.seal;this.idle=false;this.relax=-1.03*rate;this.nextBreath=0
       this.period=0
       this.current={...defaults,...m.values}
       // No outgoing samples exist if a controller installed its
       // defaults before the first render quantum.
       if(!this.v.modelTime)this.v.active=false
       this.v.event(m)
    }else if(this.v.holding){
       this.pending.push(m)
    }else{
       this.arm(m)
    }
  }
  private normal(){
    if(!this.idle)return
    this.idle=false
    this.v.event({type:'pose',values:this.current})
  }
  private arm(m:Move){
     if(m.ventilate!==undefined){
        this.scriptedBreath=m.ventilate
        if(!m.ventilate&&this.resting)this.normal()
        return
     }
     this.normal()
     Object.assign(this.current,m.values)
     this.resting=!this.current.pressure&&!this.current.inhale&&!this.current.seal
     if(this.resting){
        this.relax=this.time+Math.round(48*(Math.max(800,this.current.release+321)))
        this.nextBreath=this.relax
     }
     this.v.event(m)
  }
  private breathe(){
     const m=this.v.read()
     const [inhale,pressure,a]=ventilation((this.time-this.relax)/rate,this.period/rate,m[3]/this.current.capacity)
     this.period+=960
     const p=this.v.p,j=this.v.ids
     p[j.inhale]=inhale;p[j.pressure]=pressure
     p[j.palate]=a*136
     p[j.nasal]=.94
     p[j.gap]=this.current.gap*(1-a)-.23*a
     p[j.glottis]=this.current.glottis*(1-a)+92*a
     p[j.rimForce]=this.current.rimForce*(1-a*.61)
     this.e.commit()
     this.nextBreath=this.time+960
     this.idle=true
  }
  // Split a quantum only at motor event boundaries. Scheduled moves are
  // exact even when the graphics thread is blocked or paused.
  private a=new Float32Array(256)
  private b=new Float32Array(256)
  render(left:Float32Array,right:Float32Array,n=left.length){
    let offset=0
    while(offset<n){
       if(this.gain<=0&&this.target===0||this.ended){
          left.fill(0,offset,n);right.fill(0,offset,n);return
       }
       let size=Math.min(n-offset,256)
       const toReset=this.v.nextBoundary()
       if(toReset)size=Math.min(size,toReset)
       else{
         // The old take may still have 480 samples of fade left at the
         // time of the request. Enable this only after the native reset.
         if(this.prepareRecital){this.e.recital(1);this.prepareRecital=false}
         if(this.prepareMute){
            this.e.mute!(this.prepareMute)
            this.prepareMute=0
         }
         this.insert=this.nextInsert
         if(this.pending.length){
           for(const action of this.pending)this.arm(action)
           this.pending.length=0
         }
         const moves=this.score?.moves
         if(moves){
            while(this.move<moves.length&&moves[this.move][0]<=this.time)this.arm(moves[this.move++][1])
            if(this.move<moves.length)size=Math.min(size,moves[this.move][0]-this.time)
            size=Math.min(size,this.stopAt-this.time)
         }
         if(this.resting&&(this.scriptedBreath??this.automatic)){
            if(this.time>=this.nextBreath)this.breathe()
            size=Math.min(size,this.nextBreath-this.time)
         }
       }
       if(this.target===0)size=Math.min(size,Math.max(1,Math.ceil(this.gain*432)))
       this.v.run(this.a,this.b,size,this.insert)
       for(let j=0;j<size;j++){
          this.gain=Math.max(0,Math.min(1,this.gain+(this.target===1?1:-1)/432))
          left[offset]=this.a[j]*this.gain
          right[offset++]=this.b[j]*this.gain
       }
    }
  }
}
