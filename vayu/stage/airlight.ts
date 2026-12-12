import {ShaderMaterial,Vector3,Vector2,Quaternion,Float32BufferAttribute,BufferGeometry,Points,AdditiveBlending,Matrix4,Texture} from 'three'
import {V,X,Y,Z,yaw,plane,diff,clamp} from './space'
import {turn} from './room'
import {full} from './forms'

// Density is a Gaussian in the cross section of the beam. Integrate
// along the ray around its closest approach to the cone axis. Each
// sample has a radial falloff and separate transmission at the louvres.
const room=yaw(turn)
const start=V(1368,2085,-1548).applyQuaternion(room)
const axis=V(-.94,-1,.258).applyQuaternion(room).normalize()
const lateral=plane(Z,axis),vertical=plane(axis,lateral)
export function airlight(depth:Texture){
 const uniforms={
    source:{value:start},axis:{value:axis},right:{value:lateral},up:{value:vertical},
    unproject:{value:new Matrix4()},lens:{value:V()},depths:{value:depth},clock:{value:0},energy:{value:1.},
    limits:{value:new Vector2(5,16000)}}
 const field=new ShaderMaterial({depthTest:false,depthWrite:false,uniforms,
   vertexShader:`
   varying vec2 vST;
   varying vec3 ray;
   uniform mat4 unproject;
   uniform vec3 lens;
   void main(){
     vec4 farPlane=unproject*vec4(position.xy,1.,1.);
     ray=farPlane.xyz/farPlane.w-lens;
     vST=position.xy*.5+.5;
     gl_Position=vec4(position.xy,0.,1.);
   }`,
   fragmentShader:`
   varying vec2 vST;
   varying vec3 ray;
   uniform vec3 lens,source,axis,right,up;
   uniform float clock,energy;
   uniform sampler2D depths;
   uniform vec2 limits;
   float noise(vec3 v){
     v=fract(v*vec3(.1031,.11369,.13787));
     v+=dot(v,v.zyx+37.7);
     return fract((v.x+v.z)*v.y);
   }
   float fadeNoise(vec3 p){
     vec3 a=floor(p),b=fract(p);
     b=b*b*(3.-2.*b);
     vec3 h=vec3(1.,0.,0.);
     return mix(mix(mix(noise(a),noise(a+h.xyy),b.x),mix(noise(a+h.yxy),noise(a+h.xxy),b.x),b.y),
                 mix(mix(noise(a+h.yyx),noise(a+h.xyx),b.x),mix(noise(a+h.yxx),noise(a+vec3(1.)),b.x),b.y),b.z);
   }
   float sq(float x){return x*x;}
   void main(){
     vec3 D=normalize(ray);
     vec3 p=lens-source;
     float t=dot(D,axis),q=max(.008,1.-t*t);
     float T=(t*dot(p,axis)-dot(p,D))/q;
     float d=texture2D(depths,vST).r;
     float farZ=length(ray)*limits.x/(limits.y-d*(limits.y-limits.x));
     float mid=clamp(T,0.,farZ);
     vec3 a=p+D*mid;
     float v=dot(a,axis);
     float r=81.+.129*clamp(v,0.,2650.);
     float rho2=dot(a-axis*v,a-axis*v);
     float amount=0.;
     if(rho2<10.*r*r&&v>-490.&&v<3650.){
       float span=1.78*r*inversesqrt(q);
       float from=max(0.,mid-span);
       float to=min(farZ,mid+span);
       float width=max(.01,to-from);
       float offset=fract(noise(vec3(gl_FragCoord.xy,1.))*.83+.085);
       for(int i=0;i<10;i++){
         float s=from+(float(i)+offset)*(.1*width);
         vec3 x=p+D*s;
         float u=dot(x,axis);
         float r=73.+.149*clamp(u,0.,2894.);
         vec2 b=vec2(dot(x,right),dot(x,up))/r;
         float f=dot(b,b);
         float edge=exp(-.57*f);
         // A finite source behind narrow openings, with a broad skirt.
         // A few separate openings at the top of the room. Their
         // penumbrae widen with distance and overlap on the floor.
         float a=b.x+.09*b.y;
         float widthScale=.81+.43*smoothstep(210.,2150.,u);
         float slits=.102+.94*exp(-sq((a+.07)/(.128*widthScale)));
         slits+=.39*exp(-sq((a+.344)/(.09*widthScale)))+.28*exp(-sq((a-.384)/(.218*widthScale)));
         slits+=.59*exp(-sq((a-.14)/(.053*widthScale)))+.14*exp(-sq((a+.803)/(.113*widthScale)));
         float core=exp(-1.41*f)*slits;
         vec3 z=x*.0057+clock*vec3(-.049,.063,-.022);
         float haze=.41+1.26*fadeNoise(z);
         float fall=1./(1.+sq(u/1278.));
         float hi=1.-smoothstep(790.,2379.,u);
         float lo=1.-smoothstep(1199.,3148.,u);
         amount+=smoothstep(-94.,53.,u)*fall*haze*(core*1.16*hi+.139*edge*lo)*.1*width/r;
       }
     }
     vec3 color=vec3(.6,.227,.054)*amount*energy;
     vec3 air=vec3(.0042,.0029,.0022)*(1.-exp(-farZ*.000122));
     gl_FragColor=vec4(color+air,1.);
   }`})
 let s=2430267
 const rand=()=>{s=Math.imul(48271,s)>>>0;return s/4294967296}
 const count=5361
 const p=new Float32Array(count*3),life=new Float32Array(count*4)
 for(let i=0;i<count;i++){
   const u=rand()*2706,t=rand()*full,r=(74+u*.141)*Math.sqrt(rand())*1.51
   const x=r*Math.cos(t),y=r*Math.sin(t)
   start.clone().addScaledVector(axis,u).addScaledVector(lateral,x).addScaledVector(vertical,y).toArray(p,i*3)
   life.set([rand()*full,.21+rand()**4*.99,u,r],i*4)
 }
 const g=new BufferGeometry()
 g.setAttribute('position',new Float32BufferAttribute(p,3))
 g.setAttribute('life',new Float32BufferAttribute(life,4))
 const dust=new Points(g,new ShaderMaterial({
   uniforms:{...uniforms,pupil:{value:0},targetZ:{value:0},pixels:{value:900}},depthTest:true,depthWrite:false,blending:AdditiveBlending,transparent:true,
   vertexShader:`
   attribute vec4 life;
   uniform float clock,pixels,pupil,targetZ;
   uniform vec3 right,axis,source;
   varying float bright;
   void main(){
     float t=clock*(.28+.093*sin(life.x));
     vec3 offset=vec3(35.*sin(life.x+t),46.*cos(life.x*.72+t*.71),27.*sin(life.y*4.+t*.54));
     vec3 a=position+offset;
     float r=length(cross(axis,a-source));
     float v=life.z;
     float f=r/(82.+v*.105);
     float sparkle=.55+.45*pow(clamp(.5+.5*sin(life.x*12.72+t*1.21),0.,1.),4.);
     float flux=(1.-smoothstep(806.,2580.,v))*(1.-smoothstep(.31,1.51,f));
     vec4 camera=modelViewMatrix*vec4(a,1.);
     gl_Position=projectionMatrix*camera;
     float pix=projectionMatrix[1][1]*pixels*life.y/max(5.,-camera.z);
     float haze=min(.041*pixels,.43*pupil*abs(1.-targetZ/max(1.,-camera.z)));
     float d=clamp(1.56*pix+haze*.76,1.38,22.);
     float macro=smoothstep(508.,1696.,targetZ);
     bright=flux*sparkle*min(2.87,pix*pix/(d*d)*11.8)*(.37+.28*life.y)*(.07+.75*macro);
     gl_PointSize=d;
   }`,
   fragmentShader:`
   varying float bright;
   uniform float energy;
   void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=dot(p,p);
      gl_FragColor=vec4(energy*vec3(2.2,.75,.151)*bright*exp(-3.7*r),1.);
   }`
 }))
 dust.name='Dust'
 return {field,dust}
}
