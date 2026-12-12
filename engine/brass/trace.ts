import type {State} from '../state'
import {clamp,range,mix} from '../math'
import {stroke,distance,type Point,type Path} from './layout'
import {probe,regionLengths,type Layout,type Location,type Leg} from './field'

export type Selector='auto'|'cup'|'lead'|'rear'|'direct'|'loop'|'link'
export type Segment={leg:Leg,index:number,span:number,offset:number,gate:number}
export type Station=Location&{index:number,distance:number,offset:number,span:number}
function coordinate(p:Path,s:number){
  for(let i=1;i<p.length;i++){
     const a=p[i-1],b=p[i],len=distance(a,b)
     if(len>=s||i===p.length-1){
       const t=clamp(s/Math.max(.000001,len))
       return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)] as Point
     }
     s-=len
  }
  return p[0].slice() as Point
}

// The score and the branching physics never consult the chosen trace.
// For an overview through moving pistons, use the larger opening on
// each valve and flag that the network is split. Each branch, including
// a closed slide with trapped pressure, is independently addressable.
export class BoreTrace{
  segments:Segment[]=[]
  extent=0
  split=false
  readonly spans
  constructor(readonly layout:Layout){this.spans=regionLengths(layout)}
  follow(s:State,route:Selector='auto',i=0){
    const n=this.layout,L=this.spans
    this.extent=0;this.split=false
    this.segments.length=0
    const include=(leg:Leg,span:number,index=0,gate=1)=>{
       if(route!=='auto'&&(route!==leg||i!==index))return
       this.segments.push({leg,index,span,offset:this.extent,gate})
       this.extent+=span
    }
    include('cup',L.cup)
    include('lead',L.lead+2*s.slide)
    for(const j of n.order){
       const k=j*80,a=s.branches[k+66],b=s.branches[k+67],v=L.pistons[j]
       if(a>0&&b>0&&(route==='auto'||j===i))this.split=true
       if(a>=b||route==='direct')include('direct',v.direct,j,a)
       if(a<b||route==='loop')include('loop',v.loop,j,b)
       if(j)include('link',v.link,j)
    }
    include('rear',L.rear)
    if(!this.segments.length)throw RangeError('The selected passage does not exist')
    return this
  }
  at(mm:number):Station{
    const d=clamp(mm,0,this.extent)
    const segment=this.segments.find(row=>row.offset+row.span>=d)??this.segments.at(-1)!
    const {leg,index,span,offset}=segment
    return {leg,index,distance:d,offset,span,mm:d-offset}
  }
  read(s:State,mm:number){return probe(this.layout,s,this.at(mm))}
  point(s:State,at:Station):Point{
    const n=this.layout
    const {leg,index:j,mm:d}=at
    if(leg==='cup')return [d,0,0]
    if(leg==='lead'){
       const l=n.main.line
       const line=l.map((p,i)=>i&&i!==l.length-1?[p[0]+s.slide,p[1],p[2]] as Point:p)
       return coordinate(line,d+n.depth)
    }
    if(leg==='rear')return coordinate(n.rear.line,d)
    const r=n.routes[j]
    if(leg==='link')return coordinate(r.link,d)
    const p=coordinate(leg==='direct'?r.through:r.loop,d)
    // A branch ends at the moving bore face. The displacement is
    // shared with the fixed casing over the short window transition.
    const back=at.span-d
    const inlet=distance(r.from,r.slide[0]),outlet=distance(r.to,r.slide.at(-1)!)
    if(leg==='direct')p[1]-=stroke*s.press[j]*range(Math.min(d,back),-4,4)
    else{
       const a=Math.max(Math.min(d,inlet-d),Math.min(back,outlet-back))
       p[1]+=stroke*(1-s.press[j])*range(a,-4,4)
    }
    return p
  }
}
