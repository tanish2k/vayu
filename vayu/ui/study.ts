import {Trace} from './trace'
import {Director} from '../stage/director'
import {anchor,valve,names,index,type Part} from '../stage/pick'
import {V,clamp} from '../stage/space'
import {network} from '../stage/bore'
import {stroke} from '../stage/pistons'
import {el,svg,txt,bind,icon,active} from './icons'
import {slit,sinusAt} from '../../engine/biology'
import type {Engine} from '../../engine/audio'
const order:Part[]=['stage','lungs','diaphragm','throat','glottis','nose','maxilla','sphenoid','palate','tongue','teeth','vent','lip','mouthpiece','leadpipe','tuning','valve3','slide3','valve2','slide2','valve1','slide1','bell','key','fingers','hand','head','trunk','left','right','suit','chair']
export class Study{
   trace:Trace
   choice!:HTMLSelectElement
   ready=''
   active=false
   constructor(public d:Director,public a:Engine,public changed:()=>void){
      el('pistonDetail').innerHTML=`
        <svg id="pistonLine"><path id="axis"/><path id="lineTo"/><circle id="leadDot" r="2.4"/></svg>
        <button type="button" id="tumble" aria-label="Rotate the piston" title="Drag to rotate · Double-click to inspect"></button>
        <div id="legend">
           <button type="button" id="prevValve" title="Previous piston">${icon('left')}</button>
           <button type="button" id="goValve" title="Inspect this valve"></button>
           <button type="button" id="nextValve" title="Next piston">${icon('right')}</button>
        </div>`
      el('study').innerHTML=`
        <button id="inspectPlay" type="button" hidden></button>
        <button id="overview" title="Return to the full view" aria-label="Return to the full view">${icon('left')}</button>
        <div id="studySelect">
          <select id="object" aria-label="Inspect a component">
             <option value="">Explore</option>
             ${order.map(k=>`<option value="${k}">${names[k]}</option>`).join('')}
          </select>${icon('chevron')}
        </div>
        <button id="cross" title="Section through the head and mouthpiece">${icon('section')}Section</button>
        <button id="airToggle" title="Trace the air column">${icon('pressure')}Flow</button>
        <output id="studyData"></output>`
      this.trace=new Trace(d,a)
      this.choice=el<HTMLSelectElement>('object')
      const focus=(p?:Part)=>{
        if(p)this.d.focus(p)
        else this.d.reset()
        this.changed()
      }
      this.choice.onchange=()=>{this.choice.blur();focus(this.choice.value as Part)}
      bind('overview',()=>focus())
      bind('goValve',()=>focus(valve(d.selector)))
      bind('prevValve',()=>{d.selector=(d.selector+2)%3})
      bind('nextValve',()=>{d.selector=(d.selector+1)%3})
      bind('cross',()=>{d.section=!d.section})
      bind('airToggle',()=>{d.flow=!d.flow;void a.unlock();this.changed()})
      const button=el('tumble')
      let x=0,t=0
      button.addEventListener('pointerdown',e=>{
        e.preventDefault()
        x=e.clientX;t=d.w.cutaway.targetSpin
        button.setPointerCapture(e.pointerId)
      })
      button.addEventListener('dblclick',()=>focus(valve(d.selector)))
      button.addEventListener('pointermove',e=>{
        if(button.hasPointerCapture(e.pointerId))
           d.w.cutaway.targetSpin=t+(e.clientX-x)*360/d.w.cutaway.span
      })
      button.addEventListener('keydown',e=>{
         if(e.code==='ArrowRight'||e.code==='ArrowLeft'){
             e.stopPropagation()
             d.w.cutaway.targetSpin+=e.code==='ArrowRight'?15:-15
         }else if(e.key==='Enter')focus(valve(d.selector))
      })
   }
   measure(part?:Part){
      const s=this.a.state,i=index(part)
      const pressure=(v:number)=>(v*.001).toFixed(2)+' kPa'
      const flow=(v:number)=>v.toFixed(2)+' L/s'
      if(i>=0)return (s.press[i]*stroke).toFixed(1)+' mm　·　'+Math.round(100*s.branches[80*i+66])+'% direct　·　'+Math.round(100*s.branches[80*i+67])+'% slide'
      if(part?.startsWith('slide')){
         const j=+part.slice(-1)-1
         return '+'+network.routes[j].extension+' mm　·　'+flow(s.branches[80*j+69])
      }
      switch(part){
         case 'lip':{
            const mouth=s.open>1e-5?slit(s).gap.toFixed(2)+' mm gap':s.collision>.1?Math.round(s.collision)+' mN contact':'Lips closed'
            return mouth+'　·　'+Math.round(s.tension)+' Hz lips　·　'+s.grip.toFixed(1)+' N rim'
         }
         case 'tongue':return s.tipArea.toFixed(1)+' mm² at tip　·　'+Math.round(s.articulation*100)+'% closure'
         case 'palate':return s.palate.toFixed(1)+' mm² nasal port　·　'+flow(s.nasal)
         case 'maxilla':case 'sphenoid':{
            const j=part==='maxilla'?0:1
            const side=(i:number)=>{const a=sinusAt(s,i);return a.volume+' ml, '+Math.round(a.pressure)+' Pa'}
            return side(j)+' left　·　'+side(j+2)+' right'
         }
         case 'nose':return flow(s.nostrils[0])+' left　·　'+flow(s.nostrils[1])+' right'
         case 'glottis':return s.throat.toFixed(1)+' mm² opening　·　'+flow(s.speed[24])
         case 'vent':return s.cornerArea.toFixed(2)+' mm² total　·　'+flow(s.vent)
         case 'mouthpiece':return pressure(s.cupPhase)+' cup　·　'+flow(s.jet)
         case 'throat':return pressure(s.mouthPhase)+' mouth　·　'+s.throat.toFixed(1)+' mm² throat'
         case 'diaphragm':{
            const descent=(s.thorax-(1.25+.36*s.capacity))*15.1
            return Math.abs(descent).toFixed(1)+' mm '+(descent<0?'above':'below')+' rest  ·  '+pressure(s.muscle)+' effort'
         }
         case 'lungs':case 'trunk':return s.volume.toFixed(2)+' / '+s.capacity.toFixed(1)+' L　·　'+pressure(s.alveolar)
         case 'leadpipe':return pressure(s.borePressure[4])+'　·　'+((s.delay+network.entrance)/96).toFixed(2)+' ms to valves'
         case 'bell':return flow(s.flux)+'　·　'+Math.round(network.bell[0])+' mm reach'
         case 'tuning':case 'key':return s.slide.toFixed(1)+' mm pull　·　'+(network.total+2*s.slide).toFixed(1)+' mm open'
         case 'fingers':case 'hand':return s.press.map(z=>Math.round(z*100)+'%').join('　·　')
         default:return ''
      }
   }
   paint(){
      const {d}=this,w=d.w
      const k=d.part
      this.choice.value=k||''
      el('overview').hidden=!d.detached
      const measurement=this.measure(k)
      el('studyData').hidden=!measurement||d.flow
      this.trace.paint()
      if(measurement)txt(el('studyData'),measurement)
      active(el('airToggle'),d.flow)
      el('cross').hidden=!d.oral&&k!=='glottis'&&!(k==='bell'&&d.flow)||k==='vent'
      el('cross').title=k==='bell'?'Section through the bell. Press T for velocity arrows.':k==='glottis'?'Expose the vocal folds':'Section through the head and mouthpiece'
      active(el('cross'),d.section)
      el('pistonDetail').hidden=!d.separated
      if(!d.separated)return
      const {x,y,span,amount}=w.cutaway
      const start=w.pixels(w.player.horn.at(V(w.horn.buttons[d.selector].x,-96,-13)))
      const left=x-span*.5,right=x+span*.5
      const horizontal=!w.compact
      const middle=horizontal?(left+start.x)*.5:start.x
      svg('lineTo').setAttribute('d',`M${start.x} ${start.y} L${middle} ${y} H${left+span*.041}`)
      svg('axis').setAttribute('d',`M${left} ${y} H${right}`)
      svg('leadDot').setAttribute('cx',String(start.x))
      svg('leadDot').setAttribute('cy',String(start.y))
      const title=el('legend'),box=el('tumble')
      el('pistonDetail').style.opacity=String(amount)
      title.style.left=box.style.left=x+'px'
      title.style.top=(y+span*.112)+'px'
      box.style.width=span+'px';box.style.top=y+'px';box.style.height=span*.15+'px'
      txt(el('goValve'),names[valve(d.selector)])
   }
}
