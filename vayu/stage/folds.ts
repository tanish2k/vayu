import {BufferGeometry,BufferAttribute,Group,ShaderMaterial,Mesh,DoubleSide,DynamicDrawUsage} from 'three'
import type {State} from './state'
import {normals} from './moving'
import {TrachealWall} from './trachea'
import type {Duct} from './duct'
import lighting from './reflections.glsl'
import stress from './stress.glsl'
import {V,range,mix,clamp} from './space'

const vs=`
attribute vec3 layer;
varying vec3 P,N,g;
void main(){
   P=position;
   N=normalize(normal);
   g=layer;
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const fs=lighting+stress+`
varying vec3 P,N,g;
uniform float inspect,opening,effort,pressure;
void main(){
   vec3 v=normalize(cameraPosition-P);
   vec3 n=normalize(N);
   if(dot(n,v)<0.)n=-n;
   vec3 r=reflect(-v,n);
   float a=abs(g.x);
   float depth=g.z;
   float y=g.y;
   float d=abs(depth);
   float medial=exp(-d*.88)*smoothstep(-9.,-5.3,y)*(1.-smoothstep(6.9,9.4,y));
   float body=1.-smoothstep(.0,5.8,d);
   float rim=pow(sat(1.-dot(n,v)),2.7);
   float aa=clamp(length(fwidth(r))*.46,.004,.25);
   float q=sin(3.5*d+.4*g.x+y*.41)*1.73+.77*sin(y*.51+.62*g.x);
   float strand=.69+.31*cos(9.5*d-g.x*.77+y*.352+q);
   float fibres=pow(sat(.5+.5*sin(32.*d-1.41*a+.18*y+q)),4.)*.31*strand;
   float band=step(-.04,depth)*smoothstep(-9.,-4.,y)*(1.-smoothstep(.36,3.6,depth));
   float lateral=1.-smoothstep(11.2,17.,a);
   vec3 source=normalize(vec3(.37,.76,.29));
   float h=dot(n,source);
   float comp=(.75+.18*effort);
   float light=sat(h*.49+.63);
   vec3 base=vec3(.068,.017,.006)*(.8+.27*strand);
   base+=vec3(.083,.038,.014)*(.4+.55*light)*(.37+.13*strand);
   base+=vec3(.103,.047,.026)*light*body;
   base+=vec3(.768,.429,.187)*medial*(.42+.39*light+.06*pressure);
   base+=vec3(.28,.177,.072)*band*(.28+fibres+strand*.38);
   vec2 cells=threads(vec3(g.xy*vec2(.27,.16),d*.3+.45));
   float pixel=max(.001,fwidth(cells.x)*.77);
   float lace=bellCurve(cells.x,.021+pixel)*.021/(.021+pixel);
   base+=vec3(.162,.038,.012)*lace*(1.-medial);
   base+=vec3(.141,.032,.004)*fibres*comp*light;
   vec3 spec=studio(P,r,.029+aa);
   base+=spec*vec3(.021,.015,.014)*(1.24-.79*aa);
   base+=vec3(.99,.76,.5)*rim*(.34+.41*light)*(.37+medial);
   base+=sun*(2.2*glare(r,vec3(.17,.75,-.38),.001+aa*.01)+
              .49*glare(r,vec3(-.29,.77,-.61),.0114));
   base*=mix(.46,1.,smoothstep(-7.,0.,depth))*(.5+.5*lateral);
   base*=1.-.47*smoothstep(7.,18.,length(g.xy));
   base*=1.-.69*smoothstep(4.,8.,depth);
   float opacity=inspect*mix(.31,1.,smoothstep(.52,.98,inspect));
   gl_FragColor=vec4(base,opacity*(.999+.001*body));
}`

// A surface of finite thickness around the measured aperture. Share the
// interior rings with the airway so that the free edges meet the moving
// air column throughout the breath. The contour outside it is illustrative.
export class Folds{
  sleeve:TrachealWall
  body:Mesh<BufferGeometry,ShaderMaterial>
  private layer:BufferAttribute
  private position:BufferAttribute
  private n:number
  private static rows=33
  constructor(root:Group,readonly duct:Duct){
     this.sleeve=new TrachealWall(duct,root)
     const n=this.n=duct.sides,rows=Folds.rows
     const g=new BufferGeometry()
     const attr=()=>new BufferAttribute(new Float32Array(3*rows*n),3).setUsage(DynamicDrawUsage)
     this.position=attr();this.layer=attr()
     g.setAttribute('position',this.position);g.setAttribute('layer',this.layer)
     const idx:number[]=[]
     for(let j=0;j<rows;j++){
        for(let k=0;k<n;k++){
           const a=n*j+k,b=n*j+(k+1)%n
           const d=n*((j+1)%rows)+k,c=d+(k+1)%n-k
           idx.push(a,d,b,d,c,b)
        }
     }
     g.setIndex(idx)
     const m=new ShaderMaterial({
       side:DoubleSide,transparent:true,depthWrite:true,
       vertexShader:vs,fragmentShader:fs,
       uniforms:{inspect:{value:0},effort:{value:0},pressure:{value:0},opening:{value:0}}
     })
     m.forceSinglePass=true
     this.body=new Mesh(g,m)
     this.body.name='glottis';this.body.renderOrder=2
     root.add(this.body)
  }
  update(s:State,amount:number){
     const {body,n,position:p,layer,duct}=this
     this.sleeve.update(amount)
     body.visible=amount>.018
     if(!body.visible)return
     body.material.depthWrite=amount>.92
     const u=body.material.uniforms
     u.inspect.value=amount;u.effort.value=s.effort
     u.pressure.value=Math.tanh((s.tract[23]-s.tract[24])/110)
     u.opening.value=clamp(s.throat/227)
     const i=40
     const center=duct.points[i]
     const b=duct.geometry.attributes.position
     const at=(k:number,j:number)=>V().fromBufferAttribute(b,j*n+k)
     const right=at(0,i).sub(at(n/2,i)).normalize()
     const anterior=at(n/4,i).sub(at(3*n/4,i)).normalize()
     const axis=V().crossVectors(right,anterior).normalize()
     const q=V(),local=V()
     for(let k=0;k<n;k++){
         const a=k*Math.PI*2/n,cs=Math.cos(a),sn=Math.sin(a)
         const ca=Math.abs(cs),rear=range(sn,-.27,-.88)
         const pillar=range(sn,-.1,-.7)*range(ca,.02,.423)
         const width=17.6+3.63*rear+3.25*pillar-4.84*sn
         const x=cs*width,z=sn*(16.3+.75*rear+1.7*pillar+4.72*range(sn,.41,1))
         const top=7.7+7.61*pillar+.7*sn+1.3*rear-3.9*range(sn,.52,.95)
         const outer=(h:number,w:number)=>center.clone().addScaledVector(axis,h)
               .addScaledVector(right,x*w).addScaledVector(anterior,z*w)
         let count=0
         const save=(v:typeof center,d:number)=>{
            const j=count++*n+k
            p.setXYZ(j,v.x,v.y,v.z)
            local.copy(v).sub(center)
            layer.setXYZ(j,local.dot(right),local.dot(anterior),d)
         }
         const ring=(k0:number)=>at(k,i+k0)
         const lo=ring(-2),down=ring(-1),edge=ring(0),up=ring(1),hi=ring(2)
         const span=(l:typeof center,r:typeof center,t:number,d:number,dy=0)=>{
             q.copy(l).lerp(r,t).addScaledVector(axis,dy)
             save(q,d)
         }
         save(lo,-7)
         span(lo,down,.29,-5.3)
         span(lo,down,.66,-3.8)
         save(down,-2.6)
         span(down,edge,.37,-1.86)
         span(down,edge,.71,-1.25)
         span(down,edge,.925,-.68,-.31)
         span(down,edge,.982,-.35,-.23)
         save(edge,0)
         span(edge,up,.015,.17,.24)
         span(edge,up,.064,.38,.44)
         span(edge,up,.167,.64,.54)
         span(edge,up,.374,1.1,.46)
         span(edge,up,.676,1.77,.23)
         save(up,2.31)
         span(up,hi,.29,2.9)
         span(up,hi,.62,3.7)
         save(hi,4.6)
         const roof=outer(top,.942)
         span(hi,roof,.24,5.8,-.26+.41*pillar)
         span(hi,roof,.48,6.6,.35+.71*pillar)
         span(hi,roof,.712,7.49,1.16+.4*pillar)
         span(hi,roof,.907,8.4,.96)
         save(roof,9.6)
         save(outer(top-1.1,.995),11)
         save(outer(top-2.87,1.022),13)
         save(outer(2,1.03),15)
         save(outer(-2,1.012),17)
         save(outer(-5,.951),19)
         save(outer(-8,.869),21)
         const rim=outer(-9.14,.781)
         save(rim,23)
         span(rim,lo,.25,25,-.29)
         span(rim,lo,.59,26,-.51)
         span(rim,lo,.857,28,-.38)
     }
     p.needsUpdate=true;layer.needsUpdate=true
     normals(body.geometry)
  }
}
