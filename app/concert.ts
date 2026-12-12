import type {Pose} from './sound'
import design from '../data/concert.json'

// Three measured operating points in increasing effort. Interpolate physical
// controls with a monotone cubic on two equal intervals. Pressure is positive
// so interpolate it on a log scale. The note is used to choose a gesture.
// The model does not receive the target frequency.
export const body=design.body as Pose
function slope(a:number,b:number){
 const v=(3*a-b)*.5
 if(v*a<=0)return 0
 return a*b<0&&Math.abs(v)>3*Math.abs(a)?3*a:v
}
function cubic(l:number,m:number,h:number,u:number){
 if(u<=0)return l
 if(u===1)return m
 if(u>=2)return h
 const a=m-l,b=h-m,center=a*b>0?2*a*b/(a+b):0
 const low=u<1
 const t=low?u:u-1
 const y=low?l:m,z=low?m:h
 const g=low?slope(a,b):center,k=low?center:slope(b,a)
 const w=1-t
 return y+w*t*(w*g-t*k)+t*t*(3-2*t)*(z-y)
}
export function gesture(note:number,level:number,expression=1){
 const j=note-52
 const [low,mid,high]=design.poses[j]
 const u=Math.min(2,Math.max(0,level))
 const v:Pose={}
 let flex=0
 for(let i=0;i<design.fields.length;i++){
    const k=design.fields[i]
    const a=low[i],b=mid[i],c=high[i]
    const value=k==='pressure'?Math.exp(cubic(Math.log(a),Math.log(b),Math.log(c),u)):cubic(a,b,c,u)
    if(k==='flex')flex=value
    else v[k]=value
 }
 // Offline continuation experiment. Small departures from the simple
 // interpolation help the lips stay on the desired branch. These smooth
 // functions depend on effort alone. None are audio oscillators.
 if(u!==Math.round(u)){
    const bank=design.curves[j][Math.floor(u)]
    const t=Math.PI*(u%1)
    const w=bank.map((_,i)=>Math.sin(t*(i+1)))
    for(let i=0;i<design.adjust.length;i++){
      let d=0
      for(let k=0;k<bank.length;k++)d+=w[k]*bank[k][i]
      const k=design.adjust[i]
      d*=design.units[i]
      if(k==='pressure'||k==='hz')v[k]*=Math.exp(d)
      else v[k]+=d
    }
 }
 // Extra intermediate preparations for closely spaced upper modes.
 const start=(design.starts as Record<number,number[][][]>)[note]
 if(start){
    const step=2/start.length,m=Math.min(start.length-1,Math.floor(u/step))
    const w=u-m*step
    for(let i=0;i<design.actions.length;i++){
       const [a,b,c,d]=start[m][i]
       v[design.actions[i]]=((a*w+b)*w+c)*w+d
    }
 }
 v.pressure*=expression
 v.hz*=1+(expression-1)*flex
 return v
}
