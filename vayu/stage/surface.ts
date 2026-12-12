import {BufferGeometry,BufferAttribute,DynamicDrawUsage} from 'three'

import {enclose} from './moving'

// One Catmull-Clark step after posing. Keep face and edge adjacency constant.
// A single continuous surface preserves the contour at the wrists and elbows.
export class Surface extends BufferGeometry {
  readonly src:Float32Array
  readonly xyz:Float32Array
  readonly data:Float32Array
  readonly raw:Float32Array
  readonly nrm:Float32Array
  readonly edges:Int32Array
  readonly weight:Float32Array
  readonly index4:Uint32Array
  constructor(readonly count:number,readonly face:Uint16Array){
    super()
    const E:number[]=[],Q:number[]=[]
    const intern=new Map<number,number>()
    const nf=face.length>>2,offset=count+nf
    function edge(a:number,b:number,f:number){
      const key=a<b?a*count+b:b*count+a
      let e=intern.get(key)
      if(e===undefined){e=E.length;intern.set(key,e);E.push(a,b,f,f)}
      else E[e+3]=f
      return offset+(e>>2)
    }
    const edgeOf=[0,0,0,0]
    for(let i=0;i<face.length;i+=4){
      const f=count+(i>>2)
      for(let j=0;j<4;j++)edgeOf[j]=edge(face[i+j],face[i+((j+1)&3)],f)
      for(let j=0;j<4;j++)Q.push(face[i+j],edgeOf[j],f,edgeOf[(j+3)&3])
    }
    const nv=offset+intern.size
    const triangles=new Uint16Array(Q.length/4*6)
    if(nv>=65536)throw Error('Figure surface exceeds index capacity')
    for(let i=0,j=0;i<Q.length;i+=4){
      const [a,b,c,d]=[Q[i],Q[i+1],Q[i+2],Q[i+3]]
      triangles[j++]=a;triangles[j++]=b;triangles[j++]=c
      triangles[j++]=c;triangles[j++]=d;triangles[j++]=a
    }
    this.edges=Int32Array.from(E)
    this.index4=Uint32Array.from(Q)
    const degree=new Uint16Array(count)
    for(const a of face)degree[a]++
    this.weight=Float32Array.from(degree,n=>1/Math.max(1,n))
    for(let i=0;i<E.length;i+=4)if(E[i+2]===E[i+3])this.weight[E[i]]=this.weight[E[i+1]]=0
    this.src=new Float32Array(count*3)
    this.xyz=new Float32Array(nv*3)
    this.nrm=new Float32Array(nv*3)
    this.data=new Float32Array(nv*3)
    this.raw=new Float32Array(count*3)
    this.setIndex(new BufferAttribute(triangles,1))
    this.setAttribute('position',new BufferAttribute(this.xyz,3).setUsage(DynamicDrawUsage))
    this.setAttribute('normal',new BufferAttribute(this.nrm,3).setUsage(DynamicDrawUsage))
    this.setAttribute('rest',new BufferAttribute(this.data,3))
  }
  refine(src:Float32Array,out:Float32Array){
    const {count,face,edges,weight}=this
    out.fill(0,0,3*count)
    let k=count*3
    for(let i=0;i<face.length;i+=4,k+=3){
      let a=3*face[i],b=3*face[i+1],c=3*face[i+2],d=3*face[i+3]
      for(let j=0;j<3;j++){
        const f=(src[a]+src[b]+src[c]+src[d])*.25
        out[k+j]=f
        out[a++]+=f;out[b++]+=f;out[c++]+=f;out[d++]+=f
      }
    }
    for(let i=0;i<edges.length;i+=4,k+=3){
      let a=3*edges[i],b=3*edges[i+1],c=3*edges[i+2],d=3*edges[i+3]
      for(let j=0;j<3;j++){
        const m=src[a]+src[b]
        out[k+j]=.25*(m+out[c++]+out[d++])
        out[a++]+=m;out[b++]+=m
      }
    }
    for(let i=0,k=0;i<count;i++){
      const a=weight[i],b=a*a,c=1-3*a
      for(let j=0;j<3;j++,k++)out[k]=b*out[k]+c*src[k]
    }
  }
  update(afterRefine?:(p:Float32Array)=>void){
    const {src,xyz:p,nrm:n,index4:q}=this
    this.refine(src,p)
    afterRefine?.(p)
    n.fill(0)
    for(let i=0;i<q.length;i+=4){
      let a=3*q[i],b=3*q[i+1],c=3*q[i+2],d=3*q[i+3]
      const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2]
      const u=p[d]-p[b],v=p[d+1]-p[b+1],w=p[d+2]-p[b+2]
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
      n[a++]+=nx;n[b++]+=nx;n[c++]+=nx;n[d++]+=nx
      n[a++]+=ny;n[b++]+=ny;n[c++]+=ny;n[d++]+=ny
      n[a]+=nz;n[b]+=nz;n[c]+=nz;n[d]+=nz
    }
    this.attributes.position.needsUpdate=true
    this.attributes.normal.needsUpdate=true
    enclose(this)
  }
}

// A pair of quaternions encodes a rigid transform. Blend before normalising.
// Use the largest weight as the hemisphere reference at each vertex.
export function skin(src:Float32Array,dst:Float32Array,layout:Float32Array,joint:Float64Array){
  for(let i=0,k=0;k<dst.length;i+=11,k+=3){
    let a=0,b=0,c=0,d=0,e=0,f=0,g=0,h=0
    const b0=layout[i+3]*8
    for(let j=0;j<4;j++){
      let v=layout[i+7+j]
      if(!v)break
      const s=layout[i+3+j]*8
      if(j&&(joint[s]*joint[b0]+joint[s+1]*joint[b0+1]+joint[s+2]*joint[b0+2]+joint[s+3]*joint[b0+3])<0)v=-v
      a+=v*joint[s];b+=v*joint[s+1];c+=v*joint[s+2];d+=v*joint[s+3]
      e+=v*joint[s+4];f+=v*joint[s+5];g+=v*joint[s+6];h+=v*joint[s+7]
    }
    const x=src[k],y=src[k+1],z=src[k+2]
    const r=2/(a*a+b*b+c*c+d*d)
    const tx=b*z-c*y+d*x+e,ty=c*x-a*z+d*y+f,tz=a*y-b*x+d*z+g
    dst[k]=x+r*(b*tz-c*ty+d*e-h*a)
    dst[k+1]=y+r*(c*tx-a*tz+d*f-h*b)
    dst[k+2]=z+r*(a*ty-b*tx+d*g-h*c)
  }
}
