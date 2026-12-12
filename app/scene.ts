import * as T from 'three'
import {clamp,positions,shapeKeys} from './instruments'
import type {Pose} from './sound'

const pi=Math.PI, V=T.Vector3, C=T.Color
type P=[number,number,number]
const point=(a:P)=>new V(...a)
const metal=(color:number,roughness=.275,metalness=.94)=>new T.MeshStandardMaterial({
 color,roughness,metalness,side:T.DoubleSide
})
function lightTent(){
  const w=384,h=192,data=new Float32Array(w*h*4)
  const lobe=(x:number,w:number)=>Math.exp(-Math.pow(Math.abs(x)/w,4))
  for(let i=0;i<h;i++) for(let j=0;j<w;j++){
    const theta=(j/w-.5)*2*pi,alt=(i/h-.5)*pi
    const f=(i*w+j)*4,a=alt+.14*Math.sin(2*theta+.4)
    const base=.065+.09*(alt+.9)+.7*lobe(a+.96,.14)
    const key=2.5*lobe(a-.55,.21)+4*lobe(a+.255,.046)+.7*lobe(a+.14,.022)
    const sky=1.3*lobe(a+.68,.15)*(.5+.5*Math.sin(theta*3))+
      2*lobe(theta-2.2,.24)*lobe(alt,.74)+2.5*lobe(theta+.39,.22)*lobe(alt,.84)
    const rim=4.2*lobe(a-.14,.05)*(.5+.45*Math.sin(theta*8))
    data[f]=base+key+sky*.83+rim
    data[f+1]=base+key*.965+sky*.93+rim*.74
    data[f+2]=base+key*.90+sky*1.15+rim*.47;data[f+3]=1
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true
  return tex
}
function mesh<G extends T.BufferGeometry>(root:T.Object3D,g:G,m:T.Material){
  const item=new T.Mesh(g,m);root.add(item);return item
}
// A turned part whose axis is +X. The radial outline is in display coordinates.
function turned(root:T.Object3D,coords:number[][],mat:T.Material,y=0,z=0,cut=0){
  const geom=new T.LatheGeometry(coords.map(([x,r])=>new T.Vector2(r,x)),72,cut/2,pi*2-cut)
  geom.rotateZ(-pi/2);const item=mesh(root,geom,mat);item.position.set(0,y,z);return item
}
function ring(root:T.Object3D,where:P,rad:number,t:number,mat:T.Material,vertical=false){
  const m=mesh(root,new T.TorusGeometry(rad,t,10,64),mat)
  if(vertical)m.rotation.x=pi/2;else m.rotation.y=pi/2
  m.position.set(...where);return m
}
function post(root:T.Object3D,p:P,q:P,r:number,mat:T.Material){
  const a=point(p),b=point(q)
  const m=mesh(root,new T.CylinderGeometry(r,r,a.distanceTo(b),32),mat)
  m.position.copy(a).lerp(b,.5);m.quaternion.setFromUnitVectors(new V(0,1,0),b.sub(a).normalize())
  return m
}
function pipe(root:T.Object3D,points:P[],radius:number,mat:T.Material){
  const curve=new T.CatmullRomCurve3(points.map(point))
  return mesh(root,new T.TubeGeometry(curve,Math.max(42,points.length*9),radius,22,false),mat)
}
type GeometryCallback=(u:number,t:number)=>P
function skin(root:T.Object3D,material:T.Material,u:number,v:number,fn:GeometryCallback){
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
function dispose(o:T.Object3D){
  o.traverse(a=>{
    if(a instanceof T.Mesh||a instanceof T.Points||a instanceof T.Line){
      a.geometry.dispose()
      if(!Array.isArray(a.material))a.material.dispose()
    }
  })
  o.clear()
}
export type View='body'|'section'|'lips'|'profile'
export class Sculpture{
  canvas:HTMLCanvasElement
  renderer:T.WebGLRenderer
  camera=new T.PerspectiveCamera(28,2,.04,100)
  scene=new T.Scene()
  root=new T.Group()
  brass=metal(0xe6a64a)
  steel=metal(0xe0e4e7,.22)
  dark=metal(0x333136,.39,.6)
  cavity=metal(0x856039,.48,.74)
  orange=metal(0xfb5d21,.52,.23)
  highlight=metal(0xffcf74,.23)
  buttons:T.Group[]=[]
  lipUpdates:(()=>void)[]=[]
  lipData=[0,0,0,0]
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
    const r=this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
    r.setClearColor(0,0)
    r.setPixelRatio(Math.min(window.devicePixelRatio||1,2))
    r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.1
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
    this.body={...body}
    this.mode=mode
    if(reset)this.zoom=1,this.tilt=0,this.yaw=0
    dispose(this.root)
    this.brass=metal(copper?0xcd774a:0xe3aa50,.265)
    this.steel=metal(0xe0e4e7,.22);this.dark=metal(0x353437,.4,.5)
    this.highlight=metal(copper?0xffaf87:0xf6cb77,.22)
    this.cavity=metal(0x815431,.49,.65);this.orange=metal(0xfa5517,.4,.2)
    this.buttons=[];this.lipUpdates=[];this.wave=[];this.cloud=undefined;this.strip=undefined
    if(mode==='lips') this.mouth()
    else if(body.horn>.5&&mode==='body')this.trumpet()
    else this.column(mode!=='body')
    this.render()
  }
  mouthpiece(x:number,y:number,z:number,scale=1,slice=false){
    const g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(scale);this.root.add(g)
    const c=slice?2.82:0
    const outer=[[.014,.225],[0,.244],[.001,.272],[.016,.291],[.042,.297],[.103,.295],[.134,.283],[.144,.258],[.169,.255],[.202,.243],[.223,.239],[.266,.22],[.32,.202],[.377,.151],[.44,.113],[.489,.101],[.53,.111],[.562,.114],[.587,.105],[.601,.101],[1.012,.084],[1.012,.066],[.6,.054],[.44,.042],[.395,.044],[.354,.06],[.306,.108],[.265,.155],[.2,.194],[.153,.207],[.063,.214],[.014,.225]]
    const profile=outer.map(([a,b])=>[a*(.98+.076*(this.body.cup-1.6)),b])
    turned(g,profile,this.steel,0,0,c)
    if(!slice){
      for(const a of [.153,.164])ring(g,[a,0,0],.257,.004,this.dark)
      for(const a of [.517,.536,.554])ring(g,[a,0,0],.111,.005,this.steel)
    }
  }
  trumpet(){
    const g=this.root,m=this.brass,t=this.steel,h=this.highlight,d=this.dark
    const r=.074*clamp(this.body.radius/5.825,.7,1.65)
    this.pose=[-.46,.29,.024,1]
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
    turned(g,path.map(([x,y])=>[x,y-.011]),metal(0xb77b32,.325),.402,-.14)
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
    this.pose=[cut?-.16:-.48,cut?.135:.19,.095,0]
    this.mouthpiece(-4.025,0,0,1.34,cut)
    const nodes=positions(b)
    const coords=bell?nodes.map((s,i)=>[a+(end-a)*s/b.length,clamp(.044+b[shapeKeys[i]]*.013,.068,1.33)]):[[a,tube],[end,tube]]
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
    const len=nodes.at(-1)!
    for(let j=0;j<128;j++){
      let frac=(j+.5)/128
      if(bell){
        const dx=346200/96000
        const valved=(b.valve1*b.loop1+b.valve2*b.loop2+b.valve3*b.loop3)
        const middle=len-241*dx
        frac=j<20?(j+.5)*3*dx/len:j<71?(60*dx+middle*(j-19.5)/51)/len:j<80?(60*dx+middle+(j-70.5)/9*21*dx)/len:(1-(127.5-j)*160/48*dx/len)
      }
      this.wave.push([a+frac*(end-a),0,0])
    }
    if(cut)this.field()
  }
  field(){
    const points=this.wave.length,n=points*14
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3),3))
    const mat=new T.PointsMaterial({size:.039,transparent:true,opacity:.85,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending})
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
    this.pose=[.016,.24,.02,2]
    const r=.15
    const flesh=new T.MeshStandardMaterial({color:0xcb644f,roughness:.56,metalness:.02,side:T.DoubleSide})
    const tissue=new T.MeshStandardMaterial({color:0x963e37,roughness:.72,side:T.DoubleSide})
    // Sagittal study. Reflect the local coordinates for the lower lip.
    for(const sign of [1,-1]){
      const top=sign>0,delta=top?0:2
      const lip=skin(g,flesh,42,21,(u,v)=>{
        const phi=(u-.5)*pi*2, depth=.83*(v-.84)
        const gx=this.lipData[delta],gy=this.lipData[delta+1]
        const cheek=1-.28*Math.pow(v-.96,2)
        const offset=.5-.5*Math.cos(phi)
        const xx=(-.62+.52*Math.cos(phi)+.045*Math.sin(2*phi)+gx*.112*(1-offset))*cheek
        const yy=(.504+.403*Math.sin(phi)-.172*Math.cos(phi)
          -.052*Math.cos(2*phi)+gy*.131*(1-offset)+.2*(1-cheek))
        return [xx,sign*(yy-.082),depth]
      })
      this.lipUpdates.push(lip.refresh)
      const fold=skin(g,tissue,32,14,(u,v)=>{
        const x=-3.7+u*2.96
        const bulge=top?.03:.36*this.body.tongue
        const y=.77+.17*Math.sin(pi*u)-bulge*Math.pow(Math.sin(pi*u),2)
        return [x,sign*(y+.22*Math.sin(v*2*pi)),.62*(v-1)]
      })
      fold.obj.rotation.y=-.02
      const tooth=mesh(g,new T.CapsuleGeometry(.19,.5,9,16),metal(0xe7d7c3,.57,.05))
      tooth.position.set(-1.1,sign*.665,-.09);tooth.rotation.z=-sign*.17
      post(g,[-1.105,sign*.754,-.07],[-1.7,sign*.85,-.05],.114,tissue)
    }
    this.mouthpiece(-.226,0,0,3.24,true)
    const inner=.23
    turned(g,[[2.48,inner],[2.48,.34],[2.91,.36],[3.17,.308],[3.4,.3],[3.4,inner],[2.48,inner]],this.brass,0,0,2.82)
    for(let j=0;j<128;j++){
      this.wave.push([-.04+j*.0262,0,-.03])
    }
    this.field()
  }
  update(values?:Float32Array){
    if(this.buttons.length)for(let i=0;i<3;i++){
      this.buttons[i].position.y=-.174*(values?values[19+i]:this.body['valve'+(i+1)]||0)
    }
    if(this.lipUpdates.length){
      const open=values?values[5]:Math.max(0,this.body.gap)
      for(let i=0;i<4;i++)this.lipData[i]=values?values[6+i]:(i%2?open/2:this.body.lean)
      for(const fn of this.lipUpdates)fn()
    }
    if(this.cloud&&this.strip){
      const pos=this.cloud.geometry.attributes.position,col=this.cloud.geometry.attributes.color
      const wav=this.strip.geometry.attributes.position
      const lips=this.mode==='lips',max=values?Math.max(650,values[13]):2000
      for(let j=0;j<this.wave.length;j++){
        const [x,y,z]=this.wave[j]
        const pressure=values?values[lips?4:32+j]:0
        const f=clamp(pressure/max,-1,1)
        const a=.008+.075*Math.abs(f)
        wav.setXYZ(j,x,y+f*(lips?.018:.107),z+.031)
        for(let k=0;k<14;k++){
          const id=j*14+k,ang=k*2.39996+j*.16
          const rad=Math.sqrt((k+.5)/14)*a
          pos.setXYZ(id,x+.004*Math.sin(id*4.75),y+Math.sin(ang)*rad,z+Math.cos(ang)*rad)
          const amp=.042+Math.abs(f)*.96
          col.setXYZ(id,amp*(f>=0?1:.2),amp*(f>=0?.32:.79),amp*(f>=0?.065:1))
        }
      }
      pos.needsUpdate=col.needsUpdate=wav.needsUpdate=true
    }
    this.render()
  }
  render(){
    if(!this.width||!this.height)return
    const [a,b,c,mode]=this.pose
    const h=mode===1?3.24:mode===2?3.14:2.14
    const half=Math.max(h,9.25/this.camera.aspect)*.5
    this.root.rotation.set(b+this.tilt,a+this.yaw,c,'YXZ')
    this.root.position.set(mode===1?-.14:mode===2?.18:0,mode===1?-.078:0,0)
    this.camera.position.z=half/Math.tan(14*pi/180)/this.zoom+1.25
    this.renderer.render(this.scene,this.camera)
  }
}
