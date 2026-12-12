import type {Pose} from './sound'
// All dimensions in mm. Stations on the two ends of the trumpet are
// fixed to the propagation grid. The straight section changes length.
export const dx=346200/96000
export const shapeKeys=['b0','b1','b2','b3','radius','b4','b5','b6','b7','b8','b9','b10','b11']
export const extraLead=['venturi','leadQuarter','leadTip']
const front=['b0','b1','b2','venturi','leadQuarter','b3','leadTip','radius']
const back=['b4','b5','b6','b7','b8','b9','b10','b11']
export function lined(p:Pose){return p.horn>.5&&p.lining>.5&&p.fieldModel>.5}
export const boreKeys=(p:Pose)=>lined(p)?[...front,...back]:shapeKeys
export const hornMin=(p:Pose)=>Math.ceil((lined(p)?261:241)*dx+40)
export function positions(p:Pose){
 const x=lined(p)?[0,10,19,19+p.receiver/dx,34.25,49.5,64.75,80]:[0,12,26,46,60]
 return x.map(k=>k*dx).concat([32,67,99,121,139,150,156,160].map(k=>p.length+(k-160)*dx))
}
export type Point={x:number,r:number,key?:string}
export function pipeSurface(p:Pose):Point[]{
 if(!p.horn)return [{x:0,r:p.radius,key:'radius'},{x:p.length,r:p.radius,key:'radius'}]
 const keys=boreKeys(p)
 const knots:Point[]=positions(p).map((x,i)=>({x,r:p[keys[i]],key:keys[i]}))
 if(lined(p)&&p.receiver>.00001){
    const r=Math.max(1.165*p.venturi,p.b2+.83)
    // A short expansion where the shank stops short of the leadpipe.
    const r1=p.venturi+(p.leadQuarter-p.venturi)*p.receiver/(15.25*dx)
    knots[3].r=r1
    knots.splice(3,0,{x:19*dx,r},{x:19*dx+p.receiver,r})
 }
 return knots
}
// Mirror the frustum volume integral in lib/Bowl.h. The contour is
// dimensioned using the area at the actual inner edge of the rim.
const cupAxis=[0,.45,1.2,2.4,3.85,5.15,6.25,7.35,8.5,9.8,11.5,13.1,14.65]
const ratios=[1.245,1.061,1,.951,.86,.743,.594,.407,.262,.161,.083,.033,0]
export function cupRadius(p:Pose,i:number){
 const q=ratios[i]
 return p.throat+(p.rimRadius-p.throat)*(q+.72*p.curvature*q*(1-q))
}
export function curvature(p:Pose,r:number){
 const q=ratios[6]
 return ((r-p.throat)/Math.max(.01,p.rimRadius-p.throat)-q)/(.72*q*(1-q))
}
export function cupSurface(p:Pose):Point[]{
 const nodes=cupAxis.map((x,i)=>({x,r:cupRadius(p,i)}))
 let volume=0
 for(let i=1;i<nodes.length;i++){
   const a=nodes[i-1],b=nodes[i]
   volume+=Math.PI/3*(b.x-a.x)*(a.r*a.r+a.r*b.r+b.r*b.r)
 }
 const k=p.cup*1000/volume
 return [...nodes.map(({x,r})=>({x:x*k,r})),{x:14.65*k+p.neck,r:p.throat}]
}
export const cupDepth=(p:Pose)=>cupSurface(p)[12].x
