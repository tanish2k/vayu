import {initial,type State} from './state'
import {clamp,range,mix} from './math'
import {keys,rate,type Reprise} from './session'
import {brass} from './brass/trumpet'

export interface FrameData{
 sensors:Float32Array
 ringing?:Float32Array
 frames:number
 drops:number
 epoch?:number
 meters?:Float32Array
 replay:boolean
 end:boolean
 held:boolean
}
const idx=Object.fromEntries(keys.map((k,i)=>[k,160+i]))
const e=keys.length+160,air=e+62,taps=air+24+249
export const gauges={
  pose:160,extra:e,air,taps,summary:taps+240,bore:taps+248,velocity:taps+376,cup:taps+504,
  direct:taps+538,outlet:taps+562,body:taps+568,common:taps+584,wall:taps+590,sinus:taps+673,chest:taps+681,clock:taps+699,aperture:taps+701,beam:taps+702,count:taps+1727
}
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
  constructor(public referenceLength=brass.length){}
  live=initial()
  state=initial()
  data?:FrameData
  settled=false
  private lastF=0
  private stale=0
  private pitch=0
  private amp=0
  accept(packet:FrameData,score?:Reprise){
    const m=packet.sensors
    this.data=packet
    const s=this.live
    const b=gauges.body
    if(m.length!==gauges.count)throw Error('Sensor format mismatch')
    s.meters=packet.meters
    s.pressure=m[0];s.mouth=m[1];s.cup=m[2];s.volume=m[3];s.capacity=m[idx.capacity]
    s.peak=m[13];s.level=m[14]
    s.flow=m[4];s.jet=m[23];s.flux=m[taps+244];s.vent=m[air+7]
    s.alveolar=m[e+6];s.recoil=m[e+4]
    s.amplitude=range(m[13],4,1810)
    s.effort=clamp((Math.max(0,s.pressure)-95)/6120)**.66
    s.fill=clamp(m[3]/Math.max(.1,s.capacity))
    // A fall of lung pressure can reverse the acoustic flow even
    // during an outgoing breath. Keep that measurement in L/s.
    // Airway::aspiration uses the same 0.39 draw threshold.
    s.inhale=clamp(m[idx.inhale])
    s.reversed=Math.max(0,m[17])*1.16
    s.inspiration=clamp(m[17],0,1.8)*range(s.inhale,0,.39)
    s.articulation=m[air+11];s.tongue=m[air+9];s.place=m[air+10]
    s.throat=m[air+1];s.dorsal=m[air+3];s.nasal=m[air+6]
    s.jaw=m[air+2]
    s.fatigue=m[e+8]
    s.grip=m[e+10];s.rim=m[e+11]
    s.tension=m[e+19];s.restGap=m[e+16]
    s.lipQuality=m[e+17];s.lipAsymmetry=m[idx.asym];s.lipStretch=m[idx.stretch]
    s.gap=m[5];s.top=m[7];s.bottom=m[9];s.topZ=m[6]-m[idx.lean];s.bottomZ=m[8]-m[idx.lean]
    s.speedLip=m[10];s.open=m[27];s.width=m[idx.width]
    s.lag=m[gauges.clock];s.transient=m[gauges.clock+1]
    s.locked=m[e+1]>.5&&!s.transient
    s.bellPressure=m[gauges.aperture];s.cupPhase=m[e+2];s.mouthPhase=m[e+3]
    s.radiator=m[gauges.beam]
    s.ringing=packet.ringing
    s.incident.set(m.subarray(gauges.beam+1,gauges.count))
    s.collision=m[e+20];s.power=m[e+22]
    s.delay=m[taps+240];s.post=m[taps+241]
    s.slide=m[idx.horn]>.5?(m[idx.length]-this.referenceLength)*.5:0
    // Follow only the variation about this player's listening position.
    // The acoustic angle includes both bell direction and listener offset.
    // Project a small part of each change onto the seated player's joints.
    const origin=packet.replay&&score?.recital?score.base:undefined
    const turn=m[idx.aim]-(origin?.aim??m[idx.aim])
    const side=m[idx.azimuth]-(origin?.azimuth??m[idx.azimuth])
    s.bellTurn=clamp(.31*(turn-side),-2.6,2.6)
    s.leanIn=clamp(18*((origin?.distance??m[idx.distance])-m[idx.distance]),-.95,.95)
    s.instrument=m[idx.horn]>.5?1:m[idx.holes]>.5?2:0
    s.arch=m[b+11];s.lean=m[b+12];s.tipArea=m[b+13];s.boreFluxSites=m[b+14]
    s.tractLength=m[idx.tractLength];s.thickness=m[idx.thick]
    s.through=m[b+2];s.mouthOut=m[b+3];s.sweep=m[b+4];s.storage=m[b+5]
    s.portPower=m[b+6];s.jetPower=m[b+7];s.tissuePower=m[b+8];s.extent=m[b+9]
    s.cornerArea=m[air+4];s.palate=m[air+5];s.film=m[air+18]
    s.nostrils[0]=m[air+20];s.nostrils[1]=m[air+21]
    s.firm=m[e+14]
    s.borePressure.set(m.subarray(gauges.bore,gauges.velocity))
    s.boreFlow.set(m.subarray(gauges.velocity,gauges.cup))
    s.bowl.set(m.subarray(gauges.cup,gauges.cup+17));s.shank.set(m.subarray(gauges.cup+17,gauges.direct))
    s.shortFlow.set(m.subarray(gauges.direct,gauges.outlet));s.portOut.set(m.subarray(gauges.outlet,gauges.body))
    s.commonFlow.set(m.subarray(gauges.common,gauges.wall))
    s.wall.set(m.subarray(gauges.wall,gauges.sinus));s.sinus.set(m.subarray(gauges.sinus,gauges.chest))
    const c=gauges.chest
    s.muscle=m[c];s.thorax=m[c+1];s.regulation=m[c+2];s.demand=m[c+3];s.lungFlow=m[c+4]
    s.coupling=m[c+5];s.ventSpeed=m[c+6];s.nasalSpeed=m[c+7]
    s.cheekSound=m[c+8];s.throatSound=m[c+9];s.rimSpeed=m[c+10];s.rimArea=m[c+11]
    s.arm=m[c+12];s.tendon=m[c+13];s.pull=m[c+14];s.load=m[c+15];s.pulse=m[c+16];s.cavity=m[c+17]
    for(let j=0;j<3;j++)s.press[j]=s.instrument?m[taps+80*j+70]:m[19+j]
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
    for(const k of muscle)to[k]=to.slow?s[k]:mix(to[k],s[k],fast)
    for(const k of detail)to[k]=to.slow?s[k]:mix(to[k],s[k],fixed)
    for(const k of instant)to[k]=s[k]
    for(let j=0;j<3;j++)to.press[j]=s.press[j]
    to.meters=s.meters
    to.ringing=s.ringing
    to.locked=s.locked;to.instrument=s.instrument;to.radiator=s.radiator;to.incident.set(s.incident);to.boreFluxSites=s.boreFluxSites
    to.nostrils[0]=s.nostrils[0];to.nostrils[1]=s.nostrils[1]
    to.borePressure.set(s.borePressure);to.boreFlow.set(s.boreFlow)
    to.bowl.set(s.bowl);to.shank.set(s.shank);to.shortFlow.set(s.shortFlow);to.portOut.set(s.portOut);to.commonFlow.set(s.commonFlow)
    to.tract.set(s.tract);to.speed.set(s.speed);to.areas.set(s.areas)
    to.wave.set(s.wave);to.branches.set(s.branches);to.wall.set(s.wall);to.sinus.set(s.sinus)
    this.settled=true
  }
}
const posture=['arm','tendon','pull','thorax','muscle','regulation','demand','volume','fill','capacity','pressure','effort','inhale','inspiration','flow','meanFlow','fatigue','recoil','alveolar','amplitude','level','peak','slide','bellTurn','leanIn'] as const
const muscle=['cavity','load','rimArea','coupling','articulation','tongue','place','throat','dorsal','nasal','jaw','grip','rim','tension','lipQuality','lipAsymmetry','lipStretch','restGap','width','mouth','cup','vent','arch','lean','tipArea','thickness','tractLength','cornerArea','palate','firm'] as const
const detail=['gap','top','bottom','topZ','bottomZ','jet','open','speedLip','collision','power'] as const
const instant=['lag','transient','pulse','reversed','rimSpeed','ventSpeed','nasalSpeed','lungFlow','cheekSound','throatSound','frequency','confidence','delay','post','cupPhase','mouthPhase','bellPressure','flux','through','mouthOut','sweep','storage','portPower','jetPower','tissuePower','extent','film'] as const
