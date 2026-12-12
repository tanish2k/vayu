import type {Director} from '../stage/director'
import type {Engine} from '../../engine/audio'
import {anchor,groupOf,names,lobeNames,type Mark} from '../stage/pick'
import {clamp,V} from '../stage/space'
import type {Gestures} from './gestures'
import {el,svg,txt,bind,hold,icon} from './icons'

type Slider='tension'|'aperture'|'effort'|'support'
const namesOf:Record<Slider,string>={tension:'Tension',aperture:'Aperture',effort:'Pressure',support:'Support'}
const panel=(controls:Slider[])=>controls.map(k=>
   `<label>${namesOf[k]}<input type="range" class="bar" data-id="${k}" min="0" max="1" step=".001" aria-label="${namesOf[k]}"></label>`).join('')
export const fill=(q:HTMLInputElement,v:number)=>{
 q.value=String(v)
 q.style.setProperty('--fill',100*(v-Number(q.min))/(Number(q.max)-Number(q.min))+'%')
}
export class Hover{
  wrap=el('popover')
  bubble=el('bubble')
  leader=svg('leader')
  label=el('tooltip')
  pivot=el('pivot')
  group=''
  sliders:HTMLInputElement[]=[]
  hideAt=0
  inside=false
  pressed=false
  constructor(public a:Engine,public d:Director,public pad:Gestures){
    this.bubble.onpointerenter=()=>{this.inside=true;this.hideAt=0}
    this.bubble.onpointerleave=()=>{
      this.inside=false
      if(!this.pressed)this.hideAt=performance.now()+286
    }
    this.bubble.addEventListener('pointerdown',()=>{this.pressed=true})
    const release=()=>{
       if(this.pressed&&!this.inside)this.hideAt=performance.now()+224
       this.pressed=false
    }
    window.addEventListener('pointerup',release)
    window.addEventListener('pointercancel',release)
  }
  close(){
     this.wrap.hidden=true;this.label.hidden=true
     this.d.hover=undefined
     this.group='';this.hideAt=0
     document.body.classList.remove('mouth')
     this.inside=this.pressed=false
  }
  move(mark?:Mark,x=0,y=0){
    const {d}=this
    if(!d.hud||!d.entered||this.pressed)return
    this.label.hidden=true
    if(d.mode!=='play'||this.a.replay){
        this.close()
        if(mark){
           d.hover=mark
           this.label.hidden=false
           txt(this.label,mark.lobe?lobeNames[mark.lobe]:names[mark.part])
           this.label.style.left=clamp(x+13,14,d.w.width-this.label.offsetWidth-13)+'px'
           this.label.style.top=(y<100?y+22:y-35)+'px'
        }
        return
    }
    const g=mark?groupOf(mark.part):''
    if(!g){
       d.hover=undefined
       if(!this.hideAt&&!this.inside)this.hideAt=performance.now()+330
       return
    }
    this.hideAt=0
    d.hover=mark
    if(g===this.group)return
    this.group=g
    const mouth=g==='mouth'
    document.body.classList.toggle('mouth',mouth)
    this.bubble.innerHTML=`<button type="button" class="name" title="Inspect">${mouth?'Embouchure':'Breath'}${icon('right')}</button>
      ${mouth?panel(['aperture','tension']):panel(['effort','support'])}`
    this.bubble.querySelector('button')!.onclick=()=>{if(mark)this.pad.ui.focus(mark)}
    this.sliders=Array.from(this.bubble.querySelectorAll('input'))
    for(const q of this.sliders){
       const k=q.dataset.id as Slider
       const apply=(v:number)=>{
          this.a.start()
          this.a.hands[k]=v;fill(q,v);this.pad.update()
       }
       q.addEventListener('input',()=>apply(q.valueAsNumber))
       if(k==='effort'){
          const release=()=>apply(0)
          q.addEventListener('change',release)
          q.addEventListener('blur',()=>{if(this.a.hands.effort)release()})
          q.addEventListener('pointercancel',release)
       }
    }
    this.wrap.hidden=false
  }
  paint(){
    if(this.pressed||this.inside)this.hideAt=0
    if(this.hideAt&&performance.now()>=this.hideAt)this.close()
    if(this.wrap.hidden)return
    const {d,a,group}=this,w=d.w,mouth=group==='mouth'
    if(d.mode!=='play'||a.replay){this.close();return}
    const p=w.pixels(mouth?w.player.head.at(V(-9,739.4,144)):w.player.trunk.at(V(-27,539,43)))
    const {x,y}=p
    const s=w.height/d.view.height
    const bw=this.bubble.offsetWidth,bh=this.bubble.offsetHeight
    const below=mouth||y<bh+110
    const left=clamp(x-21*s,12,w.width-bw-12),top=clamp(below?y+58*s:y-54*s-bh,50,w.height-bh-66)
    this.bubble.style.transform=`translate(${left}px,${top}px)`
    this.pivot.style.left=x+'px';this.pivot.style.top=y+'px'
    const link=clamp(x+25*s,left+18,left+bw-18)
    this.leader.setAttribute('d',`M${x} ${y}L${link} ${top+(below?0:bh)}h15`)
    for(const q of this.sliders)fill(q,a.hands[q.dataset.id as Slider])
  }
}
