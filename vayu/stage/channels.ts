import {BufferAttribute,DynamicDrawUsage,Float32BufferAttribute,Group,ShaderMaterial,Mesh,Vector3} from 'three'
import {lensPoint} from '../../engine/brass/windows'
import {BoreMap} from '../../engine/brass/bore-map'
import spec from '../../engine/brass/ports.json'
import {normals} from './moving'
import {Y,V,Q,diff,range,clamp,plane} from './space'
import {valveCenter,stroke,holes} from './pistons'
import {slides,network,setup,length} from './bore'
import {socket} from './casing'
import {Forms,full} from './forms'

// Contact rings on both sides use the overlapping circular windows
// in the unrolled coordinates of the valve. Separate data for each leg.
export const sides=56
const radius=spec.radius
const sleeve=socket(0).sleeve-radius
const depthSteps=5
type End={j:number,port:Vector3,radial:Vector3,tangent:Vector3,offset:number,near:number,x:number,y:number,index:number}
type Run={
  i:number,moving:boolean,bypass:boolean,map?:BoreMap,
  from:number,to:number,ends:End[],start:Vector3,stop:Vector3
}
function subdivide(line:Vector3[],inner:boolean){
   const p=[line[0]]
   for(let i=1;i<line.length;i++){
      const x=line[i-1],y=line[i]
      const len=x.distanceTo(y)
      const f=!inner&&i===1?sleeve/len:0,b=!inner&&i===line.length-1?sleeve/len:0
      const n=Math.ceil(len*(1-b-f)/(inner?.43:2.55))
      if(f)for(let j=1;j<=depthSteps;j++)p.push(x.clone().lerp(y,j*f/depthSteps))
      for(let j=1;j<=n;j++)p.push(x.clone().lerp(y,f+(1-f-b)*j/n))
      if(b)for(let j=1;j<=depthSteps;j++)p.push(x.clone().lerp(y,1-b+b*j/depthSteps))
   }
   return p
}

export class Channels{
  runs:Run[]=[]
  mesh:Mesh
  private p:BufferAttribute
  private cross:number[]=[]
  private last=[-1,-1,-1]
  private frame=new Float64Array(3*sides)
  constructor(parent:Group,mat:ShaderMaterial){
     const o=new Forms(),coordinates:number[]=[]
     const segment=(i:number,line:Vector3[],start:number,count:number,bypass:boolean,moving:boolean)=>{
        const way=subdivide(line,moving)
        const len=length(way),base=o.count
        o.tube(way,4.19,bypass?4:3,sides)
        const ends:End[]=[]
        const axis=valveCenter(i)
        const startPort=way[0],endPort=way.at(-1)!
        const map=moving?new BoreMap(i,startPort.toArray(),endPort.toArray(),bypass?start===0?1:2:0):undefined
        if(map){
           for(let r=0;r<way.length;r++){
              const {xi,a,y,contact}=map.ring(r/(way.length-1))
              for(let j=0;j<sides;j++){
                 const c=Math.cos(full*j/sides),s=Math.sin(full*j/sides)
                 const width=(1-contact)*.73*map.reach(xi,a,y,c,s,setup.radius)
                 const k=4*(base+r*sides+j)
                 this.cross[k]=xi;this.cross[k+1]=a+width*c
                 this.cross[k+2]=map.base+y+width*s;this.cross[k+3]=contact
              }
           }
        }else for(const last of [false,true]){
           const k=last?way.length-1:0
           const port=way[k],j=last?k-1:1
           const radial=diff(port,axis).setY(0).normalize()
           const tangent=plane(Y,radial)
           const sign=last?-1:1
           const dir=diff(way[j],port).multiplyScalar(last?-1:1).normalize()
           const rot=Q().setFromUnitVectors(dir,radial.clone().multiplyScalar(sign))
           const normal=V().fromArray(o.N,3*(base+k*sides)).applyQuaternion(rot)
           const turn=Math.round(sides*Math.atan2(normal.y,normal.dot(tangent))/full)
           for(let r=k;r>=0&&r<way.length;r+=last?-1:1){
              const d=way[r].distanceTo(port)
              if(d>sleeve+.0001)break
              const amount=clamp(1-d/sleeve)
              const offset=d
              for(let t=0;t<sides;t++){
                 const ix=base+r*sides+t
                 const j=(sides*2+turn+t*sign)%sides
                 const x=Math.cos(full*j/sides)*4.12,y=Math.sin(full*j/sides)*4.12
                 ends.push({j,port,radial,tangent,offset,near:amount,x,y,index:ix})
              }
           }
        }
        for(let k=base;k<o.count;k++){
           const d=o.C[k*4+2]
           const tap=start+count*d/len
           coordinates.push(len,i,tap,range(Math.min(d,len-d),0,3.87))
        }
        this.runs.push({i,moving,bypass,map,from:base,to:o.count,ends,start:startPort,stop:endPort})
     }
     for(const i of network.order){
        const [a,b,c,d]=holes[i]
        segment(i,[a,b],72,7,false,true)
        segment(i,[a,c],0,4,true,true)
        segment(i,slides[i],5,21,true,false)
        segment(i,[d,b],27,4,true,true)
     }
     const mesh=this.mesh=o.mesh(mat,'valve column',parent)
     mesh.renderOrder=7
     this.p=mesh.geometry.attributes.position as BufferAttribute
     this.p.setUsage(DynamicDrawUsage)
     mesh.geometry.setAttribute('run',new Float32BufferAttribute(coordinates,4))
  }
  update(position:number[]){
     let dirty=false
     const out=this.p.array,c=this.cross,f=this.frame
     for(const {i,map,bypass,from,to,ends} of this.runs){
        if(this.last[i]===position[i])continue
        const delta=stroke*(Number(bypass)-position[i])
        const dy=clamp(delta,-2*setup.radius,2*setup.radius)
        dirty=true
        for(let j=0;j<sides;j++){
           const [x,h]=lensPoint(full*j/sides,setup.radius,dy)
           f[3*j]=x
           f[3*j+1]=map?h-dy:h
        }
        if(map){
           for(let m=from;m<to;m++){
              const j=3*((m-from)%sides),k=4*m,t=c[k+3]
              const a=(c[k+1]+t*f[j])/radius
              const x=c[k]*radius*Math.cos(a),w=radius*Math.sin(a)
              out[3*m]=map.center[0]+map.x*x+map.z*w
              out[3*m+1]=c[k+2]+delta+t*f[j+1]
              out[3*m+2]=map.center[2]+map.z*x-map.x*w
           }
           continue
        }
        // A shut slide ends against an intact section of the piston.
        // Put the sealed tip in the 21 micron running clearance. At
        // first overlap the two rings coincide on the contact surface.
        const seated=.012*range(Math.abs(delta)-2*setup.radius,0,.104)
        for(const e of ends){
           const k=3*e.index,j=3*e.j
           const a=e.near
           const angle=(a*f[j]+(1-a)*e.x)/radius
           const reach=radius+e.offset+seated*a
           const shift=reach*Math.cos(angle)-radius,z=reach*Math.sin(angle)
           out[k]=e.port.x+e.radial.x*shift+e.tangent.x*z
           out[k+1]=e.port.y+a*f[j+1]+(1-a)*e.y
           out[k+2]=e.port.z+e.radial.z*shift+e.tangent.z*z
        }
     }
     if(dirty){
        this.p.needsUpdate=true
        normals(this.mesh.geometry)
        for(let i=0;i<3;i++)this.last[i]=position[i]
     }
  }
}
