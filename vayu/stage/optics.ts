import {airlight} from './airlight'
import focus from './focus.glsl'
import defocus from './defocus.glsl'
import {Matrix4,BackSide,AlwaysDepth,BufferGeometry,BufferAttribute,Mesh,ShaderMaterial,WebGLRenderTarget,WebGLRenderer,PerspectiveCamera,OrthographicCamera,Vector2,Scene,HalfFloatType,UnsignedIntType,DepthTexture,NearestFilter,LinearFilter,Texture,Color} from 'three'

// Keep light in linear HDR through the glass and the lens. Only the last
// pass applies a display curve. The depth of the opaque room controls
// foreground occlusion in the glass shader.
const v=`
varying vec2 uvp;
void main(){uvp=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`
const copy=`uniform sampler2D src;varying vec2 uvp;
void main(){
  vec4 v=texture2D(src,uvp);
  gl_FragColor=vec4(v.rgb,abs(v.a)>16.?abs(v.a):0.);
}`
const down=`
uniform vec2 px;
uniform sampler2D src;
uniform float first;
varying vec2 uvp;
vec3 tap(float i,float j){
  vec3 c=texture2D(src,uvp+vec2(i,j)*px).rgb;
  if(any(isnan(c))||any(isinf(c)))return vec3(0.);
  if(first>.5){
    float l=max(c.r,max(c.g,c.b));
    c*=smoothstep(.28,1.26,l)*mix(.37,1.,smoothstep(.39,3.,l))/(1.+.022*l);
  }
  return c;
}
void main(){
 vec3 a=tap(0.,0.)*4.;
 vec3 b=tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.);
 gl_FragColor=vec4((a+b)*.125,1.);
}`
const up=`
uniform vec2 px;
uniform sampler2D src;
uniform sampler2D original;
varying vec2 uvp;
vec3 tap(float i,float j){return texture2D(src,uvp+vec2(i,j)*px).rgb;}
void main(){
 vec3 a=tap(-1.,0.)+tap(1.,0.)+tap(0.,-1.)+tap(0.,1.);
 vec3 b=tap(-.5,-.5)+tap(.5,-.5)+tap(-.5,.5)+tap(.5,.5);
 vec3 c=texture2D(original,uvp).rgb;
 gl_FragColor=vec4(c+(a+2.*b)*(.84/12.),1.);
}`
const throughMist=`
uniform sampler2D src,scattered,depths;
uniform vec2 px;
varying vec2 uvp;
void main(){
   vec2 uv=uvp;
   vec3 mist=texture2D(scattered,uv).rgb*.44;
   vec2 t=px*1.77;
   mist+=.14*(texture2D(scattered,uv+t).rgb+texture2D(scattered,uv-t).rgb+texture2D(scattered,uv+vec2(t.x,-t.y)).rgb+texture2D(scattered,uv+vec2(-t.x,t.y)).rgb);
   gl_FragColor=vec4(texture2D(src,uv).rgb+mist,1.);
   gl_FragDepth=texture2D(depths,uv).r;
}`
const grade=`
uniform sampler2D src,bloomTex;
uniform float exposure,bloom,grain,phase,fade;
uniform vec2 px;
varying vec2 uvp;
float noise(vec2 v){
  vec3 u=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
  u+=dot(u,u.yxz+33.33);
  return fract((u.x+u.y)*u.z);
}
vec3 display(vec3 v){
  v=max(v,0.);
  vec3 a=v*(2.51*v+.03);
  vec3 b=v*(2.43*v+.59)+.14;
  vec3 g=a/b;
  return clamp(g,0.,1.);
}
void main(){
  vec2 uv=uvp;
  vec2 a=uv-.5;
  float vignette=1.-.58*smoothstep(.115,.62,dot(a,a));
  vec3 x=texture2D(src,uv).rgb;
  vec3 b=texture2D(bloomTex,uv).rgb;
  x+=b*vec3(1.0,.84,.73)*bloom;
  vec3 rgb=display(x*exposure*vignette);
  rgb+=vec3(.00068,.0006,.0006);
  gl_FragColor=vec4(rgb,1.);
  #include <colorspace_fragment>
  float grainValue=noise(gl_FragCoord.xy+phase*vec2(47.,97.))-.5;
  gl_FragColor.rgb=clamp((gl_FragColor.rgb+grainValue*grain)*fade,0.,1.);
}`
function sheet(fragmentShader:string,uniforms:Record<string,unknown>={}){
 return new ShaderMaterial({uniforms:Object.fromEntries(Object.entries({src:null,px:new Vector2(),...uniforms}).map(([k,value])=>[k,{value}])),vertexShader:v,fragmentShader,depthTest:false,depthWrite:false})
}
function hdr(depthBuffer=false,samples=0){
 const r=new WebGLRenderTarget(8,8,{type:HalfFloatType,depthBuffer,samples,minFilter:LinearFilter,magFilter:LinearFilter,generateMipmaps:false})
 return r
}
function background(){
 const env=hdr(true)
 const depth=new DepthTexture(8,8,UnsignedIntType)
 depth.minFilter=NearestFilter;depth.magFilter=NearestFilter
 env.depthTexture=depth
 return env
}
// Closest rear interface. Store linear depth in millimetres with a
// world-space normal so a second refraction and reflection follow the
// joint pose. Opaque furniture and the instrument remain on their own plate.
function reverseGlass(){
 return new ShaderMaterial({side:BackSide,
   vertexShader:`
   varying vec3 exitNormal;
   void main(){
      exitNormal=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
   fragmentShader:`
   varying vec3 exitNormal;
   void main(){gl_FragColor=vec4(normalize(exitNormal),1./gl_FragCoord.w);}
   `})
}
export class Lens{
 exit=hdr(true)
 reverse=reverseGlass()
 room=new Scene()
 insert=new Scene()
 loupe=new OrthographicCamera(-1,1,1,-1,1,2400)
 backdrop=background()
 gas=airlight(this.backdrop.depthTexture!)
 scattered=hdr()
 reduced=hdr()
 private dust=new Scene()
 private studio=hdr()
 private clip=new Matrix4()
 private prior=new Matrix4()
 private blur=-1
 private aperture=sheet(throughMist,{scattered:this.scattered.texture,depths:this.backdrop.depthTexture})
 macro=sheet(defocus,{limits:new Vector2(),focus:1,spread:0,strength:0,scope:0,depths:this.backdrop.depthTexture,
     halfRes:null,quarterRes:null,eighthRes:null,sixteenth:null,thirtysecond:null})
 pupil=19
 focalDistance=1900
 focus=sheet(focus,{targetZ:1,pupil:26,limits:new Vector2(5,16000),reduced:this.reduced.texture,depths:this.backdrop.depthTexture})
 base=hdr(true,4)
 film=hdr(true,4)
 eye=new OrthographicCamera(-1,1,1,-1,0,1)
 flat=new Scene()
 glass=new Scene()
 plate=sheet(copy)
 low=sheet(down,{first:0})
 high=sheet(up,{original:null})
 finish=sheet(grade,{exposure:.88,bloom:.103,grain:.013,phase:0,fade:1,bloomTex:null})
 pyramid=Array.from({length:6},()=>hdr())
 diffusion=Array.from({length:5},()=>hdr())
 quad:Mesh<BufferGeometry,ShaderMaterial>
 size=new Vector2()
 clear=new Color(0x1d1411)
 constructor(public renderer:WebGLRenderer){
   renderer.autoClear=false
   this.dust.add(this.gas.dust)
   this.aperture.depthWrite=true;this.aperture.depthTest=true
   this.aperture.depthFunc=AlwaysDepth
   const g=new BufferGeometry()
   g.setAttribute('position',new BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3))
   this.quad=new Mesh(g,this.plate)
   this.quad.frustumCulled=false
   this.flat.add(this.quad)
   const d=new DepthTexture(8,8,UnsignedIntType)
   d.minFilter=NearestFilter;d.magFilter=NearestFilter
   this.base.depthTexture=d
   const u=this.macro.uniforms
   u.depths.value=d
   ;['halfRes','quarterRes','eighthRes','sixteenth','thirtysecond'].forEach((id,i)=>{u[id].value=this.pyramid[i].texture})
 }
 resize(width:number,height:number){
   if(this.size.x===width&&this.size.y===height)return
   this.size.set(width,height)
   this.gas.dust.material.uniforms.pixels.value=height
   this.exit.setSize(width,height)
   this.backdrop.setSize(width,height)
   this.studio.setSize(width,height)
   this.blur=-1
   this.reduced.setSize(Math.ceil(width/2),Math.ceil(height/2))
   this.scattered.setSize(Math.ceil(width/2),Math.ceil(height/2))
   this.renderer.setSize(width,height,false)
   this.base.setSize(width,height);this.film.setSize(width,height)
   for(let j=0;j<this.pyramid.length;j++){
     width=Math.ceil(width/2);height=Math.ceil(height/2)
     this.pyramid[j].setSize(width,height)
     this.diffusion[j]?.setSize(width,height)
   }
 }
 pass(material:ShaderMaterial,input:WebGLRenderTarget,output:WebGLRenderTarget|null){
   material.uniforms.src.value=input.texture
   material.uniforms.px.value.set(1/input.width,1/input.height)
   this.quad.material=material
   this.renderer.setRenderTarget(output)
   this.renderer.render(this.flat,this.eye)
 }
 render(scene:Scene,view:PerspectiveCamera,t:number){
   const r=this.renderer
   const env=this.backdrop
   const gas=this.gas.field
   const u=gas.uniforms
   view.updateMatrixWorld()
   u.unproject.value.multiplyMatrices(view.matrixWorld,view.projectionMatrixInverse)
   u.lens.value.copy(view.position);u.clock.value=t
   u.limits.value.set(view.near,view.far)
   const f=this.focus.uniforms
   f.limits.value.copy(u.limits.value)
   f.pupil.value=this.pupil*.5*view.projectionMatrix.elements[5]*this.size.y/this.focalDistance
   f.targetZ.value=this.focalDistance
   this.clip.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse)
   // Cache only the stationary room at this exact pose and focus.
   // All haze, dust, instruments and glass are still drawn every frame.
   if(!this.prior.equals(this.clip)||this.blur!==f.pupil.value){
      this.blur=f.pupil.value
      this.prior.copy(this.clip)
      r.setRenderTarget(env)
      r.setClearColor(this.clear)
      r.clear(true,true,true)
      r.render(this.room,view)
      this.low.uniforms.first.value=0
      this.pass(this.low,env,this.reduced)
      this.pass(this.focus,env,this.studio)
   }
   this.quad.material=gas
   r.setRenderTarget(this.scattered)
   r.render(this.flat,this.eye)
   this.pass(this.aperture,this.studio,this.base)
   const particle=this.gas.dust.material.uniforms
   particle.targetZ.value=this.focalDistance
   particle.pupil.value=f.pupil.value
   r.render(this.dust,view)
   r.render(scene,view)
   r.setRenderTarget(this.exit)
   r.setClearColor(0,0)
   r.clear(true,true,true)
   this.glass.overrideMaterial=this.reverse
   r.render(this.glass,view)
   this.glass.overrideMaterial=null
   this.pass(this.plate,this.base,this.film)
   r.clearDepth()
   r.render(this.glass,view)
   if(this.insert.visible&&this.insert.children.length){
      r.clearDepth()
      r.render(this.insert,this.loupe)
   }
   let prev=this.film
   const m=this.macro.uniforms
   if(m.strength.value>.002){
      // The rear-interface and bloom buffers are free until the next
      // optical stage. Reuse them instead of adding a full-resolution set.
      m.focus.value=this.focalDistance
      m.spread.value=f.pupil.value
      m.limits.value.copy(u.limits.value)
      for(let j=0;j<5;j++){
         this.pass(this.low,prev,this.pyramid[j])
         prev=this.pyramid[j]
      }
      this.pass(this.macro,this.film,this.exit)
      prev=this.exit
   }
   const plate=prev
   for(let i=0;i<this.pyramid.length;i++){
      this.low.uniforms.first.value=i===0?1:0
      this.pass(this.low,prev,this.pyramid[i])
      prev=this.pyramid[i]
   }
   for(let i=this.diffusion.length-1;i>=0;i--){
     this.high.uniforms.original.value=this.pyramid[i].texture
     this.pass(this.high,prev,this.diffusion[i])
     prev=this.diffusion[i]
   }
   this.finish.uniforms.bloomTex.value=prev.texture
   this.finish.uniforms.phase.value=Math.floor(t*24)%60
   this.pass(this.finish,plate,null)
 }
}
