import {Group,Mesh,Vector3,BufferGeometry,ShapeUtils,Vector2} from 'three'
import {V,X,Y,Z,vec,range,diff,deg} from './space'
import {Forms,arc,curve,braid,full,type Profile} from './forms'
import {alloy} from './metal'
import {Finish} from './grind'
import {socket} from './casing'
import {Piston,steel,valveCenter,holes} from './pistons'
import {setup,mouth,network,bendX,bendY,shellCenter,end,bellR,slides,lead,tail,profile,shell,bellAt,shank,rearRadius,radiusAtExit} from './bore'
import type {State} from './state'

const O=V()
const gold=0,edge=1,nickel=2,black=4,felt=5
function collar(o:Forms,c:Vector3,d:Vector3,w:number,r:number){
 const a=w*.5
 o.turn(c,d,[[-a,r-.88],[-a,r],[-a+.21,r+.36],[-a+.45,r+.47],[-a+.82,r+.37],[-a+.93,r+.18],[a-.93,r+.18],[a-.82,r+.37],[a-.45,r+.47],[a-.21,r+.36],[a,r],[a,r-.88]],edge)
 return o
}
function brace(o:Forms,a:Vector3,b:Vector3,r=1.73){
 const axis=diff(b,a).normalize(),len=a.distanceTo(b)
 o.turn(a,axis,[[0,4.82],[1.1,4.95],[1.6,4.71],[2.4,3.97],[3,2.9],[3.26,2.38],[3.7,2.57],[4.08,2.57],[4.51,2],[6,r],[len-6,r],[len-4.51,2],[len-4.08,2.57],[len-3.7,2.57],[len-3.26,2.38],[len-3,2.9],[len-2.4,3.97],[len-1.6,4.71],[len-1.1,4.95],[len,4.82]],edge,24)
}
function slab(finish:Finish,form:Forms,profile:Profile,center=O){
   finish.profiles.push(profile)
   const p=profile.map(([x,y])=>new Vector2(x,y))
   const triangles=ShapeUtils.triangulateShape(p,[])
   for(const sign of [1,-1]){
      const base=form.count
      for(const {x,y} of p)form.vertex(V(x,y*sign,.0005).add(center),Z,10,x,y,y)
      for(const [a,b,c] of triangles){
         if(sign===1)form.I.push(base+a,base+b,base+c)
         else form.I.push(base+a,base+c,base+b)
      }
   }
}
function cup(finish:Finish){
 const o=new Forms()
 const radius=setup.rimRadius+setup.rimWidth
 const curve:Profile=mouth.map(p=>[p.x,p.r])
 const r=radius
 // The shank reaches station 19, inside the receiver.
 curve.push(...network.shape.slice(1,3).map(p=>[p.x+network.depth,p.r] as [number,number]))
 o.turn(O,X,curve.reverse(),7,80)
 const outer:Profile=[[0,mouth[0].r],[0,10.65],[.06,r-.45],[.31,r-.1],[.93,r],[2.82,r],[3.14,r-.08],[3.43,r-.38],[3.67,r-.93],[3.72,r-1.21],[4,r-1.35],[5.2,r-1.39],[6.51,r-1.48],[7.87,r-1.73],[9.39,r-2.23],[11.26,r-3.12],[13.06,r-4.57],[14.57,5.59],[15.78,4.72],[17.2,4.34],[18,4.18],[18.84,4.2],[19,4.52],[19.28,4.69],[19.65,4.69],[19.91,4.45],[20.3,4.06],[21,3.97],[23,3.98],[23.19,4.44],[23.53,4.65],[24.81,4.65],[25,4.42],[25.3,4.12],[26,4.15],[45,5.03],[46,5.18],[59.2,5.21],[61.42,5.16],[shank-.24,5.04],[shank,4.98],[shank,4.2]]
 o.turn(O,X,outer,edge,84)
 slab(finish,o,[...curve,...outer.slice(1)])
 o.ring(V(2.71,0,0),X,r-.02,.107,gold,90,8)
 return o
}
function bell(finish:Finish){
 const o=new Forms()
 const inner=rearRadius.slice(0,tail.length)
 const points=tail.slice()
 inner.splice(1,0,inner[0]);points.splice(1,0,tail[0].clone().addScaledVector(X,-12))
 o.tube(points,inner.map(r=>r+.54),gold,64,false,{from:socket(0)})
 o.tube(points,inner,7,64,true,{from:socket(0)})
 // A second pair of faces closes a longitudinal cut through the bell.
 slab(finish,o,[...profile.slice().reverse(),...shell],shellCenter)
 for(const [x,y,r] of [[end,bellR+.14,1.17],[end-1.12,radiusAtExit(end-1.12)+.5,.26]]){
    slab(finish,o,Array.from({length:36},(_,i)=>[x+r*Math.sin(i*Math.PI/18),y+r*Math.cos(i*Math.PI/18)]),shellCenter)
 }
 // Separate inside and outside retain the edge profile when seen head-on.
 o.turn(shellCenter,X,shell,6,192)
 o.turn(shellCenter,X,profile.slice().reverse(),7,192)
 o.ring(bellAt(end),X,bellR+.14,1.17,8,192,32)
 o.ring(bellAt(end-1.12),X,radiusAtExit(end-1.12)+.5,.26,gold,180,12)
 for(const x of [131,369]){
   const r=radiusAtExit(x)
   brace(o,bellAt(x).add(V(0,-.32*r,.87*r)),V(x,2,-5.84))
 }
 return o
}
function pipe(finish:Finish){
 const o=new Forms()
 const a=lead.at(-1)!,z=a.z
 const seat=a.clone().addScaledVector(X,11)
 o.tube([a,seat,V(362,bendY,z)],6.49,gold,64,false,{from:socket(2)})
 o.tube([a,seat,V(347,bendY,z)],setup.radius,7,64,true,{from:socket(2)})
 o.wheel(a,X,10.5,64,7.11,gold,40,.31,6.42)
 for(const x of [329,337]){
   collar(o,V(x,bendY,z),X,x===329?13:6,7.1)
   collar(o,V(x,0,0),X,x===329?13:6,7.08)
 }
 brace(o,V(329,-6,0),V(329,-54,z))
 const inner:Profile=network.shape.slice(3).filter(p=>p.x<=288.501).map(p=>[p.x+network.depth,p.r])
 inner.push([347,setup.radius])
 o.turn(O,X,inner.reverse(),7,52)
 const rec:Profile=[[52.2,5.2],[52.3,6.19],[52.67,6.87],[53,7.13],[54,7.13],[54.3,6.93],[73,6.9],[73.7,6.69],[74.5,6.63],[75,6.37],[78,6.09],[86,5.94]]
 slab(finish,o,[...rec,[120,6.04],[120,4.7],...inner.filter(p=>p[0]<120),[shank,5.24],[52.2,5.32]])
 o.tube([V(55,0,0),V(255,0,0),V(362,0,0)], [5.78,6.33,6.5],gold,56)
 o.turn(O,X,rec,edge,52)
 collar(o,V(61,0,0),X,5,6.99)
 o.ring(V(69,0,0),X,6.95,.24,black,48,8)
 collar(o,V(78,0,0),X,3.4,6.18)
 for(let i=0;i<3;i++){
   const x=valveCenter(i).x
   o.wheel(V(x,0,0),Z,-11.4,-5.22,4.58,gold,24)
   if(i<2){
     const path=[holes[i][0],holes[i+1][1]]
     const sockets={from:socket(i),to:socket(i+1)}
     o.tube(path,6.28,edge,64,false,sockets).tube(path,setup.radius,7,64,true,sockets)
     o.wheel(V(x,-6,-20),X,9,15,3.02,nickel,24)
   }
 }
 // Little finger hook and its soldered foot.
 collar(o,V(301,0,0),X,12,6.54)
 const rest=braid(V(302,8.39,0),arc([302,19.38,0],11,Y.clone().negate(),X.clone().negate(),0,155,25),V(306,28.1,0))
 o.tube(rest,1.87,edge,20).ball(rest.at(-1)!,2.06,edge)
 return o
}
function tuning(){
 const o=new Forms()
 const z=lead.at(-1)!.z
 const crook=braid(V(347,0,0),lead.slice(1,-1),V(347,bendY,z))
 o.tube(crook,6.71,gold,60).tube(crook,setup.radius,7,60,true)
 for(const x of [351,bendX-8]){
   collar(o,V(x,0,0),X,x===351?7:9,7.08)
   collar(o,V(x,bendY,z),X,x===351?7:9,7.1)
   brace(o,V(x,-6,0),V(x,-54,z))
 }
 for(const x of [358,389])o.ring(V(x,0,0),X,6.58,.21,edge)
 return o
}
function waterKey(){
 const o=new Forms()
 // Locate the drain, axle and touchpiece relative to the crook.
 // The pin is perpendicular to its plane and stays outside the bore.
 const R=network.main.radius
 const o2=vec(network.main.turn)
 const down=V(0,o2.y,o2.z).normalize(),back=V().crossVectors(X,down).normalize()
 const point=(x:number,y:number,z=0)=>o2.clone().addScaledVector(X,x).addScaledVector(down,y).addScaledVector(back,z)
 const pivot=.59,D=R+10.33,x=D*Math.sin(pivot),y=D*Math.cos(pivot)
 const a=point(x,y),n=diff(a,o2).normalize()
 for(const z of [-3.43,3.43]){
   const p=point(x,y,z)
   o.wheel(p,n,-4.96,.38,1.56,gold)
   o.wheel(p,back,-1.21,1.21,2.33,edge)
 }
 o.wheel(a,back,-5.2,4.97,1.03,nickel)
 o.wheel(a,back,-5.34,-4.62,1.72,nickel,28,.2)
 o.wheel(a,back,-2.25,2.25,1.83,edge)
 const drain=point(-4.3,R)
 o.wheel(drain,down,6.16,9.73,3.11,gold)
 o.wheel(drain,down,9.36,9.84,3.58,edge)
 o.wheel(drain,down,9.84,11.49,4.13,felt)
 o.wheel(drain,down,11.2,12.73,4.4,edge)
 o.tube(curve([point(-4.3,R+12.74),point(8,R+11.87),point(17,R+8.53),a,
    point(29,29.6),point(36.36,19.21),point(40.24,7.89),point(41.44,-1.93)],31),1.28,edge,18)
 o.wheel(point(41.44,-1.93),X,-.41,1.25,5.2,edge,32,.42)
 const hinge=Array.from({length:84},(_,i)=>{
   const u=i/83
   return point(x+2.05*Math.sin(full*3*u),y+2.05*Math.cos(full*3*u),-1.89+3.78*u)
 })
 o.tube(hinge,.31,nickel,10)
 return o
}
function slide(i:number){
 const o=new Forms(),p=slides[i]
 const ends={from:socket(i),to:socket(i)}
 o.tube(p,6.32,gold,64,false,ends).tube(p,setup.radius,7,64,true,ends)
 const {offset,turn,radius}=network.routes[i]
 const h=p[offset],j=p[p.length-1-offset]
 if(i===1){
   for(const a of [h,j]){
    collar(o,a.clone().addScaledVector(Z,5.35),Z,4.15,6.91)
    collar(o,a.clone().addScaledVector(Z,turn[2]-a.z-1.7),Z,4.6,6.97)
   }
   const s=vec(turn).add(V(0,0,radius+5.9))
   o.wheel(s,Z,-.4,3.8,2.21,edge)
   o.wheel(s,Z,3.51,5.1,3.52,edge)
 }else{
   for(const a of [h,j]){
     const d=i===0?-1:1,L=i===0?29:79
     o.wheel(a,X,Math.min(d,d*L),Math.max(d,d*L),6.95,gold,40,.16,5.825)
     for(const t of [6,L-4,i===0?48:95]){
       collar(o,a.clone().addScaledVector(X,d*t),X,t===L-4?8.14:4.3,7.)
     }
   }
   if(i===0){
     const s=braid(arc([181,-15,-10.32],12,X,Y,169,370,30))
     o.tube(s,1.74,edge,20)
     o.ball(s[0],1.96,edge).ball(s.at(-1)!,1.96,edge)
     o.wheel(V(181,-27.4,-10.32),Y,-.2,2.6,3.4,gold)
   }else{
     o.ring(V(305,-10.2,-30.2),Z,11.38,1.79,edge,64,18)
     o.wheel(V(305,-22.5,-30.2),Y,-1.48,1.64,3.52,gold)
     for(const x of [335,368])o.wheel(V(x,-46,-30.2),Y,-4.9,10.7,2.45,edge,24)
     o.wheel(V(367,-43,-22.1),Y,-11.5,9.11,1.21,nickel,24)
     o.wheel(V(367,-43,-22.1),X,-42,4,.86,nickel,18)
   }
 }
 return o
}
export class Trumpet{
 root=new Group()
 metal=alloy()
 brassSection=alloy()
 flare=alloy(false,network.wall,bellAt(end))
 valves:Piston[]
 sections:Mesh[]=[]
 buttons=[0,1,2].map(i=>valveCenter(i).addScaledVector(Y,42.5))
 constructor(public spools:BufferGeometry[]){
   this.root.name='B♭ trumpet'
   const part=(s:Forms,n:string)=>this.sections.push(s.mesh(this.metal,n,this.root))
   const inlet=new Finish(),outlet=new Finish()
   part(cup(inlet),'mouthpiece');part(pipe(inlet),'leadpipe');part(tuning(),'tuning')
   inlet.bind(this.brassSection,27)
   this.sections[0].material=this.sections[1].material=this.brassSection
   part(waterKey(),'key')
   this.sections.push(bell(outlet).mesh(this.flare,'bell',this.root))
   outlet.bind(this.flare,8)
   this.valves=spools.map((g,i)=>{
     part(slide(i),'slide'+(i+1))
     return new Piston(i,this.root,this.metal,g)
   })
 }
 update(st:State,cut=0,section=0){
   this.brassSection.uniforms.section.value=section
   this.sections[2].position.x=st.slide
   this.sections[3].position.x=st.slide
   for(const [i,v] of this.valves.entries()){
      v.update(st.press[i],cut)
      this.buttons[i].y=42.5+v.moving.position.y
   }
 }
}
