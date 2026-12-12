import Delaunator from 'delaunator'
import {sleeveOffset} from '../../engine/brass/bore-map'
import {Forms,full} from './forms'
import {V,Y,vec} from './space'
import {openings,center} from '../../engine/brass/layout'
import spec from '../../engine/brass/ports.json'

const R=spec.radius,outer=R+sleeveOffset,inner=R+.021
const bottom=-73,top=-19,segments=96,edges=64
export const socket=(id:number)=>({center:vec(center(id)),radius:R,sleeve:outer})
type Node=[number,number]
const polar=(angle:number,y:number,r:number)=>V(r*Math.cos(angle),y,-r*Math.sin(angle))
// Unroll the sleeve onto a plane. Each of the four ports on a casing is a
// circular window in this plane, as on the piston and in Valve::overlap.
// Pick a seam clear of every port. The lips of both faces share vertices
// with the bore, which also makes the reveal useful from the rear.
export function casing(id:number,r:number){
 const o=new Forms(),c=center(id)
 const angles=openings[id].map(([x,y,z])=>Math.atan2(c[2]-z,x-c[0]))
 let start=0,clearance=0
 for(let i=0;i<segments;i++){
   const a=i*full/segments
   const clear=R*Math.min(...angles.map(b=>Math.acos(Math.cos(b-a))))
   if(clear>clearance){start=a;clearance=clear}
 }
 if(clearance<r)throw Error('Casing needs two seams')
 const holes=angles.map((a,j):Node=>[R*((a-start+2*full)%full),openings[id][j][1]-c[1]])
 const positions:Node[]=[]
 for(let i=0;i<=segments;i++){
    const x=R*full*i/segments
    positions.push([x,bottom],[x,top])
    for(let y=bottom+.96;y<top-.64;y+=.96)
       if(holes.every(([a,b])=>Math.hypot(a-x,b-y)>r+.17))positions.push([x,y])
 }
 for(const [x,y] of holes){
   const base=o.count
   for(const radius of [outer,inner]){
      for(let j=0;j<edges;j++){
         const phi=j*full/edges,u=Math.cos(phi),v=Math.sin(phi)
         const a=x+r*u,b=y+r*v,angle=start+a/R
         if(radius===inner)positions.push([a,b])
         const n=V(Math.sin(angle)*u,-v*radius/R,Math.cos(angle)*u).normalize()
         o.vertex(polar(angle,b,radius),n,7,j/edges,b,radius)
      }
   }
   o.strip(base,base+edges,edges)
 }
 const triangles=Delaunator.from(positions).triangles
 for(const radius of [outer,inner]){
   const base=o.count,sign=radius===outer?1:-1
   for(const [x,y] of positions){
      const a=start+x/R
      o.vertex(polar(a,y,radius),polar(a,0,sign),radius===outer?0:7,a/full,y,radius)
   }
   for(let i=0;i<triangles.length;i+=3){
      const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
      const p=positions[a],q=positions[b],s=positions[c]
      const x=(p[0]+q[0]+s[0])/3,y=(p[1]+q[1]+s[1])/3
      if(holes.some(([u,v])=>Math.hypot(x-u,y-v)<r-.01))continue
      const cross=(q[0]-p[0])*(s[1]-p[1])-(q[1]-p[1])*(s[0]-p[0])
      if(sign*cross>0)o.I.push(base+a,base+b,base+c)
      else o.I.push(base+a,base+c,base+b)
   }
 }
 o.turn(V(),Y,[[bottom,inner],[-89.38,inner],[-89.4,10.46],[-89.18,10.8],[bottom,outer]],0,segments)
 o.turn(V(),Y,[[top,outer],[-18.56,10.78],[-18.21,10.44],[-17.96,10.15],[-17.52,10.16],[13.62,10.16],[13.84,10.05],[13.85,inner],[top,inner]],0,segments)
 return o
}
