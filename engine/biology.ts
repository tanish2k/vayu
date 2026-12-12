import type {State} from './state'
import {meterAt,level,points} from './meters'
import {clamp,range,mix} from './math'

// Mirror lib/Membrane.inc. The flow area is evaluated at the integration
// midpoint. The positions of the two centers are end-of-step readings.
// Use area to recover the effective mid-step aperture, even at contact.
export function aperture(area:number,width:number,sag:number){
 const h=Math.max(0,area)/Math.max(width,1.e-6)
 return h<2*sag/3?(1.5*h*Math.sqrt(sag))**(2/3):h+sag/3
}
export function slit(s:Pick<State,'open'|'width'|'arch'|'top'|'bottom'>){
 const {width,arch}=s,gap=aperture(s.open,width,arch)
 const radius=width*.5,mid=.5*(s.top-s.bottom)
 const opening=(z:number)=>Math.abs(z)>radius?0:Math.max(0,gap-arch*(z/radius)**2)
 const edge=(z:number,dir:number)=>mid*(1-clamp((Math.abs(z)-radius)/3))+dir*.5*opening(z)
 return {gap,mid,radius,opening,edge}
}
export const airway={
    bronchi:[0,1,2,3,4,5,7,8,10],
    trachea:14,glottis:24,pharynx:37,tip:49,mouth:51,
    nasalJunction:58,nasalFork:52,left:59,right:71,count:83
} as const

export function profileAt(s:State,at:number){
 const i=Math.floor(clamp(at,0,airway.count-1)),n=Math.min(i+1,airway.count-1)
 const v=clamp(at-i)
 const sample=(a:Float32Array)=>a[i]+v*(a[n]-a[i])
 return {area:sample(s.areas),pressure:sample(s.tract),flow:sample(s.speed)}
}
export function sampleAirway(s:State,at:number){
 const x=clamp(at,0,airway.count-1)
 return {...profileAt(s,x),meter:meterAt(s,0,x)}
}

