// Browser telemetry during audible synthesis. The isolated Chrome process
// mutes its output. A playback clock test is not a hardware loopback test.
import {visit} from './chrome.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const args=process.argv.slice(2)
const title=args[0]||''
const run=+(args[1]||10)*1000
const trace=[]
await visit(async p=>{
 const cdp=await p.context().newCDPSession(p)
 let ctx
 cdp.on('WebAudio.contextCreated',({context})=>{ctx=context})
 await cdp.send('WebAudio.enable')
 await p.evaluate(()=>{
   const A=window.AudioContext
   window.AudioContext=class extends A{
     constructor(...args){super(...args);window.measured=this}
   }
   const times=window.times=[]
   function frame(t){times.push(t);requestAnimationFrame(frame)}
   requestAnimationFrame(frame)
 })
 const request=performance.now()
 if(title){
  await p.click('#bank')
  await p.locator('.list').filter({hasText:title}).click()
 }else await p.click('#listen')
 await p.waitForFunction(()=>window.measured?.state==='running')
 if(!ctx)throw Error('No AudioContext was reported by Chrome')
 console.log(ctx.contextType,ctx.sampleRate,ctx.callbackBufferSize,'frames')
 await p.waitForFunction(()=>window.measured?.currentTime>0)
 const start=performance.now()
 const tAudio=await p.evaluate(()=>measured.currentTime)
 let view=0
 while(performance.now()-start<run){
   const {realtimeData:r}=await cdp.send('WebAudio.getRealtimeData',{contextId:ctx.contextId})
   trace.push(r)
   if(view===0&&r.currentTime>1.2){view++;await p.click('[data-view=section]')}
   if(view===1&&r.currentTime>4.2){view++;await p.click('[data-view=lips]')}
   if(view===2&&r.currentTime>6.4&&await p.locator('[data-view=player]').count()){
      view++;await p.click('[data-view=player]')}
   await p.waitForTimeout(105)
 }
 const status=await p.evaluate(()=>{
   const a=window.measured
   const p=a.playbackStats||a.playoutStats
   const device=p?p.toJSON?.()??{}:null
   const fps=1000*(times.length-1)/(times.at(-1)-times[0])
   return {rate:a.sampleRate,device,latency:a.baseLatency,fps,audioSeconds:a.currentTime}
 })
 const elapsed=performance.now()-start
 const summary={title:title||'opening',clockStartMS:start-request,initialAudio:tAudio,...status,wallSeconds:elapsed/1000}
 const m=trace.slice(3).map(r=>r.renderCapacity).sort((a,b)=>a-b)
 if(m.length){
   summary.meanRender=m.reduce((a,b)=>a+b)/m.length
   summary.p95Render=m[Math.floor(m.length*.95)]
   summary.peakRender=m.at(-1)
 }
 console.log(trace[Math.floor(trace.length*.76)],summary)
 const id=(title||'opening').toLowerCase().replace(/[^a-z0-9]+/g,'-')
 fs.writeFileSync('build/clock-'+id+'.json',JSON.stringify({summary,trace},null,2))
 assert.ok(status.audioSeconds-tAudio>.92*elapsed/1000)
 assert.ok(status.fps>12)
})
