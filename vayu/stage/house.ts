import {Color,CubeCamera,HalfFloatType,LinearMipmapLinearFilter,Mesh,Scene,ShaderMaterial,WebGLCubeRenderTarget,WebGLRenderer} from 'three'
import {V} from './space'

// Reflect the same oak, lamp, recess, ceiling and parquet that the
// viewer sees. The room is static. Only the view vector and projected
// intersection with the walls change during the performance.
export class House{
 private map=new WebGLCubeRenderTarget(512,{type:HalfFloatType,generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
 private center=V(310,700,-55)
 private camera=new CubeCamera(37,18000,this.map)
 render(r:WebGLRenderer,room:Scene,scene:Scene,glass:ShaderMaterial){
   const color=r.getClearColor(new Color())
   const alpha=r.getClearAlpha(),auto=r.autoClear
   r.setClearColor(0x130c07,1)
   r.autoClear=true
   this.camera.position.copy(this.center)
   this.camera.update(r,room)
   r.setClearColor(color,alpha)
   r.autoClear=auto
   const attach=(m:ShaderMaterial)=>{
      if(!m?.uniforms?.house)return
      m.uniforms.house.value=this.map.texture
      m.uniforms.centre.value=this.center
   }
   scene.traverse(m=>{if(m instanceof Mesh)attach(m.material)})
   attach(glass)
 }
}
