import {Vector3,CatmullRomCurve3} from 'three'
import {V,vec} from './space'
import {braid,type Profile} from './forms'
import {body} from '../../app/concert'
import {foldedTrumpet} from '../../engine/brass/layout'
import panel from '../../app/generated/controls.json'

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
const values=network.shape.slice(-8).map(p=>V(end+p.x-setup.length,p.r,0))
values[0].x=network.rear.turn[0]
const arch=new CatmullRomCurve3(values)
for(const {x,y} of arch.getPoints(124))profile.push([x,y])
export const exit=braid(tail,profile.map(p=>bellAt(p[0])))
export const trunkLine=network.path([0,0,0]).map(vec)
export function length(p:Vector3[]){
 let d=0
 for(let i=1;i<p.length;i++)d+=p[i].distanceTo(p[i-1])
 return d
}
