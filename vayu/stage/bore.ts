import {Vector3,CatmullRomCurve3} from 'three'
import {X,Y,Z,V,diff,mix,vec,range} from './space'
import {holes} from './pistons'
import {arc,braid,type Profile} from './forms'
import {body} from '../../app/concert'
import {cupSurface} from '../../app/geometry'
import panel from '../../app/generated/controls.json'

export const setup={...Object.fromEntries(panel.map(p=>[p.name,p.init])),...body}
export const mouth=cupSurface(setup)
export const end=546
export const shellCenter=V(0,17,-40)
export const bendY=-59.95
export const bellR=setup.b11
const H=holes
// Semicircular crooks with continuous tangents where the drawn tubes
// meet. The casing coordinates come from the port-clearance solve.
function loop(pair:Vector3[],axis:Vector3,L:number){
 const a=pair[0].clone(),b=pair[1].clone()
 const c=a.clone().lerp(b,.5)
 c.addScaledVector(axis,L-c.dot(axis))
 const side=diff(a,b);side.addScaledVector(axis,-side.dot(axis))
 const r=side.length()/2
 return [a,...arc(c,r,side.normalize(),axis,0,180,32),b]
}
export const slides=[
 loop(H[0].slice(2),X.clone().negate(),-133),
 loop(H[1].slice(2),Z,19),
 loop(H[2].slice(2),X,389)
]
export const lead=loop([V(0,0,0),H[2][0]],X,403)
export const tail=loop([H[0][1],V(end,17,-40)],X.clone().negate(),-109).slice(0,-1)
export const bellAt=(x:number)=>V(x,17,-40)
export const profile:Profile=[]
const values:Vector3[]=[]
for(const [j,d] of [32,67,99,121,139,150,156,160].entries()){
  values.push(V(end+(d-160)*346200/96000,setup['b'+(j+4)],0))
}
values[0].x=109
const arch=new CatmullRomCurve3(values)
for(const {x,y} of arch.getPoints(112))profile.push([x,y])
export const exit=braid(tail,profile.map(p=>bellAt(p[0])))
export const trunkLine=braid(lead,H[2][1],H[1][0],H[1][1],H[0][0],exit)
export function length(p:Vector3[]){
 let d=0
 for(let i=1;i<p.length;i++)d+=p[i].distanceTo(p[i-1])
 return d
}
