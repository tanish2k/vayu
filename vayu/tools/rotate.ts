// Measure elbow and wrist continuity at opposite limits of a long
// gesture. The test bypasses surface refinement and checks every pose.
import {player,st} from './fit'
import {V,Q,diff} from '../stage/space'
declare const process:{env:Record<string,string>,exitCode:number}
Object.assign(player.bearing,JSON.parse(process.env.BEARING||'{}'))
let cases=0,worst=0,jointStep=0,speed=0,reach=-1e6,why:unknown
const wrist=[0,0],flex=[0,0]
const angles=Array.from({length:14},(_,j)=>Q()),before=player.elbows.map(e=>e.clone())
function check(k:number,count:number,tag:unknown){
 player['posture'](st)
 for(let i=0;i<2;i++){
    const {a,b,e,w}=player['arms'][i],s=player.shoulders[i],p=player.elbows[i],q=player.wrists[i]
    const arm=diff(p,s),fore=diff(q,p)
    const j=player['joint'],nearest=diff(w,e).applyQuaternion(Q().fromArray(j,8*(8+21*i)))
    const degrees=fore.angleTo(nearest)*180/Math.PI
    worst=Math.max(worst,degrees)
    wrist[i]=Math.max(wrist[i],degrees)
    flex[i]=Math.max(flex[i],arm.angleTo(fore)*180/Math.PI)
    reach=Math.max(reach,s.distanceTo(q)-a-b)
    if(k>0){
       const v=before[i].distanceTo(p)*count
       if(v>speed){speed=v;why=[i,k,tag]}
    }
    before[i].copy(p)
    for(let h=0;h<7;h++){
       const r=Q().fromArray(j,(3+21*i+h)*8)
       const old=angles[7*i+h]
       if(k>0)jointStep=Math.max(jointStep,r.angleTo(old)*count*180/Math.PI)
       old.copy(r)
    }
 }
 cases++
}
for(const air of [.025,.34,.72,.97])for(const effort of [0,.47,.97])for(const tilt of [-1,0,1]){
   Object.assign(st,{fill:air,thorax:1.25+4.5*air,effort,muscle:effort*4013,inspiration:effort?0:Math.max(0,tilt),arm:tilt,tendon:tilt})
   for(let k=0;k<=224;k++){
     st.lift=k/224
     check(k,224,[air,effort,tilt])
   }
}
for(const effort of [0,.32,.96])for(const lift of [.5,.74,.89,.97,1]){
   Object.assign(st,{effort,lift,muscle:effort*4800,inspiration:0,arm:0,tendon:0})
   for(let k=0;k<=128;k++){
     st.fill=k/128;st.thorax=1.25+st.fill*4.5
     check(k,128,[effort,lift])
   }
}
console.log({cases,extension:reach,flex,wrist,speed,jointStep,why})
if(!Number.isFinite(jointStep+speed+worst+reach)||jointStep>2400||speed>3500||reach>.01)process.exitCode=1
