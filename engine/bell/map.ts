import {bytesOf} from '../bytes'
import encoded from './field.gz'
import accelerator from '../native/map.wasm'
import type {State} from '../state'
import type {Chamber} from './chamber'
import {mix,clamp} from '../math'

export type LocalSound={
   pressure:number // Pa
   axial:number    // m/s, positive towards the audience
   radial:number   // m/s, positive away from the rotation axis
}
export type DiskSound={
   pressure:number // Pa, area-weighted mean
   flow:number     // L/s
   power:number    // W, instantaneous acoustic power through this disk
}
export type LocalWave={
   rate:number
   axial:Float32Array
   radial:Float32Array
   pressure:Float32Array
}
export type Drive=Pick<State,'incident'|'radiator'>&{ringing?:Float32Array}
let parsed:Promise<ArrayBuffer>|undefined
let simd:Promise<WebAssembly.Module>|undefined
interface Kernel{
 memory:WebAssembly.Memory
 base():number
 project(n:number,k:number,cells:number,inv:number,input:number,weight:number,recent:number,spatial:number,factor:number,local:number):void
}
async function load(){
 const buffer=bytesOf(encoded)
 const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
 return new Response(stream).arrayBuffer()
}

// Solve x=u(1+b-bu) on the increasing branch. This form remains stable
// near zero. The observation grid has more points near the edge.
function inverse(x:number,b:number){
 return 2*x/(1+b+Math.sqrt(Math.max(0,(1+b)*(1+b)-4*b*x)))
}
function dot(u:Int16Array|Float32Array,first:number,x:Float32Array){
 let a=0,b=0,c=0,d=0
 for(let k=0;k<x.length;k+=4){
    a+=u[first+k]*x[k]
    b+=u[first+k+1]*x[k+1]
    c+=u[first+k+2]*x[k+2]
    d+=u[first+k+3]*x[k+3]
 }
 return (a+b)+(c+d)
}

