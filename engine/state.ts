// Values are in millimetres, litres, pascals, newtons, Hertz and seconds.
export function initial(){
 return {
  meters:undefined as Float32Array|undefined,
  time:0,lift:1,instrument:0,effort:0,articulation:0,fatigue:0,press:[0,0,0],
  fill:.72,capacity:4.5,volume:3.25,thorax:4.5,muscle:0,regulation:0,demand:0,
  lungFlow:0,coupling:1,ventSpeed:0,nasalSpeed:0,cheekSound:0,throatSound:0,rimSpeed:0,rimArea:0,
  arm:0,tendon:0,pull:0,load:0,pulse:0,cavity:46,bellTurn:0,leanIn:0,
  wall:new Float32Array(83),sinus:new Float32Array(8),
  inhale:0,reversed:0,inspiration:0,flow:0,mouth:0,pressure:0,amplitude:0,
  tension:225,lipQuality:3,lipAsymmetry:.1,lipStretch:1,restGap:.08,gap:.08,top:0,bottom:0,topZ:0,bottomZ:0,grip:0,place:.48,tongue:.48,
  slow:false,lag:0,transient:0,frequency:0,confidence:0,peak:0,level:0,
  slide:0,delay:99,post:17,locked:false,cupPhase:0,mouthPhase:0,bellPressure:0,flux:0,meanFlow:0,cup:0,
  jet:0,power:0,vent:0,alveolar:0,recoil:0,nasal:0,jaw:46,throat:48,dorsal:88,
  arch:0,lean:1.12,thickness:2,tractLength:170,tipArea:0,palate:0,cornerArea:0,nostrils:[0,0],film:0,firm:0,
  through:0,mouthOut:0,sweep:0,storage:0,portPower:0,jetPower:0,tissuePower:0,extent:0,
  radiator:0,incident:new Float32Array(1024),ringing:undefined as Float32Array|undefined,
  boreFlow:new Float32Array(128),borePressure:new Float32Array(128),boreFluxSites:0,
  bowl:new Float32Array(17),shank:new Float32Array(17),shortFlow:new Float32Array(24),portOut:new Float32Array(6),commonFlow:new Float32Array(6),
  speedLip:0,open:0,width:11,rim:0,collision:0,branches:new Float32Array(240),
  wave:new Float32Array(128),tract:new Float32Array(83),speed:new Float32Array(83),areas:new Float32Array(83)
 }
}
export type State=ReturnType<typeof initial>
