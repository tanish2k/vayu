import {programme} from '../performance/programme'
import {action,bind,el,icon,txt} from './icons'
import {duration} from './gauges'
import type {Work} from '../performance/player'

// A miniature of the actual part. Gaps are rests. A longer stroke is
// one sustained note. Vertical position follows concert pitch.
function part(work:Work){
 const marks:string[]=[]
 for(const [start,end,,line] of work.lines){
    let t=start
    const scale=(end-start)/line.reduce((s,n)=>s+n.weight,0)
    for(const {key,weight,curve} of line){
       const dt=weight*scale,base=29-(key-53)*1.15
       const points=(curve??[0,0]).map((bend,i,l)=>{
          const x=(t+i*dt*.89/(l.length-1))*330/work.seconds
          return x.toFixed(1)+','+(base-bend/158).toFixed(1)
       })
       marks.push('M'+points.join('L'))
       t+=dt
    }
 }
 return '<svg viewBox="0 0 330 34" preserveAspectRatio="none" aria-hidden="true"><path d="'+marks.join('')+'"/></svg>'
}

export class Playlist{
 dialog:HTMLDialogElement
 private caption=el('chapter')
 constructor(onPlay:(index:number,both:boolean)=>void,private prepare:()=>void){
   const dialog=this.dialog=document.createElement('dialog')
   dialog.id='programme'
   dialog.className='lens'
   dialog.setAttribute('aria-labelledby','playlistTitle')
   dialog.innerHTML=`<div class="programme-head"><h2 id="playlistTitle">Playlist</h2>
      <button id="readProgramme" type="button" aria-haspopup="dialog">Listening notes</button>
      ${action('closePlaylist','close','Close playlist')}</div>
     <p>Two original pieces performed live by VĀYU.</p>
     ${programme.map((w,i)=>`<button type="button" class="track" id="track${i}" aria-label="Play ${w.title}, inspired by ${w.artist}, ${duration(w.seconds)}">
       <span class="track-top"><span>0${i+1} &nbsp; / &nbsp; ${w.subtitle}</span><time>${duration(w.seconds)}</time></span>
       <span class="song">${w.title}</span>
       <span class="credit">Inspired by ${w.artist}</span>
       <span class="cue">${icon('play')}</span>
       <span class="part">${part(w)}</span>
       </button>`).join('')}
     <div class="programme-end">
        <button type="button" id="playBoth">${icon('play')} Play both</button>
        <span>${duration(programme.reduce((sum,w)=>sum+w.seconds,0))} total</span>
     </div>
     ${VAYU_PORTAL&&!VAYU_BREATH?`<a class="other-stage" href="/vayu/breath">One breath <span>Try the mutes ${icon('right')}</span></a>`:''}`
   document.body.appendChild(dialog)
   bind('playlist',()=>this.open())
   bind('closePlaylist',()=>dialog.close())
   dialog.onclick=e=>{
      if(e.target!==dialog)return
      const r=dialog.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
   }
   const play=(i:number,both=false)=>{
      dialog.close()
      onPlay(i,both)
   }
   programme.forEach((_,i)=>bind('track'+i,()=>play(i)))
   bind('playBoth',()=>play(0,true))
   dialog.onclose=()=>el('playlist').setAttribute('aria-expanded','false')
 }
 open(){
    if(this.dialog.open)return
    this.prepare()
    el('playlist').setAttribute('aria-expanded','true')
    this.dialog.showModal()
 }
 current(index:number,paused:boolean){
    programme.forEach((work,i)=>{
       const button=el('track'+i)
       const here=index===i
       if(here)button.setAttribute('aria-current','true')
       else button.removeAttribute('aria-current')
       const status=here?(paused?'Paused':'Playing')+' · ':''
       txt(button.querySelector('.credit')!,status+'Inspired by '+work.artist)
       button.setAttribute('aria-label',status+(here?'Restart ':'Play ')+work.title+', inspired by '+work.artist+', '+duration(work.seconds))
    })
 }
 show(index:number,seconds:number,paused:boolean,both:boolean,solo:boolean){
    const w=programme[index]
    this.caption.hidden=!w
    if(!w)return
    const part=w.chapters.findLast(([t])=>t<=seconds)??w.chapters[0]
    txt(el('songTitle'),w.title)
    const position=String(1+index).padStart(2,'0')+' / '+String(programme.length).padStart(2,'0')
    txt(el('songPart'),(paused?'Paused':solo?'Trumpet alone':both?position:'Live')+'  ·  '+part[1])
 }
}
