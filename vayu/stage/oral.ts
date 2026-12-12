import {Group,BufferAttribute,ShaderMaterial,Mesh} from 'three'
import {V,mix,clamp,range} from './space'
import {Forms,curve} from './forms'
import {mouth} from './bore'
import {Jet} from './jet'
import {Tissue,tissue} from './tissue'
import {mouthShape} from './palate'
import {Player,oralFrame,jawDrop,compression,cant} from './player'
import {slit} from '../../engine/biology'
import type {State} from './state'

const fit=(r:number)=>{
  if(r>=mouth[0].r)return 0
  for(let j=1;j<=12;j++)if(mouth[j].r<r)return mix(mouth[j-1].x,mouth[j].x,(mouth[j-1].r-r)/(mouth[j-1].r-mouth[j].r))
  return 14
}
type XY=[number,number]
const sample=(xy:XY[],z:number,n:number)=>curve(xy.map(([x,y])=>V(x,y,z)),n,true).slice(0,-1)

function labium(s:State,direction:number,fraction:number){
 const upper=direction>0,h=slit(s)
 const exposed=mouthShape(s,51)
 const z=-fraction*15.5
 const height=clamp(Math.sqrt(Math.max(0,1-(z/exposed.width)**2)),.11,1)
 const back=direction*exposed.y+height*exposed.depth
 const brow=upper?14.7:15.6
 const edge=direction*h.edge(z,direction)
 const corner=range(fraction,.18,.98)
 const hinge=range(fraction,.28,.84)
 const forward=(upper?s.topZ:s.bottomZ)*(1-hinge)
 const wall=s.thickness
 const base=forward-.66
 const tip=base+wall
 const cheek=range(fraction,.5,1)
 const pad=.15*(s.rim-2.1)
 const heel=clamp(back,2.1,11.7)
 // Lip coordinates are taken at the two independently moving reed edges.
 // The wet aperture is centred at edge. Outside the vibrating patch the
 // tissue rolls around the lip of the cup and flattens under the rim.
 const xy:XY[]=[
   [-10.71,heel+.87],[-9.33,heel+.27],[exposed.x,heel],
   [-4.69+.23*forward,.78*heel],[-2.97+.32*forward,.31*heel],
   [base-1.1,edge+.45],[base-.46,edge+.087],[base,edge+.004],
   [base+.38*wall,edge],[tip-.16,edge+.004],[tip+.32,edge+.067],
   [tip+.91,edge+.28],[tip+1.43,edge+.67],[tip+1.81,edge+1.25],
   [tip+1.88,edge+2.18],[tip+1.49,3.65+edge*.37],
   [1.93+pad+.46*forward,5.08],[1.12+pad,6.66],
   [.7,7.88],[.26,8.89],[.047,9.63],[.018,10.48],[.008,11.41],
   [.016,12.27],[.12,13.12],[-.56,brow-.75],
   [-2.37,brow+.65],[-5.72,brow+1.24],[-9.15,brow+1.21],[-11.4,brow-.6]
 ]
 const p=sample(xy,z,94)
 for(const q of p){
    q.y=direction*q.y*(1-.42*corner)-1.17*cheek
    const r=Math.hypot(q.y,q.z)
    q.x-=range(fraction,.31,1)*(.72+3.67*range(q.x,-11,0))
    const rim=fit(r)
    q.x=Math.min(q.x,rim-.009)
    if(r>12.22)q.x+=.277*range(r,12.22,14.7)
    if(direction*(q.y-edge*direction)<0&&Math.abs(z)<=h.radius)q.y=edge*direction
 }
 return p
}

