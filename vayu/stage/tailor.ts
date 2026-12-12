import {Vector3,ShaderMaterial} from 'three'
import {V,X,Y,Z,diff,plane,yaw,range,mix,clamp} from './space'
import {Forms,curve,arc,full} from './forms'
import {patch,piping,follow,along,loft,oval,cord,chairYaw,roomFloor,type Patch} from './pattern'
const cloth=5,line=6,belt=7,shoe=8,sole=9,sock=10,shade=11,brass=4
const sq=(t:number)=>t*t
function jacket(o:Forms){
  const lower=loft([[27,79,76],[33,119,91],[58,143,106],[92,162,114],[130,172,120],[158,170,116],[191,164,112],[223,155,105],[248,152,105],[266,152,105],[265,149,101],[261,122,79],[256,103,68]])
  const p=patch(o,cloth,(u,v)=>{
    const [y,rx,rz]=lower(v)
    let [x,z]=oval(u*full,2.4)
    const crease=Math.sin(52*u+Math.cos(17*v)*.41)*range(v,.764,.5)*2.
    return V(x*(rx+crease),y-z*13,32+z*(rz+crease))
  },96,34)
  piping(o,p,.581,1.15,line)
  piping(o,p,.726,1.33,line)
  const sash:Patch=(u,v)=>{
    let [x,z]=oval(u*full,2.4)
    return V(x*(161.4-6.*v),221.+v*32.-z*12,32+z*(111-2.6*v))
  }
  patch(o,belt,sash,104,4)
  piping(o,sash,.045,1.5,belt);piping(o,sash,.95,1.55,belt)
  for(const u of [-.402,-.255,-.089,.089,.252,.402]){
     patch(o,cloth,(x,v)=>{
        const ux=u+(x-.5)*.019
        return sash(ux,-.23+v*1.47).add(V(Math.sin(full*u),0,Math.cos(full*u)).multiplyScalar(3.5+1.6*Math.sin(v*Math.PI)))
     },4,7)
  }
  o.tube(curve([[-21,213,146],[-25,219,146],[-22,242,146],[0,244,149],[22,242,146],[24,218,146],[19,212,146],[-21,213,146]],52),2.4,brass,10)
  o.rod(V(-20,227,149),V(23,228,150),1.55,brass,12)
}
function clothLeg(o:Forms,s:number){
  const z=s===-1?0:23
  const h=s===-1?1:0
  const measures=loft([
    [80,107,-53,68,73],[81,120,-22,85,93],[84,122,48,92,98],
    [91,119,121,90,99],[96,118,196,85,96],[104,125,274,83,89],
    [112,132,339,79,85],[122,131,400,76,81],[129,118,438,75,80],
    [136,87,461,73,75],[141,50,472,69,70],
    [145,5,491,69,68],[149,-48,509,70,65],
    [154,-114,530,67,61],[159,-178,553,63,58],
    [166,-225,566,60,55],[168,-248,574,60,55],
    [169,-257,575,61,56],[169,-260,576,58,54]])
  const spot=(t:number)=>{
    const [x,y,a]=measures(t)
    return V(s*(x+sq(t)*6),y+8*h*range(t,.53,.21),a+z*range(t,.12,.83))
  }
  const outline:Patch=(u,v)=>{
    const a=full*u
    const d=diff(spot(v+.001),spot(v-.001)).normalize()
    const x=plane(Y.clone().addScaledVector(Z,-1.),d),y=plane(d,x)
    const [, , ,rx,ry]=measures(v)
    const [i,j]=oval(a,2.31)
    const side=Math.abs(i),back=range(-j,-.14,.9)
    const t=v*18
    function fold(lo:number,slope:number,width:number,amount:number){
      const w=(t-lo-i*slope-.09*Math.sin(a*2))/width
      return amount*(.65*Math.exp(-sq(w-.99))-Math.exp(-w*w))
    }
    let w=fold(3.43,s*.87,.18,6.8)+fold(4.1,-s*1.1,.22,4.7)+fold(5.5,s*.84,.18,4.9)*side
    w+=fold(7.31,-s*.71,.19,7.7)*side+fold(8.34,s*.44,.21,4.2)*back
    w+=fold(9.76,-.72*s,.24,8.73)*(back+.3*side)+fold(11.52,.6*s,.31,5.03)
    w+=fold(15.27,-.49*s,.21,4.)+fold(16.12,.29*s,.18,5.34)
    w+=3.32*Math.sin(8.*a+Math.sin(v*12.))*(.81+.19*Math.cos(23*v))+.81*Math.cos(15*a+9*v)
    w+=3.11*Math.exp(-sq(i/.064))*range(j,.5,1.)
    const c=spot(v)
    const pt=c.addScaledVector(x,i*(rx+w)).addScaledVector(y,j*(ry+w))
    pt.y+=range(v,.74,.94)*(i*2.-j*4.)
    return pt
  }
  const p=patch(o,cloth,outline,58,116,(u,v)=>.72+.28*range(v,.21,.49),true)
  o.tube(along(p,s<0?.75:.25,.218,.989,115),.91,line,8)
  o.tube(along(p,s<0?.754:.246,.218,.989,115),.61,line,7)
  piping(o,p,.973,1.,line)
  piping(o,p,.999,1.62,cloth)
  const a=spot(.925),b=spot(1).add(V(0,-81,32))
  o.rod(a,b,42,sock)
  o.wheel(spot(.982),diff(spot(1),a),-1.,2.,55,shade,34)
}
function oxford(o:Forms,s:number){
  const center=V(s*176,roomFloor+1,595+(s<0?0:23))
  const turn=yaw(s*11)
  const at=(x:number,y:number,z:number)=>V(x,y,z).applyQuaternion(turn).add(center)
  const width=loft([[-81,1,78],[-78,24,84],[-60,37,91],[-27,43,107],[12,44,111],[49,47,91],[94,53,67],[129,56,53],[166,51,45],[194,43,39],[207,29,26],[210,1,13]])
  function shoeForm(u:number,v:number,part:number){
    const [z,rx,H]=width(v)
    const [x,y]=oval(full*u,part===0?5.5:2.3)
    const hollow=Math.exp(-sq((z-52)/40))
    const base=12+13*range(z,92,12)+10*hollow
    const soleHeight=13+2*range(z,81,183)
    if(part===0)return at(x*(rx+2.88),base+soleHeight*(y-.92)*.5,z)
    const bump=.15*range(y,.1,.92)*Math.sin(z*.35)*Math.exp(-sq((z-102)/29))
    const a=base+(H+10)*(.39+.53*y)+bump*8
    return at(x*rx*(1.+bump*.11)*(1.-.23*range(y,.05,1.)),Math.max(a,base),z)
  }
  const solePart=patch(o,sole,(u,v)=>shoeForm(u,v,0),41,67,undefined,true)
  const top=patch(o,shoe,(u,v)=>shoeForm(u,v,1),46,74,undefined,true)
  for(const i of [-1,1]){
    const u=.25*i
    const t=along(solePart,u,.008,.997,80)
    t.forEach(p=>p.y+=5.33)
    o.tube(t,1.5,shoe,8)
    cord(o,t,.61,line,4.42)
    o.tube(along(top,.15*i,.038,.46,38),1.16,shoe,7)
  }
  for(const [j,w,z] of [[0,38,-32]]){
    const heel=(u:number,v:number)=>{
       const [x,t]=oval(u*full,4.6)
       return at(x*w,v*22,z+t*40)
    }
    patch(o,sole,heel,31,5)
    piping(o,heel,.14,1.5,shade)
  }
  for(const v of [.67,.678])piping(o,top,v,1.04,shoe)
  const ankle=patch(o,shoe,(u,v)=>{
     const t=full*u
     return at(Math.sin(t)*(42.-2*v),70+44*v-10*Math.cos(t)*v,Math.cos(t)*(61.-8*v)-20)
  },40,8)
  piping(o,ankle,.99,2.36,shade)
  for(let i=0;i<6;i++){
     const v=.385+i*.0242
     for(const q of [-1,1]){
        const a=top(q*.069,v-.013),b=top(-q*.069,v+.013)
        const m=top(0,v).add(V(0,1.88,0))
        const l=curve([a,m,b],7)
        o.tube(l,1.18,shade,7);o.ball(a,2.08,shade,9,6)
     }
  }
}
export function clothes(material:ShaderMaterial){
 const o=new Forms()
 jacket(o)
 for(const s of [-1,1]){
    clothLeg(o,s)
    oxford(o,s)
 }
 const mesh=o.mesh(material,'suit')
 mesh.quaternion.copy(yaw(chairYaw))
 return mesh
}
