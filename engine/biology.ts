import type {State} from './state'
import {clamp} from './math'

// Mirror lib/Membrane.inc. The flow area is evaluated at the integration
// midpoint. The positions of the two centers are end-of-step readings.
// Use area to recover the effective mid-step aperture, even at contact.
export function aperture(area:number,width:number,sag:number){
 const h=Math.max(0,area)/Math.max(width,1.e-6)
 return h<2*sag/3?(1.5*h*Math.sqrt(sag))**(2/3):h+sag/3
}
export function slit(s:Pick<State,'open'|'width'|'arch'|'top'|'bottom'>){
 const {width,arch}=s,gap=aperture(s.open,width,arch)
 const radius=width*.5,mid=.5*(s.top-s.bottom)
 const opening=(z:number)=>Math.abs(z)>radius?0:Math.max(0,gap-arch*(z/radius)**2)
 const edge=(z:number,dir:number)=>mid*(1-clamp((Math.abs(z)-radius)/3))+dir*.5*opening(z)
 return {gap,mid,radius,opening,edge}
}
export const airway={
    bronchi:[0,1,2,3,4,5,7,8,10],
    trachea:14,glottis:24,pharynx:37,tip:49,mouth:51,
    nasalJunction:58,nasalFork:52,left:59,right:71,count:83
} as const

export function profileAt(s:State,at:number){
 const i=Math.floor(clamp(at,0,airway.count-1)),n=Math.min(i+1,airway.count-1)
 const v=clamp(at-i)
 const sample=(a:Float32Array)=>a[i]+v*(a[n]-a[i])
 return {area:sample(s.areas),pressure:sample(s.tract),flow:sample(s.speed)}
}
