import {Session,PlayerControls} from '../../build/vayu/sound.mjs'
import {wasm} from './bench.mjs'
const v=new Session(wasm)
const p=new PlayerControls(e=>v.send(e))
const l=new Float32Array(128),r=l.slice()
const quantile=(a,f)=>a[Math.min(a.length-1,Math.floor(f*a.length))].toFixed(3)
for(const [setting,effort,slow,control] of [['idle',0,0,0],['live',.58,0,0],['slur',.71,0,1],['slow',.39,1,1],['high',.96,1,2]]){
 p.reset(75);p.h.effort=effort;p.h.tension=control===2?.9166667:.25
 p.update();v.send({type:'view',value:!!slow})
 let times=[],queries=[],rate=96
 let start=performance.now()
 for(let i=0;i<1728;i++){
   if(control&&i%243===99){p.h.valves[1]=1-p.h.valves[1];p.update()}
   let t=performance.now()
   v.render(l,r)
   if(i%4===0){
     let a=performance.now();v.read().slice();queries.push(performance.now()-a)
   }
   times.push(performance.now()-t)
 }
 let factor=((performance.now()-start)/4608).toFixed(3)
 times.sort((a,b)=>a-b);queries.sort((a,b)=>a-b)
 console.log(setting,factor,'cpu · ms/quantum',...[.5,.9,.95,.99,1].map(f=>quantile(times,f)),'missed deadlines',times.filter(x=>x>2.666).length,'sensor p90',quantile(queries,.9))
}
