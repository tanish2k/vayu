import {bytesOf} from '../../engine/bytes'
import {Mesh,Material,Vector3,Quaternion,BufferAttribute} from 'three'
import {Frame,V,Q,X,Y,Z,yaw,tilt,roll,vec,clamp,mix,range,ease,diff,basis,plane,pivot} from './space'
import {thoracicVolumes} from '../../engine/pulmonary'
import {expansion} from '../../engine/biology'
import {Surface,skin} from './surface'
import human from '../art/anatomy.json'
import compressed from '../art/figure.gz'
import type {State} from './state'

export async function figure(material:Material){
 const bytes=bytesOf(compressed)
 const pipe=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
 const data=await new Response(pipe).arrayBuffer()
 const {vertices,faces}=human
 const layout=new Float32Array(data,0,vertices*11)
 const surface=new Surface(vertices,new Uint16Array(data,layout.byteLength,faces*4))
 return new Player(surface,layout,material)
}

export const lip=V(0,739.4,156.4)
// Head frame in mouthpiece axes. Origin follows the lips during the
// lift, then the loaded metal rim when contact has been made.
export const compression=(s:State)=>s.rim>0?clamp(1.54-s.rim,-2.8,1.2)*s.lift:0
// A small transverse cant at the embouchure. The player points the
// instrument toward their right. Keep the dental arch in the skull frame.
export const cant=(s:State)=>-6.35*range(s.lift,.54,.98)
export const jawDrop=(s:State)=>clamp(.109*(s.cavity-46.87)+1.94*s.inspiration,-1.35,4.8)
export function oralFrame(player:Player,s:State){
   const f=new Frame(player.head.q.clone().multiply(yaw(-90)),player.head.at(lip))
   f.v.addScaledVector(X.clone().applyQuaternion(f.q),compression(s))
   return f
}
const pivot1=V(0,145,12),pivot2=V(0,628,20),pivot3=V(0,706,34)
const sideNames=['R','L'] as const
type Side=typeof sideNames[number]
function pose(row:number[]){
 return {q:Q().fromArray(row),p:V().fromArray(row,4),o:V().fromArray(row,7)}
}
function prepare(side:Side){
 const h=human.hands[side],right=side==='R',direction=right?1:-1
 const [s,e,w]=human.arms[side].map(vec)
 const a=diff(e,s),b=diff(w,e)
 const restA=basis(a,b).invert(),restB=basis(b,a).invert()
 const palm=pose(h.wrist)
 const fingers=h.up.map((d,i)=>d.map((r,j)=>{
   const moving=right&&i>=1&&i<=3
   const off=pose(r)
   const on=moving?pose(human.hands.R.down[i-1][j]):off
   return {off,on,k:moving?i-1:-1}
 }))
 const md=fingers.slice(1).map(row=>row[0].off.o)
 const pivot=md.reduce((a,b)=>a.add(b),V()).multiplyScalar(.25)
 const orientation=basis(diff(md[3],md[0]),diff(pivot,w)).invert()
 return {s,e,w,orientation,right,direction,a:a.length(),b:b.length(),restA,restB,palm,fingers}
}

