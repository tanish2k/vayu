import {MeridianControl,meridianControls} from './meridian'
import {BoreTrace,type Selector,type Station} from '../../engine/brass/trace'
import {type Reading} from '../../engine/brass/field'
import {AirwayTrace,bronchialStation,type Region} from '../../engine/airway'
import {boundaries,flowText as format,pressureText as pressure,PointHistory} from './boundary'
import type {Duct} from '../stage/duct'
import {network} from '../stage/bore'
import {clamp,vec} from '../stage/space'
import {index,type Part} from '../stage/pick'
import type {Director} from '../stage/director'
import type {Engine} from '../../engine/audio'
import {el,txt,svg,icon} from './icons'

const choices=[
 ['auto','Whole trumpet'],['cup','Mouthpiece'],['lead','Lead & main slide'],
 ...[2,1,0].flatMap(i=>[
    ['direct'+i,'Valve '+(i+1)+' · direct'],['loop'+i,'Valve '+(i+1)+' · slide'],
    ...(i>0?[['link'+i,'Link '+(i+1)+' → '+i]]:[])
 ]),
 ['rear','Return & bell'],['radiation','Bell field'],['bronchi','Bronchi'],['air','Trachea to lips'],['left','Left nostril'],['right','Right nostril'],...boundaries
]
const playerSide=(name:string)=>['bronchi','air','left','right'].includes(name)
const ductPoint=(d:Duct,u:number)=>{
   const at=d.steps*clamp(u),k=Math.min(d.steps-1,Math.floor(at))
   return d.points[k].clone().lerp(d.points[k+1],at-k)
}
function description(q:Station){
 const v=q.index+1
 switch(q.leg){
    case 'cup':return 'Mouthpiece'
    case 'lead':return q.mm<290?'Leadpipe':'Main slide'
    case 'link':return 'Link '+v+' → '+(v-1)
    case 'rear':return q.mm>q.span-320?'Bell':'Return'
    case 'direct':return 'Valve '+v
    case 'loop':return 'Slide '+v
 }
}
function place(k?:Part):[string,number]{
   switch(k){
      case 'mouthpiece':return ['cup',.46]
      case 'leadpipe':return ['lead',.174]
      case 'tuning':case 'key':return ['lead',.711]
      case 'bell':return ['radiation',.754]
      case 'tongue':return ['tip',0]
      case 'teeth':return ['air',.99]
      case 'vent':return ['corner',0]
      case 'lip':return ['slit',0]
      case 'maxilla':return ['sinus2',0]
      case 'sphenoid':return ['sinus3',0]
      case 'palate':return ['velum',0]
      case 'nose':return ['right',.335]
      case 'glottis':return ['glottis',0]
      case 'head':case 'throat':return ['air',.683]
      case 'diaphragm':return ['bronchi',.12]
      case 'trunk':case 'lungs':return ['bronchi',.58]
   }
   if(k?.startsWith('slide'))return ['loop'+(+k.slice(-1)-1),.5]
   return ['auto',.37]
}

const content=`
   <svg id="traceLink" aria-hidden="true"><path/><circle r="5"/><circle r="2.3"/></svg>
   <div class="lens" id="probe">
     <div class="traceTitle">
        <label><span id="channelName"></span>${icon('chevron')}
         <select id="channel" aria-label="Pressure and flow path">
            ${choices.map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')}
         </select>
        </label>
        <span id="trip"></span>
     </div>
     <div id="oscillo">
        <svg viewBox="0 0 392 53" preserveAspectRatio="none" aria-hidden="true">
            <path id="nodes"/><path id="zero"/>
            <path id="traceLevel"/><path id="probeRule"/><circle id="probeBead" r="3.4"/>
        </svg>
        <input id="probePoint" aria-label="Move the probe along the path" type="range" min="0" max="1" value=".37" step=".00025">
     </div>
     <div id="measured">
       <div><span id="rmsName"></span><strong id="rms"></strong></div>
       <div><span id="netName"></span><strong id="net"></strong></div>
       <div><span id="rateName"></span><strong id="flowAmp"></strong></div>
     </div>
     ${meridianControls}
     <div id="place"></div>
   </div>`

