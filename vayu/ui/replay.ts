import {el,txt,icon,action,img,bind,active} from './icons'
import {duration} from './gauges'
import {Takes,type Take} from './takes'
import {studies} from '../etudes'
import {programme,performanceScore} from '../performance/programme'
import {Playlist} from './playlist'
import {BreathPanel} from './breath'
import {rate,type Reprise} from '../../engine/session'
import {readScore,storeScore} from '../../engine/recording'
import type {Engine} from '../../engine/audio'
import type {Gestures} from './gestures'
import type {Director} from '../stage/director'

const menu=`<section id="transport" aria-label="Performance">
  <div id="piece">
    <span id="title"></span>${icon('chevron')}
    <select id="take" aria-label="Choose a take"></select>
  </div>
  ${action('rewind','reset','Start over')}
  ${action('listen','play','Play take')}
  <div id="progress" role="progressbar" aria-label="Performance" aria-valuemin="0" aria-valuemax="100"><div></div></div>
  <span id="elapsed"></span>
  ${action('again','repeat','Repeat take')}
  ${action('print','save','Save audio · 24-bit WAV')}
  ${action('more','more','Take options')}
  <div id="options" hidden class="lens">
    <button id="solo" hidden type="button">Hear trumpet alone</button>
    <button id="saveScore" type="button">Save gestures</button>
    <button id="openScore" type="button">Open gestures</button>
    <button id="remove" hidden type="button">Delete take</button>
  </div>
  <input hidden id="readScore" type="file" accept=".json">
</section>`

