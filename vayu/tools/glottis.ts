import {ShaderMaterial,ShapeUtils,Vector2,Vector3} from 'three'
import {Simulation,across,GlottalOpening} from '../../engine/library'
import {AirField} from '../stage/airfield'
import {Throat} from '../stage/throat'
import {figure} from '../stage/player'
import {V} from '../stage/space'
import {Duct} from '../stage/duct'

function check(value:boolean){if(!value)throw Error("Glottal mesh test failed")}
const sim=await Simulation.create({automatic:false,seed:3751})
const player=await figure(new ShaderMaterial())
const air=new AirField(),t=new Throat(air)
let error=0,contact=0,samples=0,missed=0,pose=0
const sites:Record<number,number>={}
const ring=(d:Duct,j:number,k:number)=>V().fromBufferAttribute(d.geometry.attributes.position,j*d.sides+k)
const opening=new GlottalOpening()
const inside=(p:Vector2,path:Vector2[])=>{
   let contained=false
   for(let j=0;j<path.length;j++){
      const a=path[j],b=path[(j+1)%path.length]
      if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)contained=!contained
   }
   return contained
}
const {duct:d,stream:q,folds:g}=t
const animate=(frames:number,area?:number)=>{
   const s=sim.render(frames).state
   if(area!==undefined)s.throat=area
   player.update(s);air.update(s,.02);t.update(s,player,.02,1,0,0,1)
   const n=d.sides
   for(let j=36;j<=44;j++){
      const o=d.points[j]
      const right=ring(d,j,0).sub(ring(d,j,n/2)).normalize()
      const front=ring(d,j,n/4).sub(ring(d,j,3*n/4)).normalize()
      const project=(v:Vector3)=>{
         v.sub(o)
         return new Vector2(v.dot(right),v.dot(front))
      }
      const path=Array.from({length:n},(_,k)=>project(ring(d,j,k)))
      for(let k=0;k<q.sides;k++){
         const p=project(ring(q,j,k))
         if(!inside(p,path)){missed++;sites[j]=(sites[j]||0)+1}
         samples++
      }
      if(j===40)error=Math.max(error,Math.abs(ShapeUtils.area(path)-across(s,'glottis').area))
   }
   for(let j=0;j<n;j++){
      const index=g.body.geometry.attributes.position
      const b=g.sleeve.mesh.geometry.attributes.position
      const p=V().fromBufferAttribute(index,n*8+j)
      const z=V().fromBufferAttribute(b,n*38*5+j)
      contact=Math.max(contact,p.distanceTo(ring(d,40,j)),z.distanceTo(V().fromBufferAttribute(index,j)))
   }
   for(const m of [g.sleeve.mesh,g.body]){
      for(const k of ['normal','position'])check(m.geometry.attributes[k].array.every(Number.isFinite))
   }
   pose++
}
for(const h of [{effort:.17},{effort:.88},{effort:.58,tension:.68},{effort:0,inhale:1},{inhale:0,effort:.33}]){
   sim.motor(h)
   for(let n=0;n<20;n++)animate(960)
}
for(let mm=13;mm<=280;mm+=3){
   const a=opening.fit(mm)
   const path=Array.from(a.lateral,(x,i)=>new Vector2(x,a.anterior[i]))
   check(Math.abs(ShapeUtils.area(path)-mm)<1e-10)
   animate(128,mm)
}
console.log({pose,mm2:error,separation:contact,samples,missed,sites})
check(contact<.0001&&error<.001)
check(missed===0)
