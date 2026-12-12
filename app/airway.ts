import * as T from 'three'
import {cushion,mesh,post,turned,pipe,ring,skin,metal,type P,type Sculpture} from './scene'
import {idx,clamp} from './instruments'
import panel from './generated/controls.json'
import type {Pose} from './sound'

// Cut away and unfold the pathways at the carina. Coordinate scales differ
// between the chest, voice tract and sinuses. The solver indexes from the
// fine bronchi towards the lips and from each nostril towards the velum.
const V=T.Vector3,pi=Math.PI
export const port=222+panel.length,cells=83
const B=port+24, Q=B+cells, A=Q+cells
const cartilage:P[]=[[-3.18,.17,0],[-3.168,.575,-.092],[-3.114,.759,-.147],[-2.991,.907,-.216],[-2.778,.993,-.293],[-2.515,1.014,-.357],[-1.97,.91,-.31],[-1.34,.5,-.18],[-.48,-.11,0]]
const vowel:P[]=[[-.38,-.18,0],[.05,-.285,0],[.56,-.205,0],[1.14,-.03,0],[1.8,-.047,0],[2.26,-.075,0],[2.96,-.2,0]]
const center=(list:P[])=>new T.CatmullRomCurve3(list.map(p=>new V(...p)))
const trachea=center(cartilage),mouth=center(vowel)
const vtap=mouth.getPointAt(13/27)
const junction:P=[1.58,.573,0]
const upper=center([junction,[1.23,.58,0],[1.105,.407,0],vtap.toArray()])
const side=(s:number)=>center([[3.16,.594,s*.25],[3.01,.695,s*.248],[2.76,.712,s*.241],[2.25,.646,s*.221],[1.81,.643,s*.182],junction])
const simpleNose=[170,120,71,91,139,148,156,141,113,115,131,233]
const split=[.54,.59,.68,.71,.694,.679,.66,.575,.595,.51,.55,.50]
const common=[289,247,185,169,134,121,83]
const fallback=[154,273,428,449,418,329,231,151,127,141,196,317,436,515,225]
function area(a:Pose,m:Float32Array|undefined,i:number){
  if(m?.[port]&&m[A+i]>.05)return m[A+i]
  if(i<24)return 254
  if(i<52)return fallback[Math.round((i-24)*14/27)]*a.mouth/52
  if(i<59)return common[i-52]
  const j=(i-59)%12
  return simpleNose[j]*(i>=71?split[j]:1-split[j])
}
function label(i:number){
 return i>=71?'Right nasal passage':i>=59?'Left nasal passage':i>=52?'Nasopharynx':i>=48?'Behind teeth':
   i>=40?'Above tongue':i>=36?'Soft palate':i>=25?'Pharynx':i===24?'Above glottis':i>=14?'Trachea':'Bronchi'
}
function material(color:number,opacity:number,roughness=.31,amount=.19){
  const m=metal(color,roughness,amount)
  m.transparent=true;m.opacity=opacity;m.depthWrite=false
  return m
}
function contour(parent:T.Object3D,path:V3[],r:number,m:T.Material){
 const g=new T.TubeGeometry(new T.CatmullRomCurve3(path),Math.max(6,path.length*2),r,8,false)
 return mesh(parent,g,m)
}
type V3=T.Vector3
function lungs(s:Sculpture){
 const glass=material(0xe77958,.31,.35,.2),seam=material(0xffd4ae,.45,.48,.17)
 const bronchi=metal(0xe4ad6d,.28,.6),branches=metal(0xf8c995,.46,.31)
 const root=new T.Group()
 root.position.set(-3.18,.17,0);s.root.add(root)
 const branch=new T.Group()
 root.add(branch)
 const probes:{point:V3,i:number}[]=[]
 for(const sign of [-1,1]){
   // Two asymmetric transparent lobes. The root stays at the carina.
   function lobe(u:number,v:number):P{
     const a=2*pi*u
     const r=Math.pow(Math.max(0,Math.sin(v*pi)),.545)*(1.21-v*.51)
     const y=-.932+1.49*v-.21*r*Math.cos(a)
     const t=.499-.144*v+.063*Math.sin(pi*v)
     const notch=(sign===1?.122:.07)*Math.exp(-32*(.36-v)**2)
     const x=t+(v-.5)*.01+.423*r*Math.cos(a)+notch*((1.-Math.cos(a))*.5)**3
     return [sign*x,y,.36*r*Math.sin(a)-.035]
   }
   const shell=skin(root,glass,40,40,lobe).obj;shell.renderOrder=3
   for(const level of (sign===1?[.485,.642]:[.495])){
      const path=[]
      for(let j=0;j<=44;j++){
         const u=j/44,v=level+.164*Math.cos(u*2*pi)+.11*Math.sin(u*2*pi)
         path.push(new V(...lobe(u,v)))
      }
      contour(root,path,.0046,seam)
   }
   const a=new V(0,0,0),b=new V(sign*.242,-.129,0)
   contour(branch,[a,new V(sign*.098,-.069,0),b],.063,bronchi)
   probes.push({point:b,i:12})
   // An illustrative projection of the equivalent, parallel bronchial
   // generations. The synthesized pressures describe the whole generation.
   const tubes:T.BufferGeometry[]=[]
   function fork(p:V3,end:V3,w:number,n:number,k:number){
     const t=new T.CatmullRomCurve3([p,p.clone().lerp(end,.43).add(new V(0,.026*Math.sin(k),.018*Math.cos(5*k))),end])
     tubes.push(new T.TubeGeometry(t,5,w,6,false))
     if(n===0)return
     const step=end.clone().sub(p).normalize(),delta=new V(-step.y,step.x,0)
     for(const j of [-1,1]){
       const d=step.clone().multiplyScalar(.75).addScaledVector(delta,j*(.54+.16*Math.cos(7*k))).add(new V(0,0,j*.59*Math.sin(k*39)))
       const dest=end.clone().addScaledVector(d,(.032+.0324*n)*(.956+.079*j*Math.sin(k*13)))
       fork(end,dest,w*.654,n-1,k*2+j*.41)
     }
   }
   for(const [x,y,z,r,k] of [[.386,.038,-.02,.031,7],[.47,-.384,-.02,.038,19],[.461,-.173,.042,.033,93],[.328,-.331,-.032,.023,129]]){
      const end=new V(sign*x,y,z)
      fork(b,end,r,3,k+sign)
      probes.push({point:end,i:8})
   }
   // Batch the small branches. A separate draw call per twig was costly on phones.
   const merged=new T.BufferGeometry(),pts:number[]=[],normals:number[]=[],faces:number[]=[]
   for(const g of tubes){
     const index=g.getIndex()!,offset=pts.length/3
     for(let i=0;i<index.count;i++)faces.push(index.getX(i)+offset)
     pts.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);g.dispose()
   }
   merged.setAttribute('position',new T.Float32BufferAttribute(pts,3))
   merged.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
   merged.setIndex(faces)
   mesh(branch,merged,branches)
 }
 return {root,probes,set:(volume:number,cap:number)=>{
   const ratio=Math.cbrt(clamp((volume+.97)/(cap+.97),.134,1.18))
   root.scale.set(.57+.47*ratio,.123+.96*ratio,ratio)
 }}
}
function locations(path:T.CatmullRomCurve3,n:number){
 return Array.from({length:n},(_,j)=>{
   const t=j/(n-1),p=path.getPointAt(t),tangent=path.getTangentAt(t)
   const up=new V(-tangent.y,tangent.x,0).normalize()
   const side=tangent.clone().cross(up)
   return {p,tangent,up,side}
 })
}
function attachRing(s:Sculpture,p:V3,t:V3,r:number,thick:number,mat:T.Material){
 const o=ring(s.root,p.toArray(),r,thick,mat)
 o.quaternion.setFromUnitVectors(new V(0,0,1),t)
 return o
}
function route(s:Sculpture,path:T.CatmullRomCurve3,start:number,n:number,scale:number){
 const where=locations(path,n)
 const steps=start===14?7:4
 const guide=locations(path,(n-1)*steps+1)
 const radius=new Float32Array(n).fill(.1),angles=28
 const v=new V()
 const wall=material(start<24?0xacbac0:start<52?0xd2846c:0x8eb3bf,start>=52?.22:.251,.18,.24)
 const jacket=skin(s.root,wall,angles,(n-1)*steps,(u,t)=>{
   const j=Math.round(t*(n-1)*steps),i=Math.min(n-2,Math.floor(j/steps)),q=j/steps-i
   const a=2*pi*u,r=radius[i]+(radius[i+1]-radius[i])*q
   const {p,up,side}=guide[j]
   return v.copy(p).addScaledVector(up,r*Math.cos(a)).addScaledVector(side,r*Math.sin(a)).toArray()
 })
 jacket.obj.renderOrder=1
 const wire=material(0xffe2bb,.37,.36,.3)
 const rings=where.map(({p,tangent},i)=>{
    const bold=start===14||i===0||start===52&&i===6
    return attachRing(s,p,tangent,1,bold?.061:.026,bold?s.steel:wire)
 })
 const count=57,amount=count*n,geom=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(3*amount),3),glow=new T.BufferAttribute(new Float32Array(3*amount),3)
 geom.setAttribute('position',pos);geom.setAttribute('color',glow)
 const motes=new T.Points(geom,new T.PointsMaterial({vertexColors:true,size:.037,transparent:true,opacity:1,depthWrite:false,blending:T.AdditiveBlending}))
 motes.frustumCulled=false
 s.root.add(motes)
 const phase=new Float32Array(n)
 const probes=where.map(({p},j)=>({point:p,i:start+j}))
 const prepare=(m?:Float32Array)=>{
   let refresh=false
   const detailed=m?m[port]>.5:s.body.airway>.5
   jacket.obj.visible=motes.visible=start<52||detailed
   for(let j=0;j<n;j++){
     const i=start+j
     const r=Math.sqrt(area(s.body,m,i))*scale
     if(Math.abs(r-radius[j])>.0004)radius[j]=r,refresh=true
     rings[j].visible=jacket.obj.visible&&(detailed||j===0||j===n-1)
     rings[j].scale.setScalar(r+.004)
   }
   if(refresh)jacket.refresh()
   if(!jacket.obj.visible)return
   for(let j=0;j<n;j++){
     const i=start+j,stagger=phase[j]
     const f=m?m[Q+i]:0,R=radius[j]*.88
     const a=m?m[B+i]:0,amp=Math.pow(clamp(Math.abs(a)/(start<52?2450:108)),.47)
     const bright=clamp(Math.abs(f)*2.4)
     phase[j]=(stagger+clamp(f,-1.6,1.6)*.19+1)%1
     const span=path.getLength()/(n-1)
     for(let k=0;k<count;k++){
        const id=j*count+k
        const angle=id*2.39996
        const t=R*Math.sqrt((k+.5)/count),u=(k*.436+stagger)%1-.5
        const ix=clamp((j+u)*steps,0,guide.length-1)
        const {p,tangent,up,side}=guide[Math.round(ix)]
        v.copy(p).addScaledVector(up,t*Math.cos(angle)).addScaledVector(side,t*Math.sin(angle)).addScaledVector(tangent,(ix-Math.round(ix))*span/steps)
        pos.setXYZ(id,v.x,v.y,v.z)
        const hot=amp*(.96+.92*bright)
        const b=.021+bright*.017
        glow.setXYZ(id,b+hot*(a>0?1.12:.1),b+hot*(a>0?.22:.51),b+hot*(a>0?.019:1.36))
     }
   }
   glow.needsUpdate=pos.needsUpdate=true
 }
 return {prepare,probes}
}

