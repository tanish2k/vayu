import {gesture} from '../../engine/concert'
import {phrase,pitch} from './breath'
import movements from './echo-movements.json'
import type {Pose} from '../../engine/sound'

// Two brief motor studies of pitches prominent in the published mix of
// Ostinato Largo (S. Lucato). The measurements and A/B test live outside
// the instrument. These are independent notes, with no recorded signal.
export const echoes=[71,76,65] as const
export type Echo=typeof echoes[number]

function delicate(q:Pose,t:number,u:number,r:number){
  q.leadIn=50
  q.attack=84
  q.tonguing=.15
  q.release=420
  q.aim+=12
  q.room=.18
  q.decay=.8
  q.hz*=1+.003*(1-r)
  q.pressure*=1-.118*r-.065*r*Math.sin(10*t-1.2)-.041*u*u
  q.gap-=r*.0165
  // Accelerating vibrato with the jaw and lip in phase.
  const turn=Math.sin(2*Math.PI*(t*4.76+.21*u*u)+.42)
  const vibration=r*1.42*turn
  q.stretch*=1+.015*r+.042*vibration
  q.hz*=1-.002*r+.019*vibration
  q.pivot*=1+.055*turn*r*.99
  q.vibrato=.50*r
  q.pulse=4.94
}
function projected(q:Pose,t:number,r:number){
  q.leadIn=24
  q.attack=44
  q.tonguing=.41
  q.release=500
  // The E5 sits further to the side of the virtual listener. A small
  // turn changes the balance of the partials in the mono comparison.
  q.azimuth=44.0115+2.4033*Math.sin(5.8*t-.5)
  q.aim+=18.6314
  q.room=.3864
  q.decay=1.28
  q.distance-=.3495+.079*r*Math.sin(t*11)
  q.hz*=1-.023*(1-r)
  q.pressure*=1+.105*r*Math.sin(6.25*t-.13)-.123*Math.exp(-(((t-.97)/.11)**2))
  q.vibrato=.091*r
  q.pulse=5.4
  // Press into a narrower, more stretched opening as the tongue drops.
  q.pressure*=1+.1822*r
  q.gap-=.1242*r
  q.hz*=1-.023*r
  q.lean*=1+.1222*r
  q.pivot*=1-.1509*r
  q.stretch*=1+.1083*r
  q.tongue-=.2984*r
  q.tonguePlace-=.2044*r
  q.mouth+=.8396*r
  q.roll-=.1268*r
  q.glottis*=1+.3053*r
}
// Cubic interpolation at the 40 Hz movement clock. The short studies
// use a half slope at each end. The F4 continues its end slopes.
function interpolate(x:number[][],u:number,extend=false){
 const k=Math.floor(u),a=u-k
 const at=(i:number)=>x[Math.max(0,Math.min(x.length-1,i))]
 return at(0).map((_,j)=>{
   const [l,b,c,h]=[k-1,k,k+1,k+2].map(i=>at(i)[j])
   const before=extend&&k===0?2*b-c:l,after=extend&&k+2>=x.length?2*c-b:h
   return b+.5*a*((c-before)+a*(2*before-5*b+4*c-after+a*(3*(b-c)+after-before)))
 })
}
function bend(q:Pose,part:(typeof movements)[71|76],t:number){
 const {entry,lip,airway,path}=part
 // Lead and attack are fixed before the tongue lets go. Projection and
 // room describe the same listener throughout a take.
 const [lead,attack,style,begin,starting,colour,focus]=entry
 q.leadIn+=9*lead
 q.attack*=1+.19*attack
 q.tonguing+=.089*style
 q.beginHz+=.052*begin
 q.beginP*=1+.068*starting
 q.azimuth+=4.3*colour
 q.room+=.085*focus
 // Ease the rest of the lip and vocal tract into place during the onset.
 const r=Math.min(1,Math.max(0,(t-.078)/.16))
 const w=.33+.67*r*r*(3-2*r)
 const [arch,roll,width,contact,lean,quality,thick]=lip.map(a=>w*a)
 const [tongue,edge,mouth,glottis,force,weight,depth]=airway.map(a=>w*a)
 q.arch=Math.max(0,q.arch+.042*arch)
 q.roll+=.093*roll
 q.width*=1+.113*width
 q.contact*=1+.16*contact
 q.lean*=1+.138*lean
 q.quality*=1+.085*quality
 q.thick*=1+.11*thick
 q.tongue+=.155*tongue
 q.tonguePlace+=.136*edge
 q.mouth+=4.8*mouth
 q.glottis*=1+.17*glottis
 q.rimForce*=1+.165*force
 q.weight*=1+.076*weight
 q.depth*=1+.102*depth
 // Follow the bend in half-steps of the 50 ms posture markings.
 const [pressure,hz,gap,stretch,aim,distance,pivot]=interpolate(path,t/.05)
 q.pressure*=1+.086*pressure
 q.hz*=1+.036*hz
 q.gap+=.023*gap
 q.stretch*=1+.054*stretch
 q.aim+=7*aim
 q.distance+=.078*distance
 q.pivot*=1+.13*pivot
}

