import {action,el,icon,bind,txt} from './icons'
import type {Playlist} from './playlist'
import {mutes,type Mute,type Reprise} from '../../engine/session'
import {phrase,pitch,bellName,type Articulation} from '../performance/breath'
import {echo,echoes,type Echo} from '../performance/echo'
import {fourths} from '../performance/fourths'
import profiles from '../../engine/bell/inserts.json'
import spun from '../../engine/bell/spun.json'

const shape=(p:number[][])=>'M'+p.map(([x,r])=>x+','+r).join('L')
const rim=shape(spun.filter(([z])=>z>=-133))
const captions={
  open:'Listen for the instant that air becomes a note.',
  straight:'Air escapes between the cone and the bell. Listen for the bright edge.',
  cup:'A second shell turns the sound back toward the bell, softening the edge.',
  harmon:'A cork seal routes the air through a hollow chamber and a small front opening.'
}
const notes=[58,62,65,67,70,74,76,81]
const articulations={spoken:'Soft tongue',air:'Air first',bloom:'Late swell'}
function section(m?:Mute){
  const cone=m==='harmon'?profiles.harmon:profiles.straight
  const half='<path class="brass" d="'+rim+'"/><circle r="1.4" cy="61.5"/>'+
    (m?'<path class="alloy" d="'+shape(cone)+'Z"/>':'')+
    (m==='cup'?'<path class="alloy" d="'+shape(profiles.cup)+'Z"/>':'')+
    (m==='harmon'?'<path class="seal" d="M-40 16L-40 18L-26 23.5L-26 19Z"/>':
     m?'<path class="seal" d="M-49 12L-49 16.3L-28 22.3L-28 17Z"/>':'')
  return '<svg viewBox="-129 -72 259 144" aria-hidden="true"><path class="axis" d="M-129,0H130"/>'+
    '<g>'+half+'</g><g transform="scale(1,-1)">'+half+'</g></svg>'
}
function listening(anchor=''){
  if(!VAYU_LISTEN)return ''
  return (VAYU_PORTAL?'/vayu/listen':location.protocol==='file:'?'listen/index.html':'/listen/')+anchor
}

