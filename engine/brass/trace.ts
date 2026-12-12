import type {State} from '../state'
import {clamp,mix} from '../math'
import {stroke,distance,center,type Point,type Path} from './layout'
import {probe,regionLengths,type Layout,type Location,type Leg} from './field'

import {BoreMap,sleeveOffset} from './bore-map'
import {bypass} from './windows'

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
  readonly maps
  constructor(readonly layout:Layout){
     this.spans=regionLengths(layout)
     this.maps=layout.routes.map(r=>({
       direct:new BoreMap(r.index,r.from,r.to),
       start:new BoreMap(r.index,r.from,r.slide[0],1),
       end:new BoreMap(r.index,r.slide.at(-1)!,r.to,2)
     }))
  }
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
    const radius=n.radius
    // The common tube ends on the curved surface of the spool. In a
    // composite trace head for the centre of the larger overlap.
    const align=(p:Point,port:Point,index:number,x:number,shift?:number):Point=>{
      if(x>=sleeveOffset)return p
      const t=clamp(x/sleeveOffset),o=center(index)
      const mid=shift??stroke*(Number(s.branches[80*index+67]>s.branches[80*index+66])-s.press[index])
      const a=port[0]-o[0],b=port[2]-o[2],u=x/Math.hypot(a,b)
      return [port[0]+a*u,port[1]+(1-t)*clamp(mid*.5,-radius,radius),port[2]+b*u]
    }
    if(leg==='cup')return [d,0,0]
    if(leg==='lead'){
       const l=n.main.line
       const line=l.map((p,i)=>i&&i!==l.length-1?[p[0]+s.slide,p[1],p[2]] as Point:p)
       return align(coordinate(line,d+n.depth),l.at(-1)!,2,at.span-d)
    }
    if(leg==='rear')return align(coordinate(n.rear.line,d),n.rear.line[0],0,d)
    const r=n.routes[j]
    const back=at.span-d,m=this.maps[j]
    if(leg==='link'){
       const p=coordinate(r.link,d)
       return d<back?align(p,r.to,j,d):align(p,n.routes[j-1].from,j-1,back)
    }
    if(leg==='direct')return m.direct.point(d/at.span,-stroke*s.press[j],radius)
    const {start,end,stop}=bypass(r),shift=stroke*(1-s.press[j])
    if(d<start)return m.start.point(d/start,shift,radius)
    if(d>stop)return m.end.point(1-back/end,shift,radius)
    const p=coordinate(r.slide,d-start)
    if(d-start<sleeveOffset)return align(p,r.slide[0],j,d-start,shift)
    if(stop-d<sleeveOffset)return align(p,r.slide.at(-1)!,j,stop-d,shift)
    return p
  }
}
