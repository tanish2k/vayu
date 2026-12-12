// Voxelise the actual high resolution brass surfaces in instrument mm.
// Fit hands against this field, then check the skinned triangles with
// MeshBVH in clearance.ts. This field never enters the audio or runtime.
import {Vector3,Mesh} from 'three'
import {V} from '../stage/space'
import {Trumpet} from '../stage/trumpet'
import {steel} from '../stage/pistons'
import {initial} from '../stage/state'
// @ts-ignore This build-time program runs in Node.
import {writeFileSync} from 'node:fs'

const horn=new Trumpet(await steel())
horn.update(initial());horn.root.updateMatrixWorld(true)
const axis=[0,1,2],origin=[92,-110,-64],stop=[360,44,48],pitch=.5
const size=origin.map((x,i)=>Math.round((stop[i]-x)/pitch)+1)
const [nx,ny,nz]=size
const strides=[ny*nz,nz,1]
const field=new Uint8Array(nx*ny*nz)
type Triple=number[]
function triangle(a:Triple,b:Triple,c:Triple){
   const d0=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1])
   const d1=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])
   const d2=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
   const z=Math.abs(d0)>Math.abs(d1)?(Math.abs(d0)>Math.abs(d2)?0:2):Math.abs(d1)>Math.abs(d2)?1:2
   const x=(z+1)%3,y=(z+2)%3
   const u=b[x]-a[x],v=b[y]-a[y],p=c[x]-a[x],q=c[y]-a[y]
   const det=u*q-v*p
   if(Math.abs(det)<.00001)return
   const x0=Math.max(0,Math.ceil(Math.min(a[x],b[x],c[x]))),x1=Math.min(size[x]-1,Math.floor(Math.max(a[x],b[x],c[x])))
   const y0=Math.max(0,Math.ceil(Math.min(a[y],b[y],c[y]))),y1=Math.min(size[y]-1,Math.floor(Math.max(a[y],b[y],c[y])))
   for(let i=x0;i<=x1;i++)for(let j=y0;j<=y1;j++){
      const h=((i-a[x])*q-(j-a[y])*p)/det,t=(u*(j-a[y])-v*(i-a[x]))/det
      if(h<-.000001||t<-.000001||t+h>1.000001)continue
      const k=Math.round(a[z]+(b[z]-a[z])*h+(c[z]-a[z])*t)
      if(k>=0&&k<size[z])field[i*strides[x]+j*strides[y]+k*strides[z]]=1
   }
}
horn.root.traverse(o=>{
 if(!(o instanceof Mesh)||horn.valves.some(v=>v.button===o||v.spring===o||v.core===o))return
 const g=o.geometry,buf=g.getAttribute('position'),src=g.index!.array
 const vertices=Array.from({length:buf.count},(_,i)=>V().fromBufferAttribute(buf,i).applyMatrix4(o.matrixWorld).toArray().map((x,k)=>(x-origin[k])/pitch))
 for(let i=0;i<src.length;i+=3)triangle(vertices[src[i]],vertices[src[i+1]],vertices[src[i+2]])
})
writeFileSync('build/vayu/grip.bin',field)
writeFileSync('build/vayu/grip.json',JSON.stringify({origin,pitch,size}))
console.log('Collision volume',size,field.reduce((a,b)=>a+b,0),'voxels')
