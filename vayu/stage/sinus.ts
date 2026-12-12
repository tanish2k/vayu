import {
 BufferGeometry,IcosahedronGeometry,Group,Mesh,ShaderMaterial,
 FrontSide,AdditiveBlending
} from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {sinuses,sinusAt} from '../../engine/biology'
import type {State} from './state'
import type {Duct} from './duct'
import type {Player} from './player'
import {V,clamp,Frame} from './space'
import {Forms} from './forms'
import lighting from './reflections.glsl'

// In head coordinates, -X is right, +Z anterior. The acoustic solver
// represents paired passages from nostril to choana. The two outlets
// fit side by side inside the common inlet at the back of the nose.
export const choana=V(0,780.4,87.72)
export function passage(side:number){
 return [V(9.15*side,767.94,158.9),V(8.3*side,776.7,149.2),V(6.2*side,783.64,135),
         V(6.49*side,784.11,119.9),V(6.44*side,785.56,105.7),
         V(4.72*side,choana.y,choana.z)]
}

const vtx=`
 varying vec3 P,N,uvp;
 uniform vec3 mid;
 void main(){
   uvp=position-mid;
   P=(modelMatrix*vec4(position,1.)).xyz;
   N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
const frag=lighting+`
 varying vec3 P,N,uvp;
 uniform float gain,flux,compression,canal;
 void main(){
   vec3 v=normalize(cameraPosition-P),n=normalize(N);
   float nv=abs(dot(n,v));
   float line=pow(sat(1.-nv),3.);
   vec3 r=reflect(-v,n);
   float spread=min(.21,.52*max(length(dFdx(r)),length(dFdy(r))));
   vec3 white=studio(P,r,.076+spread);
   vec3 q=uvp*.26;
   q+=.47*sin(q.zxy+.6*q.yzx)+.24*cos(2.5*q.yzx);
   float wrinkle=sin(q.y+.9*cos(q.z)+q.x)+.77*sin(q.z-q.y)+.42*sin(2.*q.z+q.x);
   float width=max(.027,fwidth(wrinkle));
   float strand=bellCurve(wrinkle,width)*(.026/width);
   vec3 gold=mix(candle,warm,.67);
   vec3 pulse=vec3(.009,.47,.55)*(.6+.4*compression);
   vec3 color=gold*(.008+.63*line+.084*strand);
   color+=white*(.014+.113*line)*vec3(1.,.77,.57);
   color+=pulse*(.044+1.41*line+.14*strand+.58*nv*nv)*(.058+.91*flux+.36*abs(compression));
   color+=canal*(vec3(.002,.038,.045)+pulse*(.038+flux)*nv+line*gold*.72);
   gl_FragColor=vec4(color*gain,1.);
 }`

export function contents(g:BufferGeometry){
 const a=g.getAttribute('position'),k=g.index!
 const p=V(),q=V(),r=V()
 let sum=0
 for(let i=0;i<k.count;i+=3){
    p.fromBufferAttribute(a,k.getX(i));q.fromBufferAttribute(a,k.getX(i+1));r.fromBufferAttribute(a,k.getX(i+2))
    sum+=p.dot(q.cross(r))
 }
 return sum/6
}
// Sculpt a family of closed, volume-matched acoustic spaces. Contour and
// pose are schematic. The volumes, ostia and attachment cells come from
// the same four samples as the compliance and series mass in Nasal.inc.
function chamber(index:number){
 const {volume}=sinuses[index]
 const right=index>=2,side=right?-1:1
 const source=new IcosahedronGeometry(1,17)
 source.deleteAttribute('uv');source.deleteAttribute('normal')
 const g=mergeVertices(source)
 source.dispose()
 const a=g.getAttribute('position')
 const shape=(x:number,y:number,z:number)=>{
   const w=.038*Math.sin(5.1*y+z*3.8)*Math.cos(3.7*x+y*2.32)+.019*Math.sin(5.3*x-z*4.47)*Math.sin(y*7.4)
   if(index%2){
      // Sphenoid. Broad posterior dome and flattened medial wall.
      const lower=y<0?1.13:1
      const horizontal=side*x
      const thick=(horizontal<0?.84:1.14)*(1+.09*y)
      return V(7.61*x*thick+side*(4.29*(y+1)-.77*z),12.58*(y*lower+1.13),14.13*z-9.73*(y+1)).multiplyScalar(1+w)
   }
   // Maxilla. The opening sits high in the medial wall. The floor is
   // narrower near the roots of the teeth, the lateral end rounder.
   const h=x*side
   const width=1+.17*y-.064*z
   const aperture=h<0?1+h*.27:1-h*.17
   return V(side*(11.2*(1+h)*(1+.12*h)*width),15.43*y*(1-.13*h)-10.28*(1+h),
            16.82*z*aperture+4.19*(1+h)+1.09*y).multiplyScalar(1+w)
 }
 for(let i=0;i<a.count;i++){
    const p=shape(a.getX(i),a.getY(i),a.getZ(i))
    a.setXYZ(i,p.x,p.y,p.z)
 }
 const scale=Math.cbrt(1000*volume/contents(g))
 g.scale(scale,scale,scale)
 g.computeVertexNormals()
 return g
}
function material(){
 return new ShaderMaterial({vertexShader:vtx,fragmentShader:frag,
    uniforms:{gain:{value:0},flux:{value:0},compression:{value:0},canal:{value:0},mid:{value:V()}},
    transparent:true,blending:AdditiveBlending,side:FrontSide,depthWrite:false})
}
export class Sinus{
 root=new Group()
 sac:Mesh<BufferGeometry,ShaderMaterial>
 tube!:Mesh<BufferGeometry,ShaderMaterial>
 inlet=V()
 outlet=V()
 center=V()
 name:'maxilla'|'sphenoid'
 constructor(readonly index:number,parent:Group){
   this.sac=new Mesh(chamber(index),material())
   this.name=index%2?'sphenoid':'maxilla'
   this.sac.name=this.name
   this.sac.renderOrder=4
   this.root.add(this.sac)
   parent.add(this.root)
 }
 connect(duct:Duct,frame:Frame){
   const i=this.index,{site,radius,length}=sinuses[i]
   const row=duct.indexOf.indexOf(site)
   if(row<0)throw Error('Sinus has no matching cell')
   const side=i<2?1:-1
   const end=i%2?Math.round(duct.sides*.25):i<2?Math.round(duct.sides*.46):Math.round(duct.sides*.04)
   this.inlet.fromBufferAttribute(duct.geometry.attributes.position,row*duct.sides+end)
   this.inlet.sub(frame.v).applyQuaternion(frame.q.clone().invert())
   const axis=(i%2?V(.06*side,1,-.39):V(side,.08,.04)).normalize()
   const surface=this.outlet.copy(this.inlet).addScaledVector(axis,length)
   this.sac.position.copy(surface)
   this.sac.geometry.computeBoundingBox()
   this.sac.geometry.boundingBox!.getCenter(this.center)
   this.sac.material.uniforms.mid.value.copy(this.center)
   this.center.add(surface)
   const f=new Forms()
   // Blend the tube slightly into each chamber at the junction.
   f.turn(this.inlet,axis,[[-.44,radius*1.16],[0,radius],[length,radius],[length+.46,radius*1.16]],0,32)
   const mat=material()
   mat.uniforms.mid.value.copy(this.inlet)
   mat.uniforms.canal.value=1
   const obj=f.mesh(mat,this.name,this.root)
   this.tube=obj as Mesh<BufferGeometry,ShaderMaterial>
   obj.renderOrder=4
 }
 update(s:State,p:Player,duct:Duct,amount:number){
   const site=sinuses[this.index].site
   this.root.visible=amount>.005&&s.areas[site]>0
   if(!this.root.visible)return
   p.head.place(this.root)
   if(!this.tube)this.connect(duct,p.head)
   const {pressure,flow,meter}=sinusAt(s,this.index)
   for(const mesh of [this.sac,this.tube]){
      const u=mesh.material.uniforms
      u.gain.value=amount
      u.flux.value=clamp(135*(!s.slow&&meter?meter.rmsFlow:Math.abs(flow)))
      u.compression.value=Math.tanh((!s.slow&&meter?meter.pressure:pressure)*.009)
   }
 }
}
