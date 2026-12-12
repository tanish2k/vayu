import {clamp} from '../stage/space'
import type {Engine} from '../../engine/audio'
import {registerPosition} from '../../engine/hands'
import {index,keys,groupOf,type Mark} from '../stage/pick'
import type {Director,Mode} from '../stage/director'

type Hold={x:number,y:number,dx:number,dy:number,started:number,tone:boolean,mark?:Mark,lastX:number,lastY:number}
export interface Shell{
  mode(mode:Mode):void
  focus(mark:Mark):void
  hover(mark?:Mark,x?:number,y?:number):void
  escape():boolean
  key(command:string):void
  enabled():boolean
  show(note:string):void
  reveal():void
  skip():void
  sound():void
}
const switches=['KeyJ','KeyK','KeyL','ShiftLeft','ShiftRight','Space','KeyA']
type Pinch=Event&{scale:number}
const distance=(a:Hold,b:Hold)=>Math.hypot(a.lastX-b.lastX,a.lastY-b.lastY)
const commandKeys=['KeyH','KeyF','KeyR','KeyT','KeyM','KeyC','KeyI','KeyP','KeyN','Slash','Escape']
export class Gestures{
  private held=new Map<number,Set<string>>()
  private touches=new Map<number,Hold>()
  private breath=-1
  private strike?:number
  private beforePinch=0
  private pinch=0
  private twoFinger=false
  private scroll?:number
  private wheelBreath=false
  private pressure=0
  private lastWheel=0
  private lastTap=0
  private prevX=0
  private prevY=0
  private queued?:PointerEvent
  private stationary?:PointerEvent
  private hoverTime=0
  private rest:Record<string,number>={}
  played=false
  constructor(public audio:Engine,public d:Director,public ui:Shell){
    const stage=d.w.renderer.domElement
    stage.addEventListener('pointerdown',e=>this.down(e))
    stage.addEventListener('pointermove',e=>this.move(e))
    stage.addEventListener('pointerleave',()=>{this.queued=this.stationary=undefined;this.ui.hover()})
    for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)
       stage.addEventListener(name,e=>this.up(e))
    stage.addEventListener('contextmenu',e=>e.preventDefault())
    stage.addEventListener('wheel',e=>this.wheel(e),{passive:false})
    window.addEventListener('keydown',e=>this.key(e,true))
    window.addEventListener('keyup',e=>this.key(e,false))
    window.addEventListener('blur',()=>this.release())
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.release()})
    stage.addEventListener('gesturestart',e=>{
      e.preventDefault()
      this.twoFinger=true;this.beforePinch=(e as Pinch).scale||1
      this.audio.start()
    },{passive:false})
    stage.addEventListener('gesturechange',e=>{
      e.preventDefault()
      const ratio=(e as Pinch).scale
      this.spread(ratio/this.beforePinch)
      this.beforePinch=ratio
    },{passive:false})
    stage.addEventListener('gestureend',e=>{e.preventDefault();this.twoFinger=false},{passive:false})
  }
  update(){
    const h=this.audio.hands
    if(h.effort>0){this.ui.sound();this.played=true}
    if(this.d.mode==='replay'&&!this.audio.replay)this.d.switch('play')
    this.audio.controls.update()
  }
  tick(ms:number){
    // A moving lobe can pass under a resting pointer as the player
    // inhales. Resample that intersection at a lower frequency.
    const lungs=this.d.studying&&this.d.part==='lungs'&&this.d.hud
    const sample=this.queued??(lungs?this.stationary:undefined)
    if(!sample||this.touches.size||!this.ui.enabled()||ms-this.hoverTime<(this.queued?36:117))return
    const {clientX:x,clientY:y}=sample
    this.stationary=lungs?sample:undefined
    this.queued=undefined
    this.hoverTime=ms
    this.ui.hover(this.d.point(x,y),x,y)
  }
  private key(e:KeyboardEvent,on:boolean){
    const c=e.code
    const target=e.target as HTMLElement
    const input=target instanceof HTMLInputElement
    const block=input&&target.type!=='range'||target instanceof HTMLSelectElement||target.isContentEditable
    if(on&&(block||e.altKey||e.ctrlKey||e.metaKey))return
    if(e.key==='Escape'&&on){if(!e.repeat&&this.ui.escape())e.preventDefault();return}
    if(e.key==='Tab')return
    if(!this.ui.enabled())return
    if(e.repeat&&!c.startsWith('Arrow')){
      if(c==='Space')e.preventDefault()
      return
    }
    if(c==='Space'&&target instanceof HTMLButtonElement&&target.matches(':focus-visible'))return
    if(commandKeys.includes(c)){
       if(on){e.preventDefault();this.ui.key(c)}
       return
    }
    const i=switches.indexOf(c)
    if(i>=0){
       e.preventDefault()
       const k=i<4?i:i-1
       this.switch(k,on,'kbd-'+c)
       return
    }
    if(input)return
    if(!on)return
    if(c.startsWith('Digit')&&+c.slice(5)>=1&&+c.slice(5)<=6){
       e.preventDefault()
       this.audio.start()
       this.audio.hands.tension=registerPosition(+c.slice(5)-1)
       this.update()
       return
    }
    if(c==='Enter'&&!target.closest('button,a')){e.preventDefault();this.ui.skip();void this.audio.unlock()}
    if(c==='ArrowLeft'||c==='ArrowRight'||c==='ArrowUp'||c==='ArrowDown'){
       e.preventDefault()
       this.audio.start()
       const h=this.audio.hands
       if(c==='ArrowLeft'||c==='ArrowRight')h.tension=clamp(h.tension+(c==='ArrowRight'?.01:-.01))
       else this.keyPressure=clamp(this.keyPressure+(c==='ArrowUp'?.035:-.035),.025,1)
       if(this.active(5))h.effort=this.keyPressure
       this.update()
    }
  }
  keyPressure=.49
  active(i:number){return !!this.held.get(i)?.size}
  switch(i:number,on:boolean,id:string){
    if(!this.held.has(i))this.held.set(i,new Set())
    const ids=this.held.get(i)!
    const was=!!ids.size
    if(on)ids.add(id)
    else ids.delete(id)
    if(was===!!ids.size)return
    if(on){
      this.audio.start()
      if(i!==3)this.ui.skip()
      if(i<3&&this.d.separated)this.d.selector=i
    }
    const h=this.audio.hands,v=+!!ids.size
    if(i<3)h.valves[i]=v
    if(i===3)h.inhale=v
    if(i===4)h.seal=v
    if(i===5){
       if(on)this.clearWheel()
       if(this.breath===-1)h.effort=v*this.keyPressure
    }
    this.update()
  }
  // Touch and mouse events have an explicit end. Wheel events on desktop
  // browsers do not. A pause ends a stream. Tail motion should not strike
  // a second note.
  private clearWheel(){
    window.clearTimeout(this.scroll)
    this.wheelBreath=false
  }
  private expire(time=138){
    window.clearTimeout(this.scroll)
    this.scroll=window.setTimeout(()=>{
       if(!this.wheelBreath)return
       this.clearWheel()
       if(this.breath===-1&&!this.active(5)){this.audio.hands.effort=0;this.update()}
    },time)
  }
  private spread(f:number){
    if(!isFinite(f)||f<=0)return
    if(this.d.studying||this.d.mode==='replay'){this.d.scale(1/f);return}
    const h=this.audio.hands
    h.aperture=clamp(h.aperture+.62*Math.log(f))
    this.update()
    if(this.wheelBreath)this.expire()
  }
  private wheel(e:WheelEvent){
    e.preventDefault()
    if(!this.ui.enabled()||this.twoFinger)return
    this.ui.skip()
    const units=e.deltaMode===1?16:e.deltaMode===2?this.d.w.height:1
    const x=e.deltaX*units,y=e.deltaY*units
    if(this.d.mode!=='play'){
       this.d.scale(Math.exp(clamp(y*(e.ctrlKey?.012:.0029),-.56,.56)))
       return
    }
    this.audio.start()
    if(!this.audio.ready&&this.audio.context?.state==='suspended')
       this.ui.show('Click once to enable sound')
    if(e.ctrlKey){this.spread(Math.exp(-.011*y));return}
    const h=this.audio.hands
    const now=e.timeStamp,first=now-this.lastWheel>165||!this.lastWheel
    this.lastWheel=now
    if(Math.abs(x)>.095*Math.abs(y))h.tension=clamp(h.tension+x/735)
    if(Math.abs(y)>.12*Math.abs(x)){
       const start=!this.wheelBreath&&this.breath===-1&&!this.active(5)
       if(start&&y<0&&(first||Math.abs(y)>2.5))h.effort=.135
       h.effort=clamp(h.effort-y/381)
       if(this.breath>=0)this.rest.effort=h.effort
       if(this.active(5))this.keyPressure=Math.max(.018,h.effort)
    }
    if(this.breath<0&&!this.active(5)&&h.effort>0){
      this.wheelBreath=true
      this.expire()
    }
    this.update()
  }
  private down(e:PointerEvent){
    this.queued=this.stationary=undefined
    if(!this.ui.enabled()||!this.d.entered){
       this.ui.skip();void this.audio.unlock()
       return
    }
    if(e.button!==0&&!this.d.studying)return
    e.preventDefault()
    const canvas=e.currentTarget as HTMLCanvasElement
    canvas.setPointerCapture(e.pointerId)
    ;(document.activeElement as HTMLElement)?.blur?.()
    const t=performance.now(),x=e.clientX,y=e.clientY
    const mark=this.d.point(x,y)
    const wait=t-this.lastTap
    if(wait<356&&wait>27&&Math.hypot(x-this.prevX,y-this.prevY)<19&&!this.touches.size){
       this.lastTap=0
       if(mark)this.ui.focus(mark)
       else this.ui.key('KeyR')
       return
    }
    const touch={x,y,dx:0,dy:0,lastX:x,lastY:y,started:t,tone:false,mark}
    this.touches.set(e.pointerId,touch)
    if(this.touches.size>1){
       if(this.touches.size===2){
          const [a,b]=this.touches.values()
          this.pinch=distance(a,b)
       }
       this.lastTap=0;return
    }
    void this.audio.unlock()
    if(this.d.mode!=='play'||this.audio.replay)return
    this.clearWheel()
    this.ui.reveal()
    const h=this.audio.hands
    this.rest={tension:h.tension,effort:h.effort||this.keyPressure,aperture:h.aperture}
    this.breath=e.pointerId
    this.strike=window.setTimeout(()=>this.begin(touch),77)
  }
  private begin(a:Hold){
    if(a.tone||this.breath<0)return
    a.tone=true
    this.audio.start()
    this.audio.hands.effort=this.rest.effort
    this.update()
  }
  private move(e:PointerEvent){
    const a=this.touches.get(e.pointerId)
    if(!a){
      if(e.pointerType!=='touch')this.queued=e
      return
    }
    const x=e.clientX,y=e.clientY
    const dx=x-a.lastX,dy=y-a.lastY
    a.lastX=x;a.lastY=y
    if(this.touches.size>1){
       const [a,b]=this.touches.values()
       const pinch=distance(a,b)
       if(this.pinch>8)this.spread(pinch/this.pinch)
       this.pinch=pinch
       return
    }
    a.dx+=dx;a.dy+=dy
    if(!a.tone&&Math.hypot(a.dx,a.dy)<2.8)return
    const {width:w,height:h}=this.d.w
    if(this.d.mode!=='play'||this.audio.replay){
       if(e.buttons===2||e.altKey)this.d.slide(dx,dy)
       else this.d.rotate(dx,dy)
       return
    }
    if(this.breath!==e.pointerId)return
    this.begin(a)
    const hands=this.audio.hands
    hands.tension=clamp(this.rest.tension+a.dx/Math.min(845,w*.77))
    if(a.mark&&groupOf(a.mark.part)==='mouth')hands.aperture=clamp(this.rest.aperture-a.dy/Math.min(395,h*.55))
    else hands.effort=clamp(this.rest.effort-a.dy/Math.min(450,h*.65))
    this.update()
  }
  private up(e:PointerEvent){
    const a=this.touches.get(e.pointerId)
    if(!a)return
    this.touches.delete(e.pointerId)
    const click=performance.now()-a.started<317&&Math.hypot(a.dx,a.dy)<5
    if(this.breath===e.pointerId){
       window.clearTimeout(this.strike)
       this.breath=-1
       if(a.tone||this.audio.hands.effort){
          this.audio.hands.effort=this.active(5)?this.keyPressure:0
          this.update()
       }
    }
    if(click&&!this.touches.size&&e.type==='pointerup'){
       this.lastTap=performance.now();this.prevX=a.x;this.prevY=a.y
       if(a.mark){
          const p=a.mark.part
          if(this.d.studying){
             if(index(p)>=0&&this.d.separated)this.d.selector=index(p)
             else if(index(p)<0||this.d.part)this.ui.focus(a.mark)
          }else if(!a.tone||e.pointerType==='touch')this.ui.hover(a.mark,a.x,a.y)
       }else this.ui.hover()
    }
  }
  release(){
    this.clearWheel()
    window.clearTimeout(this.strike)
    this.touches.clear();this.held.clear()
    this.breath=-1
    this.queued=this.stationary=undefined
    this.twoFinger=false
    const h=this.audio.hands
    if(h.effort||h.inhale||h.seal||h.valves.some(Boolean))this.audio.controls.clear()
  }
}
