import {DataTexture,RedFormat,LinearFilter,Vector4,type ShaderMaterial} from 'three'
import type {Profile} from './forms'

// Unsigned distance in the cutting plane. Each edge follows the same
// meridian used by the lathe, including the rim wire and the receiver.
// Store only the nearest 0.5 mm. This lets even a long sliver triangle
// have a fine bevel without changing the acoustic boundary.
export class Finish{
 profiles:Profile[]=[]
 bind(material:ShaderMaterial,detail:number){
    const padding=.56
    let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
    for(const profile of this.profiles)for(const [x,y] of profile){
       left=Math.min(left,x);bottom=Math.min(bottom,y)
       right=Math.max(right,x);top=Math.max(top,y)
    }
    left-=padding;bottom-=padding;right+=padding;top+=padding
    const density=Math.min(detail,3584/(right-left))
    const width=Math.ceil((right-left)*density),height=Math.ceil((top-bottom)*density)
    const pixels=new Uint8Array(width*height).fill(255)
    const r=padding*density
    for(const profile of this.profiles){
       for(let i=0;i<profile.length;i++){
          const [x,y]=profile[i],[u,v]=profile[(i+1)%profile.length]
          const a=(x-left)*density-.5,b=(y-bottom)*density-.5
          const dx=(u-x)*density,dy=(v-y)*density
          const len=1/Math.max(1e-10,dx*dx+dy*dy)
          const x0=Math.max(0,Math.floor(a+Math.min(dx,0)-r)),x1=Math.min(width-1,a+Math.max(0,dx)+r)
          const y0=Math.max(0,Math.floor(b+Math.min(dy,0)-r)),y1=Math.min(height-1,b+Math.max(0,dy)+r)
          for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
             const X=k-a,Y=j-b
             const t=Math.min(1,Math.max(0,(dx*X+dy*Y)*len))
             const distance=Math.sqrt((X-t*dx)**2+(Y-t*dy)**2)*510/density
             const key=k+width*j
             if(distance<pixels[key])pixels[key]=Math.round(distance)
          }
       }
    }
    const field=new DataTexture(pixels,width,height,RedFormat)
    field.minFilter=field.magFilter=LinearFilter
    field.needsUpdate=true
    material.uniforms.grind.value=field
    material.uniforms.extent.value=new Vector4(left,bottom,density/width,density/height)
 }
}
