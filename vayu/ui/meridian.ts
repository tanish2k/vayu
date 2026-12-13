import {Raycaster,Vector2} from 'three'
import {el,txt,svg} from './icons'
import {end,bellAt} from '../stage/bore'
import {clamp,V,Y} from '../stage/space'
import type {Director} from '../stage/director'

// A movable point in the plane of the bell axis. Local speed and
// pressure come from distinct observations of the same incident wave.
export const meridianControls=`<div id="meridian" hidden>
<label>From rim<input type="range" aria-label="Axial distance from the rim" class="bar" id="station" min="-219.98" max="72" step=".01" value="0"><span id="axial"></span></label>
<label>Radius<input type="range" aria-label="Radius in this section" class="bar" id="radial" min="0" max="1" step=".001" value=".35"><span id="across"></span></label>
</div>`

const speed=(x:number)=>Math.abs(x)<.099?(1000*x).toFixed(1)+' mm/s':x.toFixed(3)+' m/s'
const units=(x:number)=>Math.abs(x)>999?(x*.001).toFixed(2)+' kPa':x.toFixed(Math.abs(x)<10?2:1)+' Pa'
const rms=(x:Float32Array)=>{
   let s=0
   for(let i=0;i<x.length;i++)s+=x[i]*x[i]
   return Math.sqrt(s/x.length)
}
function set(slider:HTMLInputElement,n:number,value:string){
   slider.value=String(n)
   slider.style.setProperty('--fill',100*(n-(+slider.min))/(+slider.max-(+slider.min))+'%')
   slider.setAttribute('aria-valuetext',value)
   txt(slider.nextElementSibling as HTMLElement,value)
}
export class MeridianControl{
   enabled=false
   x=0
   ratio=.35
   sign=1
   private ray=new Raycaster()
   private slider=el<HTMLInputElement>('station')
   private radial=el<HTMLInputElement>('radial')
   private box=el('meridian')
   constructor(private d:Director,private reset:()=>void,hold:(x:boolean)=>void){
      const n=this.slider,r=this.radial
      n.oninput=()=>{this.x=n.valueAsNumber;reset()}
      r.oninput=()=>{this.ratio=r.valueAsNumber;reset()}
      n.ondblclick=()=>{this.x=0;reset()}
      r.ondblclick=()=>{this.ratio=0;reset()}
      for(const b of [n,r]){
         b.addEventListener('pointerdown',()=>hold(true))
         b.addEventListener('lostpointercapture',()=>hold(false))
      }
   }
   get field(){return this.d.w.column.radiation.field}
   get radius(){return this.ratio*this.field.radius(this.x)}
   select(active:boolean){
      this.enabled=active
      this.box.hidden=!active
      el('place').hidden=active
      if(active){
         el('probePoint').hidden=true
         el('oscillo').title='Local pressure through time. Press T to see signed pressure and particle velocity.'
      }
   }
   point(){
      return this.d.w.player.horn.at(bellAt(end+this.x).addScaledVector(Y,this.sign*this.radius))
   }
   seek(x:number,y:number){
      const w=this.d.w
      const frame=w.player.horn
      const center=frame.at(bellAt(end)),normal=V(0,0,1).applyQuaternion(frame.q)
      this.ray.setFromCamera(new Vector2(2*x/w.width-1,1-2*y/w.height),w.view)
      const {origin,direction}=this.ray.ray
      const cos=direction.dot(normal)
      if(Math.abs(cos)<.066)return false
      const offset=origin.clone().sub(center)
      const t=-offset.dot(normal)/cos
      if(t<0)return false
      offset.addScaledVector(direction,t).applyQuaternion(frame.q.clone().invert())
      if(offset.x<this.field.z0||offset.x>this.field.far)return false
      const r=this.field.radius(offset.x)
      if(Math.abs(offset.y)>r+1.5)return false
      this.x=offset.x
      this.ratio=clamp(Math.abs(offset.y)/r)
      this.sign=offset.y<0?-1:1
      this.reset()
      return true
   }
   paint(){
      const s=this.d.w.state
      const far=this.field.far
      if(+this.slider.max!==far){
         this.slider.max=String(far)
         this.x=Math.min(this.x,far)
      }
      const t=this.field.history(s,this.x,this.radius)
      const axis=(this.x>.049?'+':'')+this.x.toFixed(1)+' mm'
      set(this.slider,this.x,axis)
      set(this.radial,this.ratio,this.radius.toFixed(1)+' mm')
      const now=s.slow
      const v=(q:Float32Array)=>now?q[q.length-1]:rms(q)
      txt(el('rmsName'),'Pressure')
      txt(el('netName'),'Axial')
      txt(el('rateName'),'Radial')
      txt(el('rms'),t?units(v(t.pressure)):'—')
      txt(el('net'),t?speed(v(t.axial)):'—')
      txt(el('flowAmp'),t?speed(v(t.radial)):'—')
      if(!t){
         const wall=this.field.chamber?.solid(this.x,this.radius)
         txt(el('trip'),wall?'Mute wall':'No reading')
         svg('traceLevel').setAttribute('d','')
         svg('probeRule').setAttribute('d','')
         svg('probeBead').setAttribute('cx','-10')
         el('oscillo').title=wall?'The probe is inside the mute. Move it into the air.':'No air sample at this position.'
         return
      }
      const p=t.pressure
      // Trigger a single cycle on a measured rising crossing when
      // there is enough history. Do not wrap or synthesize a period.
      let first=0,last=p.length-1
      const period=Math.round(96000/s.frequency)
      if(!now&&period>48&&period*2<last){
         for(let i=last-period;i>0;i--){
             if(p[i]>=0&&p[i-1]<0){first=i;last=i+period;break}
         }
      }
      let peak=1
      for(let i=first;i<=last;i++)peak=Math.max(peak,Math.abs(p[i]))
      const points=[]
      for(let i=0;i<=196;i++){
         const k=first+Math.round((last-first)*i/196)
         points.push((2*i)+' '+(26.5-23*p[k]/peak).toFixed(1))
      }
      const time=((last-first)/96).toFixed(1)
      txt(el('trip'),now?time+' ms':'6 ms RMS')
      svg('nodes').setAttribute('d','M98 0V53 M196 0V53 M294 0V53')
      svg('zero').setAttribute('d','M0 26.5H392')
      svg('traceLevel').setAttribute('d','M'+points.join('L'))
      svg('probeRule').setAttribute('d','')
      svg('probeBead').setAttribute('cx','392')
      svg('probeBead').setAttribute('cy',String(26.5-23*p[last]/peak))
      el('oscillo').title='Pressure over '+time+' ms. '+(now?'Positive velocity points outwards.':'The readings use the last 6 ms. Press T for signed values.')
   }
}
