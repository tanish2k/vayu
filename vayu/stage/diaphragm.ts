import {BufferGeometry,BufferAttribute,Group,Mesh,ShaderMaterial,DynamicDrawUsage,AdditiveBlending,DoubleSide,Vector3} from 'three'
import {V,clamp,mix,soft} from './space'
import {excursion,type Motion} from '../../engine/pulmonary'
import type {State} from './state'
import lighting from './reflections.glsl'

// Project the resting pleural surface onto the lower thorax. Keep the
// inferior envelope, then form two domes and the intervening saddle.
// The two surfaces share one axial excursion law at the posterior base.
function envelope(g:BufferGeometry){
 const width=265,height=200
 const table=new Float32Array(width*height).fill(Infinity)
 const a=V(),b=V(),c=V(),index=g.index!,p=g.attributes.position
 const get=(v:Vector3,j:number)=>v.fromBufferAttribute(p,index.getX(j)).add(origin)
 const origin=V(132,0,88)
 for(let j=0;j<index.count;j+=3){
    get(a,j);get(b,j+1);get(c,j+2)
    const xx=Math.min(width-1,Math.max(a.x,b.x,c.x))
    const zz=Math.min(height-1,Math.max(a.z,b.z,c.z))
    const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)))
    const z0=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z)))
    b.sub(a);c.sub(a)
    const det=b.x*c.z-b.z*c.x
    if(Math.abs(det)<1e-9)continue
    for(let z=z0;z<=zz;z++){
       for(let x=x0;x<=xx;x++){
          const u=((x-a.x)*c.z-(z-a.z)*c.x)/det
          const v=((z-a.z)*b.x-(x-a.x)*b.z)/det
          if(u>=0&&v>=0&&u+v<=1){
             const i=x+z*width
             table[i]=Math.min(table[i],a.y+u*b.y+v*c.y)
          }
       }
    }
 }
 return (x:number,z:number)=>{
   const x0=Math.round(x+origin.x),z0=Math.round(z+origin.z)
   let best=Infinity
   for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
      best=Math.min(best,table[x0+j+width*(z0+k)]+.32*(j*j+k*k))
   }
   return best-3.65
 }
}
const vert=`
attribute vec3 trial;
varying vec3 P,N,local;
void main(){
   local=trial;
   P=(modelMatrix*vec4(position,1.)).xyz;
   N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const frag=lighting+`
varying vec3 P,N,local;
uniform float focus,muscle,draw;
void main(){
   vec3 v=normalize(cameraPosition-P),n=normalize(N);
   if(dot(n,v)<0.)n=-n;
   float f=sat(dot(n,v));
   float rim=pow(1.-f,2.97);
   float x=abs(local.x),z=local.z-19.;
   vec2 q=vec2(x,z);
   float r=length(q);
   float spindle=atan(z,x+14.);
   float bend=spindle+.057*sin(.022*x+.43*sin(z*.08))+.017*sin((x+1.3*z)*.051);
   float fibre=bend*177.+.32*sin(x*.61+.37*z)+.37*sin(z*.714);
   float band=pow(sat(.5+.5*sin(fibre)),8.)*(1.-smoothstep(.27,4.,fwidth(fibre)));
   float layer=.5+.5*sin(26.1*bend+.13*sin(z*.286)+.49*cos(x*.14));
   float mid=1.-smoothstep(.48,1.,length(vec2(x/67.,(z-8.)/52.)));
   float turn=smoothstep(.47,1.,f);
   float strength=.38+.37*abs(muscle)+.35*draw;
   vec3 tendon=vec3(.322,.177,.079)*(.611+.29*turn);
   vec3 tissue=mix(candle*strength*(.16+.36*layer*band+.071*layer),tendon,mid);
   vec3 fringe=warm*(.72+.41*abs(muscle))*rim;
   vec3 highlight=studio(P,reflect(-v,n),.185)*(.009+.026*rim);
   vec3 light=(tissue+fringe+highlight)*(.069+.75*focus);
   gl_FragColor=vec4(light,1.);
}`
export class Diaphragm{
  mesh:Mesh<BufferGeometry,ShaderMaterial>
  private axial:Float32Array
  private blend=0
  constructor(shell:BufferGeometry,root:Group){
     const check=envelope(shell)
     const width=117,height=79,count=width*height
     const p=new Float32Array(3*count),a=new Float32Array(count)
     const idx:number[]=[]
     for(let j=0;j<height;j++){
        const k=2*j/(height-1)-1
        const radius=105*(1-Math.abs(k*.997)**2.65)**(1/2.59)
        for(let i=0;i<width;i++){
           const n=j*width+i,x=(2*i/(width-1)-1)*radius
           const z=23+70*k+Math.max(0,-k)**2*(11.36+3.8*Math.exp(-((x/31)**2)))
           const r=((Math.hypot(x,17)-53)/72)**2+((z-24)/83)**2
           const centre=8.2*Math.exp(-((x/21)**2))*(1-.29*k)
           const upper=415-54*r-centre+.18*(z-26)-6*Math.tanh(x/16)
           const y=Math.min(upper,check(x,z))
           p[3*n]=x;p[3*n+1]=y;p[3*n+2]=z
           if(i&&j)idx.push(n-width-1,n-1,n-width,n-width,n-1,n)
        }
     }
     // Relax local changes of curvature under the pleura. Do not move
     // any point through the opposing surface.
     for(let j=0;j<6;j++){
        const q=p.slice()
        for(let n=width+1;n<count-width-1;n++){
           if(n%width===width-1||n%width===0)continue
           const i=3*n+1
           const lo=(q[i-3]+q[i+3]+q[i-3*width]+q[i+3*width])*.25
           p[i]=Math.min(p[i],mix(p[i],lo,.85))
        }
     }
     for(let i=0;i<count;i++)a[i]=excursion(p[i*3],p[i*3+1],p[i*3+2])
     this.axial=a
     const g=new BufferGeometry()
     g.setAttribute('position',new BufferAttribute(p.slice(),3).setUsage(DynamicDrawUsage))
     g.setAttribute('trial',new BufferAttribute(p,3))
     g.setIndex(idx);g.computeVertexNormals()
     const mat=new ShaderMaterial({
        vertexShader:vert,fragmentShader:frag,side:DoubleSide,
        transparent:true,depthWrite:false,blending:AdditiveBlending,
        uniforms:{focus:{value:0},muscle:{value:0},draw:{value:0}}
     })
     this.mesh=new Mesh(g,mat)
     this.mesh.name='diaphragm';this.mesh.renderOrder=4
     root.add(this.mesh)
  }
  update(s:State,v:Motion,dt:number,focus:number){
     const {geometry:g,material:mat}=this.mesh
     const a=g.attributes.position,b=g.attributes.trial
     this.blend=mix(this.blend,focus,soft(dt,14))
     mat.uniforms.focus.value=this.blend
     mat.uniforms.muscle.value=clamp(s.muscle/5480,-1,1)
     mat.uniforms.draw.value=clamp(s.inspiration)
     for(let i=0;i<a.count;i++){
         a.setXYZ(i,b.getX(i)*v.x,b.getY(i)-v.delta*this.axial[i],29+(b.getZ(i)-29)*v.z)
     }
     a.needsUpdate=true
     g.computeVertexNormals();g.boundingBox=null;g.boundingSphere=null
  }
}
