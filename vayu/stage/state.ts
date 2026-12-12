// Values are in millimetres, litres, pascals, newtons, Hertz and seconds.
export function initial(){
 return {
  time:0,lift:1,instrument:0,effort:0,articulation:0,fatigue:0,press:[0,0,0],
  fill:.69,volume:3.1,inspiration:0,flow:0,mouth:0,pressure:0,amplitude:0,
  tension:225,restGap:.08,gap:.08,top:0,bottom:0,topZ:0,bottomZ:0,grip:0,place:.48,tongue:.48,
  slow:false,frequency:0,confidence:0,
  wave:new Float32Array(128),tract:new Float32Array(83),speed:new Float32Array(83),areas:new Float32Array(83)
 }
}
export type State=ReturnType<typeof initial>