function upperBranch(s:Sculpture){
 const vessels=material(0xbcd6e8,.45,.23,.27)
 const nose=new T.Group()
 s.root.add(nose)
 for(const sign of [-1,1]){
   const path=side(sign)
   for(const [i,x,y,z,r] of [[8,2.15,.948,.39,.147],[11,1.547,.904,.273,.133]]){
      const p=path.getPointAt(i/11)
      pipe(nose,[p.toArray(),[p.x,.742,sign*(z-.062)],[x,y,z*sign]],i===8?.023:.018,s.brass)
      const o=mesh(nose,new T.SphereGeometry(r,32,18),vessels)
      o.position.set(x,y,z*sign);o.scale.set(1.31,1.,1.)
   }
 }
 const palate=attachRing(s,vtap.clone().add(new V(0,.138,0)),new V(0,1,0),1,.19,s.orange)
 nose.attach(palate)
 return {nose,palate}
}
export function airwayView(s:Sculpture){
 const {root:g,body:a}=s
 s.pose=[-.136,.195,-.006,3]
 const airway=[route(s,trachea,14,10,.0092),route(s,mouth,24,28,.0104),
      route(s,upper,52,7,.0089),route(s,side(-1),59,12,.0104),route(s,side(1),71,12,.0104)]
 const chest=lungs(s)
 const {nose,palate}=upperBranch(s)
 const rose=metal(0xe58269,.452,.124),coral=metal(0xba655b,.479,.116)
 const enamel=metal(0xf4e6d6,.225,.045)
 const glottis=center([cartilage.at(-1)!,[-.425,-.145,0],vowel[0]])
 contour(g,glottis.getPoints(7),.14,material(0xfb7c54,.44,.38,.11))
 const glot=attachRing(s,new V(-.424,-.145,0),new V(1,-.39,0).normalize(),1,.18,s.orange)
 attachRing(s,new V(-.465,-.128,0),new V(1,-.43,0).normalize(),.175,.035,s.brass)
 const terrain:number[][]=[[.473,-.52],[.774,-.33],[1.25,-.316],[1.74,-.2],[2.03,-.136],[2.32,-.173],[2.65,-.31],[2.827,-.399],[2.56,-.552],[2.05,-.612],[1.56,-.747],[1.14,-.782],[.823,-.729]]
 const tongue=cushion(g,coral,[1.49,-.51],terrain,.064,.48)
 cushion(g,enamel,[2.31,.296],[[1.64,.255],[1.98,.23],[2.49,.229],[2.65,.177],[2.818,.04],[2.91,.055],[2.938,.236],[2.74,.318],[2.18,.35],[1.84,.342]],.023,.348)
 const lips=[new T.Group(),new T.Group()]
 const y=-.2,reed=a.source===1
 for(const dir of [-1,1]){
   const node=lips[dir===1?0:1]
   g.add(node)
   cushion(node,rose,[3.08,y+dir*.159],[[2.869,.36],[2.921,.176],[2.942,.08],[3.013,.029],[3.125,.02],[3.23,.085],[3.204,.237],[3.116,.32],[3.02,.376]].map(([x,d])=>[x,y+dir*d]),.087,.52)
 }
 if(!reed){
    s.mouthpiece(3.189,y,0,1.176,true)
    turned(g,[[3.89,.114],[3.89,.158],[3.91,.169],[3.99,.169],[4,.148],[4.42,.143],[4.42,.106],[3.89,.114]],s.brass,y,0,2.82)
    for(const x of [4.01,4.065])ring(g,[x,y,0],.146,.008,s.highlight)
 }else{
    cushion(g,s.dark,[3.73,y+.203],[[3.118,y+.015],[3.92,y+.278],[4.299,y+.285],[4.299,y+.17],[3.95,y+.162],[3.337,y+.044]],.06,.35)
    turned(g,[[3.08,.016],[4.17,.042],[4.17,.002],[3.08,.016]],s.brass,y-.075)
 }
 const loc=new V()
 s.airProbe=(x,y,w,h,m)=>{
   const detailed=m?m[port]>.5:s.body.airway>.5
   let id=-1,dist=Math.min(w*.079,48)**2
   for(const route of [chest,...airway]){
     for(const {point,i} of route.probes){
       if(!detailed&&i>=52)continue
       loc.copy(point).applyMatrix4((route===chest?chest.root:g).matrixWorld).project(s.camera)
       const d=((loc.x+1)*.5*w-x)**2+((1-loc.y)*.5*h-y)**2
       if(d<dist)id=i,dist=d
     }
   }
   if(id<0)return ''
   const name=detailed?label(id):id<24?'Rear chamber':'Mouth'
   if(!m)return name
   return name+'   ·   '+Math.round(m[B+id])+' Pa   ·   '+Math.round(m[Q+id]*1000)+' mL/s'+(detailed&&m[A+id]>0?'   ·   '+Math.round(m[A+id])+' mm²':'')
 }
 s.dynamics.push(m=>{
    const detailed=m?m[port]>.5:s.body.airway>.5
    chest.set(m?.[3]??3.25,m?.[160+idx.capacity]??s.body.capacity)
    nose.visible=detailed
    palate.scale.setScalar(Math.sqrt(m?.[port+5]??s.body.palate)*.0091+.017)
    glot.scale.setScalar(Math.sqrt(m?.[port+1]??s.body.glottis)*.009+.019)
    for(const r of airway)r.prepare(m)
    const forward=detailed&&m?m[port+10]:a.tonguePlace
    const height=detailed&&m?m[port+9]:m?.[160+idx.tongue]??a.tongue
    const seal=m?.[31]??a.seal
    terrain[2][1]=-.338+.131*height
    terrain[3][1]=-.257+.152*height;terrain[3][0]=1.61+.17*forward
    terrain[4][1]=-.236+.177*height;terrain[4][0]=1.75+.46*forward
    terrain[5][1]=-.272+.147*height;terrain[5][0]=2.217+.27*forward
    terrain[6][0]=2.58+.097*seal;terrain[6][1]=-.411+.284*seal+.056*height
    terrain[7][1]=-.443+.227*seal
    tongue()
    const gap=clamp(m?.[5]??s.body.gap,0,1.8)
    lips[0].position.y=reed?.041:gap*.045
    lips[1].position.y=reed?-.12-gap*.045:-gap*.045
 })
}
export function flatPlayer(c:CanvasRenderingContext2D,w:number,h:number,a:Pose,m?:Float32Array){
 c.save()
 c.translate(w*.5,h*.493)
 const scale=Math.min(h/3.7,w/9.8)
 c.scale(scale,-scale)
 c.lineCap='round';c.lineJoin='round'
 const r=.73+.29*(m?.[3]??3.25)/a.capacity
 for(const sign of [-1,1]){
   const x=-3.18+sign*.478
   c.beginPath()
   c.ellipse(x,-.05,.407*r,.794*r,.18*sign,0,pi*2)
   c.fillStyle='#e2755a84';c.fill()
   c.beginPath();c.moveTo(-3.18,.17);c.lineTo(x,-.042);c.lineTo(x+sign*.254,-.479)
   c.lineTo(x,-.042);c.lineTo(x-sign*.124,-.459)
   c.strokeStyle='#ffd8b1';c.lineWidth=.056;c.stroke()
 }
 function path(curve:T.CatmullRomCurve3,j:number,n:number){
   let prev=curve.getPointAt(0)
   for(let k=1;k<n;k++){
     const p=curve.getPointAt(k/(n-1)),pressure=m?.[B+j+k]??0
     c.beginPath();c.moveTo(prev.x,prev.y-prev.z*.36);c.lineTo(p.x,p.y-p.z*.36)
     c.lineWidth=.018*Math.sqrt(area(a,m,j+k))
     c.strokeStyle=j<52?'#f7d3bf72':'#a8cfd380';c.stroke()
     c.strokeStyle=pressure<0?'#70cdea':'#ff9c50'
     c.lineWidth=.042;c.globalAlpha=.21+.79*clamp(Math.abs(pressure)/615)
     c.stroke();c.globalAlpha=1;prev=p
   }
 }
 path(trachea,14,10);path(mouth,24,28)
 if(m?m[port]>.5:a.airway>.5){path(upper,52,7);path(side(-1),59,12);path(side(1),71,12)}
 c.beginPath();c.moveTo(3.08,-.2);c.lineTo(4.35,-.2)
 c.lineWidth=.207;c.strokeStyle='#e3ab5f';c.stroke()
 c.restore()
}