// The Iowa F4 rises into pitch from below. Carry a narrower opening
// through the sustain, then keep supporting the pitch as effort falls.
// This is a separate study. The standard voice still takes the blind test.
function iowa(){
  const effort=1.062391,init=gesture(65,effort)
  const score=phrase({note:65,dry:true,hold:3.875,effort,slide:1.769681,seed:11900,
    mark(q,t){
       const r=0.95497+(1-0.95497)*Math.min(1,Math.max(0,(t-.035)/.115))
       q.pressure=init.pressure+0.018*(q.pressure-init.pressure)
       q.hz=init.hz+0.058*(q.hz-init.hz)
       q.stretch=init.stretch+0.078*(q.stretch-init.stretch)
       q.gap=init.gap+0.041*(q.gap-init.gap)
       q.tongue=init.tongue+0.12*(q.tongue-init.tongue)
       q.aim=14+0.14*(q.aim-14)
       q.azimuth*=0.14
       q.distance=1.524+0.37*(q.distance-1.524)
       q.motion*=0.116
       q.air*=0.176

       // Establish the vibrating area and the weight against the rim.
       q.pressure*=1-0.33581*r
       q.arch=Math.max(0,q.arch-0.048074*r)
       q.contact*=1+0.012247*r
       q.gap-=0.044525*r
       q.hz*=1-0.005773*r
       q.lean*=1+0.211177*r
       q.pivot=Math.min(1.25,q.pivot*(1+0.160111*r))
       q.stretch*=1-0.173341*r
       q.tongue-=0.089626*r
       q.tonguePlace+=0.250236*r
       q.mouth-=10.263455*r
       q.aim+=2.877157
       q.roll+=0.094307*r
       q.glottis*=1+0.279868*r
       q.width*=1+0.229395*r
       q.thick*=1+0.000564*r
       q.quality*=1+0.233309*r
       q.weight*=1-0.243853*r
       q.asym+=0.003109*r
       q.depth*=1+0.209388*r
       q.rimForce*=1-0.218502*r
       q.azimuth+=1.303493

       q.attack=78.27019
       q.tonguing=0.17539
       q.release=1160
       q.leadIn-=0.88412
       q.beginP*=1.04105
       q.beginHz-=0.1781
       q.beginStretch-=0.0101458
       const settle=1-Math.min(1,Math.max(0,(t-.104)/.175))
       q.hz*=1-0.01309*settle
       q.pressure*=1-0.00352*settle
       q.gap+=0.00616*settle
       q.endHzA-=0.019
       q.endHzB+=0.173
       q.endGapB-=0.025
       q.endQ+=0.012
       q.taper+=0.192

       // Four independent movements at 150 ms intervals. Their slopes
       // continue into the first and last points on this longer note.
       const [tension,sway,turn,air]=interpolate(movements[65],t/.15,true)
       q.pressure*=1+.006*air
       q.hz*=1+.002*tension
       // Let the opening widen briefly while the oscillation settles.
       const ease=(x:number)=>Math.sin(.5*Math.PI*Math.max(0,Math.min(1,x)))**2
       q.gap+=0.059*ease((t-0.112)/.127)*ease((0.92-t)/.31)
       q.distance+=.045*sway
       q.azimuth+=3.1*turn
    }
  })
  score.title='F4 · An open bell'
  return score
}

export function echo(note:Echo){
  if(note===65)return iowa()
  const quiet=note===71
  const score=phrase({note,dry:true,hold:quiet?1.21:1.42,effort:quiet?0:1.7803,seed:11835+note,
    mark(q,t,u){
      const r=Math.min(1,Math.max(0,(t-.125)/.165))
      if(quiet)delicate(q,t,u,r)
      else projected(q,t,r)
      bend(q,movements[note],t)
    }
  })
  score.title=pitch(note)+' · '+(quiet?'A soft turn':'In projection')
  return score
}
