// Rasterize the tops of the upholstery and trousers in seat coordinates,
// then sweep the performance pose through the actual mesh. Unit = mm.
import {V,yaw} from '../stage/space'
import {st,player} from './fit'
import {chair} from '../stage/seat'
import {clothes} from '../stage/tailor'
import {chairYaw} from '../stage/pattern'
import {BufferGeometry,ShaderMaterial} from 'three'
const seat=chair(new ShaderMaterial()),suit=clothes(new ShaderMaterial())
const m=481,n=551
function heights(g:BufferGeometry){
 const h=new Float32Array(n*m).fill(-500)
 const {position:p}=g.attributes
 let index=g.index!.array
 for(let i=0;i<index.length;i+=3){
   let [a,b,c]=[index[i],index[i+1],index[i+2]]
   let x=p.getX(a)*.5+240,z=p.getZ(a)*.5+180
   const dx=p.getX(b)*.5+240-x,dz=p.getZ(b)*.5+180-z,ux=p.getX(c)*.5+240-x,uz=p.getZ(c)*.5+180-z
   const d=dx*uz-ux*dz
   const y=p.getY(a)
   if(Math.abs(d)<1e-6)continue
   for(let j=Math.max(0,Math.ceil(z+Math.min(dz,uz,0)));j<=Math.min(n-1,z+Math.max(dz,uz,0));j++){
     for(let k=Math.max(0,Math.ceil(x+Math.min(dx,ux,0)));k<=Math.min(m-1,x+Math.max(dx,ux,0));k++){
       const A=((k-x)*uz-(j-z)*ux)/d
       const B=((j-z)*dx-(k-x)*dz)/d
       if(A>=0&&B>=0&&A+B<=1)h[j*m+k]=Math.max(h[j*m+k],y+A*(p.getY(b)-y)+B*(p.getY(c)-y))
     }
   }
 }
 return (x:number,z:number)=>h[(Math.round(z/2)+180)*m+Math.round(x/2)+240]??-500
}
const testSeat=heights(seat.geometry),testSuit=heights(suit.geometry)
const q=yaw(-chairYaw)
let err=0
export function distance(lift:number){
  st.lift=lift;player.update(st)
  const s=player.surf.attributes
  const v=V()
  let best=[1e3,1e3,1e3,1e3],points=['','','','']
  for(let k=0;k<s.mask.count;k++){
    const arm=s.mask.getY(k)>.64?1:s.mask.getX(k)>.64?0:-1
    if(arm<0)continue
    const {x,y,z}=v.fromBufferAttribute(s.position,k).applyQuaternion(q)
    for(let j=0;j<2;j++){
      const p=2*j+arm
      const d=y-(j===0?testSeat:testSuit)(x,z)
      if(d<best[p]){
        best[p]=d;points[p]=[x,y,z].map(Math.round).join(',')
      }
    }
  }
  return {best,points}
}
declare const process:{argv:string[],exitCode:number}
if(process.argv[2]==='contact'){
 console.log('lift   R-seat L-seat R-leg L-leg')
 for(let i=0;i<=20;i++){
   const {best,points}=distance(i/20)
   console.log((i/20).toFixed(2),best.map(v=>v.toFixed(1).padStart(6)).join(' '),best.map((v,k)=>v<2?points[k]:'').join(' '))
   err=Math.min(err,...best)
 }
 if(err< -3)process.exitCode=1
}
