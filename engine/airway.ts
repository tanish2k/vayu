import {conductingTree,sampleAirway,airway,sectionLength} from './biology'
import type {State} from './state'
import {clamp,mix,range} from './math'
export type Region='air'|'left'|'right'|'bronchi'
export type Site={
   channel:Region,site:number,mm:number,span:number,segment:'trachea'|'bronchi'|'mouth'|'nose'|'common',position:number
}
// Aggregate taps on a symmetric tree. Flow is the SUM over a
// generation. A single equivalent daughter carries 1/count of it.
export function bronchialStation(distance:number){
 let offset=0
 for(let j=9;j>0;j--){
    const [first,last,count,radius,span]=conductingTree[j]
    const t=clamp((distance-offset)/span)
    if(t<1||j===1)return {generation:j,radius,count,first,last,offset,span,t}
    offset+=span
 }
 throw RangeError('No conducting tree')
}
const {trachea,glottis,left,right,mouth,nasalJunction,nasalFork}=airway
// A measurement line through the conducting airway. Distances are
// acoustic lengths. The flow at each finite volume belongs to its
// upstream face and the pressure to its centre. Interrogate at cell
// centres for p and use the same interpolation to report inlet q.
// The velar port and side cavities have separate boundary probes.
export class AirwayTrace{
   channel:Region='air'
   span=0
   private offset:number[]=[]
   private cells:number[]=[]
   private current?:State
   follow(s:State,path:Region){
      this.channel=path
      this.current=s
      const a=this.cells,z=this.offset
      a.length=z.length=0
      let total=0
      const chain=(i:number,n:number)=>{
        for(;i<=n;i++){
           const dx=sectionLength(s,i)
           z.push(total+dx*.5);a.push(i);total+=dx
        }
      }
      if(path==='air')chain(trachea,mouth)
      else if(path==='bronchi')chain(0,trachea-1)
      else{
         chain(path==='left'?left:right,path==='left'?right-1:airway.count-1)
         chain(nasalFork,nasalJunction)
      }
      this.span=total
      return this
   }
   distance(i:number){
      const j=this.cells.indexOf(i)
      if(j<0)throw RangeError('Cell does not lie on this airway path')
      return this.offset[j]
   }
   at(x:number):Site{
      const span=this.span,channel=this.channel
      const mm=clamp(x,0,span)
      const z=this.offset,a=this.cells,n=z.length
      if(n===0)throw Error('Choose a path before reading a location')
      let k=0
      while(k+1<n&&z[k+1]<mm)k++
      const next=Math.min(k+1,n-1)
      const t=next===k?0:clamp((mm-z[k])/(z[next]-z[k]))
      const site=a[next]===a[k]+1?mix(a[k],a[next],t):t<.5?a[k]:a[next]
      if(channel==='bronchi')return {mm,span,channel,segment:'bronchi',site,position:mm/span}
      if(channel==='air'){
         const begin=mm<120
         const position=begin?(mm/120):clamp((site-glottis)/28+range(mm,z[n-1],span)/28)
         return {mm,span,channel,site,segment:begin?'trachea':'mouth',position}
      }
      // The two nostrils meet at 72 mm. The next seven cells form
      // the common duct, which has one more endpoint at the velum.
      const paired=mm<72
      const start=channel==='left'?left:right
      const p=paired?clamp((site-start)/11):clamp((site-nasalFork+range(mm,z[n-1],span))/7)
      return {mm,span,channel,site,segment:paired?'nose':'common',position:p}
   }
   read(mm:number){
     const s=this.current!
     const q=this.at(mm)
     const data=sampleAirway(s,q.site)
     if(q.channel==='air'&&Math.abs(mm-120)<2.5){
        data.area=mix(data.area,s.throat,range(Math.abs(mm-120),2.5,0))
     }
     return {...data,opening:1}
   }
}
