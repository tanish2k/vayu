import {MeshBasicMaterial,Vector3,Triangle,Box3} from 'three'
import {V,Q,diff,mix,vec} from '../stage/space'
import {figure,lip} from '../stage/player'
import {initial} from '../stage/state'
import {stroke,buttonY,valveCenter} from '../stage/pistons'
import {lead,slides,tail,trunkLine,length,exit} from '../stage/bore'

export const player=await figure(new MeshBasicMaterial())
export const st=initial()
const s=player.surf
export function points(){
 const xyz=s.xyz,rest=s.data
 const inv=player.horn.q.clone().invert()
 const a=[]
 for(let i=0;i<xyz.length;i+=3){
    if(Math.abs(rest[i])>446&&rest[i+2]>156)
       a.push({index:i/3,right:rest[i]<0,p:V().fromArray(xyz,i).sub(player.horn.v).applyQuaternion(inv)})
 }
 return a
}
export function buttons(seq:number[],talk=false){
 st.press=seq
 player.update(st)
 const pts=points().filter(v=>v.right)
 return seq.map((down,i)=>{
    const c=valveCenter(i)
    const y=buttonY-down*stroke
    let lowest=1e6,v=V()
    const near=pts.filter(({p})=>Math.hypot(p.x-c.x,p.z-c.z)<8.35&&p.y>18)
    for(const {p} of near){
       const r=Math.hypot(p.x-c.x,p.z-c.z)
       const surface=y-(r<5.3?.38*(1-r/5.3):r<7?.31*(r-5.3)/1.7:r<7.42?.31+1.35*(r-7)/.42:1.41)
       if(p.y-surface<lowest){lowest=p.y-surface;v=p}
    }
    if(talk)console.log(i+1,seq[i],near.length,lowest.toFixed(3),v.toArray().map(x=>x.toFixed(1)).join(' '))
    return lowest
 })
}
function collisions(){
 const p=points()
 for(const right of [true,false]){
  const test=p.filter(q=>q.right===right)
  for(const [name,r,track] of [['lead',6.6,lead],['tail',6.6,tail],['first',7,slides[0]],['second',7,slides[1]],['third',7,slides[2]],['valve1',11,[V(210,18,-20),V(210,-96,-20)]],['valve2',11,[V(234,18,-20),V(234,-96,-20)]],['valve3',11,[V(258,18,-20),V(258,-96,-20)]],['mouthhook',2.,[V(181,-28,-14),V(181,-16,-14)]]] as [string,number,Vector3[]][]){
    let min=1000,hit=V()
    for(let k=1;k<track.length;k++){
      const a=track[k-1],d=diff(track[k],a)
      for(const {p} of test){
        const u=Math.min(1,Math.max(0,diff(p,a).dot(d)/d.lengthSq()))
        let h=a.clone().addScaledVector(d,u).distanceTo(p)-r
        if(name.startsWith('valve'))h=Math.max(h,Math.max(p.y-18,-96-p.y))
        if(h<min){min=h;hit=p}
      }
    }
    if(min<9)console.log(right?'R':'L',name,min.toFixed(2),hit.toArray().map(Math.round).join(' '))
  }
 }
}
declare const process:{argv:string[]}
if(process.argv[2]==='fit'){
 console.log('lengths',length(trunkLine),slides.map(length))
 for(const v of [0,.25,.5,.75,1])buttons([v,v,v],true)
 collisions()
 if(process.argv[3]){
    let raw=s.data
    const pts=points()
    for(const j of [true,false])for(const t of (j?[0]:[210,258])){
      const r=pts.filter(q=>q.right===j&&(j?q.p.y*q.p.y+q.p.z*q.p.z<50:q.p.y>-96&&Math.hypot(q.p.x-t,q.p.z+20)<11))
      console.log(j,t,r.length)
      for(let i=0;i<r.length;i+=Math.ceil(r.length/8)){
        console.log(r[i].p.toArray().map(Math.round), V().fromArray(raw,r[i].index*3).toArray().map(Math.round))
      }
    }
 }
 let start=performance.now()
 for(let i=0;i<=99;i++){
   st.lift=i/99;player.update(st)
   if(!Number.isFinite(s.xyz[245]))throw Error('Non-finite frame')
 }
 console.log('posing time',((performance.now()-start)/100).toFixed(2))
}
