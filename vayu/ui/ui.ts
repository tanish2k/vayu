import {FirstNotes} from './first-notes'
import {Book} from '../book/book'
import {install} from './markup'
import {Gestures,type Shell} from './gestures'
import {Gauges,duration} from './gauges'
import {Rack} from './rack'
import {Study} from './study'
import {Replay} from './replay'
import {Hover} from './hover'
import {el,txt,active,icon,img,bind} from './icons'
import {Director,type Mode} from '../stage/director'
import {introLength} from '../stage/world'
import type {Mark} from '../stage/pick'
import type {Engine} from '../../engine/audio'
import {rate} from '../../engine/session'
const tabs=['play','inspect','replay'] as const
export class UI implements Shell{
  first:FirstNotes
  pad:Gestures
  controls:Rack
  study:Study
  gauge:Gauges
  bubble:Hover
  replay:Replay
  hud:HTMLElement
  manual:HTMLDialogElement
  book:Book
  clock=0
  rack=false
  enabled=()=>!this.manual.open&&!this.book.open&&!this.replay.playlist.dialog.open
  private notice=0
  private last=.86
  private awake=0
  private released=0
  constructor(public d:Director,public audio:Engine,public skip:()=>void){
     install()
     this.first=new FirstNotes()
     this.hud=el('hud')
     this.manual=el<HTMLDialogElement>('manual')
     this.study=new Study(d,audio,()=>this.view())
     this.pad=new Gestures(audio,d,this)
     this.controls=new Rack(audio,this.pad)
     this.gauge=new Gauges(audio,d,this.pad)
     this.bubble=new Hover(audio,d,this.pad)
     this.book=new Book(()=>{
        this.manual.close()
        this.replay.playlist.dialog.close()
        this.pad.release();this.bubble.close()
        if(audio.recording)audio.record()
     },part=>{
        this.skip()
        d.hud=true
        this.rack=false
        if(part){
           d.focus(part)
           d.flow=true
           d.section=true
           this.view()
        }else this.mode('play')
        void audio.unlock()
     },()=>this.replay.playlist.open())
     audio.onUpdate=()=>this.view()
     audio.onError=why=>{window.vayuUsage?.error('Audio');this.show(why)}
     this.replay=new Replay(d,audio,this.pad,()=>this.view(),text=>this.show(text),()=>this.mode('replay'))
     bind('readProgramme',()=>this.book.show('study/recital'))
     bind('skip',()=>{this.skip();void audio.unlock()})
     tabs.forEach(k=>bind(k,()=>this.mode(k)))
     const buttons={controls:'KeyC',capture:'Record',help:'Slash',fullscreen:'KeyF',audio:'KeyM',home:'KeyR',speed:'KeyT',hint:'Slash'}
     for(const [id,code] of Object.entries(buttons))bind(id,()=>this.key(code))
     bind('restartNotes',()=>{
        this.manual.close()
        this.mode('play')
        this.d.hud=true
        this.d.reset()
        this.first.restart()
     })
     bind('closeHelp',()=>this.manual.close())
     this.manual.onclick=e=>{
        if(e.target===this.manual&&!this.manual.matches(':hover'))this.manual.close()
     }
     document.addEventListener('fullscreenchange',()=>this.view())
     window.addEventListener('pointerdown',e=>{if(e.isTrusted&&!audio.ready&&this.enabled()&&!(e.target as Element)?.closest?.('#about'))void audio.unlock()},{capture:true})
     this.view()
  }
  view(){
    const {d,audio:a}=this
    el('room').dataset.mode=d.mode
    for(const tab of tabs)active(el(tab),d.mode===tab)
    el('controls').setAttribute('aria-expanded',String(this.rack))
    el('rack').hidden=!this.rack
    this.replay.view()
    el('inspectUI').hidden=!d.studying
    el('capture').classList.toggle('taking',a.recording)
    el('capture').title=a.recording?'Stop recording':'Record a performance'
    el('capture').setAttribute('aria-label',el('capture').title)
    el('home').hidden=!d.detached
    active(el('speed'),a.motion)
    txt(el('speed'),a.motion?'Slow':'1×')
    el('slowLabel').hidden=!a.motion
    img('audio',a.volume===0?'mute':'volume')
    el('audio').title=a.volume===0?'Unmute · M':'Mute · M'
    img('fullscreen',document.fullscreenElement?'leave':'fullscreen')
    el('hint').querySelector('span')!.textContent=d.studying?'Drag to orbit · Scroll to zoom':'Hold and drag to play'
    document.body.classList.toggle('rack',this.rack)
    this.hud.inert=!d.hud||d.opacity<.12
  }
  sound(){this.awake=performance.now()}
  reveal(){this.released=performance.now()}
  hover(m?:Mark,x=0,y=0){
    if(this.rack||!this.d.hud)return
    if(this.d.studying&&this.d.flow&&this.study.trace.seek(x,y)){this.bubble.close();return}
    this.bubble.move(m,x,y)
  }
  focus(m:Mark){
    this.bubble.close();this.rack=false
    this.d.focus(m.part,m);this.d.hud=true
    this.view()
  }
  mode(m:Mode){
    this.skip()
    this.bubble.close()
    this.pad.release()
    if(m==='play')this.audio.live()
    if(m==='replay'&&this.audio.recording)this.audio.record()
    this.d.switch(m)
    this.rack=false
    this.view()
  }
  show(message:string){
    const note=el('notice')
    txt(note,message);note.hidden=false
    window.clearTimeout(this.notice)
    this.notice=window.setTimeout(()=>note.hidden=true,2700)
  }
  private async full(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{this.show('Fullscreen is unavailable in this browser')}
  }
  escape(){
    if(this.replay.playlist.dialog.open){this.replay.playlist.dialog.close();return true}
    if(this.book.open){this.book.close();return true}
    if(this.manual.open){this.manual.close();return true}
    const {d}=this
    if(!d.entered){this.skip();return true}
    if(this.replay.dismiss())return true
    if(this.rack){this.rack=false;this.view();return true}
    this.bubble.close()
    this.pad.release()
    if(!d.hud)d.hud=true
    if(d.studying)this.mode(this.audio.replay?'replay':'play')
    else{this.audio.stop();this.mode('play')}
    return true
  }
  key(c:string){
    const {d,audio:a}=this
    switch(c){
      case 'KeyN':this.book.show();break
      case 'KeyH':d.hud=!d.hud;this.bubble.close();break
      case 'KeyM':
        if(a.volume>0){this.last=a.volume;a.level(0)}else a.level(this.last)
        void a.unlock()
        break
      case 'KeyT':a.slow(!a.motion);break
      case 'KeyF':void this.full();break
      case 'KeyR':d.reset();this.bubble.close();break
      case 'KeyC':this.rack=!this.rack;this.bubble.close();d.hud=true;break
      case 'KeyI':this.mode('inspect');break
      case 'KeyP':this.mode('play');break
      case 'Record':
        this.pad.release()
        if(d.mode==='replay')this.mode('play')
        a.record();break
      case 'Slash':
        this.pad.release();this.bubble.close()
        this.manual.showModal()
        break
    }
    this.view()
  }
  paint(dt=.016){
    this.clock=dt
    const {d,audio:a,hud}=this,ms=performance.now()
    if(el('room').dataset.mode!==d.mode)this.view()
    const shown=d.hud&&d.opacity>.001
    this.study.trace.show(shown&&d.studying&&!this.rack)
    if(hud.classList.contains('hidden')===shown){
       hud.classList.toggle('hidden',!shown)
       this.view()
    }
    el('skip').hidden=d.at>introLength*.775||!d.hud
    if(a.motion){
       const t=a.state.transient
       txt(el('slowLabel'),t?(t&8?'Tongue':'Valves')+' · ⅛ speed':a.state.locked?'Pressure cycle · 1.25 Hz':'Slow motion')
    }
    this.pad.tick(ms)
    d.w.cutaway.place(d,d.separated&&shown&&!this.rack,this.clock||.016)
    if(!shown)return
    if(hud.inert&&d.visible)hud.inert=false
    hud.style.opacity=String(d.opacity)
    const guide=d.entered&&d.mode==='play'&&!this.rack&&!a.recording&&!a.replay&&this.enabled()&&!!el('notice').hidden
    this.first.paint(a,guide&&!el('room').inert,ms)
    el('hint').hidden=!guide||!el('firstNotes').hidden||this.pad.played||a.ready&&a.hands.effort>0
    el('home').hidden=!d.detached
    txt(el('recordClock'),a.recording?duration(a.elapsed/rate):'')
    this.gauge.paint(this.rack)
    this.replay.paint()
    if(d.studying&&!this.rack)this.study.paint()
    if(this.rack)this.controls.paint()
    this.bubble.paint()
  }
}
