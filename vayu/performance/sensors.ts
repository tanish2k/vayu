import {initial,type State} from '../stage/state'
import {clamp,range,mix} from '../stage/space'
import {keys,rate} from './session'

export interface FrameData{
 sensors:Float32Array
 frames:number
 drops:number
 replay:boolean
 end:boolean
 held:boolean
}
const idx=Object.fromEntries(keys.map((k,i)=>[k,160+i]))
const e=keys.length+160,air=e+62,taps=air+24+249
export const cents=(frequency:number)=>6900+1200*Math.log2(frequency/440)
const notes=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
export function pitchName(n:number){return notes[(n+120)%12]+(Math.floor(n/12)-1)}
export function reading(f:number){
 if(!(f>0))return {note:'—',concert:'—',cents:0,key:-1}
 const x=cents(f),key=Math.round(x/100)
 return {note:pitchName(key+2),concert:pitchName(key),cents:x-key*100,key}
}
// Measurements have one source, the solver. The rig uses stable pressures
// and mean flow for slow posture, with a phase-resolved group for the
// mouth, air path and bore. The pitch estimate is from cup pressure.
export class Telemetry{
  live=initial()
  state=initial()
  data?:FrameData
  settled=false
  private lastF=0
  private stale=0
  private pitch=0
  private amp=0
  accept(packet:FrameData){
    const m=packet.sensors
    this.data=packet
    const s=this.live
    s.pressure=m[0];s.mouth=m[1];s.cup=m[2];s.volume=m[3];s.capacity=m[idx.capacity]
    s.peak=m[13];s.level=m[14]
    s.flow=m[4];s.jet=m[23];s.flux=m[taps+244];s.vent=m[air+7]
    s.alveolar=m[e+6];s.recoil=m[e+4]
    s.amplitude=range(m[13],4,1810)
    s.effort=clamp((Math.max(0,s.pressure)-95)/6120)**.66
    s.fill=clamp(m[3]/Math.max(.1,s.capacity))
    s.inspiration=clamp(m[17],0,1.8)
    s.articulation=m[air+11];s.tongue=m[air+9];s.place=m[air+10]
    s.throat=m[air+1];s.dorsal=m[air+3];s.nasal=m[air+6]
    s.jaw=m[air+2]
    s.fatigue=m[e+8]
    s.grip=m[e+10];s.rim=m[e+11]
    s.tension=m[e+19];s.restGap=m[e+16]
    s.gap=m[5];s.top=m[7];s.bottom=m[9];s.topZ=m[6]-m[idx.lean];s.bottomZ=m[8]-m[idx.lean]
    s.speedLip=m[10];s.open=m[27];s.width=m[idx.width]
    s.locked=m[e+1]>.5
    s.cupPhase=m[e+2];s.mouthPhase=m[e+3]
    s.collision=m[e+20];s.power=m[e+22]
    s.delay=m[taps+240];s.post=m[taps+241]
    s.slide=(m[idx.length]-1351)*.5
    for(let j=0;j<3;j++)s.press[j]=m[19+j]
    s.wave.set(m.subarray(32,160))
    s.tract.set(m.subarray(air+24,air+107))
    s.speed.set(m.subarray(air+107,air+190))
    s.areas.set(m.subarray(air+190,taps))
    s.branches.set(m.subarray(taps,taps+240))
    s.confidence=clamp(m[e])
    const dt=clamp((packet.frames-this.lastF)/rate,1/144,.045)
    this.lastF=packet.frames
    if(m[15]>52&&m[15]<1800&&s.confidence>.755&&s.peak>53&&s.pressure>78){
       const f=m[15]
       if(this.pitch&&Math.abs(f/this.pitch-1)<.03)this.pitch=mix(this.pitch,f,1-Math.exp(-dt*21))
       else this.pitch=f
       this.stale=0
    }else if((this.stale+=dt)>.108)this.pitch=0
    s.frequency=this.pitch
    this.amp=mix(this.amp,Math.abs(m[4]),1-Math.exp(-dt*18))
    s.meanFlow=this.amp
  }
  settle(dt:number){
    if(!this.data)return
    const s=this.live,to=this.state
    const smooth=(rate:number)=>this.settled?1-Math.exp(-dt*rate):1
    const slow=smooth(15),fast=smooth(64),fixed=smooth(27)
    for(const k of posture)to[k]=mix(to[k],s[k],slow)
    for(const k of muscle)to[k]=mix(to[k],s[k],fast)
    for(const k of detail)to[k]=mix(to[k],s[k],to.slow&&s.locked?fast:fixed)
    for(const k of instant)to[k]=s[k]
    for(let j=0;j<3;j++)to.press[j]=mix(to.press[j],s.press[j],smooth(187))
    to.locked=s.locked
    to.tract.set(s.tract);to.speed.set(s.speed);to.areas.set(s.areas)
    to.wave.set(s.wave);to.branches.set(s.branches)
    this.settled=true
  }
}
const posture=['volume','fill','capacity','pressure','effort','inspiration','flow','meanFlow','fatigue','recoil','alveolar','amplitude','level','peak','slide'] as const
const muscle=['articulation','tongue','place','throat','dorsal','nasal','jaw','grip','rim','tension','restGap','width','mouth','cup','vent'] as const
const detail=['gap','top','bottom','topZ','bottomZ','jet','open','speedLip','collision','power'] as const
const instant=['frequency','confidence','delay','post','cupPhase','mouthPhase','flux'] as const