function tongue(s:State,fraction:number){
   const z=-fraction*18.7
   const p:XY[]=[]
   const jaw=jawDrop(s)
   for(let i=0;i<=71;i++){
      const k=31.75+i*(17.65+.31*s.articulation)/71
      const a=mouthShape(s,k)
      const depth=a.depth*Math.sqrt(Math.max(0,1-(z/a.width)**2))
      const edge=range(fraction,.67,1)
      p.push([a.x+depth*a.cos-edge*range(k,45,49)*9.4,a.y-depth*a.sin-.019-.23*edge])
   }
   const [x,y]=p.at(-1)!
   const [u,v]=p[0]
   const rem=range(s.articulation,.17,.92)
   const h=y-4.48
   const tail=sampleOpen([[x,y],[x+1.48,y-.85],[x+1.11,h],
       [x-4.84,-12.66-jaw+rem*6.4],[x-13,-18-jaw+3.*rem],
       [-36,-32.79-jaw],[-45,-37.4-jaw],[-57,-36.86-jaw],
       [-65,-32.1],[-74,-31.82],[u+3.42,-33.1],[u+.16,v-6.74],[u,v]],39)
   const list=[...p,...tail].map(([x,y])=>V(x,y,z))
   // Reverse to follow the same winding as the upper lip.
   return list.reverse()
}
function sampleOpen(xy:XY[],n:number){
 return curve(xy.map(([x,y])=>V(x,y,0)),n).slice(1,-1).map(p=>[p.x,p.y] as XY)
}
function palate(s:State,fraction:number){
   const z=-fraction*18.9,p:XY[]=[]
   for(let i=0;i<=56;i++){
       const a=mouthShape(s,37.74+i*(11.76/56))
       const d=a.depth*Math.sqrt(Math.max(.003,1-(z/a.width)**2))
       p.push([a.x-d*a.cos,a.y+d*a.sin+.044])
   }
   const [x,y]=p.at(-1)!
   const [u,v]=p[0]
   const tail=sampleOpen([[x,y],[x+1.7,y+2.37],[x+3.53,24.73],[x-1.88,28.71],[-33,30.73],
     [-49,31.81],[-63,30.73],[-76,28.36],[u+1.69,v+3.78],[u-.046,v+1.27],[u,v]],38)
   return [...p,...tail].map(([x,y])=>V(x,y,z))
}

function teeth(upper:boolean,mat:ShaderMaterial,parent:Group){
  const g=new Forms(),sign=upper?1:-1
  const roots=[0,8.29,15.12,21.8,28.65,35.63,45,56,67]
  for(let j=0;j<8;j++){
    const width=roots[j+1]-roots[j],at=(roots[j]+roots[j+1])*.5
    const h=j<3?10.2:6.5
    const level=upper?6.8:-7.25
    const size=upper?1:.912
    const theta=clamp(at/(upper?26:24),0,1.536)
    const x=(upper?-12.35:-13.49)-26*(1-Math.cos(theta))-Math.max(0,at-40)
    const z=-(upper?26:24)*Math.sin(theta)
    const base=g.count,n=32
    for(const [k,t,dy] of [[0,.53,.07],[.058,.85,.34],[.29,.97,.62],[.68,1,.88],[.92,.94,.96],[1,.86,.88],[1.14,.71,.69],[1.27,.23,.26],[1.3,.01,.01]]){
       for(let index=0;index<n;index++){
          const a=index/n*Math.PI*2
          const b=Math.cos(a),c=Math.sin(a)
          const horiz=b*width*.5*t*size
          const axial=c*(j<3?3.24:4.28)*(j<3?dy:.44+.56*dy)*size+(1-k)*.41
          const angle=theta
          const p=V(x+axial*Math.cos(angle)+horiz*Math.sin(angle),level+sign*k*h,z-axial*Math.sin(angle)+horiz*Math.cos(angle))
          const norm=V(c*Math.cos(angle)+b*Math.sin(angle),k<.13?-sign*(1-k*7):0,b*Math.cos(angle)-c*Math.sin(angle)).normalize()
          g.vertex(p,norm,4)
       }
       if(g.count>base+n)g.strip(g.count-2*n,g.count-n,n)
    }
  }
  const body=g.mesh(mat,'teeth',parent)
  const features=new Float32Array(g.count*3)
  for(let i=0;i<g.count;i++)features[i*3]=4
  body.geometry.setAttribute('grain',new BufferAttribute(features,3))
  body.renderOrder=1
  return body
}

export class Mouth{
 root=new Group()
 mat=tissue()
 jet=new Jet(this.root)
 upper=new Tissue(this.root,this.mat,0)
 lower=new Tissue(this.root,this.mat,1)
 tongue=new Tissue(this.root,this.mat,2)
 vault=new Tissue(this.root,this.mat,3)
 incisor=teeth(true,this.mat,this.root)
 jaw=teeth(false,this.mat,this.root)
 update(s:State,player:Player,amount:number){
    this.root.visible=amount>.1
    if(!this.root.visible)return
    oralFrame(player,s).place(this.root)
    const tilt=cant(s)*Math.PI/180
    this.jet.mesh.rotation.y=tilt
    this.jet.update(s,amount)
    const u=this.mat.uniforms
    u.portion.value=range(amount,.1,.79)
    u.force.value=clamp(s.grip/14)
    u.fold.value=s.articulation
    u.press.value=s.amplitude
    u.effort.value=s.effort
    this.upper.populate(z=>labium(s,1,z),.08,tilt)
    this.lower.populate(z=>labium(s,-1,z),.08,tilt)
    this.tongue.populate(z=>tongue(s,z),.14)
    this.vault.populate(z=>palate(s,z),.129)
    this.incisor.position.x=-compression(s)
    this.jaw.position.set(-compression(s)-.24*jawDrop(s),-jawDrop(s),0)
 }
}
