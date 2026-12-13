import {inject,pageview,track} from '@vercel/analytics'
import {Meter,type Send,type Piece} from './meter'
import type {Engine} from '../../engine/audio'
import type {Director} from '../stage/director'
import type {UI} from '../ui/ui'

const pages=new Map([['/vayu','Trumpet'],['/vayu/breath','One breath'],['/vayu/listen','Listening room']])
type Failure='Startup'|'Audio'|'Graphics'|'Audio drop'|'Playback'|'Export'
type Feature='Inspect'|'Airflow'|'Slow motion'|'Record'|'Controls'|'Notebook'|'Playlist'|'Mute insert'|'Guide shown'|'Guide complete'|'Guide dismissed'
type Action='Saved take'|'Imported take'|'Export WAV'|'Export gestures'|'Download edition'|'Download comparisons'
interface Usage {
  ready():void
  frame(a:Engine,d:Director,ui:UI):void
  comparison(playing:boolean,finished?:boolean):void
  end():void
  error(stage:Failure):void
  feature(feature:Feature):void
  action(action:Action):void
}
declare global {interface Window{vayuUsage?:Usage}}

// Keep only the UTC day in this browser. Never send the day or a browser ID.
function returning(){
  try{
    const day=Math.floor(Date.now()/86400000)
    const key='vayu.lastDay'
    const age=day-Number(localStorage.getItem(key))
    localStorage.setItem(key,String(day))
    return age===0?'Same day':age>0&&age<=30?'Prior day':'New or over 30 days'
  }catch{return 'Unavailable'}
}

function instrument(){
 const path=location.pathname,page=pages.get(path),query=new URLSearchParams(location.search)
 if(!page||location.protocol!=='https:'||!['www.playtime.sh','playtime.sh'].includes(location.hostname)||
    navigator.doNotTrack==='1'||(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl||
    query.has('test')||query.get('analytics')==='off')return
 const url=location.origin+path
 inject({mode:'production',disableAutoTrack:true,beforeSend:event=>({...event,url})})
 pageview({path,route:path})
 const send:Send=(name,fields)=>{
    try{track(name,{page,...fields})}catch{/* Measurement cannot interrupt a performance. */}
 }
 const now=()=>performance.now()
 const meter=new Meter(send,!document.hidden,now())
 const used=new Set<string>()
 function once(name:string,key:string){
    if(used.has(key))return
    used.add(key)
    send(name,{kind:key})
 }
 const error=(stage:Failure)=>once('Vayu error',stage)
 const feature=(name:Feature)=>once('Vayu feature',name)
 const action=(kind:Action)=>send('Vayu action',{kind})
 send('Vayu visit',{history:returning()})
 function ready(){send('Vayu ready',{load_ms:Math.round(now()/100)*100})}
 let start=0,frames=0,measured=false,comparison=false
 function visibility(shown:boolean){
    meter.visibility(now(),shown)
    if(shown&&comparison)meter.sample(now(),false,false,'Comparison',0,true)
    start=frames=0
 }
 document.addEventListener('visibilitychange',()=>visibility(!document.hidden))
 window.addEventListener('pagehide',()=>visibility(false))
 window.addEventListener('pageshow',()=>visibility(!document.hidden))
 for(const name of ['pointerdown','keydown','wheel','scroll'])
   window.addEventListener(name,()=>meter.attend(now()),{passive:true})
 window.setInterval(()=>meter.flush(now()),60000)
 document.addEventListener('webglcontextlost',()=>error('Graphics'),true)
 document.addEventListener('click',e=>{
   if(!(e.target instanceof Element))return
   const href=e.target.closest('a')?.pathname
   if(href==='/vayu/Vayu-One-Breath.zip')action('Download edition')
   if(href==='/vayu/Four-comparisons.wav')action('Download comparisons')
 },true)
 if(page==='Listening room')document.addEventListener('DOMContentLoaded',ready,{once:true})
 window.vayuUsage={
   ready,error,feature,action,
   end:()=>meter.end(now()),
   comparison(playing,finished){
      comparison=playing
      if(finished)meter.end(now())
      meter.sample(now(),false,false,playing?'Comparison':undefined,0,playing)
   },
   frame(a,d,ui){
      if(document.hidden)return
      const t=now()
      const audio=a.ready&&a.context?.state==='running'&&a.volume>0
      const packet=a.telemetry.data
      if(packet?.drops)error('Audio drop')
      const manual=audio&&!a.replay&&!!packet&&!packet.replay&&packet.epoch===a.takeEpoch&&
         a.hands.effort>0&&a.telemetry.live.frequency>0
      let piece:Piece|undefined
      if(a.replay){
         const title=a.replay.title
         piece=a.replay.recital&&(title==='Salt Meridian'||title==='The Light Upstairs')?title:'Other replay'
      }
      const inspect=d.studying&&ui.enabled()
      meter.sample(t,manual,inspect,piece,a.takeEpoch,audio&&!a.paused&&!!packet?.replay&&!packet.held&&a.elapsed>0)
      if(inspect)feature('Inspect')
      if(inspect&&d.flow)feature('Airflow')
      if(a.motion)feature('Slow motion')
      if(a.recording)feature('Record')
      if(a.bell)feature('Mute insert')
      if(ui.rack)feature('Controls')
      if(ui.book.open)feature('Notebook')
      if(ui.replay.playlist.dialog.open)feature('Playlist')
      if(!measured&&!ui.book.open){
         if(!start)start=t
         else frames++
         if(t-start>=10000){
            measured=true
            send('Vayu performance',{fps:Math.round(frames*1000/(t-start))})
         }
      }else if(ui.book.open)start=frames=0
   }
 }
}
try{instrument()}catch{/* The app also works offline and with analytics blocked. */}
