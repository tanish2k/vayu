import {visit} from './look.mjs'
import {strict as assert} from 'node:assert'
let errors=0
const runs=Number(process.argv[2]||5)
for(let k=0;k<runs;k++){
 const width=[1176,1680,880,1440,1320][k%5]
 await visit(async(p,shot)=>{
  await p.evaluate(()=>{
   const v=window.vayu;v.startTimes=[];v.tone=[];v.capture=[];v.soundProblems=[]
   let t=v.engine.telemetry,f=t.accept.bind(t);t.accept=(m)=>{
     f(m)
     if(t.live.frequency>50)v.tone.push([performance.now(),t.live.frequency,m.drops])
   }
   v.engine.onError=x=>{v.soundProblems.push(x)}
   for(const k of ['pointerdown','keydown','blur','lostpointercapture'])addEventListener(k,e=>{v.startTimes.push([k,performance.now()])})
  })
  await p.waitForTimeout(250+k%4*283)
  await shot('onset-'+k)
  await p.mouse.move(width*.61,width*.267)
  await p.mouse.down()
  await p.waitForTimeout(931)
  await p.keyboard.down('k')
  await p.waitForTimeout(428)
  if(!k)await shot('onset-k')
  await p.keyboard.up('k');await p.waitForTimeout(351);await p.mouse.up()
  await p.waitForTimeout(772)
  const r=await p.evaluate(()=>{
    let {engine:a,tone:s,startTimes:t,soundProblems:bad,times}=window.vayu
    let ms=times.slice(12).sort((a,b)=>a-b)
    return {seen:s.length,on:s[0]?.[0]-t[0][1],open:s.filter(q=>Math.abs(q[1]-349.23)<3).length,k:s.filter(q=>Math.abs(q[1]-329.63)<3).length,off:a.telemetry.live.frequency,
     latency:a.context?.baseLatency,state:a.context?.state,time:a.context?.currentTime,ready:a.ready,drops:a.telemetry.data?.drops,highFrame:+ms[Math.round(ms.length*.93)]?.toFixed(2),bad,t,log:a.timing}
  })
  console.log(k,width,JSON.stringify(r))
  if(!(r.seen>65&&r.open>=34&&r.k>=12&&r.off===0&&!r.drops&&!r.bad.length))errors++
 },{width,height:Math.round(width*9/16),query:'test&live&skip'})
}
assert.equal(errors,0)
