import {Group,ShaderMaterial,Vector3,FrontSide,Float32BufferAttribute} from 'three'
import {Forms,braid} from './forms'
import {lead,exit,profile,slides,mouth,length} from './bore'
import {holes} from './pistons'
import {V,diff,mix,range} from './space'
import {flowShader,AirField} from './airfield'
import type {State} from './state'

const vert=flowShader+`
attribute vec4 coat;
attribute vec4 run;
uniform float slide;
varying vec3 P,N;
varying vec4 pass;
varying vec4 data;
varying vec4 path;
void main(){
  vec3 p=position;
  float kind=coat.x;
  float k=run.y;
  float s=coat.z;
  float u=s/max(1.,run.x);
  float gate=1.,loop=0.,j=0.;
  float arc=0.;
  vec2 column=vec2(0.);
  float flow=jet;
  float allLength=pre+21.+post;
  // The first 20 gauge sites follow the shank and lead. The last
  // 48 follow the bell. Distribute the central delay by travel time.
  if(kind<.5){
    float a=s/288.5;
    j=a<1.?20.*a:20.+60.*(s-288.5)/max(1.,run.x-288.5)*pre/allLength;
    p.x+=slide*run.z;
  }else if(kind<1.5){
    float x=(s-run.x+577.)/577.;
    j=x>0.?80.+47.*x:80.-60.*(1.-s/max(1.,run.x-577.))*post/allLength;
    arc=run.w+s;
  }else if(kind<2.5){
    j=20.+60.*(pre+7.*(3.-k))/allLength;
  }else{
    float v=valve(k,70.).x;
    if(kind<3.5){
       gate=valve(k,66.).x;
       p.y-=14.7955*v*sin(3.14159*u);
       column=valve(k,72.+min(7.,floor(8.*u)));
       flow=valve(k,68.).x;
    }else{
       gate=valve(k,67.).x;
       column=valve(k,min(31.,floor(32.*u)));
       flow=valve(k,32.+min(31.,floor(32.*u))).x;
       p.y+=14.7955*(1.-v)*run.z;
       loop=1.;
    }
  }
  if(kind<2.5)column=bore(j).xy;
  data=vec4(column,flow,gate);
  pass=vec4(kind,u,coat.w,loop);
  path=vec4(s+run.w,coat.y,u,j);
  P=(modelMatrix*vec4(p,1.)).xyz;
  N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const frag=flowShader+`
