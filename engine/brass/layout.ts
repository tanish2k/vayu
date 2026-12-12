// Axial distances in millimetres, in the coordinates of the player.
// No display library, DOM or Web Audio dependencies.
import type {Pose} from '../sound'
import {dx,cupSurface,pipeSurface,lined} from '../geometry'
import {defaultWall} from '../bell/shapes'
import type {Meridian} from '../bell/meridian'
import ports from './ports.json'

export type Point=[number,number,number]
export type Path=Point[]
export type Route={index:number,from:Point,to:Point,through:Path,loop:Path,slide:Path,turn:Point,extension:number,link:Path,offset:number,radius:number}
export const center=(i:number):Point=>[210+24*i,0,-20]
export const stroke=ports.stroke
const shift=(p:Point,k:number,x:number):Point=>{
 const q:Point=[...p];q[k]=x;return q
}
export const openings:Path[]=ports.points.map((set,i)=>set.map(p=>p.map((x,j)=>x+center(i)[j]) as Point))
export const difference=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export function distance(a:Point,b:Point){
 return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
}
export function length(line:Path){
 let l=0
 for(let i=1;i<line.length;i++)l+=distance(line[i-1],line[i])
 return l
}
// Fit a crook with straight, parallel legs and tangent bends. Its centre
// follows from the required acoustic length and the two fixed openings.
// Correct for the chord length of the sampled circular bend.
export function turn(a:Point,b:Point,sign:number,k:number,L:number,n=64){
 const mid=a.map((x,i)=>(x+b[i])*.5) as Point
 const d=difference(a,mid);d[k]=0
 const radius=Math.hypot(...d)
 const arc=2*n*radius*Math.sin(Math.PI/(2*n))
 mid[k]+=sign*(L-arc)*.5
 if(Math.min((mid[k]-a[k])*sign,(mid[k]-b[k])*sign)<0)throw RangeError('Crook too short for this spacing')
 const bend:Path=[]
 for(let j=0;j<=n;j++){
    const u=Math.PI*j/n
    const p=mid.map((x,i)=>x+d[i]*Math.cos(u)) as Point
    p[k]+=sign*radius*Math.sin(u)
    bend.push(p)
 }
 return {line:[a,...bend,b],turn:mid,radius}
}
export function overlap(x:number){
 if(x>=1)return 0
 if(x<=0)return 1
 return 2/Math.PI*(Math.acos(x)-x*Math.sqrt(1-x*x))
}
export function openingsAt(fraction:number,span:number){
 return [overlap(span*fraction),overlap(span*(1-fraction))]
}
// Lead away from the angled windows before entering the two long
// parallel legs. This clears the neighbouring bell and tuning ferrules.
export function slideRun(c:Point,d:Point,i:number,L:number){
 const sign=i===0?-1:1
 if(i===1)return {...turn(c,d,sign,2,L),offset:0}
 const leg=(end:Point):Path=>{
    const z=(i===0?-10.32:-30.2)-end[2]
    const span=10
    return Array.from({length:9},(_,j)=>{
        const t=j/8,k=1-t
        return [end[0]+span*(.76+.24*t)*t,end[1],end[2]+z*(1-k*k*k)] as Point
    }).map((s:Point)=>[end[0]+sign*(s[0]-end[0]),s[1],s[2]])
 }
 const a=leg(c),b=leg(d)
 const u=turn(a.at(-1)!,b.at(-1)!,sign,0,L-length(a)-length(b))
 return {...u,line:[...a,...u.line.slice(1,-1),...b.reverse()],offset:a.length-1}
}
export function foldedTrumpet(p:Pose,wall:Meridian|undefined=defaultWall(p)){
 const cup=cupSurface(p),front=pipeSurface(p)
 const shape=wall?[...front.slice(0,-6),...wall.map(([x,r])=>({x:p.length+x,r}))]:front
 const depth=cup.at(-1)!.x
 const total=p.length+depth
 const rim:Point=[0,0,0],bell:Point=[546,17,-40]
 const order=[2,1,0]
 const routes:Route[]=openings.map(([a,b,c,d],i)=>{
   const extension=p['loop'+(i+1)]
   const through=[a,b]
   const L=length(through)+extension-distance(a,c)-distance(d,b)
   const u=slideRun(c,d,i,L)
   return {index:i,from:a,to:b,through,loop:[a,...u.line,b],slide:u.line,turn:u.turn,extension,offset:u.offset,radius:u.radius,
           link:i>0?[b,openings[i-1][0]]:[]}
 })
 const block=order.reduce((total,i)=>total+length(routes[i].through)+length(routes[i].link),0)
 // The last 160 mesh steps terminate at the lip of the bell.
 // The station parameter uses the reference block in Horn::reference.
 // The assembly itself uses the actual lengths of the drilled passages.
 const entrance=lined(p)?80:60
 const post=Math.max(0,p.length-(entrance+181)*dx-40)*(1-p.station)
 const before=p.length-(entrance+160)*dx-block-post
 const rear=turn(routes[0].to,bell,-1,0,160*dx+post)
 const main=turn(rim,routes[2].from,1,0,total-block-length(rear.line))
 const size=(press:number[])=>total+routes.reduce((x,r)=>x+(press[r.index]?r.extension:0),0)
 function path(press:number[]):Path{
    const line=[...main.line]
    for(const j of order){
       const v=routes[j]
       line.push(...(press[j]?v.loop:v.through).slice(1),...v.link.slice(1))
    }
    line.push(...rear.line.slice(1))
    return line
 }
 return {rim,cup,shape,wall,radius:p.radius,depth,total,bell,order,routes,main,rear,block,before,post,entrance,size,path}
}
