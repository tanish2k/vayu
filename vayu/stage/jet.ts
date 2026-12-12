import {BufferAttribute,BufferGeometry,DoubleSide,Group,Mesh,ShaderMaterial,DynamicDrawUsage} from 'three'
import {lightWithDepth} from './light'
import {slit} from '../../engine/biology'
import {mix,range} from './space'
import type {State} from './state'

const vertexShader=`
 attribute vec3 flow;
 varying vec3 q;
 void main(){
   q=flow;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
const fragmentShader=`
 varying vec3 q;
 uniform float slow,opening,speed,amount;
 void main(){
   float attenuation=1.-smoothstep(.34,1.,q.x);
   float p=q.x<.19?smoothstep(.0,.19,q.x):1.;
   float across=smoothstep(.0,.7,q.y);
   float beam=pow(max(0.,1.-q.z),3.);
   float power=min(1.,abs(speed)/76.);
   vec3 col=mix(vec3(.003,.952,.982),vec3(.022,.196,.735),step(speed,0.)*slow);
   col+=vec3(.58,.881,.84)*power*beam;
   float alpha=amount*opening*attenuation*p*(.13+.58*power)*(.22+.53*across+.54*beam);
   if(alpha<.0003)discard;
   gl_FragColor=vec4(col*alpha,1./gl_FragCoord.w);
 }`
// Parabolic cross-section at the vibrating edges. Transparent bands
// downstream mark the extent of the jet, not resolved turbulent eddies.
export class Jet{
 material=new ShaderMaterial({uniforms:{slow:{value:0},speed:{value:0},opening:{value:0},amount:{value:0}},
   vertexShader,fragmentShader,side:DoubleSide,...lightWithDepth})
 mesh:Mesh
 private pos:BufferAttribute
 private columns=34
 private rows=31
 private trans=6
 constructor(parent:Group){
   const {columns:n,rows:m,trans:h}=this
   const positions=new Float32Array(n*m*h*3),data=positions.slice()
   const indices=[]
   for(let k=0;k<h;k++)for(let i=0;i<m;i++)for(let j=0;j<n;j++){
      const cell=i*n+j+k*n*m
      const t=i/(m-1),u=j/(n-1),q=k/(h-1)
      data[3*cell]=t;data[3*cell+1]=1-u;data[3*cell+2]=Math.abs(2*q-1)
      if(i<m-1&&j<n-1)indices.push(cell,cell+1,cell+n,cell+1,cell+n+1,cell+n)
   }
   const g=new BufferGeometry()
   this.pos=new BufferAttribute(positions,3).setUsage(DynamicDrawUsage)
   g.setAttribute('position',this.pos);g.setAttribute('flow',new BufferAttribute(data,3))
   g.setIndex(indices)
   this.mesh=new Mesh(g,this.material)
   this.mesh.renderOrder=6;this.mesh.frustumCulled=false
   parent.add(this.mesh)
 }
 update(s:State,amount=1){
   const {material,columns:n,rows:m,trans:h}=this
   const aperture=slit(s)
   const u=material.uniforms
   u.slow.value=+s.slow;u.speed.value=s.speedLip
   u.opening.value=range(s.open,0,.98)*s.coupling
   u.amount.value=amount*range(s.pressure,14,341)
   this.mesh.visible=u.amount.value*u.opening.value>.003
   if(!this.mesh.visible)return
   const middle=(s.topZ+s.bottomZ)/2
   for(let j=0;j<n;j++){
     const ratio=j/(n-1),z=-ratio*aperture.radius
     const upper=aperture.edge(z,1),lower=aperture.edge(z,-1)
     for(let i=0;i<m;i++){
        const t=i/(m-1),start=range(t,.0,.24),width=1.-.21*range(t,.54,1.)
        const x=mix(-1.46,7.71,t)
        const wake=range(t,.56,1.)
        const y=mix(upper,lower,.5)
        const dy=(upper-lower)*(.49+.22*(1.-start))*(1.+2.1*wake)
        for(let k=0;k<h;k++){
           this.pos.setXYZ(i*n+j+k*m*n,x+middle*(1-t),y+(2*k/(h-1)-1)*dy,z*width)
        }
     }
   }
   this.pos.needsUpdate=true
 }
}
