// Values are in millimetres, litres, pascals, newtons, Hertz and seconds.
export function initial(){
 return {
  time:0,lift:1,instrument:0,effort:0,articulation:0,fatigue:0,press:[0,0,0],
  fill:.72,capacity:4.5,volume:3.25,inspiration:0,flow:0,mouth:0,pressure:0,amplitude:0,
  tension:225,restGap:.08,gap:.08,top:0,bottom:0,topZ:0,bottomZ:0,grip:0,place:.48,tongue:.48,
  slow:false,frequency:0,confidence:0,peak:0,level:0,
  slide:0,delay:99,post:17,locked:false,cupPhase:0,mouthPhase:0,flux:0,meanFlow:0,cup:0,
  jet:0,power:0,vent:0,alveolar:0,recoil:0,nasal:0,jaw:46,throat:48,dorsal:88,
  speedLip:0,open:0,width:11,rim:0,collision:0,branches:new Float32Array(240),
  wave:new Float32Array(128),tract:new Float32Array(83),speed:new Float32Array(83),areas:new Float32Array(83)
 }
}
export type State=ReturnType<typeof initial>
