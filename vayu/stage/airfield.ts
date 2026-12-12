import {DataTexture,FloatType,NearestFilter,RGBAFormat,Vector3} from 'three'
import {points} from '../../engine/meters'
import {expansion} from '../../engine/biology'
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
   u.at.value=s.time;u.lung.value=expansion(s);u.drive.value=s.effort;u.jet.value=s.flow
   u.slow.value=+s.slow;u.breath.value=s.inspiration
   u.velocity.value=s.amplitude
   u.pre.value=s.delay||99;u.post.value=s.post||17
   // Cumulative lung displacement carries the bronchial tracer.
   // Include inspiration and the gas lost during compression.
   this.travel=4.5-s.thorax
   u.drift.value=this.travel
   for(let i=0;i<83;i++){
      const k=4*i
      f[k]=s.tract[i];f[k+1]=s.speed[i];f[k+2]=s.areas[i]
      f[k+3]+=(Math.abs(f[k+1])-f[k+3])*clamp(dt*18)
   }
   for(let i=0;i<17;i++){
      const k=(83+i)*4
      f[k]=s.bowl[i];f[k+2]=s.shank[i]
      f[k+1]+=clamp(dt*14)*(Math.abs(f[k])-f[k+1])
      f[k+3]+=clamp(dt*14)*(Math.abs(f[k+2])-f[k+3])
   }
   const edge=400
   f[edge]=s.bellPressure;f[edge+2]=s.flux
   f[edge+1]+=clamp(dt*9)*(Math.abs(s.bellPressure)-f[edge+1])
   f[edge+3]+=clamp(dt*11)*(Math.abs(s.flux)-f[edge+3])
   for(let i=0;i<128;i++){
      const k=512+4*i
      f[k]=s.borePressure[i]
      f[k+1]+=clamp(dt*9)*(Math.abs(f[k])-f[k+1])
      f[k+2]=s.boreFlow[i]
      f[k+3]+=clamp(dt*11)*(Math.abs(f[k+2])-f[k+3])
   }
   for(let i=0;i<240;i++){
      const k=1024+i*4
      f[k]=s.branches[i]
      const j=i%80,n=(i/80)|0
      f[k+2]=j<32?s.branches[i+32]:j>=72?s.shortFlow[8*n+j-72]:j===65?s.commonFlow[2*n+1]:j===64?s.commonFlow[2*n]:0
      f[k+3]+=clamp(dt*13)*(Math.abs(f[k+2])-f[k+3])
      f[k+1]+=clamp(dt*10)*(Math.abs(f[k])-f[k+1])
   }
   const m=s.meters
   if(m&&!s.slow){
     // The active measurement pass integrates every four audio frames.
     // Use its envelopes for the glass, and the raw values for phase mode.
     const fill=(pixel:number,site:number)=>{
        const k=pixel*4,h=site*5
        f[k+1]=m[h+2];f[k+3]=m[h+3]
     }
     for(let i=0;i<83;i++){
        f[4*i+1]=m[5*i+1];f[4*i+3]=m[5*i+3]
     }
     for(let i=0;i<17;i++)fill(83+i,points.cup+i)
     fill(100,points.rim)
     for(let i=0;i<128;i++)fill(128+i,points.body+i)
     for(let i=0;i<3;i++){
        const p=256+80*i
        for(let j=0;j<40;j++)fill(p+(j>=32?40:0)+j,points.path+i*40+j)
        for(let j=0;j<2;j++)fill(p+64+j,points.window+i*2+j)
     }
   }
   this.map.needsUpdate=true
 }
}
export const flowShader=`
uniform float at,lung,drive,jet,breath,slow,velocity,drift,pre,post;
uniform sampler2D field;
vec4 air(float i){return texture2D(field,vec2((clamp(i,0.,82.)+.5)/128.,.125));}
vec4 interpolateFlow(float x){
   int k=int(floor(x)),l=k+1;
   return mix(texelFetch(field,ivec2(k%128,k/128),0),texelFetch(field,ivec2(l%128,l/128),0),fract(x));
}
vec4 bore(float x){return interpolateFlow(128.+clamp(x,0.,127.));}
vec4 bowl(float x){return interpolateFlow(83.+clamp(x,0.,16.));}
vec4 port(float j,float k){return interpolateFlow(256.+80.*j+k);}
vec2 valve(float j,float k){
   float x=80.*j+k;
   return texture2D(field,vec2((mod(floor(x),128.)+.5)/128.,.625+floor(x/128.)*.25)).rg;
}
float sat(float x){return clamp(x,0.,1.);}
`
