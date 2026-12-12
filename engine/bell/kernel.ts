// Convert a transient experiment into a bandlimited scattering operator.
// The digital waveguide starts the last stage at station 87. Carry out the
// last 12 samples of narrow-bore propagation before entering the 2D mesh.
// This also leaves room for a zero-phase anti-alias filter at the interface.
import {field,type Field,type FieldEngine} from './field.ts'
import {step,nominal} from './mesh.ts'
export const defaultBell=[7.24,...nominal]
export const N=1024
export const reflections=640
export const length=448
export const angles=25
export const locations=16
export const coefficients=reflections+(angles+locations+2)*length
export const measured=coefficients+(locations+4)*length
const fluxScale=Math.PI*1e-6/(1.176*346.2)
const extended=(f:Field)=>f.stride===107
const pi=Math.PI
const pre=24

// Interleaved real and imaginary parts, unnormalized forward FFT.
export function transform(x:Float64Array,inv=false){
 const n=x.length/2
 for(let i=1,j=0;i<n;i++){
  let k=n>>1
  for(;j&k;k>>=1)j^=k
  j^=k
  if(i<j){
   const a=x[2*i],b=x[2*i+1]
   x[2*i]=x[2*j];x[2*i+1]=x[2*j+1];x[2*j]=a;x[2*j+1]=b
  }
 }
 for(let h=1;h<n;h<<=1){
  const angle=(inv?1:-1)*pi/h
  const wr=Math.cos(angle),wi=Math.sin(angle)
  for(let i=0;i<n;i+=2*h){
   let fr=1,fi=0
   for(let j=i;j<i+h;j++){
    const k=2*j,q=k+2*h
    const a=fr*x[q]-fi*x[q+1],b=fr*x[q+1]+fi*x[q],t=fr
    x[q]=x[k]-a;x[q+1]=x[k+1]-b
    x[k]+=a;x[k+1]+=b
    fr=wr*t-wi*fi;fi=wi*t+wr*fi
   }
  }
 }
 if(inv)for(let i=0;i<x.length;i++)x[i]/=n
}
function fade(x:number){return x<=0?1:x>=1?0:.5+.5*Math.cos(pi*x)}
export function sample(f:Field){
 const {sub,waves,L,ticks,stride}=f
 const channels=L+15+(extended(f)?12:0),count=sub*ticks
 const width=pre*sub
 const filter=lowpass(sub)
 const data=dft(f,channels,width,filter,count)
 return data
}
export function lowpass(sub:number){
 const width=pre*sub
 const filter=new Float64Array(width+1)
 const cutoff=.68
 for(let i=0;i<=width;i++){
  const a=pi*i/width
  const taper=.35875+.48829*Math.cos(a)+.14128*Math.cos(2*a)+.01168*Math.cos(3*a)
  filter[i]=(i===0?cutoff:Math.sin(pi*cutoff*i/sub)*sub/(pi*i))*taper
 }
 return filter
}
function dft(f:Field,channels:number,width:number,filter:Float64Array,count:number){
 const {sub,waves,L,ticks,stride}=f
 const data=Array.from({length:channels},()=>new Float64Array(N*2))
 const row=new Float64Array(channels)
 for(let j=-pre;j<ticks-pre;j++){
  row.fill(0)
  const end=j*sub
  for(let i=Math.max(0,end-width);i<=Math.min(count-1,end+width);i++){
   const w=filter[Math.abs(i-end)]
   const start=i*stride
   for(let p=0;p<channels;p++)row[p]+=waves[start+p]*w
  }
  const a=fade((j-ticks+192)/164)
  for(let p=0;p<channels;p++)data[p][2*((j+N)%N)]=a*row[p]
 }
 for(const v of data)transform(v)
 return data
}
function taps(v:Float64Array,out:Float32Array,offset:number,n:number,dc:number){
 for(let j=1;j<N/2;j++){v[2*(N-j)]=v[2*j];v[2*(N-j)+1]=-v[2*j+1]}
 transform(v,true)
 let total=0
 for(let j=0;j<n;j++){
  out[offset+j]=v[2*j]*fade((j-n*.85)/(n*.15-1))
  total+=out[offset+j]
 }
 // Correct the tiny residual from windowing at the trailing edge.
 if(Number.isFinite(dc)){
  const d=(dc-total)/n
  for(let j=0;j<n;j++)out[offset+j]+=d*(1-Math.cos(2*pi*j/n))
 }
}
function polar(n:number,x:number){
 const p=new Float64Array(n)
 p[0]=1;p[1]=x
 for(let i=1;i<n-1;i++)p[i+1]=((2*i+1)*x*p[i]-i*p[i-1])/(i+1)
 return p
}
export function maximum(a:Float32Array){
 const z=new Float64Array(32768)
 for(let i=0;i<reflections;i++)z[2*i]=a[i]
 transform(z)
 let peak=0
 for(let i=0;i<z.length;i+=2)peak=Math.max(peak,z[i]**2+z[i+1]**2)
 return Math.sqrt(peak)
}
// Alternating projections on the band of passive reflectances and on
// the causal, finite support available to the audio thread. A narrow
// overshoot does not require extra damping in the rest of the instrument.
function passive(x:Float32Array){
 const ab=new Float64Array(16384)
 for(let pass=0;pass<28;pass++){
  ab.fill(0)
  for(let j=0;j<reflections;j++)ab[2*j]=x[j]
  transform(ab)
  let high=0
  for(let j=0;j<ab.length;j+=2){
   const r=ab[j]**2+ab[j+1]**2
   if(r>.99985**2){
    const u=.99985/Math.sqrt(r)
    ab[j]*=u;ab[j+1]*=u
    high=Math.max(high,r)
   }
  }
  if(high<.99999**2)break
  transform(ab,true)
  for(let j=0;j<reflections;j++)x[j]=ab[2*j]
 }
 const bound=maximum(x)
 if(bound>.99990)for(let j=0;j<reflections;j++)x[j]*=.99990/bound
}
export function resolve(f:Field,profile=defaultBell,report?:(x:Float64Array[])=>void,transmit?:Float64Array){
 const m=sample(f)
 const velocities=extended(f)?locations:0
 const corrected=3+angles+locations
 const last=corrected+(velocities?4:0)
 const scattered=Array.from({length:last+velocities},()=>new Float64Array(2*N))
 const spectrum=scattered[0]
 const angular=Array.from({length:angles},(_,i)=>polar(f.L,Math.cos(pi*i/(angles-1))))
 const out=new Float32Array(extended(f)?measured:coefficients)
 const join=profile[0]+(profile[1]-profile[0])*(20/32)
 const a0=join**2,a1=profile[1]**2
 for(let k=0;k<=N/2;k++){
  const j=2*k,w=2*pi*k/N
  const cw=Math.cos(w),sw=Math.sin(w)
  // No propagating content at sound frequencies above the solver band.
  const lp=fade((k/N-.211)/.113)
  const r=k===0?-1:m[0][j]*lp, s=m[0][j+1]*lp
  let pr=1+r,pp=s,qr=a1*(1-r),qp=-a1*s
  for(let d=11;d>=0;d--){
   const S=(join+(profile[1]-profile[0])*(d+.5)/32)**2
   const b=pr,c=pp
   pr=cw*b-sw*qp/S;pp=cw*c+sw*qr/S
   qr=cw*qr-sw*c*S;qp=cw*qp+sw*b*S
   if(d%3===0){
    const v=scattered[1+angles+d/3]
    v[j]=pr;v[j+1]=pp
    if(velocities){
       const q=scattered[last+d/3]
       q[j]=qr*fluxScale;q[j+1]=qp*fluxScale
    }
   }
  }
  const x=.5*(pr+qr/a0),y=.5*(pp+qp/a0),norm=x*x+y*y
  const tr=x/norm,ti=-y/norm
  if(transmit){
     transmit[j]=lp*tr;transmit[j+1]=lp*ti
  }
  spectrum[j]=pr*tr-pp*ti-1
  spectrum[j+1]=pp*tr+pr*ti
  const shift=w*f.grid.R/step
  const ca=lp*Math.cos(shift),sa=lp*Math.sin(shift)
  const tr2=tr*ca-ti*sa,ti2=ti*ca+tr*sa
  for(let i=0;i<angles;i++){
   const q=angular[i],a=scattered[i+1]
   let u=0,v=0
   for(let n=0;n<f.L;n++){
    u+=q[n]*m[n+3][j];v+=q[n]*m[n+3][j+1]
   }
   a[j]=u*tr2-v*ti2;a[j+1]=u*ti2+v*tr2
  }
  // Flow on the last twelve planes is the integral across the
  // finite-element bore. The four upstream planes use the matching
  // pressure and flow from the lossless transfer matrices.
  for(let p=0;p<velocities;p++){
     const a=scattered[last+p],b=p<4?a:m[f.L+15+p-4]
     const u=b[j],v=b[j+1]
     // The first four planes are on the audio side of the interface.
     // The matrix propagation is causal here. A second, zero-phase
     // filter would erase energy before t=0 at these short distances.
     const g=p<4?1:lp
     a[j]=g*(u*tr-v*ti);a[j+1]=g*(u*ti+v*tr)
  }
  for(let p=0;p<locations+2;p++){
   const a=scattered[1+angles+p]
   const b=p<4?a:p>=locations?m[1+p-locations]:m[3+f.L+p-4]
   const u=b[j],v=b[j+1]
   a[j]=lp*(u*tr-v*ti);a[j+1]=lp*(u*ti+v*tr)
   if(p<4&&velocities){
      const v0=scattered[corrected+p]
      v0[j]=u*tr-v*ti;v0[j+1]=u*ti+v*tr
   }
  }
 }
 report?.(scattered)
 taps(spectrum,out,0,reflections,-1)
 const peak=maximum(out)
 if(!Number.isFinite(peak)||peak>2.)throw Error('Field resolution insufficient to bound reflection')
 if(peak>.9999)passive(out)
 const dc=2*Math.PI*(profile[0]+(profile[1]-profile[0])*.625)**2*1e-6/(1.176*346.2)
 for(let n=0;n<scattered.length-1;n++){
  const q=n===angles+locations+1||n+1>=last
  taps(scattered[n+1],out,reflections+length*n,length,q?dc:0.)
 }
 if(!out.every(Number.isFinite))throw Error('Invalid exterior pressure')
 return {out,peak}
}
export function calculate(engine:FieldEngine,profile=defaultBell,size=2){
 const start=performance.now()
 const f=field(engine,profile.slice(1),size,588)
 const time=performance.now()
 const q=resolve(f,profile)
 return {...q,points:f.grid.points.length,sub:f.sub,modes:f.L,solve:time-start,ms:performance.now()-start}
}
