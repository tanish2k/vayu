import type {Mute} from '../session'
import type {Drive,RadiationMap} from './map'
import profiles from './inserts.json'

const history=576
const modes=48
const width=2*modes
const direct=448
const lead=320
const rounded=Math.fround

// An observation of the oscillating air, with no path back to the sound
// thread. Start 6 ms before the inspected instant, then advance each
// conjugate pair with exactly the same delayed input as Bell::Cavity.
export class Chamber{
  readonly samples=direct+width
  readonly extra:number
  private area:Float32Array
  private poles:Float32Array
  private past=new Float32Array((history+1)*width)
  private frame=new Float32Array(this.samples)
  private previous?:Float32Array
  private walls:number[][][]
  constructor(buffer:ArrayBuffer,kind:Mute){
     const height=new Uint32Array(buffer,12,1)[0]+1
     this.extra=(width+height)*4
     this.area=new Float32Array(buffer,buffer.byteLength-this.extra,height)
     this.poles=new Float32Array(buffer,buffer.byteLength-width*4,width)
     this.walls=kind==='harmon'?[profiles.harmon,[[-40,15.5],[-40,27],[-26,27],[-26,19.2]]]:
        kind==='straight'?[profiles.straight]:[profiles.straight,profiles.cup]
  }
  ready(m:Drive){
     if(m.incident.length!==1024||m.ringing?.length!==width)return false
     if(this.previous===m.ringing)return true
     this.previous=m.ringing
     const {past:h,poles:z}=this
     h.set(m.ringing,history*width)
     for(let j=history-1;j>=0;j--){
        const t=j*width,prev=t+width,v=m.incident[j+lead]
        for(let k=0;k<modes;k++){
           const a=z[k],b=z[k+modes],x=h[prev+k],y=h[prev+k+modes]
           h[t+k]=rounded(rounded(a*x)-rounded(b*y))+v
           h[t+k+modes]=rounded(b*x)+rounded(a*y)
        }
     }
     return true
  }
  at(m:Drive,delay:number){
     this.frame.set(m.incident.subarray(delay,delay+direct))
     this.frame.set(this.past.subarray(delay*width,(delay+1)*width),direct)
     return this.frame
  }
  history(m:Drive,weights:Float32Array){
     const samples=new Float32Array(history+1)
     for(let i=0;i<=history;i++){
        let x=0
        for(let j=0;j<direct;j++)x+=weights[j]*m.incident[i+j]
        for(let j=0;j<width;j++)x+=weights[direct+j]*this.past[width*i+j]
        samples[history-i]=x
     }
     return samples
  }
  disk(field:RadiationMap){
     // The rim can contain two disjoint openings. Use the quadrature
     // derived from the actual triangles, excluding metal and cork.
     let sum=0,pressure=0,flow=0,power=0
     for(let j=0;j<this.area.length;j++){
        const i=j*field.width+field.up
        const a=this.area[j],p=field.pressure[i],u=field.axial[i]
        sum+=a;pressure+=p*a;flow+=u*a;power+=p*u*a
     }
     return {pressure:pressure/sum,flow:flow*1000,power}
  }
  solid(z:number,r:number){
     for(const wall of this.walls){
        let inside=false
        for(let i=0,j=wall.length-1;i<wall.length;j=i++){
           const [x,y]=wall[j],[u,v]=wall[i]
           if((x>z)!==(u>z)&&r<y+(v-y)*(z-x)/(u-x))inside=!inside
        }
        if(inside)return true
     }
     return false
  }
  private crosses(z:number,r:number,dz:number,dr:number){
     for(const wall of this.walls){
        for(let i=0,j=wall.length-1;i<wall.length;j=i++){
           const [x,y]=wall[j],[u,v]=wall[i]
           const det=dz*(v-y)-dr*(u-x)
           if(Math.abs(det)<1e-10)continue
           const a=((x-z)*(v-y)-(y-r)*(u-x))/det
           const b=((x-z)*dr-(y-r)*dz)/det
           if(a>0&&a<1&&b>=0&&b<=1)return true
        }
     }
     return false
  }
  // Allow an entire velocity arrow to rotate about its centre without
  // pointing through either face of a thin, oblique metal wall.
  clear(z:number,r:number,margin:number){
     if(this.solid(z,r))return false
     for(const wall of this.walls){
        for(let i=0,j=wall.length-1;i<wall.length;j=i++){
           const [x,y]=wall[j],[u,v]=wall[i]
           const dx=u-x,dy=v-y
           const f=Math.min(1,Math.max(0,((z-x)*dx+(r-y)*dy)/(dx*dx+dy*dy)))
           if(Math.hypot(x+f*dx-z,y+f*dy-r)<margin)return false
        }
     }
     return true
  }
  // Do not interpolate through the wall of a mute. A probe in a solid or
  // a gap narrower than the available observation grid has no reading.
  weights(field:RadiationMap,z:number,r:number,i:number,j:number,f:number,g:number){
     if(this.solid(z,r))return null
     const w=[(1-f)*(1-g),f*(1-g),(1-f)*g,f*g]
     let sum=0
     for(let k=0;k<4;k++){
        const col=i+k%2,h=field.position(col),s=field.radii[col]*field.fraction(j+(k>>1))
        if(this.solid(h,s)||this.crosses(z,r,h-z,s-r))w[k]=0
        sum+=w[k]
     }
     return sum>1e-7?w.map(x=>x/sum):null
  }
}
