import {standard} from '../../engine/hands'
import {gesture} from '../../engine/concert'
import {inflect,drift} from '../../engine/inflection'
import {pull} from '../../engine/brass/trumpet'
import {rate,type Reprise,type Mute} from '../../engine/session'
import type {Pose} from '../../engine/sound'

export type Articulation='spoken'|'bloom'|'air'
export interface Breath{
  note:number
  mute?:Mute
  articulation?:Articulation
  adjust?:boolean
  seed?:number
  hold?:number
  dry?:boolean
  // Motor parameters for the measurement bench.
  effort?:number
  slide?:number
  // Optional markings on the part, in elapsed seconds. No signal or
  // oscillator is supplied to the player.
  mark?:(pose:Pose,t:number,age:number)=>void
}
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const ease=(x:number)=>{x=clamp(x);return x*x*(3-2*x)}
const pitches=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B']
export const pitch=(n:number)=>pitches[n%12]+(Math.floor(n/12)-1)
export const bellName=(m?:Mute)=>m?m[0].toUpperCase()+m.slice(1):'Open'

// Rebalance the projection by changing effort, not by filtering the sound.
// The valve passages, lip preparation and resulting flow all change with
// effort. A control take can lock every motor to the open performance.
function preparation(n:number,m?:Mute){
 if(m==='straight')return {effort:.94,slide:3.3*ease((67-n)/9)}
 if(m==='cup')return {effort:.72,slide:3.3*ease((67-n)/9)}
 if(m==='harmon')return {
   effort:.61+1.05*ease((n-64)/10),
   slide:Math.min(20,18*ease((69-n)/11))
 }
 return {effort:0,slide:0}
}

export function phrase(b:Breath):Reprise{
 const {note:n,seed=32748+51*n,hold=4.06,mute,dry=false,articulation='spoken'}=b
 if(!Number.isInteger(n)||n<52||n>82||!Number.isFinite(hold)||hold<.5||hold>10)throw RangeError('Invalid breath')
 const {effort,slide}=preparation(n,b.adjust===false?undefined:mute)
 const bloom=articulation==='bloom',mist=articulation==='air'
 // The straight mute makes the upper A prone to catching the slot
 // below. Start its swell from a less forceful preparation.
 const reserve=mute==='straight'&&b.adjust!==false?.33*ease((n-76)/5):0
 const pressure=b.effort??Math.min(1.9,effort+(bloom?.39-reserve:0))
 const p:Pose={...standard,...gesture(n,pressure),...pull(standard,b.slide??slide),
    ...dry?{azimuth:0,distance:1.524,aim:14,room:0,gain:.13}:
           {azimuth:-4,distance:1.12,aim:16,room:.29,decay:.68,space:4.5,gain:.14}}
 const base:Pose={...p,pressure:0}
 const start=dry?.25:1.24
 const out:Reprise={title:pitch(n)+' · '+bellName(mute),duration:Math.round((start+hold+(dry?1.24:1.92))*rate),
   seed,automatic:false,recital:true,base,moves:[],...(mute?{mute}:{})}
 if(!dry)Object.assign(base,{inhale:0,seal:0,rimForce:2.35,valve1:0,valve2:0,valve3:0})
 const last={...base}
 function move(t:number,target:Pose,touch?:number,initial=false){
    const values:Pose={}
    for(const k in target){
       const v=Math.round(target[k]*1e7)/1e7+0
       if(v!==last[k])last[k]=values[k]=v
    }
    if(Object.keys(values).length||touch!==undefined)out.moves.push([Math.round(t*rate),{
       type:'pose',values,...(touch===undefined?{}:{touch}),...(initial?{initial:true}:{})
    }])
 }
 if(!dry){
    // Draw, turn the fingers, put weight back on the rim, then close the
    // nasal route. There is no reset or refill between draw and attack.
    const {valve1,valve2,valve3}=p
    move(.09,{inhale:.13,glottis:90,palate:0})
    move(.24,{inhale:.54})
    move(.42,{inhale:.78})
    move(.79,{inhale:.71,valve1,valve2,valve3})
    move(.98,{inhale:.34,rimForce:.66*p.rimForce})
    move(1.12,{inhale:0,glottis:p.glottis,rimForce:p.rimForce})
 }
 const low=clamp((77-n)/19)
 for(let j=0;j/40<hold;j++){
    const t=j/40,u=t/hold,q={...p}
    const rest=ease((t-.33)/.25)
    const end=ease((u-.79)/.21)
    q.shaping=t<.2?p.shaping:Math.max(.04,p.shaping*(1-(t-.2)/.125))
    q.vibrato=.017
    inflect(q,seed,t,n,Math.min(1,t/.225))
    q.leadIn=80+12*low
    q.attack=103-17*low
    q.tonguing=.112
    q.release=630+700*low
    q.motion*=1.035+.31*low
    q.air*=1.12+.24*low
    q.vibrato*=1.11
    // Rib pressure rises and falls across the breath. The corners
    // unseal ahead of the disappearance of the periodic lip motion.
    const arc=Math.sin(Math.PI*u)*Math.cos((seed%107)*.064+u*4.7)
    q.pressure*=1+(.006+.028*low)*arc*rest-.022*end
    q.pressure-=.125*(q.pressure-p.pressure)*rest*(1-end)
    q.rimForce*=1-.028*end
    q.corner+=.52*(1-ease((t-.109)/.052))+.93*end
    q.tongue+=.016*rest*Math.sin(15.1*t+n*.54)
    q.shaping+=.285*end
    // Split a change of embouchure across natural lip frequency and
    // stretch. The torso sways on a slower time scale than the jaw.
    const k=rest*(q.hz/p.hz-1)
    q.hz*=1-.32*k
    q.stretch*=1+.69*k
    q.gap-=.25*(q.gap-p.gap)*rest
    q.aim+=rest*(2.8*drift(seed+7,t,.391)-.58*(q.aim-p.aim))+168*k
    q.distance+=p.distance/1.524*(rest*(.078*drift(seed+125,t,.682)+.026*drift(seed+400,t,.95))-1.75*k)
    if(bloom){
       const lift=ease((u-.12)/.45)*(1-ease((u-.59)/.4))
       // The upper modes sit close together. At greater effort, leave
       // headroom for the swell and relax the lip as pressure rises.
       const peak=.123-.077*ease((n-65)/6)*ease((pressure-.5)/.72)
       q.pressure*=1+peak*lift
       q.hz*=1-.009*lift
       q.vibrato+=.108*ease((u-.55)/.23)*(1-end)
       q.tonguing=.17
       q.aim-=3.7*lift
    }else if(mist){
       q.attack+=69
       q.leadIn+=62
       q.tonguing=.047
       // At quiet concert D5 the longer lead can catch the mode above.
       // Prepare below centre, then release the lip into the note.
       if(n===74)q.hz*=1-.031*(1-ease(pressure/.42))*(1-ease((t-.265)/.115))
       q.corner+=1.04*(1-ease((t-.18)/.093))+.37*end
       q.pressure*=1-.028*end
       q.release+=142
    }
    b.mark?.(q,t,u)
    q.pressure=Math.min(12500,q.pressure)
    q.release=Math.min(1250,q.release)
    move(start+t,q,j?undefined:n,j===0)
 }
 move(start+hold,{pressure:0,seal:0},0)
 if(!dry)move(start+hold+1.25,{valve1:0,valve2:0,valve3:0,rimForce:2.35})
 return out
}
