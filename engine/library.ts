import {bytesOf} from './bytes'
// Renderer-independent entry points. The C++ boundary conditions are
// continuous. A caller can choose a controller or supply them directly.
import {type Pose} from './sound'
import {hands,defaults,PlayerControls,trumpet,type Hands,type Strategy} from './hands'
import {Session,type Reprise,type Message,rate} from './session'
import {Telemetry,type FrameData} from './sensors'
import {clamp} from './math'
import {pull} from './brass/trumpet'
import ranges from './controls.json'
import players from '../data/players.json'
import image from './native/recital.wasm'

export {Engine} from './audio'
export {Telemetry,reading,gauges,pitchName} from './sensors'
export {PlayerControls,command,hands,registerPosition,centers,defaults,trumpet} from './hands'
export {Session,rate} from './session'
export {Score} from './score'
export {wave} from './wave'
export {storeScore,readScore} from './recording'
export {thoracicVolumes,thoracicMotion,excursion,referenceGas,solidVolume} from './pulmonary'
export type {PulmonaryShape,Motion} from './pulmonary'
export {AirwayTrace,bronchialStation} from './airway'
export type {Region,Site} from './airway'
export {BoreTrace} from './brass/trace'
export type {Segment,Selector,Station} from './brass/trace'
export {bypass,loopStation,valveWindows,lensPoint,uncovered} from './brass/windows'
export type {WindowReading,WindowId,Face} from './brass/windows'
export {pull,brass} from './brass/trumpet'
export {foldedTrumpet,openingsAt} from './brass/layout'
export {probe,passages,regionLengths,travelling,sectionRadius} from './brass/field'
export type {Leg,Location,Layout,Reading} from './brass/field'
export {cupSurface,pipeSurface,dx} from './geometry'
export {ranges}
export {level,points,meterAt} from './meters'
export type {Level} from './meters'
export type {Boundary} from './biology'
export {aperture,slit,lipResponse,across,sinusAt,throatAt,profileAt,sampleAirway,airway,sinuses,conductingTree,respiration,oralSection,sectionLength,ellipse,expansion} from './biology'
export type {State} from './state'
export type {Message,Reprise,FrameData,Hands,Pose,Strategy}
export interface Biology{
  respiratory?:Pose
  tract?:Pose
  exciter?:Pose
}
export interface Instrument{
  name:string
  geometry:Pose
  limits?:Pose
  excite?:(motor:Hands,initial:Pose)=>Pose
}
const {length,radius,cup,throat,neck,airway,glottis,corner,mouth,tongue,tonguePlace,intake,fieldModel,...lips}=players[0]
export const natural:Biology={
  respiratory:{capacity:4.5,glottis,recoil:1,drawArea:227,coordinate:1,intake},
  tract:{airway,tractLength:170,nasal:.24,mouth,tongue,tonguePlace,corner},
  exciter:{...lips,source:0,pressure:0,grip:1}
}
const limits=new Map(ranges.map(c=>[c.name,c]))
export function check(p:Pose){
 for(const [key,v] of Object.entries(p)){
    const c=limits.get(key)
    if(!c)throw new TypeError('Unknown control '+key)
    if(!Number.isFinite(v)||v<c.min||v>c.max)throw new RangeError(key+' is outside ['+c.min+', '+c.max+']')
 }
 return p
}
// Keep the exciter and bore descriptions independent. The coupling is
// solved at each half-step in Voice. The strategy only controls voluntary
// motion, never the pressure feedback or the audio frequency.
export function pair(b:Biology,i:Instrument,studio:Pose={}):Strategy{
  const basic=check({...defaults,...b.respiratory,...b.tract,...b.exciter,...i.geometry,...studio})
  const init=()=>({...hands(),capacity:basic.capacity,distance:basic.distance,room:basic.room,direct:true,tension:clamp(Math.log(basic.hz/lo)/Math.log(hi/lo))})
  const ceiling=i.limits?.pressure??9850,lo=i.limits?.lo??121,hi=i.limits?.hi??890
  const drive=(h:Hands)=>{
    const valves=Object.fromEntries(h.valves.map((d,j)=>['valve'+(j+1),d]))
    const air=h.inhale>0?0:h.effort
    const v:Pose={...valves,inhale:h.inhale,seal:h.seal,pressure:air*(.22+.78*air)*ceiling,
       hz:lo*(hi/lo)**h.tension*2**(h.intonation/1200),
       gap:basic.gap+(h.aperture-.5)*.92,tongue:clamp(basic.tongue+h.tongue),
       rimForce:basic.rimForce*h.grip,vibrato:h.vibrato,capacity:h.capacity,support:h.support,
       distance:h.distance,room:h.room,...pull(basic,h.slide),reflex:0}
    return {values:{...v,...i.excite?.(h,basic)},note:-1}
  }
  return {name:i.name,initial:init,base:basic,drive}
}
export const cylinder=(boreLength=length,boreRadius=radius):Instrument=>({
   name:'Straight tube',geometry:{horn:0,holes:0,profileCup:1,length:boreLength,radius:boreRadius,cup,throat,neck,gain:2.72,warp:1}
})
let pending:Promise<WebAssembly.Module>|undefined
export function compile(){
  return pending??=WebAssembly.compile(bytesOf(image))
}
export interface SnapshotOptions{seed?:number,automatic?:boolean,slow?:boolean,strategy?:Strategy}
export class Simulation{
  readonly session:Session
  readonly controls:PlayerControls
  readonly telemetry=new Telemetry()
  private last=0
  static async create(options:SnapshotOptions={}){return new Simulation(await compile(),options)}
  constructor(module:WebAssembly.Module,{seed=713477,automatic=true,slow=false,strategy=trumpet}:SnapshotOptions={}){
    this.session=new Session(module)
    this.telemetry.referenceLength=strategy.base.length
    this.controls=new PlayerControls(e=>this.session.send(e as Message),strategy)
    this.controls.reset(seed)
    this.session.send({type:'breathe',value:automatic})
    this.motion(slow)
  }
  monitor(value:boolean){this.session.send({type:'monitor',value})}
  motion(value:boolean){
    this.session.send({type:'view',value})
    this.telemetry.live.slow=this.telemetry.state.slow=value
  }
  get state(){return this.telemetry.live}
  get time(){return this.session.time/rate}
  motor(values:Partial<Hands>){
     Object.assign(this.controls.h,values)
     this.controls.update()
  }
  set(values:Pose){
    this.session.send({type:'pose',values:check(values)})
  }
  play(score:Reprise){
     this.last=0
     this.session.send({type:'play',score})
  }
  sense(){
     const m=this.session
     const data=m.read().slice()
     if(data[22]>0)throw Error('Solver reset')
     this.telemetry.accept({frames:m.time,sensors:data,meters:m.measures(),drops:0,end:m.ended,replay:!!m.score,held:m.paused},m.score)
     const dt=clamp(this.time-this.last,0,.25)
     this.last=this.time
     this.telemetry.live.time=this.telemetry.state.time=this.last
     this.telemetry.settle(dt)
     return this.state
  }
  render(frames:number){
     if(!Number.isInteger(frames)||frames<0||frames>rate*600)throw RangeError('Choose 0 to 600 seconds of frames per render call')
     const left=new Float32Array(frames),right=new Float32Array(frames)
     this.session.render(left,right)
     const state=this.sense()
     return {left,right,state}
  }
}
export {GlottalOpening} from './glottis'
export {RadiationMap} from './bell/map'
export type {LocalWave,LocalSound,DiskSound} from './bell/map'