// Reuse the playlist's modal so focus, Escape, and the performance
// keyboard all have one source of truth when a listener changes panels.
export class BreathPanel{
 private mute?:Mute
 private dialog:HTMLDialogElement
 private panel:HTMLElement
 private label=''
 private match?:Echo|Mute
 private performed?:Echo|Mute
 private byHand=false
 constructor(private menu:Playlist,play:(score:Reprise)=>void,fit:(mute?:Mute)=>void){
    const d=this.dialog=menu.dialog
    d.insertAdjacentHTML('beforeend',`
      <button type="button" id="toBreath">One breath <span>Try the mutes ${icon('right')}</span></button>
      <section id="breathPanel" hidden>
        <div class="programme-head">
          <button id="toSongs" type="button">${icon('left')} Playlist</button>
          ${action('leaveBreath','close','Close breath study')}
        </div>
        <h2 id="breathTitle">One breath</h2>
        <figure id="crossSection"></figure>
        <div id="echoInfo" hidden>
          <p id="echoText"></p>
          <button type="button" id="editBreath">Choose another note or mute ${icon('right')}</button>
        </div>
        <div id="bellChoices" role="group" aria-label="Bell">
          ${[undefined,...mutes].map(m=>`<button type="button" data-bell="${m??'open'}">${bellName(m)}</button>`).join('')}
        </div>
        <p id="bellDescription" aria-live="polite"></p>
        <button type="button" id="toFourths" hidden>Hear rising fourths ${icon('right')}</button>
        <div id="breathControls">
          <label>Concert pitch<span><select id="breathPitch">
            ${notes.map(n=>`<option value="${n}" ${n===65?'selected':''}>${pitch(n)}</option>`).join('')}
          </select>${icon('chevron')}</span></label>
          <label>Phrasing<span><select id="breathAttack">
            ${Object.entries(articulations).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}
          </select>${icon('chevron')}</span></label>
        </div>
        <div id="echoNotes" role="group" aria-label="Live studies based on recordings">
          <span>From recordings</span>
          ${[...echoes].sort((a,b)=>a-b).map(n=>`<button type="button" data-echo="${n}" aria-label="Open ${pitch(n)} study">${pitch(n)}</button>`).join('')}
        </div>
        <label id="playerAdjusts">
          <input id="compensate" type="checkbox" checked>
          <span>Let the player adjust<small>Change breathing effort and tuning for each mute.</small></span>
        </label>
        <div class="breath-actions">
          <button id="playBreath" type="button">${icon('play')} <span id="breathAction">Play one breath</span></button>
          <button id="fitBell" type="button">Play it yourself</button>
        </div>
        <div class="lab-links" ${VAYU_LISTEN?'':'hidden'}>
          <a href="${listening()}">Blind test ${icon('right')}</a>
          <a id="toComparison" href="${listening('#compare')}">Compare recordings ${icon('right')}</a>
        </div>
      </section>
      ${VAYU_PORTAL?`<a class="other-stage" href="/vayu#playlist">Back to VĀYU <span>Original take library ${icon('right')}</span></a>`:''}`)
    this.panel=el('breathPanel')
    el('chapter').insertAdjacentHTML('beforeend','<button id="changeBreath" hidden type="button" aria-haspopup="dialog">Change breath '+icon('right')+'</button>')
    bind('changeBreath',()=>this.open('',this.byHand?undefined:this.performed))
    bind('toBreath',()=>this.open())
    for(const n of echoes){
       this.panel.querySelector<HTMLButtonElement>('[data-echo="'+n+'"]')!.onclick=()=>{
          this.setMatch(n)
          el('playBreath').focus()
       }
    }
    bind('toFourths',()=>{
       if(!this.mute)return
       this.setMatch(this.mute)
       el('playBreath').focus()
    })
    bind('editBreath',()=>{
       this.setMatch()
       this.buttons()[0].focus()
    })
    bind('toSongs',()=>{this.show(false);el('toBreath').focus()})
    bind('leaveBreath',()=>d.close())
    bind('fitBell',()=>{d.close();fit(this.mute)})
    d.addEventListener('close',()=>this.show(false))
    for(const b of this.buttons()){
       b.addEventListener('click',()=>{
         this.mute=mutes.find(m=>m===b.dataset.bell)
         this.draw()
       })
    }
    bind('playBreath',()=>{
       // Remember the study that actually played. Browsing other choices
       // and dismissing the panel must not change its comparison link.
       this.performed=this.match
       if(this.match){
          const score=typeof this.match==='number'?echo(this.match):fourths(this.match)
          this.label=score.mute?'F3 to B5 · One breath':'Open bell · Live reconstruction'
          d.close()
          play(score)
          return
       }
       const note=Number(el<HTMLSelectElement>('breathPitch').value)
       const articulation=el<HTMLSelectElement>('breathAttack').value as Articulation
       const adjust=el<HTMLInputElement>('compensate').checked
       this.label=articulations[articulation]+(this.mute?(adjust?' · Adjusted':' · Same effort'):'')
       d.close()
       play(phrase({note,articulation,adjust,mute:this.mute,hold:4.18}))
    })
    this.draw()
 }
 private setMatch(note?:Echo|Mute){
    this.match=note
    this.panel.classList.toggle('echo',!!note)
    el('echoInfo').hidden=!note
    const line=typeof note==='string'
    txt(el('breathTitle'),line?bellName(note)+' · Rising fourths':note?echo(note).title:'One breath')
    txt(el('breathAction'),line?'Play rising fourths':note?'Play '+pitch(note)+' live':'Play one breath')
    if(line){
       this.mute=note
       txt(el('echoText'),'Seven notes from F3 to B5 on a single breath. Listen for the change of colour as the player climbs through the registers.')
    }else if(note){
       this.mute=undefined
       txt(el('echoText'),note===65?
          'A full breath shaped around the Iowa F4. The player narrows the lip opening and steadies the air. Listen for the bright centre and how the last vibration fades.':note===71?
          'A quiet entrance. The jaw and lips begin moving together, then the vibrato quickens.':
          'More air through a narrower opening. Listen for the change in colour as the bell turns.')
    }
    this.draw()
 }
 private buttons(){return this.panel.querySelectorAll<HTMLButtonElement>('[data-bell]')}
 private draw(){
    for(const b of this.buttons())b.setAttribute('aria-pressed',String(b.dataset.bell===(this.mute??'open')))
    el('crossSection').innerHTML=section(this.mute)
    txt(el('bellDescription'),captions[this.mute??'open'])
    el<HTMLInputElement>('compensate').disabled=!this.mute
    el('playerAdjusts').hidden=!this.mute
    el('echoNotes').hidden=!!this.mute||!!this.match
    el('toFourths').hidden=!this.mute||!!this.match
    const target=this.mute?'fourths/'+this.mute:!this.match||this.match===65?'study/65':'demo/'+this.match
    el<HTMLAnchorElement>('toComparison').href=listening('#compare/'+target)
 }
 private show(open:boolean){
    this.dialog.classList.toggle('breath-open',open)
    this.dialog.setAttribute('aria-labelledby',open?'breathTitle':'playlistTitle')
    this.panel.hidden=!open
    this.dialog.scrollTop=0
 }
 open(hash='',resume?:Echo|Mute){
    this.setMatch(resume??echoes.find(n=>hash==='#echo-'+n)??mutes.find(m=>hash==='#fourths-'+m))
    this.show(true)
    this.menu.open()
    el(this.match?'playBreath':'toSongs').focus({preventScroll:true})
 }
 manual(mute:Mute){
    this.byHand=true
    if(!this.dialog.open)this.mute=mute
    el('chapter').hidden=false
    txt(el('songTitle'),bellName(mute)+' mute')
    txt(el('songPart'),'')
    el('changeBreath').hidden=false
 }
 caption(current?:Reprise){
    this.byHand=false
    el('changeBreath').hidden=!current
    if(current){
       el('chapter').hidden=false
       txt(el('songTitle'),current.title)
       txt(el('songPart'),this.label)
    }
 }
}
