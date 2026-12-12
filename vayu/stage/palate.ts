// Millimetres. x is anterior, y superior, z towards the player's right.
// Sagittal reconstruction of the effective areas, anchored at the upper
// teeth. The path bends from the posterior wall to the hard palate.
import {V,mix,clamp,range} from './space'
import {compression} from './player'
import type {State} from './state'
import {oralSection,slit} from '../../engine/biology'

const roof=[13.3,18.14,22.33,25.14,26.45,27,27.31,26.83,25.96,24.71,23.14,21.32,18.57,13.73,9.48,6.31]
export function vault(s:State,site:number){
 const t=clamp(site-36,0,roof.length-1)
 const i=Math.min(roof.length-2,Math.floor(t))
 const y=mix(roof[i],roof[i+1],t-i)
 return y-Math.min(1,s.palate/133)*range(t,7,1)*5.7
}
export function turnAt(j:number){
 const angle=(Math.PI/2)*range(j,32,41)
 return {sin:Math.sin(angle),cos:Math.cos(angle)}
}
export function mouthShape(s:State,j:number){
 let {width,depth,area}=oralSection(s,Math.min(j,51))
 if(!area){width=12;depth=5.5}
 const a=s.tractLength/28
 const {sin,cos}=turnAt(j)
 const wall=mix(-110.45,-95.74,range(j,30,38))
 const horizontal=-7.14-a*(51-Math.min(51,j))
 const w=range(j,34,40)
 // Keep the posterior wall and hard palate still as the tongue moves.
 const x=mix(wall+depth*cos,horizontal,w)-compression(s)
 const y=mix(-19.76+(j-31)*a,vault(s,j)-depth*sin,range(j,33.5,37.5))
 if(j<=51)return {x,y,width,depth,cos,sin}
 const k=slit(s),u=range(j,51,52)
 return {
    x:mix(x,-.28+Math.min(s.topZ,s.bottomZ),clamp(j-51)),
    y:mix(y,k.mid,u),cos,sin,
    width:mix(width,k.radius,u),
    depth:mix(depth,Math.max(.0001,k.gap*.5)*s.coupling,u)
 }
}
export function oralPoint(s:State,j:number){
 const p=mouthShape(s,j)
 return V(p.x,p.y,0)
}