export class Trace{
   path=new BoreTrace(network)
   tissue=new AirwayTrace()
   history:PointHistory
   meridian:MeridianControl
   channel:HTMLSelectElement
   thumb:HTMLInputElement
   card:HTMLElement
   holder:HTMLElement
   name='auto'
   player=false
   u=.37
   span=1
   selector:Selector='auto'
   start=0
   nose=0
   checking=0
   moving=false
   private last?:Part
   constructor(public d:Director,public a:Engine){
      this.history=new PointHistory(d,a)
      el('inspectUI').insertAdjacentHTML('beforeend','<div id="trace" hidden>'+content+'</div>')
      this.meridian=new MeridianControl(d,()=>this.checking=0,x=>{this.moving=x})
      this.holder=el('trace')
      this.card=el('probe')
      this.channel=el<HTMLSelectElement>('channel')
      this.thumb=el<HTMLInputElement>('probePoint')
      this.thumb.oninput=()=>{this.u=this.thumb.valueAsNumber;this.checking=0}
      this.thumb.addEventListener('pointerdown',()=>{this.moving=true})
      this.thumb.addEventListener('lostpointercapture',()=>{this.moving=false})
      this.channel.onchange=()=>{
         this.channel.blur()
         const name=this.channel.value
         const {d}=this
         if(name==='radiation')d.focus('bell')
         else if(name.startsWith('sinus'))d.focus(+name.slice(-1)%2?'sphenoid':'maxilla')
         else if(name==='left'||name==='right')d.focus('nose')
         else if(name==='velum')d.focus('palate')
         else if(name==='corner')d.focus('vent')
         else if(name==='glottis')d.focus('glottis')
         else if(name==='tip')d.focus('tongue')
         else if(name==='slit')d.focus('lip')
         else if(name==='air')d.focus('throat')
         else if(name==='bronchi')d.focus('lungs')
         else if(d.detached&&name==='auto')d.reset()
         else if(d.detached&&(this.player||this.meridian.enabled)&&name!=='auto')d.reset()
         this.last=d.part
         this.choose(name,.5)
      }
   }
   private choose(route:string,u:number){
      this.name=route;this.u=u
      if(this.card)this.card.dataset.position=''
      this.history.select(route)
      this.meridian.select(route==='radiation')
      this.player=this.history.active||playerSide(route)
      this.nose=route==='right'?71:route==='left'?59:0
      this.start=+route.slice(-1)||0
      this.selector=route.replace(/\d$/,'') as Selector
      this.channel.value=route
      this.thumb.value=String(u)
      this.checking=0
      txt(el('channelName'),this.channel.selectedOptions[0].text)
   }
   private point(u:number){
      const w=this.d.w
      if(this.history.active)return this.history.point()
      if(this.meridian.enabled)return this.meridian.point()
      if(!this.player){
         const q=this.path.at(u*this.span)
         return w.player.horn.at(vec(this.path.point(w.state,q)))
      }
      const q=this.tissue.at(u*this.span)
      const a=w.throat
      if(q.segment==='bronchi')return w.player.trunk.at(w.lungs.point(q.mm))
      if(q.segment==='nose')return ductPoint(a.nasal[this.nose===59?1:2],q.position)
      if(q.segment==='common')return ductPoint(a.nasal[0],q.position)
      return ductPoint(a.duct,(q.segment==='trachea'?10*q.position:10+28*q.position)/38)
   }
   private read(u:number):Reading{
      return this.player?this.tissue.read(u*this.span):this.path.read(this.a.state,u*this.span)
   }
   seek(x:number,y:number){
      if(this.holder.hidden||this.moving||this.history.active)return false
      const w=this.d.w
      if(this.meridian.enabled)return this.meridian.seek(x,y)
      let dist=17,at=0
      const n=this.player?88:276
      let p=w.pixels(this.point(0))
      for(let i=1;i<=n;i++){
         const q=w.pixels(this.point(i/n))
         const dx=q.x-p.x,dy=q.y-p.y
         const u=clamp(((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy+1e-6))
         const d=Math.hypot(x-p.x-u*dx,y-p.y-u*dy)
         if(q.z<1&&d<dist){dist=d;at=(i-1+u)/n}
         p=q
      }
      if(dist>=17)return false
      this.u=at;this.checking=0
      return true
   }
   private mark(){
      const w=this.d.w,p=w.pixels(this.point(this.u)),link=svg('traceLink')
      const card=this.card
      let rect=card.getBoundingClientRect()
      // Avoid covering the point of interest when the player zooms
      // or changes component. Keep a control still while it is in use.
      if(!this.moving&&!card.matches(':hover')&&document.activeElement!==this.channel){
         const side=card.dataset.position||''
         const near=p.x>rect.left-10&&p.x<rect.right+10&&p.y>rect.top-11&&p.y<rect.bottom+12
         const fit=rect.width*2+58<w.width&&!w.compact
         const above=p.y>w.height*.56
         let place=side
         if(near){
            if(fit)place=p.x>w.width*.5?'west':''
            else if(w.compact)place=p.y>w.height*.5?'north':''
            else if(above)place='east-top'
            else place=''
         }else if(side==='west'&&!fit||side==='north'&&!w.compact||side==='east-top'&&w.compact)place=''
         if(place!==side){
             card.dataset.position=place
             rect=card.getBoundingClientRect()
         }
      }
      const x=clamp(p.x,rect.left+18,rect.right-18)
      const y=p.y<rect.top?rect.top:p.y>rect.bottom?rect.bottom:clamp(p.y,rect.top+12,rect.bottom-12)
      const end=p.y===y?(p.x<rect.left?rect.left:rect.right):x
      const visible=p.z<1&&p.z> -1&&p.x>0&&p.x<w.width&&p.y>0&&p.y<w.height
      link.style.visibility=visible?'visible':'hidden'
      if(!visible)return
      link.firstElementChild!.setAttribute('d',`M${p.x} ${p.y}L${end} ${y}`)
      for(const c of link.querySelectorAll('circle')){
         c.setAttribute('cx',p.x.toFixed(2));c.setAttribute('cy',p.y.toFixed(2))
      }
   }
   show(on:boolean){
      const enabled=on&&this.d.flow
      this.a.monitor(enabled)
      if(this.holder.hidden===enabled){
         this.holder.hidden=!enabled
         if(enabled)this.select()
      }
   }
   private select(){
      this.last=this.d.part
      const i=index(this.last)
      if(i>=0){
         this.choose((this.a.state.press[i]>.5?'loop':'direct')+i,.5)
      }else this.choose(...place(this.last))
   }
   paint(){
     if(this.holder.hidden)return
     if(this.last!==this.d.part)this.select()
     const s=this.a.state
     this.span=this.history.active||this.meridian.enabled?0:this.player?this.tissue.follow(s,this.name as Region).span:
                              this.path.follow(s,this.selector,this.start).extent
     this.mark()
     const now=performance.now()
     if(now<this.checking&&!this.moving)return
     const slow=s.slow
     const stats=!slow&&!!s.meters
     this.checking=now+(slow?13:51)
     if(this.meridian.enabled){this.meridian.paint();return}
     if(this.history.active){this.history.paint();return}
     const instant=this.read(this.u)
     const n=196,p=new Float32Array(n+1)
     let peak=1
     for(let i=0;i<=n;i++){
        const q=this.read(i/n)
        p[i]=stats?q.meter!.rmsPressure:q.pressure
        peak=Math.max(peak,Math.abs(p[i]))
     }
     const height=(v:number)=>stats?48-42*v/peak:26.5-23*v/peak
     const path=Array.from(p,(a,i)=>(i?'L':'M')+(i*2)+' '+height(a).toFixed(1)).join('')
     const meter=instant.meter
     const rms=stats?meter!.rmsPressure:instant.pressure
     const net=stats?meter!.flow:instant.flow
     const x=this.u*392,y=height(rms)
     const lines=this.player?'':this.path.segments.slice(1).map(a=>'M'+(392*a.offset/this.span).toFixed(2)+' 1V52').join('')
     svg('nodes').setAttribute('d',lines)
     svg('zero').setAttribute('d',stats?'M0 48H392':'M0 26.5H392')
     svg('traceLevel').setAttribute('d',path)
     svg('probeRule').setAttribute('d','M'+x+' 0V53')
     svg('probeBead').setAttribute('cx',String(x))
     svg('probeBead').setAttribute('cy',String(y))
     this.thumb.value=String(this.u)
     const k=this.player?this.tissue.at(this.u*this.span).site:0
     const bronchus=this.name==='bronchi'?bronchialStation(this.span*this.u):undefined
     const label=bronchus?'Gen '+bronchus.generation+'  ·  '+bronchus.count+' tubes':this.player?(this.nose?(k>=59?'Nasal cavity':'Nasopharynx'):
        k<23.6?'Trachea':k<25?'Glottis':k<38?'Pharynx':k<48?'Mouth':'Tongue tip'):description(this.path.at(this.span*this.u))
     const onValve=!this.player&&(this.path.at(this.span*this.u).leg==='loop'||this.path.at(this.span*this.u).leg==='direct')
     const state=onValve?'  ·  '+Math.round(100*instant.opening)+'% open':''
     const mm=(Math.round(this.u*this.span*10)*.1).toFixed(1)+' mm'
     txt(el('trip'),Math.round(this.span)+' mm'+(this.name==='auto'?(this.path.split?'  ·  split':'  ·  '+(this.span/346.2).toFixed(2)+' ms'):''))
     this.thumb.setAttribute('aria-valuetext',label+' at '+mm)
     txt(el('place'),label+'  ·  '+mm+state)
     txt(el('rmsName'),stats?'Pressure RMS':'Pressure')
     txt(el('rms'),pressure(rms))
     txt(el('netName'),bronchus?'Total flow':stats?'Mean flow':'Flow')
     txt(el('net'),net===null?'—':format(net))
     txt(el('rateName'),stats?'Flow RMS':this.player?'Area':'Position')
     txt(el('flowAmp'),stats?format(meter!.rmsFlow):this.player?this.tissue.read(this.u*this.span).area.toFixed(1)+' mm²':Math.round(this.u*100)+'%')
   }
}
