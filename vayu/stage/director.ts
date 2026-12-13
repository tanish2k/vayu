import {type World,type View,entry,introLength,copyView,between} from './world'
import {mix,clamp,range,soft,deg,V} from './space'
import {Picker,oralParts,index,names,anchor,inspect,valve,type Part,type Mark} from './pick'

export type Mode='play'|'inspect'|'replay'
export class Director{
  mode:Mode='play'
  hud=true
  opacity=1
  part?:Part
  mark?:Mark
  hover?:Mark
  at=0
  selector=1
  glass=0
  valve=0
  flow=false
  section=true
  nose=0
  larynx=0
  meridian=0
  extended=false
  private clearance=0
  opening=0
  get oral(){return this.studying&&!!this.part&&oralParts.includes(this.part)}
  speed=1
  picker:Picker
  reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  view:View
  private from?:View
  private blend=0
  private time=0
  private custom=false
  private yaw=0
  private pitch=0
  private zoom=1
  private pan=V()
  private shown=0
  private dragX=0
  private dragY=0
  private dragZ=1
  constructor(public w:World){
    this.picker=new Picker(w)
    this.view=entry(0,w.view.aspect).view
  }
  get entered(){return this.at>=introLength}
  get studying(){return this.mode==='inspect'}
  get detached(){return !!this.part||this.custom}
  get key(){return this.part?index(this.part):this.selector}
  get separated(){return this.studying&&!this.detached&&!this.flow}
  get visible(){return this.hud&&this.opacity>.24}
  restart(){this.reset();this.mode='play';this.at=0}
  point(x:number,y:number){return this.entered?this.picker.hit(x,y):undefined}
  switch(mode:Mode){
    if(this.mode!==mode||this.detached)this.reset()
    this.mode=mode
  }
  private start(sec:number){
    this.from=copyView(this.view)
    this.blend=this.reduced?100:0
    this.time=sec
    this.yaw=this.pitch=this.dragX=this.dragY=0
    this.dragZ=this.zoom=1
    this.pan.set(0,0,0)
    this.custom=false
    this.hover=undefined
  }
  reset(){
    this.start(.76)
    this.mark=this.part=undefined
  }
  focus(p:Part,mark?:Mark){
    this.start(this.part?.startsWith('valve')&&index(p)>=0?.61:.87)
    this.mode='inspect'
    this.part=p
    this.mark=mark
    if(index(p)>=0)this.selector=index(p)
  }
  rotate(dx:number,dy:number){
    this.custom=true
    this.dragX+=dx*182/this.w.height
    this.dragY=clamp(this.dragY+dy*108/this.w.height,-176,176)
  }
  slide(dx:number,dy:number){
    this.custom=true
    const {w}=this,c=w.view.matrixWorld.elements,scale=this.view.height/w.height
    this.pan.addScaledVector(V(c[0],c[1],c[2]),-dx*scale)
    this.pan.addScaledVector(V(c[4],c[5],c[6]),dy*scale)
    this.pan.clampLength(0,Math.min(1020,this.view.height*1.6))
  }
  scale(factor:number){
    const base=this.view.height/this.zoom
    this.custom=true;this.dragZ=clamp(this.dragZ*factor,24/base,3600/base)
  }
  advance(t:number,dt:number,cut?:number){
    const {w}=this
    this.at=t
    const e=entry(t,w.view.aspect),s=w.state
    this.opacity=e.hud
    s.lift=e.lift
    s.time=t
    w.lens.finish.uniforms.fade.value=e.fade
    const valveCut=this.studying&&(index(this.part)>=0||!this.part||this.part.startsWith('slide'))
    const a=this.reduced?1:soft(dt,10)
    this.valve=mix(this.valve,Number(valveCut),a)
    this.glass=mix(this.glass,Number(this.studying),a)
    this.opening=mix(this.opening,Number(this.oral&&this.section&&this.part!=='vent'),this.reduced?1:soft(dt,21))
    if(this.opening>.998)this.opening=1
    if(this.opening<.001)this.opening=0
    const nasal=!!this.part&&['nose','maxilla','sphenoid'].includes(this.part)
    this.nose=mix(this.nose,Number(nasal&&this.studying),a)
    this.larynx=mix(this.larynx,+(this.studying&&this.part==='glottis'&&this.section),a)
    if(this.larynx>.998)this.larynx=1
    if(this.larynx<.001)this.larynx=0
    w.pose(dt,cut??this.valve,true,this.opening,+(this.oral||this.studying&&this.flow),this.nose,
         this.part==='diaphragm'?1:this.part==='lungs'?.21:this.part==='trunk'?.14:0,this.larynx)
    if(this.studying)w.column.update(s,0,+this.flow,this.flow)
    const k=this.part
    const slice=this.studying&&this.flow&&k==='bell'&&this.section
    this.meridian=mix(this.meridian,+slice,this.reduced?1:soft(dt,11))
    if(this.meridian>.998)this.meridian=1
    if(this.meridian<.001)this.meridian=0
    w.column.radiation.slice(this.meridian,s.slow)
    w.horn.flare.uniforms.section.value=this.meridian
    let b=k?inspect(w,k,this.mark):e.view
    // Keep the outlet of the longer instrument in shot. Leave the
    // release framing, unrelated inspection cameras and user orbits alone.
    if(this.extended||this.clearance){
       this.clearance=mix(this.clearance,+this.extended,a)
       if(this.clearance<.0001)this.clearance=0
       if(!k&&!this.custom){
          b.target.x+=28*this.clearance
          b.height*=1+.095*this.clearance
          b.yaw+=4*this.clearance
       }
    }
    if(this.meridian>0&&k==='bell'){
       const ratio=w.view.aspect
       const tall=range(ratio,1.37,.70)
       const h=Math.max(280+25*range(w.width,1258,860),(370+38*this.clearance)/ratio)
       const ref=526+43*range(w.width,1240,862)
       const target=w.player.horn.at(V(mix(ref,473,tall)+19*this.clearance,-3-h*.092*tall,-40))
       b=between(b,{target,height:h,yaw:14,angle:6,fov:20},this.meridian)
    }
    if(this.custom){
       const v=this.reduced?1:soft(dt,25)
       this.yaw=mix(this.yaw,this.dragX,v)
       this.pitch=mix(this.pitch,this.dragY,v)
       this.zoom=mix(this.zoom,this.dragZ,v)
       b.yaw+=this.yaw
       const clipped=clamp(b.angle+this.pitch,-83,83)
       this.dragY=clamp(this.dragY,-83-b.angle,83-b.angle)
       b.angle=clipped
       b.height=clamp(b.height*this.zoom,20,3600)
       b.target.add(this.pan)
    }
    if(this.from&&this.blend<this.time){
       this.blend+=dt
       const a=copyView(this.from)
       a.yaw+=360*Math.round((b.yaw-a.yaw)/360)
       this.view=between(a,b,range(this.blend,0,this.time))
    }else this.view=b
    const u=w.coat.uniforms
    this.shown=mix(this.shown,+!!this.hover,a)
    if(this.hover)u.target.value.copy(this.hover.spot)
    u.hover.value=this.shown*.45
    const region=this.hover?.part
    const peek=this.hud&&(region==='lungs'||region==='diaphragm')
    const chest=k==='lungs'||k==='trunk'||k==='diaphragm'
    const reveal=chest?1:peek?.81:0
    u.reveal.value=mix(u.reveal.value,reveal,this.reduced?1:soft(dt,peek?9:5))
    const lobes=w.lungs.lobar
    const selected=this.hud&&this.studying&&this.hover?.lobe
    for(let i=1;i<lobes.length;i++)lobes[i]=mix(lobes[i],+(selected===i),a)
    w.aim(this.view)
  }
}
