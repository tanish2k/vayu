import {
 BufferAttribute,BufferGeometry,DoubleSide,DynamicDrawUsage,Group,Mesh,ShaderMaterial,ShapeUtils,Vector2,Vector3
} from 'three'
import {V,clamp,mix} from './space'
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
const frag=lighting+`
 varying vec3 P,N,t,local;
 uniform float force,effort,fold,press,portion;
 void main(){
   vec3 v=normalize(cameraPosition-P),n=normalize(N);
   n*=dot(n,v)<0.?-1.:1.;
   float nv=sat(dot(n,v));
   float edge=pow(1.-nv,2.);
   float enamel=step(3.5,t.x)*step(t.x,4.5);
   float oral=step(1.5,t.x);
   float lower=step(.5,t.x);
   float valve=step(4.5,t.x);
   float face=smoothstep(.81,.98,t.z);
   float scale=mix(1.,.56,oral);
   float x=local.x*scale,y=local.y*scale*mix(1.,-1.,lower);
   float z=local.z;
   float theta=atan(y+2.,x+5.);
   float fibres=14.2*length(vec2(.62*x,y-1.7))+.84*sin(23.*theta)+1.46*sin(x*1.43)+1.24*sin(y*.91-x*.33);
   if(oral>.5)fibres=7.*length(vec2(x+23.,1.2*y+9.))+1.47*sin(x*.81-y*.24)+3.*sin(y*.7);
   float layer=sin(.86*x+.83*y+.93*cos(x*.88));
   float lines=sin(fibres+layer*.62);
   float inc=1.-smoothstep(.87,2.9,fwidth(fibres));
   float vein=bellCurve(sin(.88*x+.6*layer-1.72*y),.047);
   float band=.773+.043*lines*inc+.049*layer+.025*sin(fibres*2.51)*inc+.11*vein*inc;
   float grain=.38+.29*sin(.97*x+2.18*y)+.06*sin(3.45*x+1.3*y);
   float mot=sat(.34*force+.2*press+.29*fold+.38*effort);
   vec3 flesh=mix(vec3(.235,.041,.011),vec3(.298,.075,.024),lower);
   flesh=mix(flesh,vec3(.187,.042,.021),oral);
   flesh+=vec3(.103,.043,.023)*grain;
   flesh*=band*(.63+.37*mot);
   flesh*=1.-.33*smoothstep(6.,12.,abs(y))*(1.-oral);
   float focus=bellCurve(x+2.,4.5)*bellCurve(y-4.2,3.1);
   flesh+=candle*focus*(.093+.056*mot)*(1.-oral)*band;
   vec3 r=reflect(-v,n);
   float lin=sat(n.y*.48+n.z*.4+.5);
   vec3 reflected=studio(P,r,.051+.18*face+.09*oral)*(.104+.36*edge);
   float width=min(.21,.42*max(length(dFdx(r)),length(dFdy(r))));
   float strip=boxLight(r,vec3(.64,.83,.74)-P*.00032,vec2(.91,.16),-.27,.08+width);
   float streak=boxLight(r,vec3(-.8,.55,.6),vec2(.61,.05),.44,.042+width);
   vec3 col=flesh*(.35+.55*lin+.26*edge)+warm*.31*edge;
   col+=sun*(.61*strip+.52*streak);
   col+=reflected*vec3(1.,.68,.53);
   col+=vec3(.124,.039,.012)*sat(.5+.5*cos(.2*local.x-.24*z));
   vec3 side=flesh*(.67+.813*lin)*(.74+.2*sin(x*.67-y*.3));
   float bundle=abs(sin(x*1.6+sin(y*1.81)+.61*cos(x*y*.077)));
   side+=vec3(.022,.006,.002)*max(.0,lines)*inc*bundle;
   float line=bellCurve(t.z-.79,.064);
   col=mix(col,side,face);
   float depth=.42+.06*grain+.17*mot+.021*inc*lines;
   col*=mix(.61,depth,face);
   col+=candle*(.37+3.*line)*line*(.91+.21*band);
   col+=sun*line*.58;
   col+=vec3(.72,.13,.015)*pow(sat(lines*.49+.51),17.)*.066*inc*sq(bundle)*(.04+mot*.56);
   col+=vec3(.122,.038,.012)*pow(sat(grain),3.4)*mot;
   float nerve=bellCurve(layer*.26+sin(x*.61+y*.85)+.72*sin(.77*x-y*.47),.016+min(.03,.1*fwidth(x)));
   col+=candle*nerve*(.36+.76*grain)*inc;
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
 populate(section:Contour,bevel=.08){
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
            const d=V().subVectors(a,v).normalize().add(V().subVectors(b,v).normalize())
            // Offset along the inwards normal. Limit the bevel at the
            // free edge where the measured lip gap can be micrometres.
            const sign=this.kind===1?-1:1
            d.set((a.y-b.y)*sign,(b.x-a.x)*sign,0).normalize()
            q.addScaledVector(d,k===0?bevel:k===1?bevel*.26:0)
            q.z-=k===0?.0001:k===1?.32*bevel:bevel
         }
         if(k===0)polygon.push(new Vector2(q.x,q.y))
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
   this.geometry.computeVertexNormals()
   this.geometry.boundingSphere=null
   p.needsUpdate=g.needsUpdate=idx.needsUpdate=true
 }
}
