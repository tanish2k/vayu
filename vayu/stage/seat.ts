import {Vector3,Group,Mesh,ShaderMaterial} from 'three'
import {V,X,Y,Z,range,mix,clamp,yaw,diff} from './space'
import {Forms,curve,arc,full} from './forms'
import {patch,oval,along,follow,cord,piping,loft,roomFloor,chairYaw,type Patch} from './pattern'

const hide=0,welt=1,thread=2,timber=3,brass=4,shadow=11
const sq=(x:number)=>x*x
function cushion(o:Forms,p:Vector3,w:number,h:number,d:number,m:number,transform?:(p:Vector3,u:number,v:number)=>Vector3){
 const round=loft([[0.,-.998],[.65,-1.],[.909,-.98],[.957,-.91],[.982,-.77],[.995,-.51],[1.,-.14],[1.,.32],[.992,.55],[.985,.691],[.965,.776],[.915,.84],[.836,.887],[.61,.956],[.31,.991],[.001,1.]])
 const s=patch(o,m,(u,v)=>{
   const [r,y]=round(v)
   let [x,z]=oval(full*u,5.4)
   const folds=(Math.sin(u*116+v*8)+Math.cos(u*173+6*Math.sin(v*5))*.5)*Math.exp(-sq((v-.714)/.102))
   const q=V(x*(w*r+folds*.85),y*h+folds*.85,z*(d*r+folds*1.2))
   if(transform)transform(q,u,v)
   return q.add(p)
 },94,44,(u,v)=>.52+.43*range(v,.074,.7)-.16*Math.exp(-sq((v-.642)/.017)))
 piping(o,s,.615,2.63,welt)
 piping(o,s,.25,1.58,welt)
 cord(o,follow(s,.651,160),.48,thread,5.13)
 return s
}
function back(o:Forms){
 const r=loft([[-104,1,1],[-90,235,44],[-48,280,64],[52,302,73],[178,312,81],[302,319,84],[407,318,80],[441,304,75],[456,271,67],[469,188,49],[475,97,28],[475,1,1]])
 const s=patch(o,hide,(u,v)=>{
   let [y,rx,rz]=r(v)
   const [x,z]=oval(full*u,4.2)
   const side=range(Math.abs(x),.63,1.)
   const seam=9*Math.exp(-sq((y-127-36*x*x)/4.77))*range(z,.71,.95)
   const pin=5*Math.exp(-sq((v-.687)/.092))*side
   const fold=(Math.sin(u*158+v*4)*1.5+.82*Math.cos(u*253-v*8)+Math.sin(u*386))*(side*.8+.26)*range(v,.45,.66)
   const twist=.12*y
   return V(x*(rx-pin+fold),y+fold,-167-twist+x*x*48+z*(rz+fold*.67-seam))
 },114,60,(u,v)=>.66+.34*range(v,.2,.82))
 for(const x of [.165,.835,.332,.668]){
   o.tube(along(s,x,.16,.986),2.22,welt,11)
   cord(o,along(s,x+Math.sign(.5-x)*.005,.17,.975),.41,thread,5)
 }
 piping(o,s,.676,2.78,welt)
 const seam:Vector3[]=[]
 for(let i=0;i<=66;i++)seam.push(s(mix(-.185,.185,i/66),.328+.038*sq(Math.cos(i*Math.PI/66))))
 o.tube(seam,1.3,welt,10)
}
function arm(o:Forms,side:number){
 const r=loft([[-213,1,1],[-210,39,211],[-195,51,269],[-164,54,288],[-80,56,295],[33,58,301],[145,60,303],[190,59,295],[210,54,275],[222,44,233],[229,28,142],[230,1,1]])
 const s=patch(o,hide,(u,v)=>{
   const [y,rx,rz]=r(v)
   const [x,z]=oval(full*u,5)
   const top=range(v,.36,.82)
   const stretch=top*range(-z*rz,38,297)*86
   const g=Math.sin(5.32*u*full+v*8.1)*.65+.38*Math.cos(77*full*u+v*8.)+.49*Math.sin(194*u+v*8.)
   const fold=range(v,.48,.72)*range(v,.97,.77)*g*1.1
   return V(side*(306+26*v)+x*(rx+fold),y+stretch+fold*.84,72+z*(rz+fold)-top*18)
 },92,50,(u,v)=>(.523+.48*range(v,.08,.716))*(1-.2*Math.exp(-sq((v-.675)/.025))))
 piping(o,s,.65,2.57,welt)
 piping(o,s,.207,2.16,welt)
 cord(o,follow(s,.687,160),.54,thread,5.35)
 for(const q of [.067,-.067]){
   o.tube(along(s,q,.221,.67,36),1.3,welt,9)
 }
}
function legs(o:Forms){
 for(const x of [-1,1])for(const z of [-1,1]){
    const foot=V(x*281,roomFloor+1,z>0?335:-202)
    const top=V(x*243,-174,z>0?274:-134)
    const axis=diff(top,foot),h=axis.length()
    axis.normalize()
    o.turn(foot,axis,[[0,0],[0,10.8],[3,11.7],[55,15.3],[h-57,25.9],[h,31.6]],timber,26)
    o.turn(foot,axis,[[1,.1],[1,9.7],[1.6,12.6],[3,13.2],[45.6,15.34],[46,15.57],[47,15.6],[47.7,14.8],[48,10.2]],brass,34)
    o.wheel(top,axis,-51,-26,28,shadow,24,.9)
    o.ring(foot.clone().addScaledVector(axis,53),axis,15.16,1.,brass,28,8)
 }
}
export function chair(material:ShaderMaterial){
 const o=new Forms()
 cushion(o,V(0,-163,74),329,68,300,hide)
 cushion(o,V(0,-51,89),279,94,291,hide,(p,u,v)=>{
   const k=range(v,.62,.94)
   p.y-=k*27*Math.exp(-sq(p.x/220)-sq((p.z+65)/240))
   p.z+=k*Math.sin(u*full*47+4*v)*.93
   return p
 })
 arm(o,-1);arm(o,1);back(o);legs(o)
 const seat=o.mesh(material,'chair')
 seat.quaternion.copy(yaw(chairYaw))
 return seat
}
