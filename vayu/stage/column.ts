import {Group,ShaderMaterial,Vector3,FrontSide,Float32BufferAttribute} from 'three'
import {Forms,braid} from './forms'
import {lead,exit,rearRadius,radiusAtCup,radiusAtLead,mouth,length,network} from './bore'
import {cupStation} from '../../engine/brass/field'
import {Radiance} from './radiance'
import {Channels} from './channels'
import {holes,valveCenter} from './pistons'
import {socket} from './casing'
import {normals} from './moving'
import {V,Y,Q,diff,plane,mix,range} from './space'
import {flowShader,AirField} from './airfield'
import type {State} from './state'

const vert=flowShader+`
attribute vec4 coat;
attribute vec4 run;
uniform float slide,cupEnd;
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
    column=mix(column,interpolateFlow(100.),sat(1.-96.*(1.-t)));
  }else if(kind<2.5){
    // Opposite faces of the 4.84 mm connector differ by the transit
    // time. Both boundaries have independent pressure and flux taps.
    column=mix(port(k,65.),port(k-1.,64.),u);
  }else{
    // run.z never interpolates across a window. Coincident rings
    // on the two faces share fluid velocity but can differ in pressure.
    loop=step(3.5,kind);
    gate=valve(k,66.+loop).x;
    column=port(k,run.z);
    j=run.w;
  }
  data=vec4(column.x,column.y,mix(column.w,column.z,slow),gate);
  pass=vec4(kind,u,coat.w,loop);
  path=vec4(s,coat.y,u,j);
  P=(modelMatrix*vec4(p,1.)).xyz;
  vec3 viewNormal=(vec4(normalMatrix*normal,0.)*viewMatrix).xyz;
  N=viewNormal/max(1.e-8,length(viewNormal));
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const frag=flowShader+`
uniform float strength,preview,probe,flared;
varying vec3 P,N;
varying vec4 pass,data,path;
void main(){
  float facing=sat(dot(N/max(.00001,length(N)),normalize(cameraPosition-P)));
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
  // Trapped pressure is visible in the interior of an isolated leg
  // only when inspecting. Leave the physical contact itself dark.
  float trapped=probe*(1.-gate)*smoothstep(.001,.18,magnitude+power)*path.w;
  if(pass.x>2.5)col=mix(col,vec3(.004,.13,.26)*(.34+center),trapped);
  if(pass.x>.5&&pass.x<1.5){
     float fineLine=pow(facing,92.);
     float matchVolume=smoothstep(6.7,9.2,radius);
     col+=vec3(0.,.211,.245)*fineLine*matchVolume;
  }
  float activeGate=pass.x>2.5?gate+.54*trapped:gate;
  float alpha=activeGate*sat(spread)*sat(strength*.92);
  if(pass.x>.5&&pass.x<1.5)alpha*=1.-flared*smoothstep(109.3,115.1,path.w);
  if(pass.x<.5)alpha*=mix(1.,smoothstep(3.5,9.2,x),preview);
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
 channels:Channels
 radiation!:Radiance
 constructor(air:AirField){
   const o=new Forms(),coords:number[]=[]
   function pipe(line:Vector3[],radius:number[]|number,kind:number,k:number){
     const {a,b}=refine(line,radius,5.1)
     const start=o.count,total=length(a),sides=56
     const ports=kind===0?[null,2]:kind===1?[0,null]:[k,k-1]
     const bore=socket(0),thick=bore.sleeve-bore.radius
     // Fixed members always terminate on the mating surface. Both
     // branches can overlap one end during transit. Leave the centre
     // of this common pipe at the common pressure tap.
     for(const [j,index] of ports.entries())if(index!==null){
       const last=!!j,r=last?a.length-1:0,p=a[r],q=a[last?r-1:1]
       const d=diff(q,p).normalize()
       a.splice(last?r:1,0,p.clone().addScaledVector(d,thick))
       b.splice(last?r:1,0,b[r])
     }
     o.tube(a,b,kind,sides)
     for(const [j,index] of ports.entries())if(index!==null){
       const last=!!j,t=last?a.length-1:0,p=a[t]
       const dir=diff(a[last?t-1:1],p).normalize()
       const radial=diff(p,valveCenter(index)).setY(0).normalize()
       const tangent=plane(Y,radial)
       const rot=Q().setFromUnitVectors(dir,radial)
       const seed=V().fromArray(o.N,3*(start+t*sides)).applyQuaternion(rot)
       const phase=Math.atan2(seed.y,seed.dot(tangent))
       for(let m=0;m<2;m++){
          const at=t+(last?-m:m)
          const r=m?4.19:5.801
          const R=m?bore.sleeve:bore.radius+.011
          for(let h=0;h<sides;h++){
            const i=start+at*sides+h
            const theta=phase+(last?-1:1)*h*2*Math.PI/sides
            const angle=r*Math.cos(theta)/bore.radius
            const point=valveCenter(index).addScaledVector(radial,R*Math.cos(angle)).addScaledVector(tangent,R*Math.sin(angle))
            point.y=p.y+r*Math.sin(theta)
            point.toArray(o.P,i*3)
          }
       }
     }
     for(let i=start;i<o.count;i++){
       const l=o.C[i*4+2],p=a[Math.floor((i-start)/sides)]
       let shift=0,probe=0
       if(kind===0){
          shift=range(p.x,307,354)
          if(l<network.depth+.0001){
             probe=cupStation(mouth,l)
          }else probe=p.y>-1?shift:p.x<350?2-shift:1
        }
       coords.push(total,k,shift,probe)
     }
   }
   const bore=braid(mouth.map(p=>V(p.x,0,0)),network.shape.filter(p=>p.x<=288.501).map(p=>V(p.x+network.depth,0,0)),lead.slice(1))
   pipe(bore,bore.map(p=>p.x<network.depth?radiusAtCup(p.x)*.793:p.y===0?radiusAtLead(p.x)*.754:4.38),0,0)
   for(const k of network.order){
      const h=holes[k]
      if(k>0)pipe([h[1],holes[k-1][0]],4.18,2,k)
   }
   pipe(exit,rearRadius.map(r=>r*mix(.735,.81,range(r,12,61.5))),1,0)
   this.mat=new ShaderMaterial({uniforms:{...air.uniforms,flared:{value:0},strength:{value:0},preview:{value:0},slide:{value:0},probe:{value:0},cupEnd:{value:network.depth}},
     vertexShader:vert,fragmentShader:frag,depthTest:false,depthWrite:false,transparent:true,side:FrontSide})
   const stream=o.mesh(this.mat,'column',this.root)
   stream.geometry.setAttribute('run',new Float32BufferAttribute(coords,4))
   normals(stream.geometry)
   stream.renderOrder=7
   this.channels=new Channels(this.root,this.mat)
 }
 update(s:State,cut:number,display=1,trace=false){
   const activity=range(s.pressure,20,420)
   const light=s.lift**5*display*(trace?.95:(.08+.88*Math.max(activity,s.amplitude))*(1-cut*.969))
   this.root.visible=light>.011
   this.channels.update(s.press)
   this.mat.uniforms.probe.value=+trace
   this.mat.uniforms.strength.value=light
   this.mat.uniforms.slide.value=s.slide
   this.mat.uniforms.flared.value=+(s.radiator===1||!!this.radiation?.field.chamber)
   this.radiation?.light(light,trace,s.slow)
 }
}
