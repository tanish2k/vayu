import {bind,el,txt} from './icons'
import type {Engine} from '../../engine/audio'

const key='vayu.firstNotes'
const touch=matchMedia('(pointer:coarse)')

// Follow actual player controls. Reading a hint never advances the guide.
export class FirstNotes{
 private panel=el('firstNotes')
 private title=el('firstTitle')
 private detail=el('firstDetail')
 private pressure=0
 private tension=0
 private played=false
 private vertical=false
 private horizontal=false
 private inhaled=false
 private hidden=false
 private step=-1
 private finished=0
 private lastTitle=''
 constructor(){
   try{this.hidden=localStorage.getItem(key)==='done'}catch{}
   if(new URLSearchParams(location.search).has('test'))this.hidden=true
   bind('dismissNotes',()=>this.close(false))
 }
 restart(){
   this.hidden=this.played=this.vertical=this.horizontal=this.inhaled=false
   this.finished=this.pressure=0
   this.step=-1
   this.lastTitle=''
 }
 private close(done:boolean){
   this.panel.hidden=this.hidden=true
   try{localStorage.setItem(key,'done')}catch{}
   window.vayuUsage?.feature(done?'Guide complete':'Guide dismissed')
 }
 paint(a:Engine,visible:boolean,now:number){
   if(this.hidden||!visible){
     if(!this.panel.hidden)this.panel.hidden=true
     return
   }
   if(this.finished&&now-this.finished>=2000){this.close(true);return}
   const h=a.hands,down=h.effort>0
   if(!this.played)this.tension=h.tension
   if(down){
      if(!this.pressure)this.pressure=h.effort
      if(Math.abs(h.effort-this.pressure)>.026)this.vertical=true
      this.played=true
   }else this.pressure=0
   if(this.played&&Math.abs(h.tension-this.tension)>.018)this.horizontal=true
   if(this.played&&h.inhale)this.inhaled=true
   const step=!this.played?0:!this.vertical?1:!this.horizontal?2:!this.inhaled?3:4
   const phone=touch.matches
   const glide=down?'Glide':'Hold and glide'
   const title=step===0?(phone?'Touch and hold to play':'Click and hold to play'):
     step===1?glide+' up or down':step===2?glide+' left or right':
     step===3?(phone?'Hold Breath to inhale':'Hold Shift to inhale'):'Play another note'
   if(this.panel.hidden)this.panel.hidden=false
   if(this.step===step&&this.lastTitle===title)return
   if(this.step===-1)window.vayuUsage?.feature('Guide shown')
   this.step=step
   this.lastTitle=title
   const detail=step===0?(phone?'Press the scene with one finger.':'Use your mouse or trackpad on the scene.'):
     step===1?'Up adds breath pressure. Down eases it.':
     step===2?'Left relaxes the lips. Right tightens them.':
     step===3?(phone?'Press the breath meter at the lower left.':'Release the note and watch the lungs fill.'):
     'Lift to let the sound fade.'
   txt(this.title,title)
   txt(this.detail,detail)
   this.panel.dataset.step=String(step)
   this.panel.querySelectorAll('.steps i').forEach((dot,i)=>dot.classList.toggle('done',i<=step))
   if(step===4)this.finished=now
 }
}
