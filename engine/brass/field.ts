import {clamp,mix} from '../math'
import {dx,type Point as Radius} from '../geometry'
import type {State} from '../state'
import {points,level,meterAt,type Level} from '../meters'
import {loopStation,type Face} from './windows'
import {length,foldedTrumpet,type Path} from './layout'

export type Layout=ReturnType<typeof foldedTrumpet>
export type Leg='cup'|'lead'|'direct'|'loop'|'link'|'rear'
export type Location={leg:Leg,mm:number,index?:number,face?:Face}
export type Reading={pressure:number,flow:number|null,opening:number,meter?:Level}
export function sectionRadius(curve:Radius[],x:number){
 let i=0
 while(i<curve.length-1&&x>=curve[i+1].x)i++
 const a=curve[i],b=curve[i+1]
 return !b||b.x===a.x?a.r:mix(a.r,b.r,clamp((x-a.x)/(b.x-a.x)))
}
export function regionLengths(n:Layout){
 return {
   cup:n.depth,
   lead:length(n.main.line)-n.depth,
   rear:length(n.rear.line),
   pistons:n.routes.map(r=>({direct:length(r.through),loop:length(r.loop),link:length(r.link)}))
 }
}
// Read the two components of a plane wave. Pressure is positive on
// compression and volume velocity is positive toward the bell.
// This decomposition requires a locally uniform cylindrical duct.
export function travelling(p:number,q:number,radius:number){
 const zu=q*(1.176*346.2e3)/(Math.PI*radius*radius)
 return {forward:.5*(p+zu),backward:.5*(p-zu)}
}
export function cupStation(cup:Radius[],x:number){
 let j=0
 while(j<12&&x>=cup[j+1].x)j++
 const v=clamp((x-cup[j].x)/(cup[j+1].x-cup[j].x))
 return j+(j===12?4:1)*v
}
function read(a:Float32Array,x:number){
 const i=Math.floor(x)
 return x===i?a[i]:mix(a[i],a[i+1],x-i)
}
// A probe reads taps on one specific leg. Distances are measured from
// that leg's upstream face. Closed tubes can hold a reflected wave.
// "opening" is geometric overlap, independent of local particle motion.
export function probe(g:Layout,s:State,{leg,index=0,mm,face}:Location):Reading{
 let pressure=0,flow:number|null=0,opening=1,meter:Level|undefined
 const j=80*index
 if(leg==='cup'){
   const x=cupStation(g.cup,mm)
   pressure=read(s.bowl,x);flow=read(s.shank,x)
   meter=meterAt(s,points.cup,x)
 }else if(leg==='lead'||leg==='rear'){
   let x:number
   if(leg==='lead'){
     const d=mm/dx
     x=d<=g.entrance?clamp(20*d/g.entrance-.5,0,19):20+51*clamp((d-g.entrance)/Math.max(s.delay,.0001))
   }else{
      const d=mm/dx-s.post
      x=d<=0?72+7*clamp(1+d/Math.max(s.post,.0001)):clamp(80+48*d/160-.5,80,127)
   }
   pressure=read(s.borePressure,x)
   meter=meterAt(s,points.body,x)
   flow=x<=s.boreFluxSites-1?read(s.boreFlow,x):null
   if(leg==='rear'&&s.boreFluxSites===128){
      // The last mesh tap lies half a station in from the rim. The
      // final observation is the face average at the open disk.
      const rest=(s.post+160)*dx-mm
      const u=rest<1e-4?1:clamp(1-rest*96/(160*dx))
      if(u>0)meter=level(s,points.body+127,points.rim,u)
      pressure=mix(pressure,s.bellPressure,u)
      if(flow!==null)flow=mix(flow,s.flux,u)
   }
 }else{
    const route=g.routes[index]
    if(!route||leg==='link'&&!index)throw RangeError('No such passage')
    const f=leg==='loop'?loopStation(route,mm,face):clamp(mm/length(leg==='direct'?route.through:route[leg]))
    const b=s.branches
    if(leg==='link'){
       meter=level(s,points.window+2*index+1,points.window+2*index-2,f)
       pressure=mix(b[j+65],b[j-16],f)
       flow=mix(s.commonFlow[2*index+1],s.commonFlow[2*index-2],f)
    }else if(leg==='direct'){
       pressure=read(b,j+72+7*f)
       flow=read(s.shortFlow,index*8+7*f)
       opening=b[j+66]
       meter=meterAt(s,points.path+40*index+32,7*f)
    }else{
       pressure=read(b,j+f)
       flow=read(b,j+32+f)
       opening=b[j+67]
       meter=meterAt(s,points.path+40*index,f)
    }
 }
 return {pressure,flow,opening,meter}
}
// The piston block is a network while the fingers are moving. Keep
// branches separate and report both junction flows even during closure.
export function passages(g:Layout,s:State){
 const paths:{leg:Leg,index:number,line:Path,opening:number,inlet:number,outlet:number}[]=[]
 const add=(leg:Leg,index:number,line:Path,opening:number,inlet:number,outlet:number)=>{
    paths.push({leg,index,line,opening,inlet,outlet})
 }
 const b=s.branches
 for(const i of g.order){
    const r=g.routes[i],k=80*i
    add('direct',i,r.through,b[k+66],b[k+68],s.portOut[2*i])
    add('loop',i,r.loop,b[k+67],b[k+69],s.portOut[2*i+1])
    if(i)add('link',i,r.link,1,s.commonFlow[2*i+1],s.commonFlow[2*i-2])
 }
 return paths
}
