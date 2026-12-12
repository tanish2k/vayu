import {el,svg,txt,active,bind,hold} from './icons'
import {clamp,mix,deg,V} from '../stage/space'
import {lipResponse} from '../../engine/biology'
import {pitchName,reading} from '../../engine/sensors'
import {centers,valveLength} from '../../engine/hands'
import type {Engine} from '../../engine/audio'
import type {Director} from '../stage/director'
import type {Gestures} from './gestures'
import {valveCenter,buttonY} from '../stage/pistons'
import {index,keys} from '../stage/pick'

const point=(v:number,r=161)=>{
  const a=(12-69*v)*deg
  return [-r*Math.cos(a),r*Math.sin(a)]
}
const show=(e:Element,key:string,v:number)=>e.setAttribute(key,v.toFixed(2))
export function duration(seconds:number){
 return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
}
function arc(v:number){return 'M'+point(0)+'A161 161 0 0 1 '+point(v)}
export class Gauges{
  input=el<HTMLInputElement>('tension')
  stem=keys.map((_,i)=>svg('stem'+i))
  dot=keys.map((_,i)=>svg('point'+i))
  cap=keys.map((_,i)=>el('cap'+i))
  ring=svg('arc')
  pointer=svg('pearl')
  levels=svg('level')
  breath=el('volume')
  curve=svg('curve')
  bead=el('bead')
  recent=0
  private previous=-1
  private press=[-1,-1,-1]
  private intonation=0
  private stamp=0
  constructor(public audio:Engine,public d:Director,public inputPad:Gestures){
    const ticks=svg('ticks')
    for(let i=0;i<=55;i++){
       const t=document.createElementNS('http://www.w3.org/2000/svg','path')
       t.setAttribute('d','M'+point(i/55,164)+'L'+point(i/55,i%5===0?173:170))
       ticks.append(t)
    }
    svg('trail').setAttribute('d',arc(1))
    this.cap.forEach((q,i)=>hold(q,(on,id)=>inputPad.switch(i,on,id)))
    hold(this.breath,(on,id)=>inputPad.switch(3,on,id))
    this.input.addEventListener('input',()=>{
       audio.start();audio.hands.tension=this.input.valueAsNumber
       inputPad.update();this.recent=performance.now()
    })
    this.input.ondblclick=()=>{
       audio.start();audio.hands.tension=.25;inputPad.update()
    }
    bind('pitch',()=>inputPad.ui.key('KeyC'))
  }
  private stamps(small:boolean,compact:boolean,inspect:boolean){
    const d=this.d,w=d.w,s=w.state
    const g=el('marks')
    g.hidden=d.detached||d.separated&&!compact
    if(g.hidden)return
    const anchors=w.horn.buttons.map(b=>w.pixels(w.player.horn.at(b)))
    const mid=w.pixels(w.player.horn.at(valveCenter(1).add(V(0,buttonY,0))))
    const left=anchors[0]
    const dx=clamp((mid.x-left.x)*1.28,small?(compact?43:34):32,110)
    const y=clamp(mid.y-Math.max(50,w.height*(compact?.107:.128)),small&&compact?75:w.height<435?53:66,w.height*.48)
    for(let i=0;i<3;i++){
       const p=anchors[i],b=this.cap[i],path=this.stem[i],dot=this.dot[i]
       const x=mid.x+(i-1)*dx
       b.style.left=x+'px';b.style.top=y+'px'
       const a=clamp(w.width*.011,11,21),end=p.y-clamp(w.height*.017,6,22)
       path.setAttribute('d',`M${x} ${y+a} L${p.x} ${end}`)
       show(dot,'cx',p.x);show(dot,'cy',end)
       const down=+(s.press[i]>.39)
       if(this.press[i]!==down){
          this.press[i]=down
          active(b,!!down)
          dot.setAttribute('data-active',String(!!down))
          path.setAttribute('data-active',String(!!down))
       }
    }
  }
  private respire(compact:boolean){
    const w=this.d.w,s=w.state
    const g=el('gauge')
    const read=el('remaining')
    const v=clamp(s.fill)
    txt(read,Math.round(v*100)+'%')
    txt(el('driving'),(Math.max(0,s.pressure)*.001).toFixed(1)+' kPa')
    active(this.breath,s.inspiration>.36||this.audio.hands.inhale>0)
    if(compact){
       this.breath.style.removeProperty('left')
       this.breath.style.removeProperty('top')
       return
    }
    const c=w.pixels(w.player.trunk.at(V(0,477,17)))
    const z=w.height/this.d.view.height
    const scale=.92*z
    this.ring.style.width=250*scale+'px';this.ring.style.height=300*scale+'px'
    const cx=c.x+7*scale,cy=c.y+1*scale
    this.ring.style.transform=`translate(${cx-210*scale}px,${cy-170*scale}px)`
    this.breath.style.left=Math.max(42,cx-184*scale)+'px'
    this.breath.style.top=(cy-92*scale)+'px'
    if(Math.abs(v-this.previous)>.0003){
       this.previous=v
       const [x,y]=point(v)
       show(this.pointer,'cx',x);show(this.pointer,'cy',y)
       this.levels.setAttribute('d',arc(v))
       const all=svg('ticks').children
       for(let j=0;j<all.length;j++)(all[j] as SVGElement).style.opacity=j/55<v?'.9':'.41'
    }
  }
  private ribbon(compact:boolean){
    const {audio:a}=this,s=a.state
    const actual=s.tension
    const value=a.replay?clamp(Math.log(Math.max(130,actual)/130)/Math.log(7.8)):a.hands.tension
    this.input.value=String(value)
    const t=performance.now()
    txt(el('tensionText'),compact||this.recent>0&&t-this.recent<2000||a.hands.direct?Math.round(100*value)+'%':'')
    // The horizontal bead marks the actual control. Compare nearby
    // unloaded lip tunings on the same log scale as direct mode.
    const drive=s.frequency||s.tension*s.lipStretch
    const maximum=Math.max(1,s.lipQuality)
    const y=(x:number)=>61-43*clamp(lipResponse(s,drive,7.8**(x-value))/maximum)
    const m=400*value
    let d=''
    for(let i=0;i<=400;i+=4)d+=(i?'L':'M')+i+' '+y(i/400).toFixed(2)
    this.curve.setAttribute('d',d)
    const u=y(value)
    this.bead.style.left=value*100+'%';this.bead.style.top=.93+u/80*3.6+'em'
    svg('guides').setAttribute('d',`M0 15H400 M0 65H400 M${m} -9V89 M100 0V81 M300 0V81`)
    const freq=reading(s.frequency)
    const dry=freq.key<0
    const home=a.hands.direct||a.replay?-1:centers[clamp(Math.floor(6*a.hands.tension),0,5)]-Math.round(valveLength(s.press))
    const idle=dry&&home>=0
    const label=el('pitch')
    const amount=Math.abs(freq.cents)
    const key=idle?home:freq.key
    if(!dry&&(t-this.stamp>80||Math.abs(freq.cents-this.intonation)>4)){
      this.intonation=freq.cents;this.stamp=t
    }
    const c=Math.round(this.intonation)
    txt(el('written'),key<0?'—':pitchName(key+2))
    txt(el('concert'),'Concert '+(key<0?'—':pitchName(key)))
    txt(el('cents'),dry?(idle?'Fingering':'— ¢'):(c<0?'−':c>0?'+':'')+Math.abs(c)+' ¢')
    label.dataset.intonation=dry?'rest':amount<6?'ready':'playing'
  }
  paint(rack:boolean){
    const {d}=this,w=d.w
    const study=d.studying,compact=w.compact
    const small=w.width<690
    document.body.classList.toggle('compact',compact)
    this.stamps(small,compact,study)
    const show=!study&&!d.detached&&!rack
    el('gauge').hidden=el('tuning').hidden=!show
    if(show){this.respire(compact);this.ribbon(compact)}
  }
}
