import {across,sinusAt,type Boundary} from '../../engine/biology'
import type {Engine} from '../../engine/audio'
import type {Director} from '../stage/director'
import {rate} from '../../engine/session'
import {V} from '../stage/space'
import {el,svg,txt} from './icons'

export const boundaries=[
 ['slit','Lip opening'],['glottis','Glottis'],['tip','Tongue tip'],
 ['corner','Mouth corners'],['velum','Soft palate'],
 ['sinus2','Right maxillary'],['sinus0','Left maxillary'],
 ['sinus3','Right sphenoid'],['sinus1','Left sphenoid']
]
export const flowText=(q:number)=>{
 const a=Math.abs(q)
 if(a<.000005)return '0 L/s'
 if(a<.01)return (q<0?'−':'')+(a*1000).toFixed(a<.001?2:1)+' ml/s'
 return (q<0?'−':'')+a.toFixed(a>=10?1:2)+' L/s'
}
export const pressureText=(p:number)=>Math.abs(p)<1000?Math.round(p)+' Pa':(p*.001).toFixed(2)+' kPa'

// A side branch has one measuring point, so a distance trace would be
// misleading. Store an actual two-second history on the acoustic clock.
export class PointHistory{
   private points:{time:number,v:number}[]=[]
   private channel=''
   private meter=false
   constructor(private d:Director,private a:Engine){}
   get active(){return !!this.channel}
   get sinus(){return this.channel.startsWith('sinus')}
   get index(){return +this.channel.slice(-1)}
   select(name:string){
      this.channel=boundaries.some(([id])=>id===name)?name:''
      this.points.length=0
      el('probePoint').hidden=this.active
      el('oscillo').title=this.active?'Last two seconds of pressure':'Drag along the acoustic path'
   }
   point(){
      const {w}=this.d
      if(this.sinus){
        const c=w.throat.sinuses[this.index]
        return w.player.head.at(c.center)
      }
      const throat=w.throat
      switch(this.channel){
         case 'glottis':return throat.duct.points[(24-14)*4].clone()
         case 'tip':return throat.duct.points[(49-14)*4].clone()
         case 'velum':return throat.nasal[0].points.at(-1)!.clone()
         case 'corner':return throat.corners[1].points.at(-1)!.clone()
         default:return w.player.horn.at(V(.52,.5*(w.state.top-w.state.bottom),0))
      }
   }
   paint(){
      const s=this.a.state,channel=this.channel
      const cavity=this.sinus?sinusAt(s,this.index):undefined
      const data=cavity??across(s,channel as Boundary)
      const time=(this.a.telemetry.data?.frames||0)/rate
      const m=!s.slow&&data.meter
      const v=m?m.rmsPressure:data.pressure
      const pts=this.points
      if(!!m!==this.meter||(pts.length>0&&pts.at(-1)!.time>time))pts.length=0
      this.meter=!!m
      if(!pts.length||time>pts.at(-1)!.time)pts.push({time,v})
      while(pts.length&&time-pts[0].time>2)pts.shift()
      const peak=Math.max(1,...pts.map(p=>Math.abs(p.v)))
      const y=(v:number)=>m?48-42*v/peak:26.5-23*v/peak
      const path=pts.map((p,i)=>(i?'L':'M')+(392+196*(p.time-time)).toFixed(1)+' '+y(p.v).toFixed(1)).join('')
      svg('nodes').setAttribute('d','M98 0V53 M196 0V53 M294 0V53')
      svg('zero').setAttribute('d',m?'M0 48H392':'M0 26.5H392')
      svg('traceLevel').setAttribute('d',path)
      svg('probeRule').setAttribute('d','')
      svg('probeBead').setAttribute('cx','392')
      svg('probeBead').setAttribute('cy',String(y(v)))
      txt(el('rmsName'),(this.sinus?'Pressure':'Δ pressure')+(m?' RMS':''))
      txt(el('rms'),pressureText(v))
      txt(el('netName'),m?'Mean flow':'Flow')
      txt(el('net'),flowText(m?m.flow:data.flow))
      txt(el('rateName'),m?'Flow RMS':'Area')
      txt(el('flowAmp'),m?flowText(m.rmsFlow):data.area.toFixed(2)+' mm²')
      txt(el('trip'),'Past 2 s')
      const facts=cavity?
         cavity.volume+' ml  ·  '+(2*cavity.radius).toFixed(2)+' mm neck Ø  ·  '+cavity.length+' mm long':
         data.area.toFixed(2)+' mm²  ·  '+(channel==='glottis'||channel==='tip'?
            (m?'Flow across opening':data.area>0?(data.flow*1000/data.area).toFixed(2)+' m/s':'Closed'):
            channel==='slit'?'Air jet':channel==='corner'?'Both openings':'Nose to throat')
      txt(el('place'),facts)
   }
}
