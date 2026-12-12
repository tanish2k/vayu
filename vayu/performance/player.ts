import {standard} from '../../engine/hands'
import {gesture} from '../../engine/concert'
import {inflect} from '../../engine/inflection'
import {rate,type Reprise} from '../../engine/session'
import type {Pose} from '../../engine/sound'
import type {Sends} from '../../engine/prism'

// Concert pitch, relative duration within the breath, articulation, optional
// lip-tension curve (cents of *unloaded lip frequency*, not sounding pitch).
export type Tone={key:number,weight:number,mark:string,curve?:number[],vowel?:number}
export type Line=[number,number,number,Tone[]]
export type Passage=[number,string]
export type Work={
  title:string,seed:number,seconds:number,artist:string,subtitle:string,
  space:'near'|'prism',chapters:Passage[],lines:Line[],prism?:Sends
}

const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const ease=(x:number)=>{const v=clamp(x);return v*v*(3-2*v)}
const arc=(x:number)=>Math.sin(Math.PI*clamp(x))
function sweep(values:number[],u:number){
 const t=clamp(u)*(values.length-1),j=Math.min(Math.floor(t),values.length-2)
 return values[j]+(values[j+1]-values[j])*ease(t-j)
}
export function pitch(name:string){
 const m=/^([A-G])([b#]?)([345])$/.exec(name)
 if(!m)throw Error('Unknown pitch '+name)
 const n=(1+Number(m[3]))*12+'C D EF G A B'.indexOf(m[1])+(m[2]==='b'?-1:m[2]==='#'?1:0)
 if(n<52||n>82)throw Error('Outside concert trumpet '+name)
 return n
}

// The timeline alternates between a hand-written musical part and a
// deterministic motor interpretation. Only the latter enters the worklet.
export function perform(work:Work):Reprise{
 const {title,seed,seconds,lines}=work
 const wide=work.space==='prism'
 const base:Pose={...standard,capacity:5.35,pressure:0,seal:0,inhale:0,
    ...wide?{room:.84,decay:2.22,space:8.8,aim:29,azimuth:6,distance:1.08,sway:1.05,gain:.115}
            :{room:.385,decay:.58,space:4.46,aim:25,azimuth:-6,distance:.855,sway:.86,gain:.109}}
 const out:Reprise={title,base,seed,duration:seconds*rate,automatic:false,recital:true,moves:[]}
 if(work.prism)out.prism=work.prism
 const last={...base}
 function move(at:number,pose:Pose,touch?:number,initial=false){
    const tick=Math.round(at*rate)
    if(tick<(out.moves.at(-1)?.[0]??0)||tick>=out.duration)throw Error('Overlapping gesture at '+at)
    const values:Pose={}
    for(const key in pose){
       // Trigonometric functions can disagree in the last bits between
       // browsers and the offline interpreter. Give the motor score one
       // portable resolution before the nonlinear solver sees it. Adding
       // zero normalizes negative zero for the JSON round trip.
       const v=Math.round(pose[key]*1e7)/1e7+0
       if(last[key]!==v)values[key]=last[key]=v
    }
    if(touch!==undefined||Object.keys(values).length)
       out.moves.push([tick,{type:'pose',values,...(initial?{initial}:{}),...(touch===undefined?{}:{touch})}])
 }
 let released=0
 for(const [i,[at,end,level,notes]] of lines.entries()){
   const rest=at-released
   if(rest<.54||end<=at||!notes.length)throw Error('No room for breath '+(i+1))
   const length=end-at
   const time=Math.min(rest-(i?.47:.15),.36+length*.135+.13*Math.sin(4.19*i))
   const start=at-time-.082
   const strength=Math.min(1,.61+.043*length+.088*Math.cos(2.34*i))
   const ready=gesture(notes[0].key,level)
   const {valve1,valve2,valve3}=ready
   // A breath has a separate intake, pressure peak and lip reseating.
   // No refill or reset between phrases. The chest limits every draw.
   move(start,{inhale:.18,glottis:96,seal:0,palate:0})
   move(start+time*.115,{inhale:.78*strength})
   move(start+time*.245,{inhale:strength})
   move(start+time*.69,{inhale:.92*strength,valve1,valve2,valve3})
   move(start+time*.845,{inhale:.56*strength})
   move(start+time*.977,{inhale:0,glottis:ready.glottis})
   let a=at
   const unit=length/notes.reduce((sum,n)=>sum+n.weight,0)
   for(const [j,{key,weight,mark,curve,vowel=0}] of notes.entries()){
     const first=j===0,final=j===notes.length-1
     const b=final?end:a+weight*unit,d=b-a
     const linePos=(a-at)/length
     const id=seed+197*i+73*j
     const colour=Math.sin(id*.7481),soft=mark==='o',accent=mark==='>',lift=mark==='~',bloom=mark==='*'
     const dynamic=Math.max(.025,level+.136*arc(linePos+.09)+.047*colour+
       (soft?-.26:accent?.21:bloom?.094:0)-(final?.092:0))
     const p=gesture(key,dynamic)
     p.attack*=Math.max(.41,Math.min(first?(wide?1.24:1.04):.95,d*3.3))*(lift?1.21:accent?.72:1)
     p.tonguing*=soft?.43:accent?1.44:wide?.55:.84
     p.release=Math.min(630,p.release*(lift?1.13:.84))
     p.motion*=wide?1.12:.91
     p.air=Math.min(1.5,p.air*(wide?1.3:1.09))
     p.eddy*=wide?1.49:.97
     p.shear*=wide?1.57:1.03
     p.rimForce*=wide?.948:.993
     p.vibrato=0
     p.reflex=wide?0:1
     p.seal=0
     const tongued=!first&&(mark==='.'||accent||notes[j-1].key===key)
     if(tongued)move(a,{seal:accent?.94:.81})
     const attack=tongued?a+Math.min(.042,d*.148):a
     const samples=Math.max(3,Math.ceil((b-attack)*40))
     const bias=colour*(wide?24:15)
     // Let a pickup lean into its destination. On a long arrival, the
     // ribs can relax while a small change of lip tension carries the
     // line onward. A late swell reverses that order.
     const long=ease((d-.22)/.57)
     const direction=Math.sin(id*.1346+i*.68)
     const accentTime=.085+.095*(1+direction)
     const intensity=(.16+.103*long)*(1+.21*colour)
     const slope=(lift?-1:direction>.48?.8:-.94)*(long*.81+.19)*(key>=73?.37:1)
     for(let k=0;k<samples;k++){
        const u=k/samples,t=attack+u*(b-attack),age=t-attack
        const breathe=ease(age/.16)
        const phase=(t-at)/length
        const vowelShape=vowel*Math.sin(Math.PI*(u*.91+.04))
        const q:Pose={...p,distance:base.distance,aim:base.aim,azimuth:base.azimuth}
        inflect(q,seed,t,key,breathe*(wide?1.16:1))
        const up=arc(u**(bloom?1.35:.77))
        const relax=ease((u-.58)/.42)
        const lead=1-ease(age/Math.min(.36,d*.51))
        const land=ease((u-accentTime)/(.56+.11*colour))
        const settle=ease((age-.034)/.108)
        const stress=bloom?arc(u**1.36):1-land
        // Let intonation turn a little before or after the peak in air
        // pressure. The high register needs much less movement to speak.
        const lipTurn=ease((u-.162+.079*colour)/(.48+.106*direction))
        const liftLip=slope*(key>=73?94-156*land:122-207*lipTurn)*settle
        const target=curve?sweep(curve,u):
            bias*up-(lift?73:first?31:8)*lead+(bloom?22:5)*up-(final?29:6)*relax
            +liftLip
        q.hz*=2**(target/1200)
        q.pressure*=1+(bloom?.163:.062)*up+(accent?.09:0)*lead-(soft?.08:0)
                       -(final?.115:.034)*relax-.028*phase
        if(!wide){
           q.pressure*=1+intensity*(stress-.414)*settle+(key<73?.00047*liftLip:0)
           q.gap+=.009*(stress-.5)*settle
           q.tonguePlace+=.047*(land-.5)
        }else{
           // In the middle section, five articulated syllables share
           // three broader surges of air. Carry the pulse across valves.
           const pulse=at>=96&&at<144?3:1
           const support=Math.sin(2*Math.PI*(pulse*phase-.107))
           const swell=support*(pulse===3?.118:.084)*arc(phase)**.41
           q.pressure*=1+swell
           q.gap+=.034*swell
           q.tonguePlace-=.20*swell
        }
        q.gap+=(soft?.013:0)+(wide?.008:.003)*up+.006*relax
        q.rimForce*=1+.024*up-(final?.049:.014)*relax
        q.tongue+=.152*vowelShape+.021*up
        q.tonguePlace+=.137*vowelShape
        q.mouth-=6.2*vowelShape
        q.aim+=(wide?7.4:3.25)*Math.sin(phase*Math.PI*1.43+i*1.26)
        q.azimuth+=(wide?6:1.7)*Math.sin(.42*i+phase*1.8)
        q.quality*=1-(soft?.075:0)-.047*Math.abs(vowelShape)
        q.vibrato=(wide?.092:bloom?.118:.026)*ease((age-.38)/.41)*arc(u)
        // Take over the long envelope after the calibrated transient.
        q.shaping*=1-.962*ease((age-p.attack*.001-.038)/.136)
        if(k===0)move(attack,q,key,first)
        else move(t,{hz:q.hz,pressure:q.pressure,gap:q.gap,rimForce:q.rimForce,
           tongue:q.tongue,tonguePlace:q.tonguePlace,mouth:q.mouth,quality:q.quality,
           distance:q.distance,aim:q.aim,azimuth:q.azimuth,vibrato:q.vibrato,shaping:q.shaping})
     }
     a=b
   }
   move(end,{pressure:0,shaping:.74,seal:0},0)
   if((lines[i+1]?.[0]??seconds)-end>3.35)move(end+.71,{valve1:0,valve2:0,valve3:0})
   released=end
 }
 return out
}
