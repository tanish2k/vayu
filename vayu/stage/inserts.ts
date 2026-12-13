import {Mesh,ShapeUtils,Vector2} from 'three'
import {X,Z,V} from './space'
import {Forms,type Profile} from './forms'
import {end,bellAt,radiusAtExit} from './bore'
import type {Trumpet} from './trumpet'
import {mutes,type Mute} from '../../engine/session'
import {bytesOf} from '../../engine/bytes'
import {RadiationMap} from '../../engine/bell/map'
import {Chamber} from '../../engine/bell/chamber'
import {Radiance} from './radiance'
import type {Column} from './column'
import contours from '../../engine/bell/inserts.json'

// Both sides of each sheet of metal come from the acoustic meridian.
// The normal of a turned surface depends on the direction of traversal.
function sheet(form:Forms,points:number[][],finish:number){
  const center=bellAt(end)
  const path=points.map(([z,r])=>new Vector2(z,r))
  if(!ShapeUtils.isClockWise(path))path.reverse()
  form.turn(center,X,[...path,path[0]].map(p=>[p.x,p.y]) as Profile,finish,112)
  // Close the thin metal surfaces in the longitudinal inspection cut.
  const triangles=ShapeUtils.triangulateShape(path,[])
  for(const sign of [-1,1]){
    const k=form.count
    for(const {x,y} of path)form.vertex(center.clone().add(V(x,y*sign,0)),Z,1,0,x,y)
    for(const [a,b,c] of triangles)form.I.push(k+a,k+(sign>0?b:c),k+(sign>0?c:b))
  }
}
function turn(horn:Trumpet,kind:Mute){
  const f=new Forms()
  if(kind==='harmon'){
     sheet(f,contours.harmon,2)
     const cork=[-40,-38,-35,-31,-28,-26].map(z=>[z,radiusAtExit(end+z)])
     sheet(f,[[-40,15.4],...cork,[-26,19.45]],5)
     f.ring(bellAt(end+42.5),X,55,.45,1,120,8)
     f.ring(bellAt(end+90.5),X,8.56,.81,1,84,12)
  }else{
     sheet(f,contours.straight,kind==='cup'?4:2)
     for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3
        const pad=[-53,-45,-37,-29].map(z=>{
           const r=radiusAtExit(end+z)-1.86
           return bellAt(end+z).add(V(0,r*Math.sin(a),r*Math.cos(a)))
        })
        f.tube(pad,[2.55,2.3,2,2.21],5,14)
     }
     f.ring(bellAt(end+77),X,46.97,.62,1,120,10)
     f.ring(bellAt(end+88.9),X,18,.35,2,84,8)
     if(kind==='cup'){
        sheet(f,contours.cup,0)
        f.ring(bellAt(end+10.9),X,64.3,.93,2,144,12)
        f.ring(bellAt(end+48),X,53.28,.5,1,132,8)
     }
  }
  return f.mesh(horn.flare,kind+' mute',horn.root)
}
async function observe(kind:Mute){
  const data=VAYU_FIELDS[kind]
  let stream:ReadableStream<Uint8Array<ArrayBuffer>>
  if(typeof data==='string')stream=new Blob([bytesOf(data)]).stream()
  else{
     const response=await fetch(data.url,{integrity:data.integrity})
     if(!response.ok||!response.body)throw Error('Missing field')
     stream=response.body
  }
  const bytes=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const map=await RadiationMap.insert(bytes,5+mutes.indexOf(kind),new Chamber(bytes,kind))
  return new Radiance(map)
}
export class Inserts{
  private cache=new Map<Mute,Mesh>()
  private fields=new Map<Mute,Promise<Radiance>>()
  private open:Radiance
  private active?:Mute
  private attempted=-1
  constructor(private horn:Trumpet,private column:Column,private report:(message:string)=>void){
    this.open=column.radiation
  }
  private display(next:Radiance){
    const c=this.column
    if(c.radiation===next)return
    c.root.remove(c.radiation.mesh)
    c.radiation=next
    c.root.add(next.mesh)
  }
  seat(next:Mute|undefined,epoch:number){
    // A new take with the same mute may retry a failed request. Waiting
    // for a transport change avoids requesting it on every display frame.
    if(this.active===next&&(!next||this.fields.has(next)||epoch===this.attempted))return
    this.attempted=epoch
    if(this.active)this.cache.get(this.active)!.visible=false
    if(next){
       if(!this.cache.has(next))this.cache.set(next,turn(this.horn,next))
       this.cache.get(next)!.visible=true
       // Continue playing while the map is loading. A field with a different
       // radiator ID is hidden. A late response cannot replace a newer choice.
       if(!this.fields.has(next))this.fields.set(next,observe(next))
       this.fields.get(next)!.then(field=>{
          if(this.active===next)this.display(field)
       }).catch(()=>{
          this.fields.delete(next)
          if(this.active===next)this.report('Bell field unavailable. Reselect the mute to retry.')
       })
    }else this.display(this.open)
    this.active=next
  }
}
