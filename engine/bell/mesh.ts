import Delaunator from 'delaunator'
import {verify,along,spun,ordinate,type Meridian} from './meridian.ts'

// Meridional slice in metres. First coordinate points towards the listener.
// The end plane of the bell is z = 0. The last six stations can move.
export const mm=.001
export const step=346.2/96000
export const stations=[99,121,139,150,156,160].map(x=>(x-160)*step)
export const nominal=[9.31,11.01,13.83,17.5,31.66,61.5]
type Point=[number,number]
type Surface=(z:number,r:number)=>boolean
const range=(n:number)=>Array.from({length:n},(_,j)=>j)
const lerp=(a:number,b:number,t:number)=>a+t*(b-a)
function line(a:Point,b:Point,h:number){
 const count=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/h)
 return range(count+1).map(i=>[lerp(a[0],b[0],i/count),lerp(a[1],b[1],i/count)] as Point)
}
export function triangulate(profile=nominal,h=.0024,R=0,wall=.54*mm,turn?:Meridian){
 const drawn=turn?along(verify(turn),h/mm):null
 const shell=drawn?spun(drawn,wall/mm):null
 const radius=(drawn?drawn.map(p=>p[1]):profile).map(r=>r*mm)
 const z=drawn?drawn.map(p=>p[0]*mm):stations
 const end=radius.at(-1)!
 if(profile.length!==6||Math.abs(profile[0]*mm-radius[0])>1e-9||Math.abs(profile[5]*mm-end)>1e-9)throw Error('The wall does not match the propagation ports')
 const diameter=end*2
 R=R||Math.min(.206,Math.max(.087,diameter*.77+.022,Math.max(...radius)*1.18))
 if(!(R< -z[0])||!radius.every(x=>x>=.003&&x<R))throw Error('Bell does not fit the spherical domain')
 const at=(x:number)=>{
  let i=0
  while(i<z.length-2&&x>z[i+1])i++
  return lerp(radius[i],radius[i+1],(x-z[i])/(z[i+1]-z[i]))
 }
 const points:Point[]=[],tri:number[]=[]
 const push=(v:Point[])=>v.map(p=>points.push(p)-1)
 const surface=(a:number,t:number)=>{
  const knots=[a,...z.filter(v=>v>a)]
  return knots.slice(1).flatMap((x,j)=>line([knots[j],at(knots[j])+t],[x,at(x)+t],h).slice(0,-1))
 }
 function fill(boundary:number[],inside:Surface,lo:number,hi:number,span:number){
  const ids=[...boundary]
  // Spatial bins keep the equilateral interior mesh clear of each boundary.
  const bins=new Map<number,Point[]>()
  const bin=(x:number,y:number)=>Math.floor(x/h)*1000+Math.floor(y/h)
  for(const i of ids){
   const p=points[i],b=bin(...p)
   for(let a=-1;a<=1;a++)for(let k=-1;k<=1;k++){
    const q=b+a*1000+k
    if(!bins.has(q))bins.set(q,[])
    bins.get(q)!.push(p)
   }
  }
  const hz=Math.sqrt(.75)*h
  const apart=(.726*h)**2
  for(let i=Math.floor(lo/hz);i<=Math.ceil(hi/hz);i++){
   const x=hz*(i+.5)
   for(let y=h*(.33+.5*(i&1));y<span;y+=h){
    if(!inside(x,y))continue
    const q=bins.get(bin(x,y))
    if(!q||!q.some(p=>(p[0]-x)**2+(p[1]-y)**2<apart))ids.push(points.push([x,y])-1)
   }
  }
  const t=Delaunator.from(ids.map(k=>points[k])).triangles
  for(let i=0;i<t.length;i+=3){
   const a=ids[t[i]],b=ids[t[i+2]],c=ids[t[i+1]]
   const p=points[a],q=points[b],r=points[c]
   const area=(q[0]-p[0])*(r[1]-p[1])-(r[0]-p[0])*(q[1]-p[1])
   if(area>1e-14&&inside((p[0]+q[0]+r[0])/3,(p[1]+q[1]+r[1])/3))tri.push(a,b,c)
  }
 }
 const rim=push(line([0,0],[0,end],h))
 const start=radius[0]
 const inlet=push(line([z[0],0],[z[0],start],Math.min(.499*start,h)))
 const bore=push(drawn?drawn.slice(1,-1).map(([x,r])=>[x*mm,r*mm] as Point):surface(z[0],0).slice(1))
 const axis=push(line([z[0],0],[0,0],h).slice(1,-1))
 fill([...rim,...inlet,...bore,...axis],(x,y)=>x<0&&x>z[0]&&y>0&&y<at(x),z[0],0,Math.max(...radius))

 const outside=(x:number)=>shell?ordinate(shell,x/mm)*mm:at(x)+wall
 let lo=-R,hi=0
 for(let i=0;i<54;i++){
  const x=(lo+hi)/2
  if(x*x+outside(x)**2>R*R)lo=x
  else hi=x
 }
 const tail=(lo+hi)/2
 const half=Math.ceil(R*Math.PI/(2*h)),last=Math.acos(tail/R)
 const theta=range(2*half+1).map(i=>i<half?i*Math.PI/(2*half):lerp(Math.PI/2,last,(i-half)/half))
 const dome=push(theta.map(t=>[R*Math.cos(t),R*Math.sin(t)]))
 points[dome[half]]=[0,R]
 const outer=push(shell?along(shell,h/mm,tail/mm).slice(1).map(([x,r])=>[x*mm,r*mm] as Point):[...surface(tail,wall).slice(1),[0,end+wall] as Point])
 const ahead=push(line([0,0],[R,0],h).slice(1,-1))
 const divider=push(line([0,end+wall],[0,R],h).slice(1,-1))
 fill([...dome.slice(half),...outer,...divider],(x,y)=>x<0&&x*x+y*y<R*R&&y>outside(x),-R,0,R)
 fill([...rim,...dome.slice(0,half+1),outer[outer.length-1],...divider,...ahead],(x,y)=>x>0&&x*x+y*y<R*R&&y>0,0,R,R)
 // Check every boundary edge. Adjacent triangles traverse a shared edge
 // in opposite directions. No leaks or disconnected interior vertices.
 const border=[...inlet,...bore,rim[rim.length-1],...outer.slice().reverse(),...dome.slice().reverse(),...ahead.reverse(),rim[0],...axis.slice().reverse()]
 const edges=new Set<number>(),n=points.length
 const visit=(a:number,b:number)=>{
  if(!edges.delete(a*n+b))edges.add(b*n+a)
 }
 for(let i=0;i<tri.length;i+=3){visit(tri[i],tri[i+1]);visit(tri[i+1],tri[i+2]);visit(tri[i+2],tri[i])}
 for(let i=0;i<border.length;i++)visit(border[i],border[(i+1)%border.length])
 if(edges.size||tri.length/3!==2*n-border.length-2)throw Error('A boundary did not close. Edges left '+edges.size)
 return {h,R,points,tri,rim,inlet,dome,theta,axis,drawn}
}
export type Grid=ReturnType<typeof triangulate>
