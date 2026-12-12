import {Group,Mesh,ShaderMaterial,Vector3,AdditiveBlending,FrontSide,BufferGeometry} from 'three'
import {V,Q,X,Y,Z,Frame,mix,range,clamp,diff} from './space'
import {Duct} from './duct'
import {AirField,flowShader} from './airfield'
import {fork} from './lung'
import type {Player} from './player'
import type {State} from './state'
const vert=flowShader+`
attribute vec3 site;
varying vec3 P,N,ft;
varying vec4 sampleData;
void main(){
  ft=site;
  sampleData=air(site.x);
  N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  P=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const frag=flowShader+`
varying vec3 P,N,ft;
varying vec4 sampleData;
uniform float central,nose,focus;
void main(){
   float v=sat(abs(dot(normalize(N),normalize(cameraPosition-P))));
   float rim=pow(1.-v,3.);
   float ring=pow(sat(.5+.5*cos(ft.y*102.)),5.)*(1.-smoothstep(22.8,24.,ft.x));
   float oral=smoothstep(24.,41.,ft.x);
   float level=sampleData.x*.00042;
   float pulse=sampleData.y;
   float intensity=sat(.19+breath*.75+drive*.69+sat(abs(pulse)*3.)*.46);
   float waves=pow(clamp(.5+.5*cos(68.*ft.y-drift*14.),0.,1.),7.);
   float stripe=.63+.58*waves*sat(abs(jet)*3.+breath);
   float now=mix(stripe,.43+.76*sat(.49+pulse*1.8),slow);
   vec3 c=vec3(.002,.43,.51);
   c+=vec3(.08,.64,.68)*sat(level*.28+abs(pulse)*.51);
   float energy=mix((.031+.37*rim+ring*.031)*(.48+.52*intensity),.23*rim+(.12+1.3*v*v*v)*now*intensity,central);
   energy*=mix(1.,sat(2.*breath+.36*focus),nose);
   energy*=1.-oral*.77*(1.-max(drive,focus))*(1.-nose);
   gl_FragColor=vec4(energy*c,1.);
}`

function material(air:AirField,central=0,nose=0){
 return new ShaderMaterial({vertexShader:vert,fragmentShader:frag,uniforms:{...air.uniforms,central:{value:central},nose:{value:nose},focus:{value:0}},transparent:true,depthWrite:false,side:FrontSide,blending:AdditiveBlending})
}

export class Throat{
 root=new Group()
 duct:Duct
 stream:Duct
 nasal:Duct[]
 constructor(air:AirField){
    this.duct=new Duct(100,32,material(air),'airway')
    this.stream=new Duct(100,18,material(air,1),'airway')
    this.nasal=[-1,1].map(s=>new Duct(42,14,material(air,0,1),'nose'))
    for(const o of [this.duct,this.stream,...this.nasal]){
       o.renderOrder=5;this.root.add(o)
    }
 }
 update(st:State,player:Player,focus=0){
    const tube=this.duct,stream=this.stream
    const nose=this.nasal
    const skull=(x:number,y:number,z:number)=>player.head.at(V(x,y,z))
    const neck=(x:number,y:number,z:number)=>player.neck.at(V(x,y,z))
    const base=(x:number,y:number,z:number)=>player.trunk.at(V(x,y,z))
    const arch=(st.tongue-.49)
    const placement=(st.place-.5)
    const l=player.horn.v
    const lip=skull(0,739.4,156)
    tube.populate([base(0,fork.y,29),base(0,589,33),base(0,623,40),neck(0,667,51),neck(0,696,56),
         skull(0,722,61),skull(0,743,76),skull(0,750+arch*7,94+placement*13),
         skull(0,747+arch*4,123),skull(0,741+2*st.articulation,141),lip])
    for(let i=0;i<=tube.steps;i++){
       const t=i/tube.steps
       const zone=t<.403?14+t/.403*10:24+(t-.403)/.597*27
       const j=Math.floor(zone)
       const area=mix(st.areas[j],st.areas[j+1],zone-j)
       const baseRadius=area>0?Math.sqrt(area/Math.PI):9+4*range(zone,24,32)
       const r=clamp(baseRadius,2.3,16.4)
       const throat=range(zone,22,30)*(1.-range(zone,42,49))
       const taper=range(zone,44,51)
       const v=clamp(1-.73*range(zone,46,50)*st.articulation,.12,1.)
       tube.indexOf[i]=stream.indexOf[i]=zone
       tube.width[i]=mix(r*(1+.37*throat),6.,taper)
       tube.depth[i]=mix(r/(1+.37*throat),clamp(2.5+st.gap,1.7,5.5),taper)
       stream.points[i].copy(tube.points[i])
       stream.width[i]=mix(2.73,1.9,taper)
       stream.depth[i]=Math.min(stream.width[i],tube.depth[i]*.67)*v
    }
    const direction=player.neck.q
    // Preserve the lateral axis through the bend behind the tongue.
    tube.build(Z.clone().applyQuaternion(direction))
    stream.build(Z.clone().applyQuaternion(direction))
    nose.forEach((o,i)=>{
       const side=i===0?-1:1
       o.populate([skull(0,739,71),skull(0,765,78),skull(side*4,784,104),skull(side*8,788,130),skull(side*9,782,149),skull(side*10,770,157)])
       for(let k=0;k<=o.steps;k++){
         const z=k/o.steps
         const j=z<.34?52+6*z/.34:59+i*12+11*(z-.34)/.66
         o.indexOf[k]=j
         const area=st.areas[Math.min(82,Math.floor(j))]
         const r=clamp(Math.sqrt(area/Math.PI)||5.6,2,8)
         o.width[k]=r*.72;o.depth[k]=r*1.19
       }
       o.build()
    })
    for(const o of [tube,stream,...nose])(o.material as ShaderMaterial).uniforms.focus.value=focus
 }
}
