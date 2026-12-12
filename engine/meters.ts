import type {State} from './state'
import {clamp,mix} from './math'

// Index layout at the engine boundary. Each observation is an
// exponential time average over the same microphone pair. The local
// flow and pressure have their own DC components and AC amplitudes.
export const points={air:0,cup:83,body:100,path:228,window:348,rim:354,sinus:355,velum:359,corner:360,slit:361,glottis:362,tip:363,count:364}
export type Level={
 pressure:number,flow:number,rmsPressure:number,rmsFlow:number,covariance:number
}
export function level(s:State,a:number,b=a,t=0):Level|undefined{
 const m=s.meters
 if(!m)return
 if(m.length!==points.count*5)throw RangeError('Unexpected number of probe readings')
 const j=Math.floor(clamp(a,0,points.count-1))*5,k=Math.floor(clamp(b,0,points.count-1))*5
 const get=(i:number)=>mix(m[j+i],m[k+i],clamp(t))
 return {pressure:get(0),flow:get(1),rmsPressure:get(2),rmsFlow:get(3),covariance:get(4)}
}
export function meterAt(s:State,offset:number,x:number){
 const k=Math.floor(x)
 return level(s,k+offset,k+1+offset,x-k)
}