// Infer the two lips from mesh connectivity inside the contact band.
// A coordinate test cannot separate them. Their free edges overlap
// slightly in elevation before the player loads the rim.
function vermilion(s:Surface){
   const n=s.count,p=s.raw,mask=new Int8Array(n)
   const root=Int32Array.from({length:n},(_,i)=>{
      const a=Math.abs(p[3*i])
      return a>3.9&&a<17.6&&Math.abs(p[3*i+1]-lip.y)<3.9&&p[3*i+2]>lip.z-9.6?i:-1
   })
   function find(i:number){
      if(root[i]<0)return -1
      while(root[i]!==i)i=root[i]
      return i
   }
   for(let i=0;i<s.edges.length;i+=4){
       const j=find(s.edges[i]),k=find(s.edges[i+1])
       if(j>=0&&k>=0&&j!==k)root[k]=j
   }
   const side=new Float64Array(n)
   for(let i=0;i<n;i++)if(root[i]>=0)side[find(i)]+=p[3*i+1]-lip.y
   for(let i=0;i<n;i++)if(root[i]>=0)mask[i]=Math.sign(side[find(i)])
   return mask
}
export class Player{
 skin:Mesh<Surface>
 // Turn toward the listener once the horn has cleared the lap.
 bearing={face:3.1,shoulder:-26.2,gaze:.62,lean:-1,reach:[.455,.235],fan:[-.088,.28],lap:[169,249.45,256],rest:[-.27,.2,.27],curve:[12,15,132]}
 trunk=new Frame()
 neck=new Frame()
 head=new Frame()
 horn=new Frame()
 elbows=[V(),V()]
 wrists=[V(),V()]
 shoulders=[V(),V()]
 private arms=sideNames.map(prepare)
 private joint=new Float64Array(8*45)
 private def:Float32Array
 private inner:number[]=[]
 private chest:number[]=[]
 private face:number[]=[]
 private patch:number[]=[]
 private pad:Int8Array
 constructor(readonly surf:Surface,readonly layout:Float32Array,material:Material){
   this.skin=new Mesh(surf,material)
   this.skin.frustumCulled=false
   this.skin.name='Glass player'
   const {raw}=surf
   const features=new Float32Array(raw.length)
   const bands=new Float32Array(surf.xyz.length)
   for(let i=0,k=0;k<raw.length;i+=11,k+=3){
     const x=raw[k]=layout[i],y=raw[k+1]=layout[i+1],z=raw[k+2]=layout[i+2]
     for(let b=0;b<4;b++){
       const id=layout[i+3+b],weight=layout[i+7+b]
       if(id<3)continue
       const side=id>=24?1:0
       features[k+side]+=weight
       if((id-3)%21>=5)features[k+2]+=weight
     }
     if(y<670&&Math.abs(x)<222)this.chest.push(k,range(y,198,444)*range(y,685,543)*range(Math.abs(x),224,141))
     if(y>678&&y<819&&z>87){
       const g=Math.hypot(x,y-739.4)
       const hole=range(z,139,152)*range(g,9.1,5.55)
       const cheek=range(g,20,42)*range(g,81,48)*range(z,99,128)
       this.face.push(k,hole,cheek,range(y,738.8,739.75),range(g,34,9)*range(z,127,152))
     }
   }
   for(let i=0;i<raw.length;i+=3){
      const x=-raw[i],w=range(features[i],.53,.97)*range(x,162,213)*range(x,338,264)
      if(w>0)this.inner.push(i,w)
   }
   this.surf.refine(raw,this.surf.data)
   this.surf.refine(features,bands)
   this.surf.setAttribute('mask',new BufferAttribute(bands,3))
   this.pad=vermilion(surf)
   this.def=raw.slice()
   const rest=surf.data
   for(let i=0;i<rest.length;i+=3){
     if(rest[i+2]>131&&Math.hypot(rest[i],rest[i+1]-lip.y)<23)this.patch.push(i)
   }
 }
 private write(i:number,q:Quaternion,t:Vector3){
   const j=this.joint,k=i*8
   const {x,y,z}=t,a=q.x,b=q.y,c=q.z,d=q.w
   j[k]=a;j[k+1]=b;j[k+2]=c;j[k+3]=d
   j[k+4]=.5*(d*x+y*c-z*b);j[k+5]=.5*(d*y+z*a-x*c)
   j[k+6]=.5*(d*z+x*b-y*a);j[k+7]=-.5*(x*a+y*b+z*c)
 }
 private arm(i:number,st:State){
   const k=3+i*21,ar=this.arms[i]
   const {right,direction:side,palm,fingers}=ar
   const h=this.horn,l=st.lift
   const s=this.shoulders[i].copy(this.trunk.at(ar.s))
   s.add(V(18+l*(right?36:2),-32*l+st.effort*1.5,-side*3*l))
   // The right shoulder protracts as the fingers reach over the leadpipe.
   // Fit both clavicles in the moving frame of the ribs, before solving
   // the elbow and wrist. Offsets are specific to this player's mesh.
   const inhale=thoracicVolumes(st).delta/3.75
   const start=right?range(l,.27,.79):range(l,.39,.94)
   const full=.5*(inhale+Math.hypot(inhale,.06))
   const widening=(right?18+2*inhale:4+4*inhale)*start+full*(right?19:14)
   const forward=(right?50+31*inhale:4+4*inhale)*start
   s.add(V(-side*widening,0,forward).applyQuaternion(this.trunk.q))
   const w=this.wrists[i].copy(h.at(palm.p))
   const wr=Q().multiplyQuaternions(h.q,palm.q)
   const landing=right?range(l,.032,.72):1
   const approach=right?range(l,.041,.52):1
   const relax=right?range(l,.102,.577):1
   if(landing<1){
      const {lap,rest,curve}=this.bearing
      const [a,b,c]=rest
      const palmDown=basis(V(a,0,1),V(1,b,c)).multiply(ar.orientation)
      const raise=range(l,0,.58)
      w.lerp(vec(lap),1-raise)
      w.addScaledVector(vec(curve),Math.sin(Math.PI*landing))
      wr.slerp(palmDown,1-approach)
   }
   const d=diff(w,s),r=d.length()
   d.normalize()
   const x=(ar.a*ar.a-ar.b*ar.b+r*r)/(2*r)
   const y=Math.sqrt(Math.max(0,ar.a*ar.a-x*x))
   // Project the pole into the plane normal to the line of reach.
   const pole=V(-.07-.24*l,-1,side*(right?.63-(.332-.064*st.fill-.045*st.effort)*l*l:.56-.22*l))
   if(!right)pole.addScaledVector(V(.57,0,-.45),1-l*l)
   const u=pole.addScaledVector(d,-d.dot(pole)).normalize()
   const wanted=diff(ar.w,ar.e).applyQuaternion(wr).normalize().negate()
   wanted.addScaledVector(d,-d.dot(wanted))
   const swivel=Math.atan2(V().crossVectors(u,wanted).dot(d),wanted.dot(u))
   const axisAngle=swivel*this.bearing.reach[i]+this.bearing.fan[i]*(right?1:range(l,.49,1))
   u.applyAxisAngle(d,axisAngle*range(l,.01,1))
   const e=this.elbows[i].copy(s).addScaledVector(d,x).addScaledVector(u,y)
   const a=diff(e,s),b=diff(w,e)
   const ua=basis(a,b).multiply(ar.restA)
   const fa=basis(b,a).multiply(ar.restB)
   // The radius turns about the ulna, independent of the elbow.
   const delta=wr.clone().multiply(fa.clone().invert())
   const axis=b.clone().normalize()
   const ang=2*Math.atan2(V(delta.x,delta.y,delta.z).dot(axis),delta.w)
   const turn=Math.atan2(Math.sin(ang),Math.cos(ang))
   const fore=(v:number)=>Q().setFromAxisAngle(axis,turn*v).multiply(fa)
   const root=this.trunk.q.clone().slerp(ua,.22)
   const upper=this.trunk.q.clone().slerp(ua,.79)
   const near=fore(.18),far=fore(.84)
   this.write(k,root,pivot(ar.s,s,root))
   this.write(k+1,upper,pivot(ar.s,s,upper))
   this.write(k+2,ua,pivot(ar.s,s,ua))
   this.write(k+3,near,pivot(ar.e,e,near))
   this.write(k+4,far,pivot(ar.w,w,far))
   this.write(k+5,wr,pivot(ar.w,w,wr))
   let n=k+6
   const unpose=palm.q.clone().invert()
   for(const finger of fingers){
    let last=w,native=ar.w,turn=wr
    for(const {off,on,k:index} of finger){
     const v=index<0?0:st.press[index]
     const q=off.q.clone().slerp(on.q,v).premultiply(h.q)
     const p=off.p.clone().lerp(on.p,v)
     if(landing===1)this.write(n++,q,pivot(off.o,h.at(p),q))
     else{
        last=diff(off.o,native).applyQuaternion(turn).add(last)
        const rel=unpose.clone().multiply(off.q.clone().slerp(on.q,v))
        turn=wr.clone().multiply(Q().slerp(rel,relax))
        native=off.o
        this.write(n++,turn,pivot(off.o,last,turn))
     }
    }
   }
 }
 private posture(st:State){
   const l=st.lift,v=expansion(st)-.65
   const effort=st.effort
   const breath=v*9+st.inspiration*1.2
   // Move the trunk and gaze together. The mouthpiece stays seated and
   // both arms solve against the resulting position of the instrument.
   const sway=.26*st.arm+.065*st.tendon+.162*st.muscle*.001+.41*st.inspiration+l*st.bellTurn
   const torso=yaw(58+13.4*l+this.bearing.shoulder*range(l,.29,1)+sway*.8).multiply(tilt(-7+(-1.25+this.bearing.lean+st.leanIn)*l+effort*1.6-breath*.22))
   this.trunk.set(pivot1,pivot1.clone().add(V(0,breath*.63,0)),torso)
   const facing=70+(14.05+this.bearing.face)*l+sway
   const gaze=13+(-11.87+this.bearing.gaze+.36*st.leanIn)*l-effort*.72+breath*.12
   const neck=torso.clone().slerp(yaw(facing).multiply(tilt(gaze)),.47)
   this.neck.set(pivot2,this.trunk.at(pivot2),neck)
   this.head.set(pivot3,this.neck.at(pivot3),yaw(facing).multiply(tilt(gaze)))
   const contact=this.head.at(lip)
   const aim=this.head.q.clone().multiply(yaw(-90))
   const aimHorn=aim.clone().multiply(yaw(cant(st)))
   const rest=yaw(-8).multiply(roll(-.4)).multiply(tilt(34))
   const arc=Math.sin(Math.PI*l)
   this.horn.q.copy(rest).slerp(aimHorn,l).multiply(roll(-17.35*arc))
   this.horn.v.set(28,338,119).lerp(contact,l).add(V(53*arc,37*arc,17*arc))
   this.horn.v.addScaledVector(X.clone().applyQuaternion(aim),compression(st))
   this.write(0,this.trunk.q,this.trunk.v)
   this.write(1,this.neck.q,this.neck.v)
   this.write(2,this.head.q,this.head.v)
   this.arm(0,st);this.arm(1,st)
 }
 // Load the compliant pad against the annular rim. Limit deformation
 // to the last part of the lift. The oral passage and the two corners
 // vent on the inside and outside of this annulus respectively.
 private seat(st:State,p:Float32Array){
   const amount=range(st.lift,.944,1.)
   if(!amount)return
   const centre=oralFrame(this,st)
   const q=centre.q.multiply(yaw(cant(st))),inv=q.clone().invert()
   const n=X.clone().applyQuaternion(q),v=V()
   for(const i of this.patch){
      v.fromArray(p,i).sub(centre.v).applyQuaternion(inv)
      const r=Math.sqrt(v.y*v.y+v.z*v.z)
      if(r>=18.5||r<3.6)continue
      const cheek=Math.abs(v.z)/r
      const front=-1.8-2.36*cheek**4
      const load=amount*range(v.x,front-2.7,front)*range(r,3.6,6.98)*range(r,18.5,12.8)
      const base=.009+v.x*.00133-.00052*(r-10.15)**2
      const roll=Math.max(0,8.7-r)
      const face=base+.161*roll*roll
      const dx=(face-v.x)*load
      p[i]+=n.x*dx;p[i+1]+=n.y*dx;p[i+2]+=n.z*dx
   }
 }
 // Approximate the pectoral wall with a transverse ellipse fitted to
 // this torso. Compress only the medial right arm in trunk coordinates.
 // The shoulder, wrist, elbow and chest volume are unchanged.
 private axilla(p:Float32Array,st:State){
   const {trunk}=this
   const v=V(),q=trunk.q.clone().invert()
   const delta=thoracicVolumes(st).delta
   const rx=197.8+7.9*delta,rz=177+10.74*delta
   const mixIn=range(st.lift,.18,.68)
   if(mixIn===0)return
   for(let i=0;i<this.inner.length;i+=2){
      const k=this.inner[i],w=this.inner[i+1]
      v.fromArray(p,k).sub(trunk.v).applyQuaternion(q)
      const z=v.z-19,x=v.x
      if(x>0||z<0)continue
      const r=Math.hypot(x/rx,z/rz)
      const t=range(v.y,319,429)*range(v.y,570,515)*range(z,0,61)
      // Use a soft constraint over the last few millimetres.
      const push=(1-r)*rx
      const h=push< -8 ? 0 : push>8 ? push : (8+push)**2/32
      const d=h*t*w*mixIn/Math.max(r,.56)
      v.x+=x/rx*d
      v.z+=z/rz*d
      v.applyQuaternion(trunk.q).add(trunk.v).toArray(p,k)
   }
 }
 update(st:State){
   this.posture(st)
   const {raw,src}=this.surf,c=this.chest,m=this.face,d=this.def
   const {delta}=thoracicVolumes(st)
   // Combine outward bucket-handle motion with the anterior rise of
   // the ribs. Both respond to gas in the chest, including compression.
   for(let i=0;i<c.length;i+=2){
     const k=c[i],w=c[i+1],x=raw[k],y=raw[k+1],z=raw[k+2]
     // The clavicle can slide over the ribs when the player reaches
     // across the instrument. Preserve the space above the lung apex.
     const high=range(y,329,491)*range(Math.abs(x),213,143)
     const breadth=.106+.04*delta+high*(.019+.009*delta)
     const sternum=.158+.052*delta+high*(.056+.015*delta)
     const back=.18+.064*delta
     d[k]=x*(1+breadth*w*range(Math.abs(x),223,137))
     d[k+1]=y+w*(1.31*delta)
     d[k+2]=z+(z-18)*mix(back,sternum,range(z,-27,53))*w*range(Math.abs(x),219,133)
   }
   const pinch=clamp(.044+.052*st.rim,.098,.178)
   const stress=clamp((st.tension-120)/460)
   const cheekDepth=clamp(.43*st.wall[49],-.38,2.33)
   const opening=Math.sqrt(Math.max(0,st.cornerArea)*.065)
   const jaw=jawDrop(st),rim=compression(st),angle=cant(st)*Math.PI/180
   for(let i=0;i<m.length;i+=5){
     const k=m[i],hole=m[i+1],cheek=m[i+2]*st.effort,top=m[i+3],mouth=m[i+4]
     const y=raw[k+1]
     const corner=range(Math.abs(raw[k]),11.4,16)*range(Math.abs(raw[k]),30,19)*mouth
     const low=range(y,741.5,723)*range(raw[k+2],92,139)*range(Math.abs(raw[k]),59,31)
     d[k]=raw[k]*(1+.042*stress*mouth)+Math.sign(raw[k])*m[i+2]*(cheekDepth+.41*st.effort)
     const brim=range(st.lift,.69,1)*range(Math.abs(raw[k]),4.97,7.52)*range(Math.abs(raw[k]),15.35,12.73)*range(raw[k+2],144.2,149)*range(Math.abs(y-739.4),4.52,1.65)
     const movable=1-brim
     // Lateral squeeze of the vermilion pads under the brass.
     const crease=this.pad[k/3]
     d[k+1]=y-pinch*brim*crease+movable*((top-.5)*(hole*(st.gap-.42)*1.13+corner*opening*1.88)-low*jaw)
     d[k+2]=raw[k+2]+cheek*1.67+hole*(top*st.topZ+(1-top)*st.bottomZ)+rim*mouth-low*jaw*.31
     const theta=angle*mouth,si=Math.sin(theta),co=Math.cos(theta)
     const a=d[k],b=d[k+2]-lip.z-rim
     d[k]=co*a+si*b
     d[k+2]+=b*(co-1)-a*si
   }
   skin(d,src,this.layout,this.joint)
   this.axilla(src,st)
   this.surf.update(p=>this.seat(st,p))
 }
}
