import type {Pose} from '../sound'
import {type Meridian,ordinate,verify,inlet} from './meridian.ts'
import selected from './spun.json'

export const studioWall=verify(selected as Meridian)
export const distances=[61,39,21,10,4,0].map(x=>x*inlet/61)
export function coordinates(wall:Meridian,start=7.5){
    const q:Pose={b5:start}
    for(let j=0;j<distances.length;j++)q['b'+(6+j)]=ordinate(wall,distances[j])
    return q
}
export function indices(p:Pose){
    return Array.from({length:7},(_,i)=>p['b'+(5+i)])
}
export const studio=coordinates(studioWall)
export const fits=(p:Pose,shape:Pose)=>Object.keys(shape).every(k=>Math.abs(p[k]-shape[k])<1e-6)
export const defaultWall=(p:Pose)=>p.horn>.5&&p.fieldModel>.5&&fits(p,studio)?studioWall:undefined
