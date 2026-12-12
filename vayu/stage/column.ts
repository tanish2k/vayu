import {Group,ShaderMaterial,Vector3,FrontSide,Float32BufferAttribute} from 'three'
import {Forms,braid} from './forms'
import {lead,exit,profile,slides,mouth,length,network} from './bore'
import {holes,stroke} from './pistons'
import {V,diff,mix,range} from './space'
import {flowShader,AirField} from './airfield'
import type {State} from './state'

const vert=flowShader+`
attribute vec4 coat;
attribute vec4 run;
uniform float slide,stroke,cupEnd;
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
  vec4 column=vec4(0.);
  // No clocked travelling decoration. Every sample comes from the same
  // acoustic instant. Indices in the lead, return and flare differ.
  if(kind<.5){
     float body=s-cupEnd;
     float axial=body+slide*run.w;
     if(body<=0.)column=bowl(run.w);
     else if(axial<=288.5)column=bore(clamp((axial/288.5)*20.-.5,0.,19.));
     else {
        j=20.+51.*(axial-288.5)/max(1.,run.x+2.*slide-cupEnd-288.5);
        column=bore(clamp(j,20.,71.));
     }
     p.x+=slide*run.z;
  }else if(kind<1.5){
    float t=(s-run.x+577.)/577.;
    j=t>0.?clamp(80.+48.*t-.5,80.,127.):72.+7.*s/(run.x-577.);
    column=bore(j);
  }else if(kind<2.5){
    // At the two short common junctions pressure is continuous and
    // the flow equals the sum through the two parallel passages.
    column=port(k,65.);
  }else{
    float v=valve(k,70.).x;
    if(kind<3.5){
       gate=valve(k,66.).x;
       p.y-=stroke*v*run.z;
       column=port(k,72.+7.*u);
    }else{
       gate=valve(k,67.).x;
       column=port(k,31.*u);
       p.y+=stroke*(1.-v)*run.z;
       loop=1.;
    }
    // The net cross section at the two entry windows tends to zero
    // as the openings cease to overlap. The bore in between is fixed.
    p-=normal*(1.-sqrt(sat(gate)))*coat.w*run.w;
  }
  data=vec4(column.x,column.y,mix(column.w,column.z,slow),gate);
  pass=vec4(kind,u,coat.w,loop);
  path=vec4(s,coat.y,u,j);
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
  float fine=sat(abs(q)*1.9);
  float center=pow(facing,9.);
  float core=pow(facing,32.);
  float rim=pow(1.-facing,3.);
  float flare=smoothstep(6.8,24.,radius);
  float tick=pow(clamp(.5+.5*cos(.145*x+2.14*log(1.+radius)),0.,1.),24.);
  float flow=sat(abs(q)*2.8);
  float brightness=.32+flow*.43+power*.69+velocity*.18;
  float activity=mix(brightness+.12*fine*flow,.236+1.24*sat(.97*magnitude)+.71*sat(abs(q)*1.06),slow);
  float tint=.5+.5*tanh(raw*.00128);
  vec3 cold=mix(vec3(.006,.107,.274),vec3(.001,.62,.555),tint);
  vec3 col=mix(vec3(.001,.216,.249),cold,.052+.948*slow);
  col+=vec3(.006,.327,.34)*core*activity;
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
       let shift=0,probe=0
       if(kind===0){
          shift=range(p.x,307,354)
          if(l<network.depth+.0001){
             const ix=mouth.findIndex(m=>m.x>=l-.0001)
             const j=ix<0?mouth.length-1:ix
             const frac=j?Math.min(1,(l-mouth[j-1].x)/(mouth[j].x-mouth[j-1].x)):0
             probe=j===0?0:j<=12?j-1+frac:12+frac*4
          }else probe=p.y>-1?shift:p.x<350?2-shift:1
       }else if(kind>=3){
          const h=holes[k]
          const f=Math.min(l,total-l)
          const a=kind===3?f:Math.max(Math.min(l,h[0].distanceTo(h[2])-l),Math.min(total-l,h[1].distanceTo(h[3])+l-total))
          const j=kind===3?f:Math.min(f,Math.abs(l-h[0].distanceTo(h[2])),Math.abs(total-l-h[1].distanceTo(h[3])))
          shift=range(a,-4,4)
          probe=1-range(j,0,4)
       }
       coords.push(total,k,shift,probe)
     }
   }
   const bore=braid(mouth.map(p=>V(p.x,0,0)),network.shape.filter(p=>p.x<=288.501).map(p=>V(p.x+network.depth,0,0)),lead.slice(1))
   pipe(bore,bore.map(p=>p.x<network.depth?mouth.reduce((a,b)=>Math.abs(p.x-a.x)<Math.abs(p.x-b.x)?a:b).r*.765:p.y===0?network.shape.reduce((a,b)=>Math.abs(p.x-network.depth-a.x)<Math.abs(p.x-network.depth-b.x)?a:b).r*.749:4.38),0,0,0)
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
   this.mat=new ShaderMaterial({uniforms:{...air.uniforms,strength:{value:0},preview:{value:0},slide:{value:0},stroke:{value:stroke},cupEnd:{value:network.depth}},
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
