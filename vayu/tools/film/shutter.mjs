// A symmetric shutter over true in-frame states. The samples span at
// most 1/60 s. A cut never receives light from the neighbouring shot.
export function times(shot){
   switch(shot){
      case 'book':case 'archive':return [8]
      case 'performance':case 'phrase':case 'bell':case 'player':case 'valve':case 'close':
         return [6,8,10]
      case 'enter':case 'airway':case 'tongue':case 'tube':case 'mechanism':
      case 'shine':case 'paths':case 'fingers':case 'aside':
         return [4,5,6,7,8,9,10,11,12]
      default:return [4,6,8,10,12]
   }
}

// Runs inside the browser, only in the offline cinematography tool.
// Integrate radiance plus lens scattering, THEN apply the normal grade
// and grain once. Leave interactive rendering and the audio code alone.
export function shutter(){
 const {world:w}=window.vayu,l=w.lens,r=w.renderer
 const sum=l.studio.clone(),m=l.finish,pass=l.pass.bind(l)
 const weight={value:1}
 const ink=new m.constructor({
   uniforms:{src:{value:null},px:{value:m.uniforms.px.value.clone()},weight,
             bloom:m.uniforms.bloom,bloomTex:m.uniforms.bloomTex},
   vertexShader:m.vertexShader,
   fragmentShader:`
    varying vec2 uvp;
    uniform sampler2D src,bloomTex;
    uniform float weight,bloom;
    void main(){
      vec3 light=texture2D(src,uvp).rgb+texture2D(bloomTex,uvp).rgb*vec3(1.,.84,.73)*bloom;
      gl_FragColor=vec4(light*weight,1.);
    }`,
   transparent:true,blending:2,depthTest:false,depthWrite:false
 })
 if(r.autoClear)throw Error('The optical stages need manual clearing')
 // Interleave one disk of samples across all the subframes. Both the
 // radius and angle vary. This resolves fine lamps and their reflections.
 const f=l.focus
 const step={value:1},offset={value:0}
 Object.assign(f.uniforms,{shutterStep:step,shutterOffset:offset})
 f.fragmentShader='uniform float shutterOffset,shutterStep;\n'+f.fragmentShader
   .replace('vec2 rot=vec2(.3,.953939);',`float phase=2.39996323*shutterOffset;
           vec2 rot=vec2(cos(phase),sin(phase));`)
   .replace('stepAngle=2.39996323;', 'stepAngle=2.39996323*shutterStep;')
   .replace('j<13','j<41')
   .replace('float(j)+.4','float(j)+(shutterOffset+.5)/shutterStep')
   .replaceAll('/13.', '/41.')
 if(!f.fragmentShader.includes('shutterOffset+.5')||!f.fragmentShader.includes('j<41'))
     throw Error('The room lens shader has changed')
 f.needsUpdate=true
 let active=false,first=false,last=false
 l.pass=(material,input,output)=>{
    if(material!==m||!active)return pass(material,input,output)
    if(first){
        r.setRenderTarget(sum)
        r.setClearColor(0,0)
        r.clear(true,false,false)
    }
    pass(ink,input,sum)
    if(last){
        const old=m.uniforms.bloom.value
        m.uniforms.bloom.value=0
        pass(m,sum,output)
        m.uniforms.bloom.value=old
    }
    active=false
 }
 // Constant, symmetric sensor offsets eliminate subpixel shimmer without
 // random vibration of static images. Recompute the inverse for the haze.
 window.shutter=(j,n)=>{
    if(active)throw Error('Incomplete exposure')
    active=true;first=j===0;last=j===n-1
    offset.value=j;step.value=n
    weight.value=(1-.32*Math.cos(2*Math.PI*(j+.5)/n))/(n>1?n:.68)
    const x=j-(n-1)*.5,y=(x*(n===9?4:2)+n*2+(n-1)*.5)%n-(n-1)*.5
    const view=w.view
    view.projectionMatrix.elements[8]+=1.81*x/(n*l.size.x)
    view.projectionMatrix.elements[9]+=1.81*y/(n*l.size.y)
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
 }
}
