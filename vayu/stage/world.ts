import {WebGLRenderer,PerspectiveCamera,Scene,Group,ShaderMaterial,Vector3,Vector2,Mesh,Raycaster,Vector4} from 'three'
import {Cutaway} from './cutaway'
import {Radiance} from './radiance'
import {RadiationMap} from '../../engine/bell/map'
import {Column} from './column'
import {glass} from './glass'
import {Lens} from './optics'
import {maps} from './pattern'
import {salon} from './salon'
import {House} from './house'
import {Room} from './room'
import {Mouth} from './oral'
import {Throat} from './throat'
import {Lungs} from './lung'
import {AirField} from './airfield'
import {figure,Player} from './player'
import {Trumpet} from './trumpet'
import {steel} from './pistons'
import {V,deg,clamp,range,mix} from './space'
import type {State} from './state'

export type View={target:Vector3,height:number,yaw:number,angle:number,fov:number,squeeze?:number}
export const framing=(target:Vector3,height:number,yaw:number,angle:number,fov:number)=>({target,height,yaw,angle,fov})
export const copyView=(v:View)=>({...v,target:v.target.clone()})
export function between(a:View,b:View,t:number){
 return {...framing(a.target.clone().lerp(b.target,t),a.height*(b.height/a.height)**t,
          mix(a.yaw,b.yaw,t),mix(a.angle,b.angle,t),mix(a.fov,b.fov,t)),squeeze:mix(a.squeeze??1,b.squeeze??1,t)}
}
export const introLength=6.9
export function entry(time:number,aspect=16/9){
 const w=Math.max(1,1.76/aspect)
 // Frame to width on tall displays. Preserve space above the head for
 // navigation, and below the bell for the parameter rail.
 const narrow=range(aspect,1.33,.68)
 const phone=range(aspect,1.02,.49)
 const wide=framing(V(834.96-narrow*536,322,-58.39),2930*Math.pow(w,.23),4,3,18.5)
 const ready=framing(V(220,539-phone*116,63),830*Math.pow(w,.733),6.35,4.75,21)
 const singing=framing(V(254,665-narrow*43-phone*66*w,49),568*w,12.74,5.1,18.85)
 // Gentle anamorphic framing in performance only. Inspection uses a
 // spherical lens so a measured cross section has equal scales.
 const squeeze=1+.086*range(aspect,.63,1.58)
 const r=clamp(time/introLength)
 const t=range(r,0,1)
 const mid=.744
 const v=between(wide,singing,t)
 const midLog=Math.log(ready.height)-mix(Math.log(wide.height),Math.log(singing.height),mid)
 const s=Math.sin(t*Math.PI)/Math.sin(mid*Math.PI)
 v.height*=Math.exp(s*midLog)
 // Rounded transition between room, lap and embouchure.
 v.squeeze=mix(1,squeeze,range(t,.532,1))
 v.target.x+=s*(ready.target.x-mix(wide.target.x,singing.target.x,mid))
 v.target.z+=s*(ready.target.z-mix(wide.target.z,singing.target.z,mid))
 v.target.y+=s*(ready.target.y-mix(wide.target.y,singing.target.y,mid))
 v.yaw+=s*(ready.yaw-mix(wide.yaw,singing.yaw,mid))
 v.angle+=s*(ready.angle-mix(wide.angle,singing.angle,mid))
 v.fov+=s*(ready.fov-mix(wide.fov,singing.fov,mid))
 return {view:v,lift:range(r,.281,.866),fade:range(r,-.069,.105),hud:range(r,.72,.998)}
}
export class World{
 lens:Lens
 renderer:WebGLRenderer
 view=new PerspectiveCamera(15,1,5,32000)
 scene=new Scene()
 air=new AirField()
 column=new Column(this.air)
 lungs!:Lungs
 oral=new Mouth()
 throat=new Throat(this.air)
 bench!:Group
 room!:Room
 house=new House()
 horn!:Trumpet
 cutaway!:Cutaway
 player!:Player
 coat:ShaderMaterial
 get compact(){return this.view.aspect<1.19||this.width<718&&this.height>485}
 width=1
 height=1
 scale=1
 constructor(canvas:HTMLCanvasElement,readonly state:State,test:boolean){
   this.renderer=new WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:test})
   this.lens=new Lens(this.renderer)
   this.coat=glass(this.lens)
 }
 async setup(stage=(value:number,label:string)=>{}){
   stage(.69,'Forming the glass')
   const [model,stock,machined,field,lungs]=await Promise.all([figure(this.coat),maps(),steel(),RadiationMap.open(),Lungs.open(this.air)])
   this.lungs=lungs
   lungs.entrance.value=this.lens.exit.texture
   this.column.radiation=new Radiance(field)
   this.column.root.add(this.column.radiation.mesh)
   stage(.76,'Setting the valves')
   this.player=model
   this.horn=new Trumpet(machined)
   this.cutaway=new Cutaway(this.lens,machined)
   this.horn.root.add(this.column.root)
   stage(.80,'Assembling the room')
   this.bench=salon(stock)
   this.room=new Room(stock)
   this.lens.room.add(this.room.root)
   this.scene.add(this.bench,this.horn.root,this.lungs.root,this.throat.root,this.oral.root)
   this.lens.glass.add(this.player.skin)
   stage(.84,'Focusing the light')
 }
 prime(){
   // The GPU driver can defer pipeline creation until the first
   // draw. Warm every inspection material on an offscreen pixel.
   // Keep geometry that needs acoustic data unconnected until live.
   const {renderer:r}=this
   this.house.render(r,this.lens.room,this.scene,this.coat)
   this.pose(0,1,true,1,1,1,1,1)
   this.aim(entry(introLength,16/9).view)
   this.oral.jet.mesh.visible=true
   this.column.root.visible=true
   this.column.radiation.mesh.visible=true
   this.column.radiation.arrows.visible=true
   for(const v of this.throat.sinuses){
      v.root.visible=true
      v.sac.frustumCulled=false
   }
   r.setRenderTarget(this.lens.base)
   r.setScissor(0,0,1,1);r.setScissorTest(true)
   r.render(this.scene,this.view)
   const lens=this.lens
   lens.pass(lens.macro,lens.base,lens.exit)
   r.setScissorTest(false);r.setRenderTarget(null)
   for(const v of this.throat.sinuses)v.sac.frustumCulled=true
   this.column.radiation.arrows.visible=false
 }
 size(width:number,height:number,scale=1){
   this.width=width;this.height=height;this.scale=scale
   this.view.aspect=width/height
   this.lens.resize(Math.round(width*scale),Math.round(height*scale))
 }
 pose(dt:number,cut=0,shown=true,section=0,focus=0,nose=0,muscle=0,larynx=0){
   const {state:s,player,horn,air,lungs,throat}=this
   air.update(s,dt)
   player.update(s)
   player.skin.visible=shown
   player.trunk.place(lungs.root)
   lungs.update(s,dt,muscle)
   lungs.root.visible=shown
   lungs.intensity.value=1-larynx*.9985
   this.oral.update(s,player,shown?section:0)
   this.oral.mat.uniforms.portion.value*=1-.73*nose
   throat.update(s,player,dt,focus,section,nose,larynx)
   throat.root.visible=shown
   player.horn.place(horn.root)
   horn.update(s,cut,section)
   this.column.radiation.update(s,dt)
   this.column.update(s,cut)
   this.column.mat.uniforms.preview.value=section
   const u=this.coat.uniforms
   u.section.value=section
   u.nasal.value=nose
   this.lens.macro.uniforms.scope.value=larynx
   u.larynx.value=larynx
   u.folds.value.copy(throat.duct.points[40])
   u.lungA.value.copy(player.trunk.at(V(-66,492,31)))
   u.lungB.value.copy(player.trunk.at(V(67,492,31)))
   u.reveal.value=.74+.25*range(s.lift,.64,1.)
   u.pressure.value=s.effort;u.breath.value=s.fill;u.grip.value=s.grip
 }
 aim(v:View){
   const {view,lens,coat}=this
   const h=v.height
   const r=h*.5/Math.tan(v.fov*deg*.5)
   view.near=clamp(r*.033,.61,153)
   view.fov=v.fov
   view.position.setFromSphericalCoords(r,Math.PI*.5-v.angle*deg,v.yaw*deg).add(v.target)
   view.lookAt(v.target)
   const aspect=view.aspect
   view.aspect/=v.squeeze??1
   view.updateProjectionMatrix();view.updateMatrixWorld()
   view.aspect=aspect
   lens.focalDistance=r
   lens.macro.uniforms.strength.value=range(h,327,128)
   lens.pupil=clamp(18.75*Math.min(1,h/435)**.88+range(h,976,2900)*16.5,1.4,42)
   coat.uniforms.nearClip.value=view.near;coat.uniforms.farClip.value=view.far
 }
 draw(){
   const {lens,renderer:r,lungs}=this
   if(lungs.root.visible){
      r.setRenderTarget(lens.exit)
      r.setClearColor(0,0)
      r.clear(true,true,true)
      r.render(lungs.front,this.view)
   }
   lens.render(this.scene,this.view,this.state.time)
 }
 pixels(point:Vector3){
   const p=point.clone().project(this.view)
   p.x=(p.x+1)*this.width*.5;p.y=(1-p.y)*this.height*.5
   return p
 }
 test(lift=1,angles=[0,0],eye=[245,694,50],h=525,press=[0,0,0],cut=0,shown=true,fov=15){
   const {state,player}=this
   state.lift=lift;state.press=press
   this.pose(.02,cut,shown)
   this.aim(framing(V(...eye),h,angles[0],angles[1],fov))
   this.draw()
   return [player.horn.v,...player.shoulders,...player.elbows,...player.wrists].map(v=>v.toArray().map(Math.round))
 }
}
