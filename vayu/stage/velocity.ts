import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,ShaderMaterial} from 'three'
import type {RadiationMap} from '../../engine/bell/map'
import {clamp} from './space'

// Particle speed at a fixed set of points in one diametral plane.
// The direction is literal. Arrow length saturates in the narrow tube.
const lines=`
uniform sampler2D sound;
uniform float slice;
attribute vec3 site;
varying vec2 coord;
varying float span,visibility,side;
void main(){
  vec4 q=texture2D(sound,site.xy);
  vec2 v=q.yz*vec2(1.,site.z);
  float speed=length(v);
  vec2 axis=v/max(.000001,speed);
  vec2 transverse=vec2(-axis.y,axis.x);
  span=2.+4.35*speed/(23.+speed);
  visibility=smoothstep(1.,36.,speed)*slice;
  side=.5+.5*tanh(.015*q.x);
  coord=uv;
  vec3 p=position+vec3(axis*coord.x+transverse*coord.y,0.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const shape=`
varying vec2 coord;
varying float span,visibility,side;
float segment(vec2 p,vec2 a,vec2 b){
    vec2 d=b-a;
    float u=clamp(dot(d,p-a)/max(.0001,dot(d,d)),0.,1.);
    return length(p-a-d*u);
}
void main(){
   float x=.5*span;
   float s=min(1.45,x*.73);
   float d=min(segment(coord,vec2(-x,0.),vec2(x,0.)),
       segment(vec2(coord.x,abs(coord.y)),vec2(x-s,.77*s),vec2(x,0.)));
   float w=clamp(.57*length(fwidth(coord)),.08,.59);
   float f=1.-smoothstep(.19-w,.19+w,d);
   vec3 color=mix(vec3(.44,.79,1.18),vec3(.73,1.22,1.06),side);
   gl_FragColor=vec4(color,visibility*f*.91);
}`
export function velocity(field:RadiationMap,material:ShaderMaterial){
   const positions:number[]=[],site:number[]=[],uv:number[]=[],idx:number[]=[]
   const {width:w,height:h}=field
   // At the surface, avoid suggesting that fluid escapes through the metal.
   const i0=Math.ceil((field.z0+5)/12),i1=Math.floor((field.far-4)/12)
   for(let i=i0;i<=i1;i++){
      const z=i*12
      const R=field.radius(z)
      const u=(field.column(z)+.5)/w
      for(let j=-7;j<=7;j++){
         const y=j*9.6
         if(Math.abs(y)>R-3.65)continue
         if(field.chamber&&!field.chamber.clear(z,Math.abs(y),3.4))continue
         const q=Math.abs(y)/R,a=field.radialBias
         const c=2*q/(1+a+Math.sqrt((1+a)**2-4*a*q))
         const v=(clamp(c)*field.radial+.5)/(h+1)
         const start=positions.length/3
         for(let k=0;k<4;k++){
            positions.push(z,y,0)
            site.push(u,v,Math.sign(y))
            uv.push(k<2?-4:4,k%2?-1.89:1.89)
         }
         idx.push(start,start+1,start+2,start+1,start+3,start+2)
      }
   }
   const geometry=new BufferGeometry()
   geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
   geometry.setAttribute('site',new Float32BufferAttribute(site,3))
   geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
   geometry.setIndex(idx)
   const arrows=new Mesh(geometry,new ShaderMaterial({vertexShader:lines,fragmentShader:shape,uniforms:material.uniforms,
      side:DoubleSide,depthTest:true,depthWrite:false,transparent:true,forceSinglePass:true}))
   arrows.name='Particle velocity'
   arrows.renderOrder=9
   return arrows
}
