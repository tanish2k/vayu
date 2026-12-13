import {standard} from '../../engine/hands'
import {gesture} from '../../engine/concert'
import {inflect} from '../../engine/inflection'
import {rate,type Reprise,type Mute} from '../../engine/session'
import type {Pose} from '../../engine/sound'
import {bellName} from './breath'
import parts from './fourths.json'

// The seven notes in rising fourths opening Ovinus Real’s B♭ trumpet demonstrations.
// Each performance is a single draw and exhalation. The air column and
// lip motion continue through every valve crossing and tongue closure.
// The part contains relative changes of effort and posture, never audio.
// Times, delays and closure offsets are in seconds. Gap and slide are mm.
// Each row starts with the effort for the standard pitched preparation.
// The last eight values refine its lip posture and contact with the rim.
export function fourths(mute:Mute):Reprise{
 const {times,seconds,part}=parts[mute]
 const seed=87532,draw=.8
 const aim=7,azimuth=0,distance=1.14
 const trumpet:Pose=standard
 const base={...trumpet,loop3:trumpet.loop3+2*part[0][15],capacity:5.28,pressure:0,seal:0,
    inhale:0,room:.145,decay:.53,space:4.3,aim,azimuth,distance,gain:.111}
 const out:Reprise={title:bellName(mute)+' · Rising fourths',base,seed,duration:Math.round((draw+seconds+.52)*rate),
    automatic:false,recital:true,mute,moves:[]}
 const last:Pose={...base}
 function move(t:number,q:Pose,touch?:number,initial=false){
   const values:Pose={}
   for(const k in q){
     const value=Math.round(q[k]*1e7)/1e7+0
     if(last[k]!==value)last[k]=values[k]=value
   }
   out.moves.push([Math.round((draw+t)*rate),{type:'pose',values,
     ...(touch===undefined?{}:{touch}),...(initial?{initial}:{})}])
 }
 move(-.72,{inhale:.13,glottis:90,palate:0})
 move(-.6,{inhale:.61})
 move(-.44,{inhale:.84})
 move(-.22,{inhale:.64,valve1:1,valve3:1})
 move(-.095,{inhale:0,glottis:52})
 for(let i=0;i<part.length;i++){
   const n=53+5*i
   const [level,hz,power,gap,stretch,pivot,release,delay,attack,throat,tongue,lean,
      aimBias,slope,quality,slide,width,weight,arch,roll,place,contact,thick,force]=part[i]
   const tone=gesture(Math.min(n,82),level)
   // Concert B5 is above the ordinary table. Tighten from the B♭5
   // preparation and take the next resonance through the second valve.
   if(n===83){
      tone.hz*=1.061
      tone.valve2=1
   }
   const at=times[i]+delay
   const until=times[i+1]+(part[i+1]?.[7]??0)
   const final=i===part.length-1
   const joined=mute==='harmon'&&i<4
   const end=final?until:until+release-(joined?.021:.066)
   const count=Math.ceil((end-at)*40)
   for(let k=0;k<count;k++){
      const u=k/count,t=at+u*(end-at)
      const q:Pose={...tone,aim,azimuth,distance,seal:0}
      inflect(q,seed,t,n,.6)
      const rise=Math.sin(Math.PI*u)
      q.aim+=aimBias+3.5*Math.sin(.92*t)
      q.pressure=Math.min(12500,q.pressure*power*(1+.048*rise+slope*(u-.5)))
      q.hz*=hz*(1+.009*rise)
      q.gap+=gap
      q.stretch*=stretch
      q.pivot=Math.min(1.25,q.pivot*pivot)
      q.quality=Math.min(7,q.quality*quality)
      q.width=Math.min(17,q.width*(1+width))
      q.weight=Math.max(.55,q.weight*(1+weight))
      q.arch=Math.max(0,q.arch+arch)
      q.roll+=roll
      q.tonguePlace+=place
      q.contact*=1+contact
      q.thick*=1+thick
      q.rimForce*=1+force
      q.loop3=trumpet.loop3+2*slide
      q.glottis*=throat
      q.lean*=lean
      q.tongue=Math.min(1,q.tongue+tongue)
      q.attack=Math.min(q.attack,52)*attack
      q.tonguing=.59
      q.release=102
      q.shaping*=Math.max(.088,Math.min(1,(.24-t+at)*9.6))
      move(t,q,k===0?n:undefined,i===0&&k===0)
   }
   if(final)move(end,{seal:0,pressure:0},0)
   else move(end,{seal:joined?.69:.94,pressure:Math.min(12500,tone.pressure*power)*(joined?.84:.5)})
 }
 return out
}
