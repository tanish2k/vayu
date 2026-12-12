import {spun} from '../../engine/bell/meridian'
import {Vector3} from 'three'
import {sectionRadius} from '../../engine/brass/field'
import {dx} from '../../engine/geometry'
import {V,vec} from './space'
import {braid,type Profile} from './forms'
import {brass as body} from '../../engine/brass/trumpet'
import {foldedTrumpet} from '../../engine/brass/layout'
import panel from '../../engine/controls.json'

export const setup={...Object.fromEntries(panel.map(p=>[p.name,p.init])),...body}
export const network=foldedTrumpet(setup)
export const mouth=network.cup
export const end=network.bell[0]
export const shellCenter=V(0,network.bell[1],network.bell[2])
export const bendY=network.main.line.at(-1)![1]
export const bendX=network.main.turn[0]
export const bellR=setup.b11
export const slides=network.routes.map(r=>r.slide.map(vec))
export const lead=network.main.line.map(vec)
export const tail=network.rear.line.slice(0,-1).map(vec)
export const bellAt=(x:number)=>V(x,shellCenter.y,shellCenter.z)
export const profile:Profile=[]
// The same turned wall as the radiation solver. Upstream, the first
// part of the flare lies in the crook beyond valve 1.
const start=network.rear.turn[0]
const stations=[{x:setup.length-160*dx,r:setup.radius},...network.shape.slice(-(network.wall?.length??6)-2)]
export const radiusAtExit=(x:number)=>sectionRadius(stations,setup.length+x-end)
export const radiusAtCup=(x:number)=>sectionRadius(mouth,x)
export const radiusAtLead=(x:number)=>sectionRadius(network.shape,x-network.depth)
export const shank=network.shape[2].x+network.depth
profile.push([start,radiusAtExit(start)])
for(const knot of stations){
   const x=end+knot.x-setup.length
   if(x>start)profile.push([x,knot.r])
}
// Apply the thickness perpendicular to the sheet. Axial positions always
// increase on the inner surface. The wire is rolled over the edge.
export const shell:Profile=network.wall?[
  ...profile.slice(0,-network.wall.length).map(([x,r])=>[x,r+.54] as [number,number]),
  ...spun(network.wall).map(([x,r])=>[end+x,r] as [number,number])
]:profile.map(([x,r])=>[x,r+.54])
export const exit=braid(tail,profile.map(p=>bellAt(p[0])))
export const rearRadius=exit.map((v,i)=>{
   const axial=length(exit.slice(i))
   return sectionRadius(stations,setup.length-axial)
})
export const trunkLine=network.path([0,0,0]).map(vec)
export function length(p:Vector3[]){
 let d=0
 for(let i=1;i<p.length;i++)d+=p[i].distanceTo(p[i-1])
 return d
}
