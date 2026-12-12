import {CatmullRomCurve3 as DuctAxis,Group,ShaderMaterial,FrontSide} from 'three'
import {lightWithDepth} from './light'
import {V,X,Y,Z,mix,range} from './space'
import {GlottalOpening} from '../../engine/glottis'
import {Folds} from './folds'
import {Duct} from './duct'
import {Sinus,choana,passage} from './sinus'
import {AirField,flowShader} from './airfield'
import {fork} from './lung'
import {oralFrame,Player} from './player'
import {mouthShape,oralPoint,turnAt} from './palate'
import {airway,ellipse,throatAt,profileAt} from '../../engine/biology'
import type {State} from './state'

const vert=flowShader+`
attribute vec3 site;
varying vec3 P,N,ft;
varying vec4 sampleData;
void main(){
  ft=site;
  sampleData=interpolateFlow(clamp(site.x,0.,82.));
  N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  P=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const frag=flowShader+`
varying vec3 P,N,ft;
varying vec4 sampleData;
uniform float central,branch,focus,reveal,section,leak,velum,inspectNose,larynx;
uniform vec3 planeNormal,lipCenter;
void main(){
   float surface=dot(planeNormal,P-lipCenter);
   float lipCut=1.;
   if(larynx>.01){
      float away=branch>.5?1.:smoothstep(24.06,25.31,ft.x);
      lipCut*=1.-away*larynx;
   }
   if(branch<.5&&central<.5){
     lipCut*=1.-section*smoothstep(27.5,32.5,ft.x)*smoothstep(-.51,.14,surface);
     if(lipCut<.008)discard;
   }
   float v=sat(abs(dot(normalize(N),normalize(cameraPosition-P))));
   float rim=pow(1.-v,3.);
   float ring=pow(sat(.5+.5*cos((ft.x-14.)*10.2)),5.)*(1.-smoothstep(22.8,24.,ft.x));
   float oral=smoothstep(24.,41.,ft.x);
   float level=sampleData.x*.00042;
   float pulse=branch>1.5?leak*.5:sampleData.y;
   float power=sat((branch>1.5?abs(leak):sampleData.w)*2.7);
   float net=sat(abs(pulse)*2.9);
   float intensity=mix(sat(.19+breath*.75+drive*.69+power*.46),.18+.45*net+.37*sat(abs(level)),slow);
   float waves=pow(sat(.5+.5*cos(ft.y*68.-ft.z*8.)),7.);
   float stripe=.68+.41*waves*power;
   float now=mix(stripe,.43+.69*net,slow);
   vec3 c=mix(vec3(.002,.46,.525),vec3(.004,.153,.44),slow*sat(-pulse*2.35));
   c+=vec3(.056,.641,.677)*sat(level*.28+mix(power,.63*net,slow)*.23);
   float energy=mix((.036+.37*rim+ring*.047)*(.47+.53*intensity),.23*rim+(.12+1.26*v*v*v)*now*intensity,central);
   if(branch>.5){
      float traffic=branch>1.5?sat(abs(leak)*5.):max(sat(abs(velum)*5.),sat(abs(sampleData.y)*2.9));
      float nostril=1.-step(1.5,branch);
      energy*=.066+.68*traffic+.19*focus+.22*nostril*inspectNose;
      if(nostril>.5){
         // The wall remains visible with the velum sealed. Only real
         // local current is allowed to illuminate the lumen.
         energy*=.19+.81*traffic;
         c=c*energy+vec3(.007,.315,.378)*(.012+.41*rim)*max(focus,inspectNose);
         c+=vec3(.46,.246,.116)*inspectNose*(.051+.34*rim);
         energy=1.;
      }
   }else{
      energy*=(1.-oral*.77*(1.-max(drive,focus)))*(1.-.65*inspectNose);
   }
   energy*=mix(1.,.46+.21*v,section*oral)*lipCut;
   if(energy*reveal<.0001)discard;
   gl_FragColor=vec4(energy*c*reveal,1./gl_FragCoord.w);
}`
function material(air:AirField,central=0,branch=0){
 return new ShaderMaterial({vertexShader:vert,fragmentShader:frag,
  uniforms:{...air.uniforms,lipCenter:{value:V()},planeNormal:{value:V()},central:{value:central},branch:{value:branch},focus:{value:0},section:{value:0},reveal:{value:1},leak:{value:0},velum:{value:0},inspectNose:{value:0},larynx:{value:0}},
  ...lightWithDepth,side:FrontSide})
}
export class Throat{
 root=new Group()
 folds:Folds
 duct:Duct
 stream:Duct
 sinuses=[0,1,2,3].map(i=>new Sinus(i,this.root))
 nasal:Duct[]
 corners:Duct[]
 readonly all:Duct[]
 private travel=new Float64Array(6)
 constructor(air:AirField){
    this.duct=new Duct(38*4,64,material(air),'airway')
    this.stream=new Duct(38*4,28,material(air,1),'stream')
    this.duct.folds=new GlottalOpening(this.duct.sides)
    this.folds=new Folds(this.root,this.duct)
    this.stream.folds=new GlottalOpening(this.stream.sides)
    // The common nasopharynx, left and right nasal cavities and the
    // two openings either side of the mouthpiece are independent paths.
    this.nasal=[35,55,55].map(n=>new Duct(n,32,material(air,.47,1),'nose'))
    this.corners=[0,1].map(()=>new Duct(18,18,material(air,.68,2),'vent'))
    this.all=[this.duct,this.stream,...this.nasal,...this.corners]
    for(const o of this.all){
       o.frustumCulled=false;o.renderOrder=5;this.root.add(o)
    }
 }
 update(s:State,player:Player,dt:number,focus=0,section=0,inspectNose=0,larynx=0){
    const tube=this.duct,stream=this.stream
    tube.folds!.fit(s.throat||38)
    stream.folds!.fit(s.throat||38)
    const mouth=oralFrame(player,s)
    const skull=(x:number,y:number,z:number)=>player.head.at(V(x,y,z))
    const neck=(x:number,y:number,z:number)=>player.neck.at(V(x,y,z))
    const base=(x:number,y:number,z:number)=>player.trunk.at(V(x,y,z))
    const folds=neck(0,668,52),tap=mouth.at(oralPoint(s,37))
    const travel=this.travel
    const dx=dt*(s.slow?.23:1)
    const flows=[s.lungFlow,s.nasal,...s.nostrils,s.vent*.5,s.vent*.5]
    for(let j=0;j<6;j++)travel[j]+=dx*flows[j]
    // Reconcile the measured tracheal length with neck flexion at the
    // glottis. The first twenty-four volumes are in the chest and neck.
    const path=new DuctAxis([base(0,fork.y,29),base(0,587,33),base(0,622,40),folds])
    const upper=new DuctAxis([folds,neck(0,690,52),skull(0,704,56),mouth.at(oralPoint(s,31))])
    const axial=X.clone().applyQuaternion(mouth.q)
    const up=Y.clone().applyQuaternion(mouth.q)
    const lateral=Z.clone().applyQuaternion(mouth.q)
    const ribs=Y.clone().applyQuaternion(player.neck.q)
    for(let i=0;i<=tube.steps;i++){
       const site=14+i/4,j=Math.min(site,51)
       const p=tube.points[i]
       tube.indexOf[i]=stream.indexOf[i]=j
       let width,depth
       if(site<=24){
         path.getPoint((site-14)/10,p)
         width=depth=Math.sqrt((profileAt(s,Math.min(site,23)).area||254.47)/Math.PI)
       }else if(site<=31){
         upper.getPoint((site-24)/7,p)
         const q=throatAt(s,site)
         width=q.area?q.width:11
         depth=q.area?q.depth:8
       }else{
         const h=mouthShape(s,site)
         p.set(h.x,h.y,0).applyQuaternion(mouth.q).add(mouth.v)
         width=h.width;depth=h.depth
       }
       if(site>23&&site<=24){
          const opening=mix(width*depth*Math.PI,s.throat||38,range(site,23.08,24))
          width=depth=Math.sqrt(opening/Math.PI)
       }
       const tapRadius=Math.max(.0001,depth)
       tube.width[i]=width;tube.depth[i]=tapRadius
       stream.points[i].copy(p)
       stream.width[i]=Math.min(width*.53,mix(2.67,2.1,range(site,41,51)))
       stream.depth[i]=Math.min(2.42,tapRadius*.69)
       tube.flow[i]=stream.flow[i]=travel[0]
    }
    for(const o of [tube,stream]){
       o.build(lateral,(i,d)=>{
          const at=i/4+14
          if(at>=31){
             const {sin,cos}=turnAt(at)
             d.copy(axial).multiplyScalar(sin).addScaledVector(up,cos)
          }
          else if(at<29)d.lerp(ribs,.38).normalize()
       })
    }
    this.folds.update(s,Math.max(larynx,section*.52*(1-inspectNose)))
    const junction=player.head.at(choana)
    const [common]=this.nasal
    common.populate([junction,skull(0,772,71),skull(0,754,64),tap])
    for(const [i,o] of this.nasal.entries()){
       if(i)o.populate(passage(i===1?1:-1).map(p=>player.head.at(p)))
       for(let k=0;k<=o.steps;k++){
         const t=k/o.steps
         const at=i?(i===1?airway.left:airway.right)+11*t:airway.nasalFork+Math.min(6,7*t)
         const aperture=profileAt(s,at).area||(i?74:143)
         const gate=i?0:range(t,6/7,1)
         const q=mix(aperture,s.palate,gate)
         const r=Math.sqrt(Math.max(0,q)/Math.PI)
         const flatten=i?mix(.81,.531,range(t,.07,.33))+.125*range(t,.82,1):1.19
         o.width[k]=r*flatten;o.depth[k]=r/flatten
         o.indexOf[k]=at;o.flow[k]=travel[i+1]
       }
       o.build(lateral)
    }
    for(const [i,c] of this.sinuses.entries()){
       c.update(s,player,this.nasal[i<2?1:2],inspectNose)
    }
    for(const [i,o] of this.corners.entries()){
       const sign=i===0?-1:1
       o.populate([mouth.at(V(-8.5,-.4,sign*6)),mouth.at(V(-10,-1.3,sign*11)),mouth.at(V(-9,-1.48,sign*17)),mouth.at(V(-5.8,-1.6,sign*19.7))])
       const opening=ellipse(.5*s.cornerArea,3.64)
       for(let j=0;j<=o.steps;j++){
          o.width[j]=opening.width;o.depth[j]=Math.max(.0001,opening.depth)
          o.indexOf[j]=51;o.flow[j]=travel[i+4]
       }
       o.build(lateral)
    }
    for(const o of this.all){
      const m=o.material as ShaderMaterial,u=m.uniforms
      u.lipCenter.value.copy(mouth.v);u.planeNormal.value.copy(lateral)
      u.focus.value=focus;u.larynx.value=larynx;u.inspectNose.value=inspectNose;u.section.value=section;u.leak.value=s.vent;u.velum.value=s.nasal
      u.reveal.value=o.name==='vent'?range(s.cornerArea,.2,7):o.name==='nose'?Math.max(.35*focus,inspectNose,range(s.palate,.5,9)):1
      o.visible=u.reveal.value>.012
    }
 }
}