// Cell order and units follow the acoustic ODE, including the two parallel
// nasal ducts. Airway::Cell.q flows INTO a cell. Positive numbers therefore
// mean expiration in the trachea, inspiration in the nasal tubes. All
// returned volume velocities are signed litres per second.
export const conductingTree=[
  [14,23,1,9,120],[10,13,2,6.1,47.6],[8,9,4,4.15,19],[7,7,8,2.8,7.6],
  [5,6,16,2.25,12.7],[4,4,32,1.75,10.7],[3,3,64,1.4,9],[2,2,128,1.15,7.6],
  [1,1,256,.93,6.4],[0,0,512,.77,5.4]
] as const
export const sinuses=[
  {site:67,volume:9.92,radius:1.28,length:3.75},
  {site:70,volume:5.74,radius:1.3,length:2.93},
  {site:79,volume:11,radius:1.54,length:4.51},
  {site:82,volume:8.36,radius:.98,length:3.91}
] as const
// A sinus is a compliant pocket on a narrow neck. Each pocket has
// one pressure/flow pair. Positive flow goes out into the nasal cavity.
// Volume is in millilitres, both dimensions of the neck in millimetres.
// The isolated resonance uses the supplied effective length directly.
export function sinusAt(s:State,index:number,c=346.2){
 const v=sinuses[index]
 if(!v)throw RangeError('Unknown nasal cavity')
 const area=Math.PI*v.radius**2
 const frequency=c/(2*Math.PI)*Math.sqrt(area*1000/(v.volume*v.length))
 return {...v,area,frequency,pressure:s.sinus[2*index],flow:s.sinus[2*index+1],
         meter:level(s,points.sinus+index)}
}
export type Boundary='velum'|'corner'|'slit'|'glottis'|'tip'
// Pressure drop from upstream to downstream, in Pa. Flow through
// the slit is only the jet. Sweep and storage have separate sensors.
export function across(s:State,name:Boundary){
 const meter=level(s,points[name])
 if(name==='glottis'||name==='tip'){
    // The two pressure taps straddle the inlet face. Include the loss and
    // inertia in the half-cell on each side and any active flow source.
    const j=airway[name]
    return {pressure:s.tract[j-1]-s.tract[j],flow:s.speed[j],area:name==='glottis'?s.throat:s.areas[j],meter}
 }
 if(name==='velum')return {pressure:s.tract[58]-s.tract[37],flow:s.nasal,area:s.palate,meter}
 if(name==='corner')return {pressure:s.mouthPhase,flow:s.vent,area:s.cornerArea,meter}
 return {pressure:s.mouthPhase-s.cupPhase,flow:s.jet,area:s.open,meter}
}
// The glottis is a short constriction in series with cell 24.
// profileAt reports the cell proper. Use this for the clear opening.
export function throatAt(s:State,site:number){
 const {area,width,depth}=oralSection(s,site)
 const u=range(Math.abs(site-airway.glottis),.44,0)
 const h=s.throat
 return {area:mix(area,h,u),
     width:mix(width,Math.sqrt(h/(Math.PI*1.82)),u),
     depth:mix(depth,Math.sqrt(h*1.82/Math.PI),u)}
}
export function sectionLength(s:State,i:number){
 if(i<24){
    const [a,b,,,distance]=conductingTree.find(([lo,hi])=>i>=lo&&i<=hi)!
    return distance/(b-a+1)
 }
 if(i<52)return s.tractLength/28*(i===24||i===51?.52:1.036923076923)
 return 6
}
export function respiration(s:State){
 const end=s.coupling*s.mouthOut+s.vent
 const nasal=s.nostrils[0]+s.nostrils[1]
 let wallVolume=0,oralVolume=0
 for(let i=24;i<52;i++){
    const span=sectionLength(s,i)*.001
    oralVolume+=s.areas[i]*span
    // Airway.h uses the linearized change around the commanded area.
    wallVolume+=s.wall[i]*2*Math.sqrt(Math.PI*s.areas[i])*span
 }
 const cardiac=Math.sin(2*Math.PI*s.pulse)+.3*Math.sin(4*Math.PI*s.pulse)
 return {
   available:s.volume,compressed:s.thorax,expansion:expansion(s),
   muscle:s.muscle,alveoli:s.alveolar,draw:s.inhale,inward:s.reversed,
   lungOutlet:s.lungFlow,glottis:s.speed[24],tongue:s.speed[49],
   noseIn:nasal,nasopharynx:s.nasal,oralOut:end,lipIn:s.coupling*s.mouthOut,
   cornerOut:s.vent,trapped:s.lungFlow+s.nasal-end,
   mouth:oralVolume,wallVolume,cardiac
 }
}
export const expansion=(s:State)=>clamp((s.thorax-1.25)/Math.max(s.capacity,.001))
// Follow a transverse half-axis while holding the local area fixed.
// At tongue closure the vertical dimension is allowed to approach zero.
export function ellipse(area:number,width:number){
 return {width,depth:Math.max(0,area)/(Math.PI*Math.max(1.e-6,width))}
}
// Resting cross sections along the mouth. Preserve the longitudinal
// location and interpolated area of every finite volume, including the
// narrowing when the tongue tip meets the palate.
export function oralSection(s:State,site:number){
 const {area,flow,pressure}=profileAt(s,site)
 // Approximate the change in aspect ratio seen across a register.
 // Posterior oral space opens as the front of the tongue rises. The
 // true 3D contour is not uniquely recoverable from an area function.
 const arch=range(s.tongue,.53,.893)
 const root=mix(13.9,10.57,arch)
 const tip=14.15-1.58*range(site,46,50)
 const pharynx=mix(1.19*Math.sqrt(area/Math.PI),root,range(site,27,32))
 const rear=mix(pharynx,11.46,range(site,33,37))
 const bridge=mix(rear,mix(14.34,10.41,arch),range(site,36,41))
 const width=mix(bridge,tip,range(site,41,46))
 const a=ellipse(area,Math.max(2,width))
 return {...a,area,flow,pressure}
}

// Small-signal transverse displacement of the two lips under equal
// opening forces. See Degree::set in lib/Membrane.inc at zero extension.
// Relative to the static response, each oscillator contributes
// 1/(1-r^2+i*r/Q). Add the complex displacements before taking the
// magnitude. With m proportional to 1/f, static compliance scales as
// 1/f. This diagnostic omits contact, axial coupling and acoustic load.
export function lipResponse(s:Pick<State,'tension'|'lipQuality'|'lipAsymmetry'|'lipStretch'>,
                            driveHz:number,ratio=1){
 const q=s.lipQuality,base=s.tension*s.lipStretch*ratio
 if(!(base>0&&q>0&&driveHz>=0))return 0
 const top=1+.42*s.lipAsymmetry,bottom=1-.58*s.lipAsymmetry
 if(!(top>0&&bottom>0))return 0
 const a=driveHz/(base*top),b=driveHz/(base*bottom)
 const r=1-a*a,t=1-b*b
 const i=a/q,j=b/q
 const w=1/(top*(r*r+i*i)),v=1/(bottom*(t*t+j*j))
 return Math.hypot(w*r+v*t,w*i+v*j)/(1/top+1/bottom)
}
