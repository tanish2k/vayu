import * as T from 'three'
import panel from './generated/controls.json'
import {airwayView} from './airway'
import {willowBody,reedDetail} from './reed'
import {clamp,portKeys,idx} from './instruments'
import {lined,dx,pipeSurface,cupSurface} from './geometry'
import type {Pose} from './sound'

const pi=Math.PI, V=T.Vector3, C=T.Color
export type P=[number,number,number]
const point=(a:P)=>new V(...a)
export const metal=(color:number,roughness=.217,metalness=.976)=>new T.MeshStandardMaterial({
 color,roughness,metalness,side:T.DoubleSide
})
function lightTent(){
  const w=384,h=192,data=new Float32Array(w*h*4)
  const lobe=(x:number,w:number)=>Math.exp(-Math.pow(Math.abs(x)/w,4))
  for(let i=0;i<h;i++) for(let j=0;j<w;j++){
    const theta=(j/w-.5)*2*pi,alt=(i/h-.5)*pi
    const f=(i*w+j)*4,a=alt+.14*Math.sin(2*theta+.4)
    const base=.012+.012*(alt+1.6)+.37*lobe(a+.96,.14)
    const key=2.5*lobe(a-.55,.145)+5*lobe(a+.255,.038)+.39*lobe(a+.114,.014)
    const sky=1.*lobe(a+.68,.105)*(.5+.5*Math.sin(theta*3))+
      1.75*lobe(theta-2.2,.13)*lobe(alt,.74)+2.2*lobe(theta+.39,.11)*lobe(alt,.84)
    const rim=5.2*lobe(a-.14,.029)*(.5+.45*Math.sin(theta*8))
    data[f]=base+key+sky*.83+rim
    data[f+1]=base+key*.965+sky*.93+rim*.74
    data[f+2]=base+key*.90+sky*1.15+rim*.47;data[f+3]=1
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true
  return tex
}
export function mesh<G extends T.BufferGeometry>(root:T.Object3D,g:G,m:T.Material){
  const item=new T.Mesh(g,m);root.add(item);return item
}
// A turned part whose axis is +X. The radial outline is in display coordinates.
export function turned(root:T.Object3D,coords:number[][],mat:T.Material,y=0,z=0,cut=0){
  const geom=new T.LatheGeometry(coords.map(([x,r])=>new T.Vector2(r,x)),72,cut/2,pi*2-cut)
  geom.rotateZ(-pi/2);const item=mesh(root,geom,mat);item.position.set(0,y,z);return item
}
export function ring(root:T.Object3D,where:P,rad:number,t:number,mat:T.Material,vertical=false){
  const m=mesh(root,new T.TorusGeometry(rad,t,10,64),mat)
  if(vertical)m.rotation.x=pi/2;else m.rotation.y=pi/2
  m.position.set(...where);return m
}
export function post(root:T.Object3D,p:P,q:P,r:number,mat:T.Material){
  const a=point(p),b=point(q)
  const m=mesh(root,new T.CylinderGeometry(r,r,a.distanceTo(b),32),mat)
  m.position.copy(a).lerp(b,.5);m.quaternion.setFromUnitVectors(new V(0,1,0),b.sub(a).normalize())
  return m
}
export function pipe(root:T.Object3D,points:P[],radius:number,mat:T.Material){
  const curve=new T.CatmullRomCurve3(points.map(point))
  return mesh(root,new T.TubeGeometry(curve,Math.max(42,points.length*9),radius,22,false),mat)
}
type GeometryCallback=(u:number,t:number)=>P
export function skin(root:T.Object3D,material:T.Material,u:number,v:number,fn:GeometryCallback){
  const geometry=new T.BufferGeometry(),pos=new Float32Array((u+1)*(v+1)*3),idx=[]
  geometry.setAttribute('position',new T.BufferAttribute(pos,3))
  for(let j=0;j<v;j++)for(let i=0;i<u;i++){
    const a=j*(u+1)+i,b=a+u+1
    idx.push(a,b,b+1,a,b+1,a+1)
  }
  geometry.setIndex(idx)
  const obj=mesh(root,geometry,material)
  function refresh(){
    let k=0
    for(let j=0;j<=v;j++)for(let i=0;i<=u;i++){
      const p=fn(i/u,j/v);pos[k++]=p[0];pos[k++]=p[1];pos[k++]=p[2]
    }
    geometry.attributes.position.needsUpdate=true
    geometry.computeVertexNormals()
  }
  refresh()
  return {obj,refresh}
}
// Rounded section of tissue. Cubic interpolation around the sagittal
// contour and a bevel into a closed front and back surface.
export function cushion(root:T.Object3D,m:T.Material,center:[number,number],outline:number[][],z=.18,breadth=.86){
  const n=outline.length
  const sh=skin(root,m,n*5,12,(u,v)=>{
    const i=Math.floor(u*n),t=u*n-i
    const a=outline[(i+n-1)%n],b=outline[i%n],c=outline[(i+1)%n],d=outline[(i+2)%n]
    const s=Math.sin(v*pi),rad=Math.pow(Math.max(0,s),.215)
    const axis=(k:number)=>{
       const value=b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])))
       return center[k]+rad*(value-center[k])
    }
    return [axis(0),axis(1),z-breadth*(.5+.5*Math.cos(pi*v))]
  })
  return sh.refresh
}
function dispose(o:T.Object3D){
  o.traverse(a=>{
    if(a instanceof T.Mesh||a instanceof T.Points||a instanceof T.Line){
      a.geometry.dispose()
      if(!Array.isArray(a.material))a.material.dispose()
    }
  })
  o.clear()
}
export type View='body'|'section'|'lips'|'profile'|'player'
export class Sculpture{
  canvas:HTMLCanvasElement
  renderer:T.WebGLRenderer
  camera=new T.PerspectiveCamera(16,2,.04,120)
  scene=new T.Scene()
  root=new T.Group()
  brass=metal(0xe6a64a)
  steel=metal(0xe6eaef,.166)
  dark=metal(0x333136,.39,.6)
  cavity=metal(0x856039,.48,.74)
  orange=metal(0xfb5d21,.52,.23)
  highlight=metal(0xffcf74,.23)
  buttons:T.Group[]=[]
  airProbe?:(x:number,y:number,w:number,h:number,m?:Float32Array)=>string
  dynamics:((m?:Float32Array)=>void)[]=[]
  lipUpdates:(()=>void)[]=[]
  compression=0
  lipData=[0,0,0,0]
  oral=[.5,0]
  cloud?:T.Points
  strip?:T.Line
  mode:View='body'
  body:Pose={}
  yaw=0; tilt=0; zoom=1; width=0;height=0
  focus?:[number,number,number,number]
  pose:[number,number,number,number]=[0,0,0,0]
  wave:P[]=[]
  scale=1
  constructor(canvas:HTMLCanvasElement){
    this.canvas=canvas
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
    if(!context)throw new Error('WebGL 2 disabled')
    const r=this.renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
    r.setClearColor(0,0)
    r.setPixelRatio(Math.min(window.devicePixelRatio||1,2))
    r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=.88
    const env=lightTent()
    const pmrem=new T.PMREMGenerator(r)
    this.scene.environment=pmrem.fromEquirectangular(env).texture
    env.dispose();pmrem.dispose()
    this.scene.environmentIntensity=1.06
    const key=new T.DirectionalLight(0xfff5e8,2.6);key.position.set(-3,5,5)
    const back=new T.DirectionalLight(0xffc580,3.2);back.position.set(4,3,-2)
    const accent=new T.DirectionalLight(0xbedfff,1.27);accent.position.set(5,-1,3)
    this.scene.add(key,back,accent,new T.HemisphereLight(0xfff0dd,0x3d4147,.46),this.root)
    canvas.addEventListener('pointerdown',e=>{
      if(e.button>0)return
      canvas.setPointerCapture(e.pointerId)
      this.focus=[e.clientX,e.clientY,this.yaw,this.tilt];canvas.style.cursor='grabbing'
    })
    canvas.addEventListener('pointermove',e=>{
      if(!this.focus||!canvas.hasPointerCapture(e.pointerId))return
      this.yaw=this.focus[2]+(e.clientX-this.focus[0])*.008
      this.tilt=clamp(this.focus[3]+(e.clientY-this.focus[1])*.009,-1.22,1.22)
      this.render()
    })
    canvas.addEventListener('lostpointercapture',()=>{this.focus=undefined;canvas.style.cursor='grab'})
    canvas.addEventListener('dblclick',()=>this.home())
    canvas.addEventListener('wheel',e=>{
      if(!e.ctrlKey&&!e.metaKey&&!e.altKey)return
      e.preventDefault();this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.006),.55,4);this.render()
    },{passive:false})
    new ResizeObserver(()=>this.resize()).observe(canvas)
    this.resize()
  }
  resize(){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    if(!w||!h)return
    this.width=w;this.height=h
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
    this.renderer.setSize(w,h,false);this.render()
  }
  home(){this.zoom=1;this.tilt=this.yaw=0;this.render()}
  magnify(v:number){this.zoom=clamp(this.zoom*v,.55,4);this.render()}
  set(body:Pose,mode:View,reset=false,copper=false){
    // Fingering updates should only animate moving parts. Keep ownership of
    // the same Pose object so an idle instrument can preview manual changes.
    if(!reset&&body.holes&&this.body.holes&&this.mode===mode&&
       ['length','radius','facing','cup','source',...portKeys].every(k=>body[k]===this.body[k])){
        Object.assign(this.body,body)
        return
    }
    this.body={...body}
    this.mode=mode
    if(reset)this.zoom=1,this.tilt=0,this.yaw=0
    dispose(this.root)
    this.brass=metal(copper?0xcd774a:0xecaf5d,.185)
    this.steel=metal(0xe6eaef,.166);this.dark=metal(0x353437,.4,.5)
    this.highlight=metal(copper?0xffaf87:0xffca80,.18)
    this.cavity=metal(0x342105,.63,.79);this.orange=metal(0xfa5517,.4,.2)
    this.buttons=[];this.lipUpdates=[];this.dynamics=[];this.wave=[];this.cloud=undefined;this.strip=undefined
    this.airProbe=undefined
    if(mode==='player')airwayView(this)
    else if(mode==='lips'&&body.source===1)reedDetail(this)
    else if(mode==='lips')this.mouth()
    else if(body.holes>.5)willowBody(this,mode!=='body')
    else if(body.horn>.5&&mode==='body')this.trumpet()
    else this.column(mode!=='body')
    this.render()
  }
  mouthpiece(x:number,y:number,z:number,scale=1,slice=false){
    const g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(scale);this.root.add(g)
    const c=slice?2.82:0
    if(this.body.profileCup>.5){
      this.bowl(g,c)
      return g
    }
    const outer=[[.014,.225],[0,.244],[.001,.272],[.016,.291],[.042,.297],[.103,.295],[.134,.283],[.144,.258],[.169,.255],[.202,.243],[.223,.239],[.266,.22],[.32,.202],[.377,.151],[.44,.113],[.489,.101],[.53,.111],[.562,.114],[.587,.105],[.601,.101],[1.012,.084],[1.012,.066],[.6,.054],[.44,.042],[.395,.044],[.354,.06],[.306,.108],[.265,.155],[.2,.194],[.153,.207],[.063,.214],[.014,.225]]
    const active=this.body.tissue>.5
    const inner=active?.225*(this.body.rimRadius/8.35):.225
    const width=active?this.body.rimWidth/3.15:1.
    const profile=outer.map(([a,b])=>{
      const amt=clamp((.421-a)/.294)
      const rad=inner+Math.min(b-.225,0)*inner/.225+Math.max(0,b-.225)*width
      return [a*(.98+.076*(this.body.cup-1.6)),b+(rad-b)*amt]
    })
    turned(g,profile,this.steel,0,0,c)
    if(!slice){
      for(const a of [.153,.164])ring(g,[a,0,0],.257,.004,this.dark)
      for(const a of [.517,.536,.554])ring(g,[a,0,0],.111,.005,this.steel)
    }
    return g
  }
  bowl(g:T.Group,slice:number){
    const p=this.body,cup=cupSurface(p),depth=cup[12].x
    // Enlarge the bowl relative to the shank so that both the aperture
    // and the backbore are legible. The graph shows unscaled dimensions.
    const unit=.225/8.35
    const seat=clamp(.363*(depth/14.8)**.61,.232,.477)
    const neck=seat+clamp(.117*(p.neck/4.65)**.64,.058,.22)
    const end=1.012
    const waist=unit*.84*p.throat
    const inner=cup.map(({x,r},i)=>{
      const u=Math.min(1,x/depth)
      return [i<13?.005+(seat-.005)*u:neck,unit*r*(1.-.16*u*u)]
    })
    const back=p.horn?p.b2:p.radius
    const lead=p.horn?p.b1:p.radius
    const outlet=clamp(.0139*back,.046,.115)
    const bore=(r:number)=>Math.max(.012,waist+(r-p.throat)*.0078)
    inner.push([neck+.001,bore(p.horn?p.b0:p.throat)],
        [neck+(end-neck)*(10/19),bore(lead)],[end,outlet])
    const rim=inner[0][1],band=unit*p.rimWidth
    const top=Math.max(inner[2][1]+band,rim+.394*band)
    const shoulder=Math.max(.096,waist+.045)
    const edge=Math.max(.086,outlet+.018)
    const R=(u:number)=>{
      const x=seat*u
      const j=Math.max(1,inner.findIndex(v=>v[0]>=x))
      const [s,r]=inner[j-1],[t,h]=inner[j]
      return Math.max(.01,r+(h-r)*clamp((x-s)/(t-s)))
    }
    const wall=[
      [.005,rim],[-.002,rim+.003],[-.008,rim+.011],[-.008,top-.018],
      [.003,top-.007],[.021,top-.001],[.074,top],[.111,top-.001],
      [.14,top-.005],[.157,top-.012],[.17,top-.035],
      [.192,top-.039],[.218,top-.04],[.27,top-.046],[.312,top-.056],
      [.396,top-.068],[.452,top-.075],[.52,top-.086],
      ...[.6,.68,.74,.81,.87,.94,1].map((u,j)=>[u,top-.086-(top-.086-shoulder)*[.127,.276,.413,.617,.796,.934,1][j]])
    ].map(([u,r],i)=>[i<4?u:seat*u,i<4?r:Math.max(r,R(u)+.012)])
    const stem=Math.max(shoulder,inner[14][1]+.024)
    const join=(q:number)=>seat+(neck-seat)*q
    const shank=[[join(.21),stem+.001],[join(.41),stem+.005],[join(.55),stem+.013],
        [join(.73),stem+.018],[join(.9),stem+.018],[join(.98),stem+.013],
        [neck+.018,stem+.006],[inner[15][0],Math.max(inner[15][1]+.014,(stem+edge)*.5)],[end,edge]]
    const outer=[...wall,...shank,[end,outlet]]
    const inside=inner.slice().reverse()
    if(slice){
      turned(g,outer,this.steel,0,0,slice)
      turned(g,inside,metal(0x645e59,.415,.89),0,0,slice)
      this.sectionFace(g,[...outer,...inside.slice(1,-1)],slice,0xb8bbbf)
    }else{
      turned(g,[...outer,...inside.slice(1)],this.steel)
      for(const i of [11,12])ring(g,[wall[i][0],0,0],wall[i][1],.0024,this.dark)
      for(const j of [.56,.728,.89])ring(g,[join(j),0,0],stem+.017,.0036,this.steel)
    }
  }
  sectionFace(g:T.Object3D,outline:number[][],cut:number,color:number){
    const section=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)))
    const finish=metal(color,.39,.72)
    for(const angle of [pi/2-cut*.5,pi/2+cut*.5]){
      const broad=color===0xba8233
      const face=new T.ExtrudeGeometry(section,{depth:broad?.006:.0018,
        bevelSize:broad?.004:.00165,bevelThickness:broad?.006:.0024,bevelSegments:3})
      // Keep the thin bevel aligned with the two radial cuts.
      face.translate(0,0,broad?-.003:-.0009)
      face.rotateX(angle)
      mesh(g,face,finish)
    }
  }
  trumpet(){
    const g=this.root,m=this.brass,t=this.steel,h=this.highlight,d=this.dark
    const r=.074*clamp(this.body.radius/5.825,.7,1.65)
    this.pose=[-.564,.29,.023,1]
    this.mouthpiece(-3.96,.21,.365,.89)
    // Leadpipe, main slide and return.
    turned(g,[[-3.24,.087],[-3.24,.129],[-3.22,.138],[-3.03,.136],[-3,.128],[-2.93,.119],[-2.66,.101],[-2.63,r],[1.84,r],[1.84,.052],[-3.24,.087]],m,.21,.365)
    for(const a of [-3.2,-3.03,-2.67])ring(g,[a,.21,.365],a===-2.67?.104:.136,.008,h)
    pipe(g,[[1.66,.21,.365],[2.11,.21,.365],[2.34,.181,.35],[2.49,.086,.33],[2.56,-.12,.315],[2.52,-.34,.31],[2.39,-.485,.32],[2.18,-.54,.32],[1.95,-.54,.32],[.155,-.54,.32],[.034,-.54,.17]],r,m)
    for(const [y,z] of [[.21,.365],[-.54,.32]]) {
      post(g,[.74,y,z],[1.96,y,z],r+.014,h)
      for(const a of [.75,1.91,1.95])ring(g,[a,y,z],r+.012,.01,m)
    }
    for(const x of [1.16,1.83]){
      post(g,[x,.16,.35],[x,-.49,.34],.024,m)
      for(const y of [.13,-.45]) post(g,[x,y-.023,.34],[x,y+.023,.34],.052,h)
    }
    // Bell crook.
    pipe(g,[[-.80,-.54,-.06],[-1.45,-.54,-.13],[-2.07,-.54,-.14],[-2.35,-.465,-.14],[-2.55,-.262,-.14],[-2.57,.01,-.14],[-2.48,.236,-.14],[-2.31,.36,-.14],[-2.06,.402,-.14],[-1.66,.402,-.14]],r,m)
    const rs=this.body
    const outline=[[-1.71,r],[-.28,r],[.54,rs.b4*.0132],[1.255,rs.b5*.0134],[2.19,rs.b6*.0137],[2.71,rs.b7*.0138],[3.04,rs.b8*.014],[3.32,rs.b9*.0147],[3.56,rs.b10*.014],[3.702,rs.b11*.0139]]
    const spline=new T.SplineCurve(outline.map(([x,y])=>new T.Vector2(x,y)))
    const path=spline.getPoints(132).map(v=>[v.x,Math.max(.03,v.y)])
    turned(g,path,m,.402,-.14)
    turned(g,path.map(([x,y])=>[x,y-.011]),metal(0xb77b32,.355,.91),.402,-.14)
    ring(g,[3.702,.402,-.14],outline.at(-1)![1],.022,h)
    ring(g,[-1.43,.402,-.14],r,.008,h)
    // Three pistons with moving stems, caps, pads and articulated loops.
    for(let j=0;j<3;j++){
      const x=-.83+j*.436
      post(g,[x,-.917,0],[x,.655,0],.157,m)
      post(g,[x,.145,0],[x,.619,0],.16,t)
      for(const y of [-.889,-.829,.13,.161,.574,.62])ring(g,[x,y,0],.157,.014,h,true)
      post(g,[x,.62,0],[x,.702,0],.182,m)
      post(g,[x,-.997,0],[x,-.91,0],.17,m)
      for(let k=0;k<5;k++)ring(g,[x,.633+.013*k,0],.18,.0032,t,true)
      const button=new T.Group();g.add(button);this.buttons.push(button)
      post(button,[x,.68,0],[x,.966,0],.065,t)
      post(button,[x,.92,0],[x,.974,0],.151,h)
      post(button,[x,.973,0],[x,.995,0],.127,metal(0xf8ead1,.37,.32))
      ring(button,[x,.977,0],.138,.014,m,true)
      for(const y of [-.57,.02]) if(j<2)post(g,[x,y,0],[x+.42,y,0],r,m)
    }
    pipe(g,[[-.83,.035,.05],[-1.53,.044,.26],[-1.85,.04,.28],[-2.02,-.045,.28],[-2.03,-.185,.28],[-1.92,-.282,.28],[-1.66,-.289,.28],[-1.1,-.289,.24],[-.83,-.29,.13]],.064,m)
    pipe(g,[[-.39,-.04,.15],[-.352,-.04,.45],[-.25,-.093,.57],[-.2,-.256,.546],[-.235,-.374,.425],[-.39,-.374,.15]],.068,h)
    pipe(g,[[.04,-.17,.10],[.44,-.17,.14],[1.34,-.17,.178],[1.61,-.192,.178],[1.74,-.30,.178],[1.73,-.443,.178],[1.63,-.5,.175],[1.29,-.5,.17],[.17,-.5,.12]],.062,m)
    for(const x of [-1.65,-1.57,-1.01]){
      ring(g,[x,.04,.26],.063,.007,t)
      ring(g,[x,-.289,.265],.063,.007,t)
    }
    const loop=ring(g,[-1.51,.31,.37],.18,.024,h);loop.rotation.set(.25,0,0)
    const rest=ring(g,[.58,.46,.35],.16,.024,m);rest.rotation.set(.22,0,0)
    post(g,[-1.55,.38,-.135],[-1.55,.22,.365],.023,m)
    post(g,[1.6,.38,-.135],[1.6,.22,.365],.026,m)
    ring(g,[2.42,-.452,.317],.052,.013,d)
    if(this.body.horn>0)this.wave=Array.from({length:128},(_,j)=>[-3.56+j*7.18/127,0,0])
  }
  column(cut:boolean){
    const b=this.body,g=this.root
    const m=this.brass,h=this.highlight
    const tube=clamp(b.radius*.026,.084,.265)
    const a=-2.75,end=3.95,bell=b.horn>.5
    const face=cut?2.42:0
    this.pose=[cut?-.11:-.57,cut?.11:.135,cut?.079:.127,0]
    this.mouthpiece(-4.025,0,0,1.34,cut)
    const coords=bell?pipeSurface(b).map(({x,r})=>[a+(end-a)*x/b.length,clamp(.044+r*.013,.068,1.33)]):[[a,tube],[end,tube]]
    const R=coords[0][1],rim=coords.at(-1)![1]
    turned(g,coords,m,0,0,face)
    turned(g,coords.map(([x,r])=>[x,r-.021]),this.cavity,0,0,face)
    for(const [x,r] of [coords[0],coords.at(-1)!])turned(g,[[x,r-.021],[x,r]],h,0,0,face)
    const sleeve=R+.046
    turned(g,[[a-.31,.115],[a-.31,sleeve-.009],[a-.29,sleeve+.008],[a-.26,sleeve],[a+.14,sleeve],[a+.17,R],[a+.18,R-.005]],h,0,0,face)
    for(const x of [-.268,-.238,.11,.14])turned(g,[[a+x,sleeve],[a+x+.006,sleeve+.006],[a+x+.014,sleeve]],this.dark,0,0,face)
    if(!cut){
      ring(g,[end,0,0],rim-.01,.012,h)
      if(!bell){
        for(let j=0;j<4;j++)ring(g,[end-.16+j*.015,0,0],rim,.002,this.cavity)
        for(const x of [-1.83,1.18]){
          turned(g,[[x,tube],[x+.018,tube+.012],[x+.061,tube+.012],[x+.077,tube]],h)
        }
      }
    } else {
      for(let j=1;j<coords.length;j++)for(const sign of [-1,1]){
        const [x0,r0]=coords[j-1],[x1,r1]=coords[j]
        const pt=(x:number,r:number):P=>[x,sign*Math.sin(face/2)*(r-.01),Math.cos(face/2)*(r-.01)]
        post(g,pt(x0,r0),pt(x1,r1),.0107,h)
      }
    }
    const len=b.length,front=lined(b)?80:60
    for(let j=0;j<128;j++){
      let frac=(j+.5)/128
      if(bell){
        const middle=len-(front+160)*dx
        frac=j<20?(j+.5)*front/20*dx/len:j<80?(front*dx+middle*(j-19.5)/60)/len:(1-(127.5-j)*160/48*dx/len)
      }
      this.wave.push([a+frac*(end-a),0,0])
    }
    if(bell&&cut){
      const remaining=len-(front+181)*dx
      const base=front*dx+Math.max(40,remaining)-Math.max(0,remaining-40)*(1-b.station)
      for(let i=0;i<3;i++){
        const x=a+(end-a)*(base+7*dx*(i+.5))/len
        const r=clamp(.044+b.radius*.013,.068,1.33)+.013
        turned(g,[[x-.018,r],[x+.018,r]],this.steel,0,0,face)
      }
    }
    if(cut)this.field()
  }
  field(){
    const points=this.wave.length,n=points*14
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3),3))
    const mat=new T.PointsMaterial({size:.046,transparent:true,opacity:.77,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending})
    this.cloud=new T.Points(g,mat);this.cloud.frustumCulled=false
    this.root.add(this.cloud)
    const a=new T.BufferGeometry()
    a.setAttribute('position',new T.BufferAttribute(new Float32Array(points*3),3))
    this.strip=new T.Line(a,new T.LineBasicMaterial({color:0xffd27a,transparent:true,opacity:.95}))
    this.strip.frustumCulled=false
    this.root.add(this.strip)
  }
  mouth(){
    const g=this.root
    this.pose=[-.058,.123,.008,2]
    const organic=(c:number)=>new T.MeshStandardMaterial({color:c,roughness:.68,metalness:.015,side:T.DoubleSide})
    const vermilion=organic(0xaf4133),palate=organic(0x763832),enamel=organic(0xd6cbb4)
    const tongue=organic(0xa84c41)
    this.oral=[this.body.tongue,this.body.seal]
    this.lipData=[this.body.lean,this.body.gap*.5,this.body.lean,this.body.gap*.5]
    // The solver uses opposite local vertical coordinates for the two tips.
    // A single contact plane removes overlap while preserving their midpoint.
    for(const sign of [1,-1]){
      const top=sign>0,j=top?0:2,offset=top?0:-.115
      const coords=(a:number[][])=>a.map(([x,y])=>[x+offset,y*sign])
      const contour=coords([[-.93,.88],[-.82,.992],[-.56,1.02],[-.315,.922],
        [-.245,.751],[-.198,.62],[-.077,.554],[.05,.393],[.12,.195],[.063,.058],
        [-.064,.002],[-.22,.006],[-.47,.084],[-.71,.215],[-.857,.387],[-.874,.633]])
      const refresh=cushion(g,vermilion,[-.415,.46*sign],contour,.211,1.12)
      this.lipUpdates.push(()=>{
        const x=clamp(this.lipData[j]*.14-.195,-.44,.64)+offset*.44
        const dc=Math.max(0,-this.lipData[1]-this.lipData[3])*.5
        const y=clamp((this.lipData[j+1]+dc)*.217,-.22,.456)
        contour[4]=[-.245+offset-this.compression,sign*.751]
        contour[5]=[-.198+offset-.91*this.compression,sign*.62]
        contour[6]=[-.081+.13*x-.66*this.compression,sign*(.55+.26*y)]
        contour[7]=[.046+.51*x,sign*(.395+.52*y)]
        contour[8]=[.139+.86*x,sign*(.188+.787*y)]
        contour[9]=[x+.119,sign*(y+.05)]
        contour[10]=[x-.008,sign*y]
        contour[11]=[x-.169,sign*(y+.008)]
        contour[12]=[-.483+.422*x,sign*(.104+.655*y)]
        contour[13]=[-.71+offset,sign*(.24+.28*y)]
        refresh()
      })
      const teeth=coords([[-1.153,1.04],[-1.081,1.09],[-.993,.981],[-.88,.559],
        [-.881,.255],[-.944,.208],[-1.029,.251],[-1.128,.58],[-1.18,.835]])
      cushion(g,enamel,[-1.02+offset,sign*.58],teeth,.064,1.28)
      const roof=coords([[-3.78,.48],[-3.46,.862],[-2.63,1.13],[-1.72,1.12],[-1.26,1.06],
        [-1.118,.899],[-1.18,.648],[-1.48,.62],[-2.25,.812],[-3,.655],[-3.61,.35]])
      cushion(g,palate,[-2.27,sign*.836],roof,.022,.934)
    }
    const arch=[[-3.75,-.381],[-3.62,-.06],[-3.23,.08],[-2.72,.11],[-2.27,-.025],
      [-1.88,-.153],[-1.55,-.119],[-1.29,-.14],[-1.307,-.344],
      [-1.62,-.702],[-2.33,-.881],[-3.09,-.773],[-3.58,-.658]]
    const dorsum=cushion(g,tongue,[-2.42,-.362],arch,.185,1.25)
    this.lipUpdates.push(()=>{
      const [k,s]=this.oral
      arch[2][1]=.013+k*.252;arch[3][1]=-.08+k*.6
      arch[4][1]=-.244+k*.706;arch[5][1]=-.288+k*.57+s*.102
      arch[6][1]=-.2+.37*k+.33*s;arch[7][1]=-.18+.28*k+.468*s
      arch[7][0]=-1.277+.218*s
      dorsum()
    })
    const cup=this.mouthpiece(-.226,0,0,3.24,true)
    this.lipUpdates.push(()=>cup.position.x=-.226-this.compression)
    const inner=this.body.profileCup>.5?clamp(.045*(this.body.horn?this.body.b2:this.body.radius),.15,.37):.23
    const Y=Math.max(.331,inner+.105)
    const sleeve=[[2.51,Y-.011],[2.51,Y+.052],[2.56,Y+.076],[2.63,Y+.079],[2.78,Y+.076],
       [2.82,Y+.052],[2.92,Y+.047],[3.16,Y+.007],[3.52,Y],[3.52,inner],
       [3.044,inner],[3.044,inner+.061],[2.51,Y-.011]]
    turned(g,sleeve,this.brass,0,0,2.82)
    this.sectionFace(g,sleeve.slice(0,-1),2.82,0xba8233)
    for(let j=0;j<128;j++)this.wave.push([-.038+j*.0262,0,.033])
    this.field()
  }
  update(values?:Float32Array){
    for(const update of this.dynamics)update(values)
    if(this.buttons.length)for(let i=0;i<3;i++){
      this.buttons[i].position.y=-.174*(values?values[19+i]:this.body['valve'+(i+1)]||0)
    }
    if(this.lipUpdates.length){
      const open=values?values[5]:Math.max(0,this.body.gap)
      for(let i=0;i<4;i++)this.lipData[i]=values?values[6+i]:(i%2?open/2:this.body.lean)
      this.compression=values&&this.body.tissue>.5?clamp(values[174+panel.length]*.082,-.11,.144):0
      if(values)this.oral=[values[160+idx.tongue],values[31]]
      for(const fn of this.lipUpdates)fn()
    }
    if(this.cloud&&this.strip){
      const pos=this.cloud.geometry.attributes.position,col=this.cloud.geometry.attributes.color
      const wav=this.strip.geometry.attributes.position
      const lips=this.mode==='lips',max=values?Math.max(60,values[13]*.75):2000
      for(let j=0;j<this.wave.length;j++){
        const [x,y,z]=this.wave[j]
        const pressure=values?values[lips?23:32+j]:0
        const f=clamp(pressure/(lips?.34:max),-1,1)
        const a=lips?.006+.138*Math.abs(f)*Math.min(1,.144+.89*Math.sin(j/36.)**2):.018+.082*Math.sqrt(Math.abs(f))
        wav.setXYZ(j,x,y+f*(lips?.008:.087),z+.031)
        for(let k=0;k<14;k++){
          const id=j*14+k,ang=k*2.39996+j*.16
          const rad=Math.sqrt((k+.5)/14)*a
          pos.setXYZ(id,x+.004*Math.sin(id*4.75),y+Math.sin(ang)*rad,z+Math.cos(ang)*rad)
          const amp=.019+(lips?1.17:.88)*Math.abs(f)
          col.setXYZ(id,amp*(f>=0?1:.2),amp*(f>=0?.32:.79),amp*(f>=0?.065:1))
        }
      }
      this.strip.visible=!lips
      pos.needsUpdate=col.needsUpdate=wav.needsUpdate=true
    }
    this.render()
  }
  render(){
    if(!this.width||!this.height)return
    const [a,b,c,mode]=this.pose
    const h=mode===3?3.54:mode===1?3.03:mode===2?3.06:2.01
    const half=Math.max(h,9.25/this.camera.aspect)*.5
    this.root.rotation.set(b+this.tilt,a+this.yaw,c,'YXZ')
    this.root.position.set(mode===3?0:mode===2?.18:(mode===1?-.33:-.64)*Math.cos(this.yaw)*Math.min(1,this.camera.aspect/3)*(this.mode==='section'?.29:1),mode===1?-.108:0,0)
    this.camera.position.z=half/Math.tan(8*pi/180)/this.zoom+1.49
    this.renderer.render(this.scene,this.camera)
  }
}
