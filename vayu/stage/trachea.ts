import {BufferGeometry,BufferAttribute,Group,Mesh,ShaderMaterial,DoubleSide,DynamicDrawUsage} from 'three'
import type {Duct} from './duct'
import {V,mix,range} from './space'
import {normals} from './moving'
import lighting from './reflections.glsl'

// Sleeve below the folds. The inner contour is shared with the lumen.
// The horseshoe cartilage sections have a soft posterior wall.
const vertexShader=`
attribute vec3 surface;
varying vec3 P,N,t;
void main(){
   P=position;
   N=normal;
   t=surface;
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const fragmentShader=lighting+`
uniform float alpha,expose;
varying vec3 P,N,t;
void main(){
   vec3 v=normalize(cameraPosition-P);
   vec3 n=normalize(N);
   if(dot(n,v)<0.)n=-n;
   float r=1.-sat(dot(v,n));
   float rim=pow(r,3.);
   vec3 reflected=studio(P,reflect(-v,n),.097+.066*fwidth(r));
   float x=t.x; // acoustic distance down from the fold
   float cartilage=smoothstep(-.97,-.56,t.y);
   float inside=1.-smoothstep(.68,1.,t.z);
   float light=dot(n,normalize(vec3(1.,1.,-.42)))*.43+.45;
   float rib=.5+.5*cos(x*1.032+sin(3.1*t.y)*.23);
   float collar=smoothstep(2.,18.,x);
   float shaft=exp(-max(x-3.,0.)*.083);
   vec3 color=vec3(.071,.018,.006)*(.51+.97*light);
   color+=vec3(.087,.052,.023)*rib*cartilage*collar;
   color+=reflected*.008+vec3(.116,.057,.024)*rim;
   color+=vec3(.067,.191,.196)*rim*inside*.63;
   color*=mix(.87,.34*shaft+.016,inside*expose);
   float falloff=1.-smoothstep(89.,120.,x);
   gl_FragColor=vec4(color,alpha*falloff);
}`

export class TrachealWall{
  mesh:Mesh<BufferGeometry,ShaderMaterial>
  private subdiv=5
  private p:BufferAttribute
  constructor(readonly duct:Duct,parent:Group){
     const n=duct.sides,rows=38*this.subdiv+1
     const g=new BufferGeometry()
     const count=2*rows*n
     const h=this.p=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage)
     const s=new BufferAttribute(new Float32Array(count*3),3)
     const idx:number[]=[]
     for(let j=0;j<rows*2;j++){
        const k=j<rows?j:2*rows-1-j
        const x=120-3*k/this.subdiv
        for(let l=0;l<n;l++){
           const a=n*j+l,b=n*j+(l+1)%n
           const c=n*((j+1)%(rows*2))+(l+1)%n,d=c+l-(l+1)%n
           s.setXYZ(a,x,Math.sin(2*Math.PI*l/n),+(j>=rows))
           idx.push(a,d,b,d,c,b)
        }
     }
     g.setAttribute('position',h)
     g.setAttribute('surface',s)
     g.setIndex(idx)
     const material=new ShaderMaterial({
          vertexShader,fragmentShader,side:DoubleSide,transparent:true,depthWrite:true,
          uniforms:{alpha:{value:0},expose:{value:0}}
     })
     const mesh=this.mesh=new Mesh(g,material)
     mesh.name='throat';mesh.renderOrder=1
     parent.add(mesh)
  }
  update(amount:number){
    const m=this.mesh
    m.visible=amount>.022
    if(!m.visible)return
    // Only a solid wall should occlude the moving gas inside it.
    m.material.depthWrite=amount>.92
    const show=range(amount,.56,.93)
    m.material.uniforms.alpha.value=mix(.28*amount,1,show)
    m.material.uniforms.expose.value=show
    const {sides:n,geometry:g,points}=this.duct
    const a=g.attributes.position,p=this.p
    const v=V(),u=V(),o=V(),dir=V()
    const rows=38*this.subdiv+1
    for(let k=0;k<rows;k++){
       const t=k/this.subdiv,j=Math.floor(t)
       const x=120-3*t
       const r=range(x,7,23)
       const phase=x*1.032
       o.copy(points[j]).lerp(points[j+1],t-j)
       for(let l=0;l<n;l++){
          const z=n*j+l
          v.fromBufferAttribute(a,z).lerp(u.fromBufferAttribute(a,z+n),t-j)
          dir.copy(v).sub(o).normalize()
          const back=Math.sin(2*Math.PI*l/n)
          const gate=range(back,-.98,-.56)
          const rib=.5+.5*Math.cos(phase+.23*Math.sin(3.1*back))
          const bump=r*gate*rib
          p.setXYZ(k*n+l,v.x,v.y,v.z)
          v.addScaledVector(dir,1.49+.72*bump+.9*(1-r))
          p.setXYZ((2*rows-1-k)*n+l,v.x,v.y,v.z)
       }
    }
    p.needsUpdate=true
    normals(m.geometry)
  }
}
