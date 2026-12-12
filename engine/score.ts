// Convert a gesture into a sample-clock score. Only boundary conditions
// are recorded. Unchanged controls can be omitted since Session keeps
// the last full pose, even through the automatic respiratory cycle.
import {PlayerControls,trumpet,type Strategy,type Hands} from './hands'
import {rate,type Move,type Reprise} from './session'
import type {Pose} from './sound'

export class Score {
  readonly controls:PlayerControls
  private samples=0
  readonly score:Reprise
  private previous:Pose
  constructor(title:string,seed:number,initial:Partial<Hands>={},strategy:Strategy=trumpet){
    this.controls=new PlayerControls(m=>{if(m.type==='pose')this.move(m)},strategy)
    const h=this.controls.h
    Object.assign(h,initial)
    h.valves=h.valves.slice()
    const base=this.controls.base()
    this.score={title,seed,base,duration:0,moves:[],automatic:true}
    this.previous={...base}
  }
  private move(m:Move){
    const values:Pose={}
    for(const [k,v] of Object.entries(m.values)){
       if(this.previous[k]!==v)values[k]=this.previous[k]=v
    }
    if(m.initial||m.touch!==undefined||Object.keys(values).length)this.score.moves.push([this.samples,{...m,values}])
  }
  at(seconds:number,values:Partial<Hands>){
    const n=Math.round(seconds*rate)
    if(!Number.isSafeInteger(n)||n<this.samples)throw RangeError('Gesture time must increase')
    this.samples=n
    Object.assign(this.controls.h,values)
    this.controls.update()
    return this
  }
  // Smoothstep in motor space. Do not interpolate between different
  // fingerings. Pistons and their springs already move in the solver.
  to(seconds:number,target:Partial<Omit<Hands,'direct'|'valves'>>,step=1/80){
    if(!isFinite(seconds)||!isFinite(step)||step<=0)throw RangeError('Invalid gesture time')
    const start=this.samples/rate,parts=Math.max(1,Math.ceil((seconds-start)/step))
    const h={...this.controls.h}
    const keys=Object.keys(target) as (keyof typeof target)[]
    for(let j=1;j<parts;j++){
      const t=j/parts,k=t*t*(3-2*t),values:typeof target={}
      for(const key of keys)values[key]=h[key]+(target[key]!-h[key])*k
      this.at(start+(seconds-start)*t,values)
    }
    return this.at(seconds,target)
  }
  finish(seconds:number,automatic=true){
    const n=Math.round(seconds*rate)
    if(!Number.isSafeInteger(n)||n<=this.samples)throw RangeError('End must follow last gesture')
    this.score.duration=n
    this.score.automatic=automatic
    return this.score
  }
}
