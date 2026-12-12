import {BackSide,BoxGeometry,DataTexture,DataUtils,HalfFloatType,LinearFilter,Mesh,RGBAFormat,ShaderMaterial,Vector2,Vector4} from 'three'
import {RadiationMap} from '../../engine/bell/map'
import {ordinate} from '../../engine/bell/meridian'
import {bellAt,end,shell} from './bore'
import type {State} from './state'
import {velocity} from './velocity'
import {clamp} from './space'
import fragmentShader from './radiance.glsl'

const vertexShader=`
varying vec3 point,eye;
void main(){
   point=position;
   eye=(vec4(cameraPosition-modelMatrix[3].xyz,0.)*modelMatrix).xyz;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const half=DataUtils.toHalfFloat
export class Radiance{
   readonly mesh:Mesh<BoxGeometry,ShaderMaterial>
   readonly arrows:Mesh
   private image:DataTexture
   private data:Uint16Array
   private mean:Float32Array
   private lens:Float32Array
   private lit=false
   constructor(readonly field:RadiationMap){
      const {width:w,height:h,up,down,radial,z0,far,radii,axialBias,radialBias}=field
      this.mean=new Float32Array(w*h)
      this.lens=new Float32Array(w*h)
      this.data=new Uint16Array(w*(h+1)*4)
      const image=this.image=new DataTexture(this.data,w,h+1,RGBAFormat,HalfFloatType)
      image.magFilter=image.minFilter=LinearFilter
      for(let i=0;i<w;i++){
         this.data[4*(i+h*w)]=half(radii[i])
         this.data[4*(i+h*w)+1]=half(i<=up?ordinate(shell,end+field.position(i))+.19:radii[i])
      }
      image.needsUpdate=true
      const r=radii[w-1]
      const geometry=new BoxGeometry(far-z0+2,2*r+2,2*r+2).translate((z0+far)/2,0,0)
      const uniforms={
         dims:{value:new Vector4(up,down,radial,z0)},
         shape:{value:new Vector4(axialBias,radialBias,r,far)},
         pixel:{value:new Vector2(1/w,1/(h+1))},
         sound:{value:image},slow:{value:0},slice:{value:0},probe:{value:0},strength:{value:0}
      }
      const mat=new ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthTest:true,depthWrite:false,side:BackSide})
      this.mesh=new Mesh(geometry,mat)
      this.mesh.position.copy(bellAt(end))
      this.arrows=velocity(field,mat)
      this.mesh.add(this.arrows)
      this.arrows.visible=false
      this.mesh.name='Radiation'
      this.mesh.renderOrder=8
   }
   update(s:State,dt:number){
      const {field:f,data:d,mean,lens}=this
      const {pressure:p,axial:u,outward:v,densitySpeed:z}=f
      if(s.radiator!==f.id){
         f.update(s)
         if(this.lit)mean.fill(0)
         this.lit=false
         return
      }
      // Integrate short staggered exposures over the actual incoming
      // wavefront. Leave the current observation in memory for queries.
      // Slow mode exposes single acoustic instants without averaging.
      const offsets=s.slow?[0]:[561,446,367,243,141,55,0]
      lens.fill(0)
      for(const o of offsets){
         if(!f.update(s,o))continue
         for(let i=0;i<lens.length;i++)lens[i]+=p[i]*p[i]+z*z*(u[i]*u[i]+v[i]*v[i])
      }
      const blend=!this.lit||s.slow?1:1-Math.exp(-clamp(dt,0,.18)*24)
      this.lit=true
      for(let i=0;i<lens.length;i++){
         mean[i]+=blend*(lens[i]/offsets.length-mean[i])
         d[4*i]=half(p[i])
         d[4*i+1]=half(u[i]*z)
         d[4*i+2]=half(v[i]*z)
         d[4*i+3]=half(Math.sqrt(mean[i]))
      }
      this.image.needsUpdate=true
   }
   slice(t:number,slow:boolean){
      this.mesh.material.uniforms.slice.value=t
      this.arrows.visible=t>.002&&slow
   }
   light(strength:number,probe:boolean,slow:boolean){
      const u=this.mesh.material.uniforms
      u.strength.value=strength
      u.probe.value=+probe
      u.slow.value=+slow
      this.mesh.visible=strength>.002&&this.field.valid
   }
}