function save(data:Blob,name:string){
  const a=document.createElement('a')
  a.download=name
  const url=URL.createObjectURL(data)
  a.href=url
  document.body.appendChild(a)
  a.click();a.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export class Replay{
 playlist:Playlist
 breath?:BreathPanel
 private study?:Take
 private both=false
 store=new Takes()
 private builtins:Take[]=[]
 private mine:Take[]=[]
 private current=0
 private ended=false
 private repeat=false
 private recording=0
 private controller?:AbortController
 private choice:HTMLSelectElement
 private menu:HTMLElement
 private cue=el('takes')
 constructor(private d:Director,private audio:Engine,private pad:Gestures,private refresh:()=>void,private show:(text:string)=>void,enter:()=>void){
    this.cue.innerHTML=menu
    this.choice=el('take')
    this.menu=el('options')
    this.playlist=new Playlist((index,both)=>{
       enter()
       this.repeat=false
       this.select(-studies.length-index,true,both)
    },()=>{
       this.dismiss();this.pad.release()
    })
    // A page change would discard a take still in the audio worklet.
    if(VAYU_PORTAL)this.playlist.dialog.addEventListener('click',event=>{
       if(!audio.recording||!(event.target instanceof Element)||!event.target.closest('a[href]'))return
       event.preventDefault()
       this.playlist.dialog.close()
       this.show('Stop recording before leaving the stage')
    })
    if(VAYU_BREATH)this.breath=new BreathPanel(this.playlist,score=>{
       enter()
       this.repeat=false
       this.study={id:-studies.length-programme.length,score}
       this.list()
       this.select(this.study.id,true)
    },mute=>{
       if(!audio.fit(mute)){this.show('Stop recording to change the bell');return}
       pad.ui.mode('play')
       this.show('Hold and drag to play · J K L for the valves')
    })
    el('more').setAttribute('aria-controls','options')
    this.choice.onchange=()=>{
       this.choice.blur()
       this.select(+this.choice.value,!!this.audio.replay&&!this.audio.paused)
    }
    document.addEventListener('pointerdown',e=>{
       const q=e.target as HTMLElement
       if(!q.closest('#more,#options'))this.dismiss()
    },true)
    bind('listen',()=>this.play())
    bind('inspectPlay',()=>this.play())
    bind('rewind',()=>this.play(true))
    bind('again',()=>{this.repeat=!this.repeat;this.refresh()})
    bind('solo',()=>{
       this.dismiss()
       this.audio.isolate()
       this.show(this.audio.solo?'Trumpet alone · export keeps the full arrangement':'Live harmonies restored')
    })
    bind('more',()=>{
       if(!this.dismiss()){
          this.menu.hidden=false
          el('more').setAttribute('aria-expanded','true')
          el('remove').hidden=this.current<=0
       }
    })
    bind('remove',()=>void this.erase())
    bind('print',()=>void this.print())
    bind('saveScore',()=>{
       this.dismiss()
       save(new Blob([storeScore(this.take().score)],{type:'application/json'}),this.filename()+'.sotto.json')
       window.vayuUsage?.action('Export gestures')
    })
    const input=el<HTMLInputElement>('readScore')
    bind('openScore',()=>{this.dismiss();input.click()})
    input.onchange=async()=>{
       const file=input.files?.[0];input.value=''
       if(!file)return
       try{
          if(file.size>32*1024*1024)throw Error()
          const q=readScore(await file.text())
          if(q.base.horn<.5||q.base.source!==0||!q.base.lining)throw Error()
          if(q.mute&&!VAYU_BREATH){this.show('Open muted takes in the breath study');return}
          await this.keep(q,true)
       }catch{this.show('Choose a B♭ trumpet gesture file')}
    }
    audio.onStop=()=>{
       window.vayuUsage?.end()
       this.ended=true
       if(this.repeat)this.play(true)
       else if(this.both&&programme[1-this.current-studies.length])this.select(this.current-1,true,true)
       else{this.both=false;this.refresh()}
    }
    audio.onSave=score=>void this.keep(score)
    this.store.list().then(rows=>{
       const usable=rows.filter(row=>(VAYU_BREATH||!row.score.mute)&&!this.mine.some(q=>q.id===row.id))
       this.mine=[...this.mine,...usable].sort((x,y)=>y.id-x.id)
       this.recording=this.mine.length
       this.list()
    }).catch(()=>{})
 }
 private take(){
    if(!this.builtins.length){
       this.builtins=studies.map((build,i)=>({id:-i,score:build()}))
       this.list()
    }
    const index=-this.current-studies.length
    if(this.study?.id===this.current)return this.study
    if(programme[index])return {id:this.current,score:performanceScore(index)}
    return this.mine.find(q=>q.id===this.current)??this.builtins[-this.current]??this.builtins[0]
 }
 private filename(){
    const title=this.take().score.title.replace(/[^\p{L}\p{N} -]+/gu,'').trim()
    return 'Vayu · '+(title||'Trumpet')
 }
 private list(){
   if(!this.builtins.length)return
   const o=this.choice
   o.replaceChildren()
   const pieces=document.createElement('optgroup')
   pieces.label='Playlist'
   programme.forEach((w,i)=>pieces.appendChild(new Option(w.title+'　'+duration(w.seconds),String(-studies.length-i))))
   o.appendChild(pieces)
   if(this.study)o.appendChild(new Option(this.study.score.title,String(this.study.id)))
   for(const group of [this.builtins,this.mine]){
      if(!group.length)continue
      const g=document.createElement('optgroup')
      g.label=group===this.builtins?'Studies':'My takes'
      for(const row of group){
        g.appendChild(new Option(row.score.title+'　'+duration(row.score.duration/rate),String(row.id)))
      }
      o.appendChild(g)
   }
   o.value=String(this.current)
 }
 private async keep(score:Reprise,imported=false){
    const id=Date.now()
    if(!imported){
       const name=()=>('Take '+String(++this.recording).padStart(2,'0'))
       score.title=name()
       while(this.mine.some(t=>t.score.title===score.title))score.title=name()
    }
    this.mine.unshift({id,score})
    window.vayuUsage?.action(imported?'Imported take':'Saved take')
    this.list()
    // Finishing a recording is asynchronous. A newly chosen piece may
    // already be sounding when the worklet hands back the previous take.
    if(imported||!this.audio.replay)this.select(id,false)
    this.show(imported?'Take opened':'Take saved in Replay')
    try{await this.store.put(id,score)}
    catch{this.show('This take is available until you close the page. Save gestures to keep it.')}
 }
 private async erase(){
   const {id,score}=this.take()
   const b=el('remove')
   if(id<=0)return
   if(!b.dataset.confirm){b.dataset.confirm='yes';txt(b,'Delete permanently?');return}
   this.dismiss()
   this.mine=this.mine.filter(r=>r.id!==id)
   this.select(this.mine[0]?.id??0,false)
   this.list()
   try{await this.store.put(id)}
   catch{this.show('Could not update local storage')}
 }
 private async print(){
    const a=this.audio
    if(this.controller){this.controller.abort();return}
    const name=this.filename()+'.wav'
    const b=el('print')
    const c=this.controller=new AbortController()
    try{
       b.title='Cancel export';b.setAttribute('aria-label',b.title)
       txt(b,'0%')
       const wav=await a.print(this.take().score,v=>txt(b,v+'%'),c.signal)
       save(wav,name)
       window.vayuUsage?.action('Export WAV')
       this.show('Stereo WAV · 48 kHz · 24 bit')
    }catch(e){if(!c.signal.aborted){
       window.vayuUsage?.error('Export')
       this.show(e instanceof Error?e.message:'Unable to export')
    }}
    finally{
       this.controller=undefined
       b.innerHTML=icon('save')
       b.title='Save audio · 24-bit WAV';b.setAttribute('aria-label',b.title)
    }
 }
 select(id:number,play:boolean,both=false){
    this.both=both
    this.current=id
    this.choice.value=String(id)
    this.ended=false
    if(play)this.play(true)
    else this.audio.live()
    this.refresh()
 }
 play(restart=false){
    const a=this.audio
    this.dismiss()
    if(!a.replay||restart){
       this.pad.release()
       this.ended=false
       a.play(this.take().score)
    }else a.pause()
 }
 dismiss(){
   if(this.menu.hidden)return false
   this.menu.hidden=true
   el('more').setAttribute('aria-expanded','false')
   delete el('remove').dataset.confirm
   txt(el('remove'),'Delete take')
   return true
 }
 view(){
    const a=this.audio
    const playing=!!a.replay&&!a.paused
    this.playlist.current(a.replay?-this.current-studies.length:-1,a.paused)
    el('solo').hidden=!a.replay?.prism
    txt(el('solo'),a.solo?'Restore live harmonies':'Hear trumpet alone')
    this.cue.hidden=this.d.mode!=='replay'
    el('chapter').hidden=true
    if(this.d.mode==='play'&&a.bell)this.breath?.manual(a.bell)
    if(this.cue.hidden)this.dismiss()
    el('inspectPlay').hidden=!this.d.studying||!a.replay&&!this.ended
    active(el('again'),this.repeat)
    for(const id of ['listen','inspectPlay']){
       img(id,playing?'pause':'play')
       const b=el(id)
       b.title=playing?'Pause':a.paused?'Resume':'Play take'
       b.setAttribute('aria-label',b.title)
    }
    if(this.cue.hidden)return
    txt(el('title'),this.take().score.title)
    this.paint()
 }
 paint(){
    if(this.cue.hidden)return
    const a=this.audio,score=this.take().score
    const at=this.ended?score.duration:a.replay&&a.telemetry.data?.replay?Math.min(score.duration,a.elapsed):0
    this.playlist.show(a.replay?-this.current-studies.length:-1,at/rate,a.paused,this.both&&!this.repeat,a.solo)
    this.breath?.caption(this.study?.id===this.current?score:undefined)
    const p=el('progress')
    p.style.setProperty('--played',(at/score.duration*100).toFixed(2)+'%')
    p.setAttribute('aria-valuenow',String(Math.round(at/score.duration*100)))
    txt(el('elapsed'),duration(at/rate)+' / '+duration(score.duration/rate))
 }
}
