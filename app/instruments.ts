import panel from './generated/controls.json'
import gentle from '../data/keymap0.json'
import normal from '../data/keymap1.json'
import bright from '../data/keymap2.json'
import willow from '../data/willow.json'
import players from '../data/players.json'
import faces from '../data/embouchures.json'
import compositions from '../data/etudes.json'
import type {Pose,Piece} from './sound'
export const pieces=compositions as unknown as Piece[]
export const defaults:Pose=Object.fromEntries(panel.map(p=>[p.name,p.init]))
export const idx:Record<string,number>=Object.fromEntries(panel.map((p,i)=>[p.name,i]))
export const maps=[gentle,normal,bright]
export const clamp=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const keyName=(n:number)=>['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1)
export const noteHz=(n:number)=>440*Math.pow(2,(n-69)/12)
export const feel:Pose[]=[
  {attack:135,release:671,tonguing:.228,shaping:.88},
  {attack:74,release:359,tonguing:.43,shaping:.70},
  {attack:46,release:231,tonguing:.83,shaping:.58}
]
export const bb:Pose={horn:1,fieldModel:1,length:1355,radius:5.825,cup:1.645,throat:1.752,neck:10.37,gain:.145}
export const holes=Array.from({length:19},(_,i)=>i)
export const portKeys=holes.flatMap(i=>['at'+i,'wall'+i,'vent'+i])
export const reedBody=willow.body as Pose
export function reedPose(n:number,style:number,effort:number){
  const {air,vibrato,...row}=willow.notes[style][n-50]
  return {...row,pressure:row.pressure*effort}
}
const step=(p:Pose)=>7.5+Math.min(6.,p.radius*.18)
const rim=(p:Pose,i:number)=>p['vent'+i]
const bridge=(p:Pose,i:number)=>Math.max(step(p),rim(p,i)+rim(p,i+1)+1.1)
const firstGap=(p:Pose)=>Math.max(3*step(p),p.length*.01)
const lastGap=(p:Pose)=>Math.max(step(p),rim(p,18)+1.1,p.length*.01)
export function boardLength(p:Pose){
 return Math.max(180,3*step(p)+holes.slice(1).reduce((v,i)=>v+bridge(p,i-1),0)+Math.max(step(p),rim(p,18)+1.1))
}
export function portBounds(p:Pose,i:number){
 const lo=i?p['at'+(i-1)]+100*bridge(p,i-1)/p.length:100*firstGap(p)/p.length
 const hi=i===18?100-100*lastGap(p)/p.length:p['at'+(i+1)]-100*bridge(p,i)/p.length
 return [lo,Math.max(lo,hi)]
}
export function maxHole(p:Pose,i:number){
 const x=p.length*p['at'+i]*.01
 const left=i?x-p.length*p['at'+(i-1)]*.01-rim(p,i-1):x
 const right=i<18?p.length*p['at'+(i+1)]*.01-x-rim(p,i+1):p.length-x
 return Math.max(.45,Math.min(10,p.radius*.94,left-1.1,right-1.1))
}
export function fitBoard(p:Pose){
 for(const i of holes)p['vent'+i]=Math.min(p.radius*.94,p['vent'+i])
 p.length=Math.max(p.length,boardLength(p))
 let start=firstGap(p),end=lastGap(p)
 const margin=Array(19).fill(0)
 for(let i=18;i>=0;i--){
   margin[i]=end
   if(i>0)end+=bridge(p,i-1)
 }
 for(const i of holes){
   const x=clamp(p['at'+i]*p.length*.01,start,p.length-margin[i])
   p['at'+i]=100*x/p.length
   if(i<18)start=x+bridge(p,i)
 }
}
export type Patch={keyboard?:[number,number],id:string,name:string,type:string,phrase:string,body:Pose,color:string}
export const patches:Patch[]=[
  {id:'line',name:'Straight tube',type:'LIP · CYLINDER',phrase:'threshold',color:'#d9984f',body:{
    ...players[0],pressure:2190,room:.33,distance:.914,decay:.49,gain:2.72,air:1.043,motion:1.,vibrato:.134,
    grip:1,coordinate:1,rimForce:7.35,attack:356,release:697,leadIn:83,voiceOn:.87,shaping:.894,tonguing:.176,
    beginP:.885607,beginSag:-.136926,beginGap:-.006501,beginHz:.099103,beginQ:.246939,beginStretch:-.0925,beginLean:.05015,
    endHzA:-.003,endHzB:-.046,endQ:.073,endStretch:.015,endLean:.114,endGapA:.091,endGapB:.046,taper:.72}},
  {id:'copper',name:'Wide bore',type:'LIP · CYLINDER',phrase:'air',color:'#c87653',body:{
    ...faces[11],pressure:2110,grip:.83,coordinate:1,room:.32,distance:.91,decay:.52,gain:2.31,air:.87,motion:.94,vibrato:.11,
    attack:116,release:578,tonguing:.29,beginGap:.134,beginHz:-.026,
    endHzA:.01,endHzB:-.032,endQ:.013,endStretch:.011,endLean:.034,endGapA:.067,endGapB:.126,taper:.63}},
  {id:'bb',keyboard:[52,82],name:'B♭ trumpet',type:'LIP · THREE VALVES',phrase:'blue',color:'#e3b558',body:{...bb,...normal[6].settings,room:.36,motion:.59,air:.9,vibrato:.077}},
  {id:'willow',keyboard:[50,82],name:'Willow',type:'SINGLE REED · 19 HOLES',phrase:'leaf',color:'#715340',body:{
    ...reedBody,...reedPose(58,1,1),motion:.66,air:1.02,vibrato:.031,room:.35}},
]
export const shapeKeys=['b0','b1','b2','b3','radius','b4','b5','b6','b7','b8','b9','b10','b11']
export const positions=(p:Pose)=>{
  const mm=346200/96000
  return [0,12,26,46,60].map(k=>k*mm).concat([32,67,99,121,139,150,156,160].map(k=>p.length+(k-160)*mm))
}
export function bound(k:string,n:number){
  const c=panel[idx[k]]
  if(!c||!Number.isFinite(n))return defaults[k]??0
  return clamp(n,c.min,c.max)
}
export function fingering(note:number,style:number){return maps[style][note-52]}
export function fromMap(note:number,style:number,expression:number){
  const row=fingering(note,style)
  const v:Pose={...row.settings}
  v.pressure*=expression
  v.hz*=1+(expression-1)*row.flex
  return v
}
