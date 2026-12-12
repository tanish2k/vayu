import {DataTexture,FloatType,NearestFilter,RGBAFormat,Vector3} from 'three'
import {clamp} from './space'
import type {State} from './state'

// First row follows the trachea, mouth and nasal ducts. The second row
// follows the pressure wave from the cup to the flared bell.
export class AirField{
 data=new Float32Array(128*4*4)
 map=new DataTexture(this.data,128,4,RGBAFormat,FloatType)
 uniforms={field:{value:this.map},at:{value:0},lung:{value:0},drive:{value:0},jet:{value:0},breath:{value:0},slow:{value:0},velocity:{value:0},drift:{value:0},pre:{value:99.},post:{value:17.}}
 constructor(){
   this.map.minFilter=this.map.magFilter=NearestFilter
   this.map.needsUpdate=true
 }
 travel=0
 update(s:State,dt:number){
   const u=this.uniforms,f=this.data
   u.at.value=s.time;u.lung.value=s.fill;u.drive.value=s.effort;u.jet.value=s.flow
   u.slow.value=+s.slow;u.breath.value=s.inspiration
   u.velocity.value=s.amplitude
   u.pre.value=s.delay||99;u.post.value=s.post||17
   this.travel+=dt*(s.flow-s.inspiration*1.16)*(s.slow?.22:1)
   u.drift.value=this.travel
   for(let i=0;i<83;i++){
      const k=4*i
      f[k]=s.tract[i];f[k+1]=s.speed[i];f[k+2]=s.areas[i]
      f[k+3]+=(Math.abs(f[k+1])-f[k+3])*clamp(dt*18)
   }
   for(let i=0;i<128;i++){
      const k=512+4*i
      f[k]=s.wave[i]
      f[k+1]+=clamp(dt*9)*(Math.abs(f[k])-f[k+1])
      f[k+2]=s.wave[Math.min(127,i+1)]-s.wave[Math.max(0,i-1)]
      f[k+3]=1
   }
   for(let i=0;i<240;i++){
      const k=1024+i*4
      f[k]=s.branches[i]
      f[k+1]+=clamp(dt*10)*(Math.abs(f[k])-f[k+1])
   }
   this.map.needsUpdate=true
 }
}
export const flowShader=`
uniform float at,lung,drive,jet,breath,slow,velocity,drift,pre,post;
uniform sampler2D field;
vec4 air(float i){return texture2D(field,vec2((clamp(i,0.,82.)+.5)/128.,.125));}
vec4 bore(float x){return texture2D(field,vec2((clamp(x,0.,127.)+.5)/128.,.375));}
vec2 valve(float j,float k){
   float x=80.*j+k;
   return texture2D(field,vec2((mod(floor(x),128.)+.5)/128.,.625+floor(x/128.)*.25)).rg;
}
float sat(float x){return clamp(x,0.,1.);}
`
