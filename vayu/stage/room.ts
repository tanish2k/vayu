import {Group,Vector3,ShaderMaterial,DoubleSide,Mesh} from 'three'
import {V,X,Y,Z,deg,diff,yaw,tilt,roll,mix,clamp} from './space'
import {Forms,arc,full,point} from './forms'
import type {Point} from './space'
import {roomFloor,chairYaw,type Stock} from './pattern'
import walls from './walls.glsl'
import floor from './floor.glsl'
import radiance from './reflections.glsl'

// All millimetres. The carpet surface supports the chair and the shoes.
// The point of view crosses the threshold at the start of the performance.
export const turn=12
const bottom=roomFloor-19,top=1990,back=-4140
const lamp=V(-1102,bottom,-1805)
const center=V(255,bottom,-84)
const alcove=V(2822,90,back)
const radius=1375
const felt=0,wall=1,batten=2,oak=3,inlay=4,metal=5,bronze=6,iron=7,stone=8,ceiling=9,inner=10,frame=11
const milk=12,light=13,wick=14,can=15,door=16,slate=17

const vertexShader=`
attribute vec4 coat;
varying vec4 layer;
varying vec3 P,N,V;
void main(){
  P=position;
  N=normal;
  layer=coat;
  V=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`
function tile(o:Forms,a:Vector3,b:Vector3,c:Vector3,d:Vector3,m:number,h=1){
 const i=o.count
 const n=diff(b,a).cross(diff(d,a)).normalize()
 for(let k=0;k<4;k++)o.vertex([a,b,c,d][k],n,m,k===1||k===2?1:0,k<2?0:1,h)
 o.quad(i,i+1,i+2,i+3)
}
function plank(o:Forms,m:number,p:Point|Vector3,w:number,h:number,d:number,angle=0){
 const q=yaw(angle)
 const at=(x:number,y:number,z:number)=>V(x*w*.5,y*h*.5,z*d*.5).applyQuaternion(q).add(point(p))
 for(let t of [-1,1]){
   tile(o,at(-t,-1,t),at(t,-1,t),at(t,1,t),at(-t,1,t),m)
   tile(o,at(t,-1,t),at(t,-1,-t),at(t,1,-t),at(t,1,t),m)
   tile(o,at(-1,t,t),at(1,t,t),at(1,t,-t),at(-1,t,-t),m)
 }
}
function recess(o:Forms){
 const {x,y,z}=alcove,r=radius,side=1730
 const q=(i:number,z0:number)=>V(x+r*Math.cos(i),y+r*Math.sin(i),z+z0)
 for(let t of [-1,1]){
   const d=x+(r+side)*.5*t
   plank(o,wall,[d,(bottom+top)/2,z-54],side-r,top-bottom,108)
   plank(o,inner,[x+r*t,(y+bottom)*.5,z-63],11,y-bottom,124)
 }
 const c=V(x,y,z-120)
 for(let i=0;i<72;i++){
   const a=Math.PI*i/72,b=Math.PI*(i+1)/72
   const p=q(a,0),u=q(b,0)
   tile(o,p,V(p.x,top,z),V(u.x,top,z),u,wall)
   tile(o,u,q(b,-120),q(a,-120),p,inner)
   tile(o,c,q(a,-120),q(b,-120),q(b,-120),stone)
 }
 plank(o,stone,[x,(bottom+y)*.5,z-134],r*2+16,y-bottom,28)
 o.tube(arc(alcove,r-.5,X,Y,0,180,92),4.4,frame,14)
}
function slats(o:Forms){
 const strip=(x:number,z:number,angle:number,w:number,m=batten)=>{
   const p=V(x,(top+bottom)*.5,z),d=Z.clone().applyQuaternion(yaw(angle))
   plank(o,felt,p.clone().addScaledVector(d,-56),w+13,top-bottom,26,angle)
   const width=w*.62
   plank(o,m,p,width,top-bottom,86,angle)
   const side=X.clone().applyQuaternion(yaw(angle))
   for(const s of [-1,1]){
      const a=p.clone().addScaledVector(d,42).addScaledVector(side,s*(width*.5-2))
      o.rod(V(a.x,bottom,a.z),V(a.x,top,a.z),2.47,m,7)
   }
 }
 // Bent corner. Use the same board width throughout the transition.
 for(let x=-1221;x<513;x+=103)strip(x,back,0,103)
 for(let k=0;k<19;k++){
   const a=(k+.5)*Math.PI/38
   strip(-1272-1245*Math.sin(a),back+1245-1245*Math.cos(a),a/deg,103)
 }
 for(let i=0;i<60;i++)strip(-2517,-2844+i*103,90,103)
 const end=alcove.x+1730
 for(let k=0;k<7;k++)strip(end+51+k*103,back,0,103)
 for(let i=0;i<64;i++)strip(5300,-4089+104*i,-90,104)
 plank(o,wall,[836,(top+bottom)*.5,back-33],665,top-bottom,66)
 for(let x of [-2517,5300])plank(o,slate,[x,(top+bottom)*.5,5133],98,top-bottom,4860)
 for(let k=0;k<85;k++){
    if(k%14===0)continue
    const z=-3750+114*k
    if(z>3020||z<-2788)continue
    plank(o,oak,[-2517,top-27,z],214,67,109)
 }
 plank(o,ceiling,[1376,top+40,1592],8030,80,12204)
 plank(o,wall,[2544,bottom+115,back+46],4111,230,144)
 plank(o,frame,[2516,bottom+221,back+55],4166,24,174)
 plank(o,inlay,[2516,bottom+231,back+72],4166,9,144)
 for(let p of [[-1362,-1650],[-175,back+525],[1210,back+586],[2881,back+165],[4317,back+533],[3502,0],[404,2767],[2696,3276],[-1214,2823]]){
   const c=V(p[0],top,p[1])
   o.wheel(c,Y,-11,0,61,iron,34,3)
   o.wheel(c,Y,-14,-9,47,can,34,1.2)
   o.ring(c.clone().addScaledVector(Y,-12),Y,49,1.8,metal,36,7)
 }
}
function pendant(o:Forms){
 const add=(t:number)=>lamp.clone().addScaledVector(Y,t)
 o.wheel(lamp,Y,0,22,114,iron,52,4)
 o.wheel(lamp,Y,11,437,119,metal,98,4)
 o.ring(add(431),Y,117,2.5,inlay)
 o.wheel(lamp,Y,437,441,103,bronze,68,1)
 o.wheel(lamp,Y,437,477,24,bronze)
 o.wheel(lamp,Y,437,861,10.6,metal)
 o.wheel(lamp,Y,844,867,14,bronze)
 o.turn(lamp,Y,[[858,10],[873,19],[917,27],[947,40],[963,44],[980,44]],metal)
 o.ring(add(974),Y,44,3,inlay)
 o.turn(lamp,Y,[[976,42],[989,42],[992,34],[996,24],[1013,18],[1313,18],[1329,30],[1335,44],[1357,44],[1401,32],[1436,14],[1465,5],[1469,0]],bronze)
 for(let t of [993,1336,1350])o.ring(add(t),Y,42,1.82,inlay)
 o.wheel(lamp,Y,989,1338,44,light,56)
 o.wheel(lamp,Y,1002,1327,19,milk,42,6.)
 for(let k=0;k<4;k++){
   const v=V(Math.cos(k*full/4+.86)*45,0,Math.sin(k*full/4+.86)*45)
   o.rod(add(979).add(v),add(1345).add(v),2.13,bronze,10)
 }
}
function doors(o:Forms){
 const w=1380,z=6100,x=837
 const mid=(bottom+top)/2
 for(const s of [-1,1]){
   const jamb=x+s*w/2
   plank(o,wall,[jamb+s*1804,mid,z],3480,top-bottom,135)
   plank(o,frame,[jamb+s*25,mid,z],76,top-bottom,190)
   const edge=V(jamb,0,z)
   const angle=s*104
   const point=(a:number,y:number,b:number)=>V(-s*a,y,-b).applyQuaternion(yaw(angle)).add(edge)
   const put=(a:number,y:number,b:number,W:number,H:number,D:number,m:number)=>plank(o,m,point(a,y,b),W,H,D,angle)
   put(w*.25,mid,0,w*.5,top-bottom,72,door)
   put(w*.5-40,mid,39,88,top-bottom,17,oak)
   for(let j=0;j<2;j++){
     const start=[bottom+82,728][j],end=[614,top-67][j]
     put(w*.24,(start+end)*.5,44,w*.5-195,end-start,13,door)
     for(let t of [start,end])put(w*.24,t,55,w*.5-172,33,36,frame)
     for(let t of [101,w*.5-117])put(t,(start+end)*.5,54,37,end-start,31,frame)
   }
   const knob=(b:number)=>point(w*.5-98,654,b)
   const a=Z.clone().negate().applyQuaternion(yaw(angle))
   o.wheel(knob(54),a,0,18,57,bronze)
   o.rod(knob(54),knob(130),15,metal)
   o.ball(knob(133),39,metal)
 }
}
function carpet(o:Forms){
 o.turn(center,Y,[[0,1316],[4,1327],[11,1329],[16,1327],[19,1323],[19,1]],1,186)
 o.ring(center.clone().addScaledVector(Y,13),Y,1326,5,2,184,9)
}
export class Room{
 root=new Group()
 material:ShaderMaterial
 floor:ShaderMaterial
 constructor(stock:Stock){
   const common={...stock,bulb:{value:lamp.clone().addScaledVector(Y,1163)},rug:{value:center},vault:{value:alcove},floorY:{value:bottom},chair:{value:yaw(turn-chairYaw).y}}
   const shader=(s:string)=>new ShaderMaterial({uniforms:common,side:DoubleSide,vertexShader,fragmentShader:radiance+s})
   this.material=shader(walls)
   this.floor=shader(floor)
   const house=new Forms()
   recess(house);slats(house);pendant(house)
   house.mesh(this.material,'hall',this.root)
   const wings=new Forms()
   doors(wings)
   wings.mesh(this.material,'doors',this.root)
   const surface=new Forms()
   tile(surface,V(-3800,bottom,8630),V(5900,bottom,8630),V(5900,bottom,-5300),V(-3800,bottom,-5300),0)
   carpet(surface)
   surface.mesh(this.floor,'floor',this.root)
   this.root.quaternion.copy(yaw(turn))
 }
}
