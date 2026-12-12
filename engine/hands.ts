import {gesture,body} from './concert'
import {dx} from './geometry'
import type {Pose,Event} from './sound'
import panel from './controls.json'

const clamp=(n:number,l=0,h=1)=>Math.min(h,Math.max(l,n))
function smooth(x:number,a:number,b:number){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const lerp=(x:number,y:number,t:number)=>x+(y-x)*t
export const centers=[58,65,70,74,77,82]
export const tongueDuration=66
export const mf=.59
export const defaults=Object.fromEntries(panel.map(c=>[c.name,c.init]))
export const standard={...defaults,...body,reflex:1,pressure:0}
export const registerPosition=(i:number)=>(i+.5)/6
export function hands(){
  return {
    effort:0,tension:registerPosition(1),aperture:.5,
    valves:[0,0,0],inhale:0,seal:0,direct:false,
    tongue:0,grip:1,air:1,motion:1,grain:1,vibrato:0,
    support:1,room:body.room,distance:body.distance,capacity:defaults.capacity,
    attack:1,release:1,leak:1,intonation:0,slide:0,
  }
}
export type Hands=ReturnType<typeof hands>
export const valveLength=(v:number[])=>2*smooth(v[0],.24,.73)+smooth(v[1],.24,.73)+3*smooth(v[2],.24,.73)
const interpolate=(p:Pose,q:Pose,t:number)=>{
 const out:Pose={}
 for(const k in p)out[k]=k==='hz'||k==='pressure'?p[k]*Math.pow(q[k]/p[k],t):lerp(p[k],q[k],t)
 return out
}

function point(mode:number,length:number,level:number){
 const n=clamp(centers[mode]-length,52,82)
 const lo=Math.floor(n),a=gesture(lo,level)
 return n>lo?interpolate(a,gesture(lo+1,level),n-lo):a
}

// Vertical motion sets respiratory effort. Along the horizontal axis the
// motor preparations vary continuously. There is room to lip a pitch up
// or down near each preparation. Piston positions remain independent.
export function command(h:Hands){
 const air=h.inhale>.001?0:clamp(h.effort)
 const level=clamp((Math.max(air,.18)-.18)/.41,0,2)
 const u=6*clamp(h.tension)-.5
 const step=clamp(Math.round(u),0,5),position=clamp(u,0,5)
 const length=h.direct?0:valveLength(h.valves)
 const k=Math.floor(position),f=position-k
 const a=point(k,length,level)
 const w=.122*f+.878*smooth(f,.31,.69)
 const q=f>1e-6&&k<5?interpolate(a,point(k+1,length,level),w):a
 // Prevent premature onset at the edge of the gesture. Keep an air-only
 // region between a closed reservoir and the quietest measured attack.
 const below=clamp(air/.18)
 q.pressure*=below**1.31
 q.gap+=.243*(1.-below)
 if(u<0)q.hz*=Math.pow(2,u*.49)
 if(u>5)q.hz*=Math.pow(2,(u-5)*.285)
 q.hz*=Math.pow(2,h.intonation/1200)
 if(h.direct){
   // No playing reflex, slur assist or compensation for the active tube.
   // Tension is specified by the unloaded lip resonance in this mode.
   q.hz=130*Math.pow(7.8,h.tension)
   q.pressure=air*air*9800+air*2640
   q.gap=-.042
   q.shaping=.14
 }
 const offset=2*h.aperture-1
 q.gap+=offset*(offset<0?.295:.51)
 q.rimForce*=h.grip
 q.tongue+=h.tongue
 q.motion*=h.motion
 q.air*=h.air
 q.shear*=h.grain;q.eddy*=h.grain
 q.vibrato=clamp(q.vibrato+h.vibrato)
 q.attack*=h.attack;q.release*=h.release
 q.support=h.support;q.room=h.room;q.distance=h.distance
 // Pulling the U slide acts on both legs on the inlet side only.
 const free=body.length-261*dx-40
 q.length=body.length+2*h.slide;q.capacity=h.capacity
 q.station=1-(1-body.station)*free/(free+2*h.slide)
 q.corner=body.corner*h.leak
 q.valve1=h.valves[0];q.valve2=h.valves[1];q.valve3=h.valves[2]
 q.inhale=clamp(h.inhale);q.seal=clamp(h.seal)
 q.nasal=defaults.nasal;q.palate=0
 q.reflex=+(Math.abs(offset)<.078&&!h.direct&&Math.abs(u-step)<.206&&air>.155)
 return {values:q,note:h.direct?-1:Math.round(centers[step]-length)}
}

// This is an event-driven motor controller. The clock and random seed
// belong to the acoustic worklet. No continuous UI tick holds a note on.
// A strategy translates a player's motor intent into boundary conditions.
 // The session accepts the same conditions directly for experimental
 // exciters or instruments with different controls.
export type Strategy={
  name:string,base:Pose,initial:()=>Hands,
  drive:(h:Hands)=>{values:Pose,note:number}
}
export const trumpet:Strategy={name:'B♭ trumpet',base:standard,initial:hands,drive:command}
export type Push=(event:Event)=>void
export class PlayerControls{
 h:Hands
 private voiced=false
 private position=0
 private register=-1
 private tip=false
 private previous?:Hands
 constructor(private push:Push,public strategy:Strategy=trumpet){this.h=strategy.initial()}
 base(){
    const {values}=this.strategy.drive({...this.h,effort:0,inhale:0,seal:0})
    return {...this.strategy.base,...values}
 }
 reset(seed:number){
   this.voiced=false;this.position=0;this.tip=false;this.register=-1;this.previous=undefined
   this.push({type:'reset',seed,values:this.base()})
 }
 update(){
    const h=this.h
    const active=h.effort>.0001&&h.inhale<.001
    const tip=h.seal>.94
    let {values,note}=this.strategy.drive(h)
    let touch:number|undefined
    const strike=active&&!this.voiced
    if(active){
       if(strike||note!==this.position||(!tip&&this.tip))touch=note
       this.previous={...h,valves:h.valves.slice()}
       this.register=h.tension
    }else{
       // A release uses the exact motor state reached just before lift.
       // Dropping to the lowest dynamic here causes a register jump.
       if(this.voiced)touch=0
       if(this.previous&&(this.voiced||this.register===h.tension)){
          // Preserve the lip preparation at release. The player can
          // still adjust aperture, tongue, grip and slide between notes.
          const held=this.strategy.drive({...h,effort:this.previous.effort,inhale:0,tension:this.previous.tension,
                        valves:this.previous.valves}).values
          values={...held,pressure:0,inhale:h.inhale,seal:h.seal,
                  valve1:h.valves[0],valve2:h.valves[1],valve3:h.valves[2],
                  room:h.room,distance:h.distance,capacity:h.capacity,length:values.length??this.strategy.base.length}
       }else this.previous=undefined
    }
    this.voiced=active;this.tip=tip;this.position=note
    this.push({type:'pose',values,initial:strike,touch})
 }
 clear(){
    const h=this.h
    h.effort=h.seal=h.inhale=0
    h.valves.fill(0)
    this.update()
 }
}
