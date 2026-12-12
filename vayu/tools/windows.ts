import {Group,ShapeUtils,ShaderMaterial,Vector2,Vector3} from 'three'
import spec from '../../engine/brass/ports.json'
import {uncovered} from '../../engine/brass/windows'
import {Channels,sides} from '../stage/channels'
import {V,Y,diff,range,clamp,plane,mix} from '../stage/space'
import {setup} from '../stage/bore'
import {valveCenter,stroke} from '../stage/pistons'
const channels=new Channels(new Group(),new ShaderMaterial())
const g=channels.mesh.geometry
const position=g.getAttribute('position')
const n=sides
const R=spec.radius,mm=setup.radius
let worst=0,leak=0,angle=0,centre=0,count=0,gap=0,intError=0,arcError=0,penetration=0
let details={}
const limits:Record<string,number>={}
for(let step=0;step<=100;step++){
  const pos=[step*.01,1-step*.01,step*.01]
  channels.update(pos)
  const cache=new Map<Vector3,Vector3[]>()
  for(const run of channels.runs){
     const {from,to,start,stop,i,bypass,moving}=run
     const c=valveCenter(i)
     const dy=stroke*(Number(bypass)-pos[i])
     const target=uncovered(mm,dy)
     const read=(ix:number)=>V().fromBufferAttribute(position,ix)
     for(const startEnd of [true,false]){
        const port=startEnd?start:stop
        const offset=startEnd?from:to-n
        const radial=diff(port,c).setY(0).normalize()
        const tangent=plane(Y,radial)
        const ring=Array.from({length:n},(_,k)=>read(offset+k))
        if(bypass&&target){
           if(cache.has(port)){
              const a=cache.get(port)!
              for(const p of ring)gap=Math.max(gap,Math.min(...a.map(b=>p.distanceTo(b))))
           }else cache.set(port,ring)
        }
        const path=ring.map(p=>{
           const q=diff(p,c)
           const a=Math.atan2(q.dot(tangent),q.dot(radial))*R,b=p.y-port.y
           if(target)arcError=Math.max(arcError,Math.abs(Math.hypot(q.x,q.z)-R))
           if(target){
              const lo=Math.hypot(a,b),hi=Math.hypot(a,b-dy)
              leak=Math.max(leak,lo-mm,hi-mm)
              angle=Math.max(angle,Math.min(Math.abs(lo-mm),Math.abs(hi-mm)))
           }
           return new Vector2(a,b)
        })
        count++
        const poly=Math.abs(ShapeUtils.area(path))
        const mid=path.reduce((a,b)=>a.add(b),new Vector2()).multiplyScalar(1/n)
        centre=Math.max(centre,Math.hypot(mid.x,mid.y-(moving?dy-clamp(dy*.5,-mm,mm):clamp(dy*.5,-mm,mm))))
        worst=Math.max(worst,Math.abs(poly-target)/(mm*mm*Math.PI))
        if(Math.abs(poly-target)>.27)throw Error('Bad window at '+step+' '+i+' '+poly+' '+target)
     }
     if(!moving)continue
     // Evaluate the continuous drill field used to machine the spool.
     // The animated stream should remain inside its own passage.
     const line=diff(stop,start)
     const inside=(p:Vector3)=>{
         p.y-=dy
         const polar=Math.hypot(p.x-c.x,p.z-c.z)
         const bore=(f:Vector3)=>{
            const tmp=diff(p,c),a=diff(f,c)
            const arc=R*Math.atan2(tmp.x*a.z-tmp.z*a.x,tmp.x*a.x+tmp.z*a.z)
            return Math.hypot(arc,p.y-f.y)
         }
         const a=diff(p,start),t=clamp(line.dot(a)/line.lengthSq())
         const tube=a.addScaledVector(line,-t).length()
         const x=mix(tube,Math.min(bore(start),bore(stop)),range(polar,R-3.7,R-.48))-mm
         return {x,polar,t}
     }
     for(let j=from+n;j<to-n;j++){
        const p=read(j)
        const {x,polar,t}=inside(p)
        intError=Math.max(intError,polar-R)
        if(x>penetration){
           details={step,i,bypass,t,j:(j-from)/n,p:p.toArray(),x,polar}
           penetration=x
        }
        const name=i+' '+bypass
        limits[name]=Math.max(x,limits[name]||0)
     }
  }
}
console.log({n,worst,angle,arcError,centre,leak,gap,count,intError,penetration,details,limits})
if(!(leak<.0001&&arcError<.0001&&gap<.0001&&centre<.0001&&worst<.0025&&intError<.0001&&penetration<.0001))throw Error('Port surface error')