uniform float strength,preview;
varying vec3 P,N;
varying vec4 pass,data,path;
void main(){
  float facing=sat(dot(normalize(N),normalize(cameraPosition-P)));
  float radius=pass.z;
  float x=path.x;
  float a=path.y;
  float raw=data.x;
  float magnitude=abs(raw)*.00035;
  float power=sat(data.y*.00043);
  float gate=sqrt(sat(data.w));
  float q=data.z;
  float train=drift*38.;
  float pulse=.5+.5*cos(x*.053-train);
  float fine=pow(sat(pulse),10.);
  float center=pow(facing,9.);
  float core=pow(facing,32.);
  float rim=pow(1.-facing,3.);
  float flare=smoothstep(6.8,24.,radius);
  float tick=pow(clamp(.5+.5*cos(.145*x+2.14*log(1.+radius)),0.,1.),24.);
  float flow=sat(abs(jet)*3.7);
  float brightness=.284+flow*.52+power*.41+velocity*.185;
  float activity=mix(brightness+.12*fine*flow,.44+sat(.61*magnitude)+.41*sat(abs(q)*.76),slow);
  float tint=.5+.5*tanh(raw*.00087);
  vec3 cold=mix(vec3(.0,.19,.282),vec3(.0,.451,.43),tint);
  vec3 col=mix(vec3(.001,.178,.206),cold,.46+.54*slow);
  col+=vec3(.006,.267,.372)*core*activity;
  col*=activity*(.37+.52*facing+.881*core);
  col+=vec3(.061,.28,.335)*rim*.44;
  vec3 front=vec3(.004,.511,.612);
  float spread=(.084+.324*facing+.344*center+.196*core);
  if(flare>.0){
     float hair=pow(clamp(.5+.5*cos(a*62.83185),0.,1.),17.);
     float ring=pow(clamp(.5+.5*cos(path.w*1.61),0.,1.),41.);
     spread=mix(spread,.19+.22*facing+.33*center+(.22*hair+.28*ring+.085*core),flare);
     col+=.39*front*flare*(.39*ring+.31*hair+tick*.24);
     col*=1.-.33*flare;
  }
  float alpha=gate*sat(spread)*sat(strength*.92);
  gl_FragColor=vec4(col,alpha);
}`
function refine(points:Vector3[],r:number|number[],step=5.2){
 const a:Vector3[]=[],b:number[]=[]
 for(let j=1;j<points.length;j++){
   const p=points[j-1],q=points[j]
   const length=q.distanceTo(p)
   if(length<.00001)continue
   const n=Math.max(1,Math.ceil(length/step))
   for(let i=a.length?1:0;i<=n;i++){
     a.push(p.clone().lerp(q,i/n))
     b.push(typeof r==='number'?r:mix(r[j-1],r[j],i/n))
   }
 }
 return {a,b}
}
// A transparent view of the air, embedded in the instrument frame.
// Branch gates come from the overlap of the paired circular ports.
export class Column{
 root=new Group()
 mat:ShaderMaterial
 constructor(air:AirField){
   const o=new Forms(),coords:number[]=[]
   function pipe(line:Vector3[],radius:number[]|number,kind:number,k:number,offset:number){
     const {a,b}=refine(line,radius,kind>=3?2.4:5.1)
     const start=o.count,total=length(a)
     o.tube(a,b,kind,32)
     for(let i=start;i<o.count;i++){
       const l=o.C[i*4+2],p=a[Math.floor((i-start)/32)]
       const shift=kind===0?range(p.x,299,369):kind===4?Math.max(Math.sin(Math.PI*Math.min(1,l/18)),Math.sin(Math.PI*Math.min(1,(total-l)/18))):0
       coords.push(total,k,shift,offset)
     }
   }
   const bore=braid(mouth.map(p=>V(p.x,0,0)),V(75,0,0),V(111,0,0),lead.slice(1))
   pipe(bore,bore.map(p=>p.x<52?Math.min(5.3,Math.max(1.16,mouth.reduce((a,b)=>Math.abs(p.x-a.x)<Math.abs(p.x-b.x)?a:b).r*.74)):4.28),0,0,0)
   let t=length(bore)
   for(let k=2;k>=0;k--){
      const h=holes[k]
      const direct=[h[0],h[1]]
      const extended=braid(h[0],slides[k],h[1])
      pipe(direct,4.31,3,k,t);pipe(extended,4.32,4,k,t)
      t+=length(direct)
      if(k>0){
         const link=[h[1],holes[k-1][0]]
         pipe(link,4.18,2,k,t)
         t+=length(link)
      }
   }
   const atEnd=exit.at(-1)!.x
   pipe(exit,exit.map(p=>{
      const r=profile.reduce((a,b)=>Math.abs(p.x-a[0])<Math.abs(p.x-b[0])?a:b)[1]
      return r*mix(.73,.795,range(p.x,atEnd-69,atEnd))
   }),1,0,t)
   this.mat=new ShaderMaterial({uniforms:{...air.uniforms,strength:{value:0},preview:{value:0},slide:{value:0}},
     vertexShader:vert,fragmentShader:frag,depthTest:false,depthWrite:false,transparent:true,side:FrontSide})
   const stream=o.mesh(this.mat,'column',this.root)
   stream.geometry.setAttribute('run',new Float32BufferAttribute(coords,4))
   stream.renderOrder=7
 }
 update(s:State,cut:number,display=1,trace=false){
   const activity=range(s.pressure,20,420)
   const light=s.lift**5*display*(trace?.95:(.08+.88*Math.max(activity,s.amplitude))*(1-cut*.969))
   this.root.visible=light>.011
   this.mat.uniforms.strength.value=light
   this.mat.uniforms.slide.value=s.slide
 }
}
