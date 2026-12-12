import {normals} from './moving'
import stress from './stress.glsl'
import {
 BufferAttribute,BufferGeometry,DoubleSide,DynamicDrawUsage,Group,Mesh,ShaderMaterial,ShapeUtils,Vector2,Vector3
} from 'three'
import {V,clamp,mix,range} from './space'
import lighting from './reflections.glsl'

const vert=`
 attribute vec3 grain;
 varying vec3 P,N,t,local;
 void main(){
    t=grain;
    P=(modelMatrix*vec4(position,1.)).xyz;
    N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
    local=position;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
const frag=lighting+stress+`
 varying vec3 P,N,t,local;
 uniform float force,effort,fold,press,portion;
 float wisps(vec2 q){
   vec2 f=fract(q),a=floor(q);
   f=f*f*(3.-2.*f);
   vec3 p=vec3(a,7.);
   return mix(mix(hash31(p),hash31(p+vec3(1.,0.,0.)),f.x),
              mix(hash31(p+vec3(0.,1.,0.)),hash31(p+vec3(1.,1.,0.)),f.x),f.y);
 }
 void main(){
   vec3 v=normalize(cameraPosition-P),n=normalize(N);
   n*=dot(n,v)<0.?-1.:1.;
   float nv=sat(dot(n,v));
   float edge=pow(1.-nv,2.);
   float enamel=step(3.5,t.x)*step(t.x,4.5);
   float oral=step(1.5,t.x);
   float palatine=1.-step(.5,abs(t.x-3.));
   float lower=1.-step(.5,abs(t.x-1.));
   float valve=step(4.5,t.x);
   float face=smoothstep(.81,.98,t.z);
   float scale=mix(1.,.51,oral);
   float x=local.x*scale,y=local.y*scale*mix(1.,-1.,lower);
   float z=local.z;
   vec2 p=vec2(x+.27*z,y+.09*z);
   // Strands follow the two intersecting muscle directions. Small
   // distortions follow material coordinates as the tongue arches.
   vec2 longAxis=mix(vec2(4.1,y-4.),vec2(x+42.,y+18.),oral);
   longAxis=normalize(longAxis+vec2(1e-5));
   float cloud=wisps(p*.33);
   float weave=wisps(p*.62+1.52*cloud);
   vec2 bent=p+.66*longAxis*weave+.91*vec2(wisps(p*.75),wisps(p*.42));
   float radius=length(mix(bent*vec2(1.,.69)+vec2(6.,-2.),bent+vec2(36.,20.),oral));
   float arc=mix(bent.y-.69*bent.x,bent.y-bent.x*.17+.023*sq(x+18.),oral);
   float under=wisps(vec2(.3*bent.x,arc*4.52));
   float fibre=wisps(vec2(.49*bent.y,radius*6.72));
   float detail=1.-smoothstep(.13,.46,fwidth(arc));
   float grain=.38*cloud+.3*weave+.32*mix(.5,.5*(under+fibre),detail);
   float mot=sat(.27*force+.31*press+.24*fold+.38*effort);
   vec3 pigment=mix(vec3(.181,.031,.011),vec3(.19,.043,.018),lower);
   pigment=mix(pigment,vec3(.135,.028,.012),oral);
   pigment=mix(pigment,vec3(.171,.071,.028),palatine);
   float band=.38+.59*wisps(p*.097)+.21*weave+.18*grain;
   float depth=bellCurve(x+4.,2.8)*bellCurve(y-3.1,3.7);
   vec3 flesh=pigment*(.19+1.6*grain)*(.49+.38*mot)*band;
   flesh*=1.-.57*smoothstep(6.,12.,abs(y))*(1.-oral);
   flesh+=candle*depth*(.029+.046*mot)*(1.-oral)*(.26+.89*grain);
   vec3 r=reflect(-v,n);
   float lin=sat(n.y*.4+n.z*.27+.51);
   float width=min(.16,.42*max(length(dFdx(r)),length(dFdy(r))));
   vec3 reflected=studio(P,r,.068+width+.1*face+.08*oral);
   vec3 glint=reflected*vec3(1.,.76,.62)*(.019+.144*edge);
   float strip=boxLight(r,vec3(.64,.83,.74)-P*.00032,vec2(.91,.16),-.27,.08+width);
   float streak=boxLight(r,vec3(-.8,.55,.6),vec2(.61,.05),.44,.042+width);
   vec3 col=flesh*(.55+.66*lin)+warm*(.119*edge+.014*n.y);
   col+=sun*(.34*strip+.24*streak)+glint;
   vec3 side=flesh*(.46+.54*lin);
   float line=bellCurve(t.z-.79,.113);
   col=mix(col,side,face);
   col+=candle*(.12+1.41*line)*line*(.52+.42*band);
   col+=sun*line*.35;
   vec3 domain=vec3(bent.x*.24,bent.y*.29,z*.13);
   domain+=.22*sin(1.49*domain.zxy+.76*domain.yzx);
   vec2 gap=threads(domain);
   float dp=max(.01,fwidth(gap.x)*.66);
   float seam=bellCurve(gap.x,.011+dp)*.011/(.011+dp);
   float knot=bellCurve(gap.y,.039+dp)*.039/(.039+dp);
   float tension=smoothstep(.4,.72,weave)*(.19+.93*mot);
   col+=warm*(.014+.31*tension)*(seam+.55*knot)+sun*.37*knot*knot;
   col+=vec3(.22,.084,.017)*(.163+.34*mot)*pow(max(0.,fibre),4.2)*detail;
   if(enamel>.5){
       vec3 pearl=vec3(.85,.656,.44);
       col=pearl*(.15+.66*lin+.14*grain+.17*edge)+.37*reflected+.53*strip*sun;
       col*=.57;
   }
   if(valve>.5)col=col*vec3(.68,.39,.21)+warm*edge*.14;
   gl_FragColor=vec4(col,portion);
 }`
export function tissue(){
 return new ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:DoubleSide,transparent:true,depthWrite:true,
   uniforms:{force:{value:0},effort:{value:0},fold:{value:0},press:{value:0},portion:{value:1}}})
}
export type Contour=(distance:number)=>Vector3[]

// Skin a closed contour from the mid-sagittal section into the far
// side of the mouth. Close the section on a small rolled edge. The cut
// is a true triangulated surface, so it remains legible when orbiting.
export class Tissue{
 geometry=new BufferGeometry()
 skin:Mesh
 private count=0
 private p!:BufferAttribute
 private g!:BufferAttribute
 private idx!:BufferAttribute
 constructor(parent:Group,mat:ShaderMaterial,public kind:number,public slices=14){
   this.skin=new Mesh(this.geometry,mat)
   this.skin.name=['lip','lip','tongue','palate','throat','nose'][kind]
   this.skin.frustumCulled=false
   this.skin.renderOrder=1
   parent.add(this.skin)
 }
 populate(section:Contour,bevel=.08,cant=0){
   const rim=section(0),n=rim.length,rows=this.slices+3
   if(n!==this.count){
     this.count=n
     this.p=new BufferAttribute(new Float32Array(rows*n*3),3).setUsage(DynamicDrawUsage)
     this.g=new BufferAttribute(new Float32Array(rows*n*3),3)
     this.idx=new BufferAttribute(new Uint16Array(rows*n*6),1).setUsage(DynamicDrawUsage)
     this.geometry.setAttribute('position',this.p)
     this.geometry.setAttribute('grain',this.g)
     this.geometry.setIndex(this.idx)
   }
   const {p,g,idx}=this
   const polygon:Vector2[]=[]
   const q=V()
   let offset=0
   const add=(i:number,j:number,k:number)=>{idx.setXYZ(offset,i,j,k);offset+=3}
   for(let k=0;k<rows;k++){
      const row=k*n
      const ring=k<3?rim:section((k-2)/this.slices)
      for(let i=0;i<n;i++){
         const v=ring[i]
         const u=(i+1)%n
         q.copy(v)
         if(k<=2){
            const a=ring[(i+n-1)%n],b=ring[u]
            const d=V()
            // Offset along the inwards normal. Limit the bevel at the
            // free edge where the measured lip gap can be micrometres.
            const sign=this.kind===1?-1:1
            d.set((a.y-b.y)*sign,(b.x-a.x)*sign,0).normalize()
            q.addScaledVector(d,k===0?bevel:k===1?bevel*.26:0)
            q.z-=k===0?.0001:k===1?.32*bevel:bevel
         }
         if(k===0)polygon.push(new Vector2(q.x,q.y))
         // From the last cell in the tract to the contact surface,
         // move the soft tissue into the cup's tilted frame.
         if(cant){
            const a=cant*range(q.x,-7.14,-2.43)
            const x=q.x*Math.cos(a)+q.z*Math.sin(a)
            q.z=q.z*Math.cos(a)-q.x*Math.sin(a)
            q.x=x
         }
         p.setXYZ(row+i,q.x,q.y,q.z)
         g.setXYZ(row+i,this.kind,i/n,k===0?1:k===1?.79:k===2?.45:0)
         if(k){
            add(row+i-n,row+i,row+u-n)
            add(row+u-n,row+i,row+u)
         }
      }
   }
   for(const [a,b,c] of ShapeUtils.triangulateShape(polygon,[]))add(a,b,c)
   idx.array.fill(0,offset)
   this.geometry.setDrawRange(0,offset)
   normals(this.geometry)
   p.needsUpdate=g.needsUpdate=idx.needsUpdate=true
 }
}
