import type {State} from '../state'
import {distance,length,overlap,stroke,type Route,type Point} from './layout'
import {clamp} from '../math'

// The pressure taps on the two sides of a restriction are co-located.
// At an exact window location ask for the upstream or downstream face.
// Positive flow follows the air from the mouthpiece to the bell.
export type Face='before'|'after'
export const positions=(r:Route)=>{
   const start=distance(r.from,r.slide[0]),end=distance(r.to,r.slide.at(-1)!)
   const run=length(r.slide)
   return {start,run,end,stop:start+run,span:start+run+end}
}
const offsets=new WeakMap<Route,ReturnType<typeof positions>>()
export function bypass(r:Route){
   let at=offsets.get(r)
   if(!at){at=positions(r);offsets.set(r,at)}
   return at
}
// Index in the 32-tap piston route. Keep the jumps out of interpolated
// samples within the leg. Native layout in Branches::sample.
export function loopStation(r:Route,mm:number,face:Face='after'){
   const {start,run,end,stop}=bypass(r)
   if(Math.abs(mm-start)<1.e-7)return face==='before'?4:5
   if(Math.abs(mm-stop)<1.e-7)return face==='before'?26:27
   if(mm<start)return 4*clamp(mm/start)
   if(mm<stop)return 5+21*clamp((mm-start)/run)
   return 27+4*clamp((mm-stop)/end)
}
export type WindowId='directIn'|'directOut'|'loopIn'|'slideIn'|'slideOut'|'loopOut'
export type WindowReading={
   id:WindowId,leg:'direct'|'loop',station:number,anchor:Point,
   shift:number,opening:number,upstream:number,downstream:number,
   pressureDrop:number,flow:number,power:number
}
// The pressure difference is instantaneous. Its product with volume
// velocity in L/s gives power in mW, including changes in stored energy.
// A closed slide can contain pressure even if its port flow is zero.
export function valveWindows(r:Route,s:State):WindowReading[]{
   const b=s.branches,j=r.index,k=80*j
   const at=bypass(r)
   const direct=distance(r.from,r.to)
   const front=b[k+64],rear=b[k+65]
   const list:WindowReading[]=[]
   const add=(id:WindowId,leg:'direct'|'loop',station:number,anchor:Point,upstream:number,downstream:number,flow:number)=>{
      const pressureDrop=upstream-downstream
      const by=leg==='loop'
      const opening=b[k+66+Number(by)]
      const shift=stroke*(Number(by)-s.press[j])
      list.push({id,leg,station,anchor,shift,opening,upstream,downstream,pressureDrop,flow,power:pressureDrop*flow})
   }
   add('directIn','direct',0,r.from,front,b[k+72],s.shortFlow[8*j])
   add('directOut','direct',direct,r.to,b[k+79],rear,s.shortFlow[8*j+7])
   add('loopIn','loop',0,r.from,front,b[k],b[k+32])
   add('slideIn','loop',at.start,r.slide[0],b[k+4],b[k+5],b[k+37])
   add('slideOut','loop',at.stop,r.slide.at(-1)!,b[k+26],b[k+27],b[k+58])
   add('loopOut','loop',at.span,r.to,b[k+31],rear,b[k+63])
   return list
}

// Polygon on the unrolled contact cylinder. Both arcs belong to a
// circle of the same bore radius. Positive shift is superior.
export function lensPoint(angle:number,radius:number,shift:number){
   const h=Math.abs(shift)*.5,phi=Math.acos(clamp(h/radius))
   const a=angle%(Math.PI*2)
   const t=a<0?a+Math.PI*2:a
   const u=t<Math.PI?1-2*t/Math.PI:-3+2*t/Math.PI
   const x=radius*Math.sin(u*phi)
   const y=(t<Math.PI?1:-1)*Math.max(0,radius*Math.cos(u*phi)-h)+shift*.5
   return [x,y] as const
}
export function uncovered(radius:number,shift:number){
   return Math.PI*radius*radius*overlap(Math.abs(shift)*.5/radius)
}