// A reduced basis of *observations*, separate from the real-time load.
// The impulse response, wall, time origin and acoustic constants must all
// correspond to the receiving bell. Refuse unrecognised loads.
export class RadiationMap{
 static async open(){
    const [bytes,module]=await Promise.all([parsed??=load(),
       simd??=WebAssembly.compile(bytesOf(accelerator))])
    return new RadiationMap(bytes,1,module)
 }
 static async insert(bytes:ArrayBuffer,id:number,chamber:Chamber){
    const module=await (simd??=WebAssembly.compile(bytesOf(accelerator)))
    return new RadiationMap(bytes,id,module,chamber)
 }
 readonly up:number
 readonly down:number
 readonly radial:number
 readonly width:number
 readonly height:number
 readonly z0:number
 readonly far:number
 readonly densitySpeed:number
 readonly axialBias:number
 readonly radialBias:number
 readonly radii:Float32Array
 readonly pressure:Float32Array
 readonly axial:Float32Array
 readonly outward:Float32Array
 private readonly local:Float32Array
 private readonly recent:Float32Array
 private readonly weight:Float32Array
 private readonly factor:Float32Array
 private readonly spatial:Int16Array
 private readonly knots:Float64Array
 private readonly accelerate?: (v:Float32Array)=>void
 valid=false
 constructor(buffer:ArrayBuffer,readonly id:number,projector?:WebAssembly.Module,readonly chamber?:Chamber){
   const [version,up,down,rad,k,n]=new Uint32Array(buffer,0,6)
   const w=up+down+1,h=rad+1,l=w*h
   if(version!==(chamber?2:1)||id<1||!Number.isInteger(id)||k%4||k===0||n!==(chamber?.samples??448)||up<1||down<1||rad<2||
      buffer.byteLength!==40+4*(w+1+k*n+3*l)+6*l*k+(chamber?.extra??0))throw Error('Invalid radiation observations')
   const [zc,a,b,half]=new Float32Array(buffer,24,4)
   const z0=new Float32Array(buffer,40+w*4,1)[0]
   if(!(zc>0&&zc<2000&&a>0&&a<1&&b>0&&b<1&&half>0&&z0<0))throw Error('Invalid field coordinates')
   this.densitySpeed=zc
   this.axialBias=a;this.radialBias=b
   this.z0=z0;this.far=2*half
   this.up=up;this.down=down;this.radial=rad
   this.width=w;this.height=h
   this.radii=new Float32Array(buffer,40,w)
   const start=40+4*(w+1)
   this.recent=new Float32Array(buffer,start,n*k)
   this.factor=new Float32Array(buffer,start+4*n*k,3*l)
   this.spatial=new Int16Array(buffer,start+4*(n*k+3*l),3*l*k)
   this.weight=new Float32Array(k)
   if(projector&&k%16===0&&n%16===0){
      const wasm=new WebAssembly.Instance(projector).exports as unknown as Kernel
      const base=wasm.base()
      const input=base+buffer.byteLength
      const wt=input+4*n
      const at=wt+4*k
      const add=Math.ceil((at+12*l-wasm.memory.buffer.byteLength)/65536)
      if(add>0)wasm.memory.grow(add)
      const heap=wasm.memory.buffer
      new Uint8Array(heap,base,buffer.byteLength).set(new Uint8Array(buffer))
      const src=new Float32Array(heap,input,n)
      this.local=new Float32Array(heap,at,3*l)
      const factors=base+start+4*n*k
      this.accelerate=v=>{
         src.set(v)
         wasm.project(n,k,l,1/zc,input,wt,base+start,factors+12*l,factors,at)
      }
   }else this.local=new Float32Array(3*l)
   this.pressure=this.local.subarray(0,l)
   this.axial=this.local.subarray(l,2*l)
   this.outward=this.local.subarray(2*l)
   this.knots=Float64Array.from({length:h},(_,i)=>this.fraction(i))
 }
 // A point has row-major index j * width + i, with axial station i
 // and radial station j. Distances are millimetres from the bell rim.
 position(i:number){
   const u=i/this.up,v=(i-this.up)/this.down
   return v>0?.5*this.far*v*(1+v):this.z0*(1-u)*(1-this.axialBias*u)
 }
 fraction(j:number){
   const q=j/this.radial
   return q*(1+this.radialBias*(1-q))
 }
 column(z:number){
   return z>0?this.up+.5*this.down*(Math.sqrt(1+8*z/this.far)-1):
     this.up*inverse(1-z/this.z0,this.axialBias)
 }
 radius(z:number){
   const i=clamp(this.column(z),0,this.width-1),k=Math.min(Math.floor(i),this.width-2)
   return mix(this.radii[k],this.radii[k+1],i-k)
 }
 update(m:Drive,delay=0){
   if(m.radiator!==this.id||delay<0||!Number.isInteger(delay)||delay+448>m.incident.length||
      this.chamber&&!this.chamber.ready(m)){
       if(this.valid)this.local.fill(0)
       return this.valid=false
   }
   const input=this.chamber?.at(m,delay)??m.incident.subarray(delay,delay+448)
   if(this.accelerate){
      this.accelerate(input)
      return this.valid=true
   }
   const {recent,weight,spatial,factor,local}=this
   for(let i=0;i<weight.length;i++)weight[i]=dot(recent,i*input.length,input)
   const inv=1/this.densitySpeed
   for(let i=0,j=0;i<local.length;i++,j+=weight.length)
      local[i]=factor[i]*dot(spatial,j,weight)*(i<this.pressure.length?1:inv)
   return this.valid=true
 }
 private patch(z:number,r:number){
   if(!(z>=this.z0&&z<=this.far&&r>=0))return null
   const R=this.radius(z)
   if(r>R)return null
   const x=this.column(z),y=this.radial*inverse(r/R,this.radialBias)
   const i=Math.min(Math.floor(x),this.width-2),j=Math.min(Math.floor(y),this.radial-1)
   const a=j*this.width+i,b=a+this.width
   const f=x-i,g=y-j
   const weights=this.chamber?.weights(this,z,r,i,j,f,g)
   if(weights===null)return null
   return {a,b,f,g,weights}
 }
 at(z:number,r:number):LocalSound|null{
   const q=this.patch(z,r)
   if(!this.valid||!q)return null
   const {a,b,f,g,weights:w}=q
   const read=(h:Float32Array)=>w?w[0]*h[a]+w[1]*h[a+1]+w[2]*h[b]+w[3]*h[b+1]:
      mix(mix(h[a],h[a+1],f),mix(h[b],h[b+1],f),g)
   return {pressure:read(this.pressure),axial:read(this.axial),radial:read(this.outward)}
 }
 // Collapse the four nodal impulse responses once. The coefficient
 // history can be inspected at 96 kHz even between two graphics frames.
 // This returns a chronological record, with the present sample last.
 history(m:Drive,z:number,r:number):LocalWave|null{
   const q=this.patch(z,r),n=m.incident.length-448+1
   if(m.radiator!==this.id||n<1||!q||this.chamber&&!this.chamber.ready(m))return null
   const {a,b,f,g,weights:w}=q
   const k=this.weight.length,l=this.pressure.length
   const read=(offset:number,inv:number)=>{
      const size=this.chamber?.samples??448
      const fir=new Float32Array(size)
      const h=(index:number,j:number)=>this.spatial[(index+offset)*k+j]*this.factor[index+offset]
      for(let j=0;j<k;j++){
         const t=inv*(w?w[0]*h(a,j)+w[1]*h(a+1,j)+w[2]*h(b,j)+w[3]*h(b+1,j):
            mix(mix(h(a,j),h(a+1,j),f),mix(h(b,j),h(b+1,j),f),g))
         for(let i=0;i<size;i++)fir[i]+=t*this.recent[size*j+i]
      }
      if(this.chamber)return this.chamber.history(m,fir)
      const samples=new Float32Array(n)
      for(let j=0;j<n;j++)samples[n-1-j]=dot(m.incident,j,fir)
      return samples
   }
   return {pressure:read(0,1),axial:read(l,1/this.densitySpeed),radial:read(2*l,1/this.densitySpeed),rate:96000}
 }
 disk(i=this.up):DiskSound|null{
   if(!this.valid||!Number.isInteger(i)||i<0||i>=this.width)return null
   // In a chamber, only the rim has an integrated weak traction. A
   // circular disk elsewhere can cross multiple solid inner surfaces.
   if(this.chamber)return i===this.up?this.chamber.disk(this):null
   const area=Math.PI*(this.radii[i]*.001)**2
   let pressure=0,flow=0,power=0
   for(let j=0;j<this.radial;j++){
      const a=this.knots[j],b=this.knots[j+1]
      const k=j*this.width+i,l=k+this.width
      const p=this.pressure[k],q=this.pressure[l],u=this.axial[k],v=this.axial[l]
      const t=(b-a)/3
      pressure+=t*((2*a+b)*p+(2*b+a)*q)
      flow+=t*((2*a+b)*u+(2*b+a)*v)
      // The exact integral of a linear pressure times a linear
      // velocity times radius. Endpoint trapezoids lose the cross term.
      power+=t*.5*((3*a+b)*p*u+(a+3*b)*q*v+(a+b)*(p*v+q*u))
   }
   return {pressure,flow:flow*area*1000,power:power*area}
 }
}
