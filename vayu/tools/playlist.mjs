// Play the two scores in the actual AudioWorklet. The optional full pass
// listens to the complete ten-minute programme at wall-clock speed.
import {visit} from './look.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readScore,storeScore} from '../../build/wind.mjs'
import {bundle} from '../../scripts/engine.mjs'
const compare=process.argv.includes('--compare')
const full=compare||process.argv.includes('--full')
const pieces=['The Light Upstairs','Salt Meridian']
// Catch a change in gesture timing or precision across JS runtimes in
// the short test, without having to render the entire performance.
const scoreCode=await bundle('vayu/performance/programme.ts',{},'esm')
const {performanceScore}=await import('data:text/javascript;base64,'+Buffer.from(scoreCode).toString('base64'))
if(compare)for(const [i,title] of pieces.entries()){
   const path='build/vayu/playlist/'+title.replaceAll(' ','-')
   assert.ok(readFileSync(path+'.sotto.json','utf8')===storeScore(performanceScore(i)),
     'Run npm run render:playlist to update '+title)
}
// Optional end-to-end check. Take the samples from the AudioWorklet port
// at unity monitor level, before the system audio device. The browser
// never receives a reference file or a sample of the offline render.
async function capture(p){
 await p.evaluate(()=>{
    const e=vayu.engine
    e.level(1)
    const parts=window.listening=[]
    e.onSamples=samples=>{
       const pcm=new Uint8Array(samples.length*3)
       let j=0
       for(const x of samples){
          const s=Math.round(Math.max(-1,Math.min(1,x))*8388607)
          pcm[j++]=s;pcm[j++]=s>>8;pcm[j++]=s>>16
       }
       parts.push(pcm)
    }
    e.send({type:'listen',value:true})
 })
}
async function compareMonitor(p){
 const download=p.waitForEvent('download')
 await p.evaluate(async()=>{
    const e=vayu.engine
    if(e.context.sampleRate!==48000)throw Error('Direct comparison needs a 48 kHz context')
    e.send({type:'listen',value:false})
    await new Promise(resolve=>setTimeout(resolve,180))
    const a=document.createElement('a')
    a.download='monitor.pcm'
    a.href=URL.createObjectURL(new Blob(window.listening))
    a.click()
    window.listening=[]
 })
 const file=await download
 if(process.env.VAYU_CAPTURE)await file.saveAs(process.env.VAYU_CAPTURE)
 const audio=readFileSync(await file.path())
 let from=0
 for(const title of pieces){
   const ref=readFileSync('build/vayu/playlist/'+title.replaceAll(' ','-')+'.wav').subarray(44)
   // The worklet may be running before a track starts and after it ends.
   // Align inside the first voiced tone, then compare even the silent tail.
   const pivot=2*48000*6
   const start=audio.indexOf(ref.subarray(pivot,pivot+1536),from)-pivot
   assert.ok(start>=from&&start%6===0,title+' has a different opening')
   assert.ok(audio.subarray(start,start+ref.length).equals(ref),title+' changed in live playback')
   console.log(title,'matched',ref.length/6,'stereo frames')
   from=start+ref.length
 }
}
await visit(async (p,shot)=>{
 const click=id=>p.locator('#'+id).click()
 const wait=t=>p.waitForTimeout(t)
 const view=()=>p.evaluate(()=>{
   const e=vayu.engine,s=e.state
   return {title:e.replay?.title,elapsed:e.elapsed/48000,hz:s.frequency,litres:s.volume,
           slides:s.press.slice(),paused:e.paused,mode:vayu.d.mode,failed:e.failed,underruns:e.timing.length}
 })
 const playing=(i,seconds)=>p.waitForFunction(([name,t])=>{
    const e=vayu.engine
    return e.ready&&e.replay?.title===name&&e.telemetry.data?.replay&&e.elapsed/48000>=t&&!e.paused
 },[pieces[i],seconds],{timeout:60000})
 const check=async(i)=>{
   const a=await view()
   assert.equal(a.title,pieces[i])
   assert.ok(a.litres>0&&!a.failed)
   assert.equal(a.underruns,0)
   const part=await p.evaluate(()=>JSON.stringify(vayu.engine.replay))
   assert.ok(part===JSON.stringify(performanceScore(i)),pieces[i]+' has different live and offline gestures')
   console.log(a.title,a.elapsed.toFixed(2),a.litres.toFixed(2),a.hz.toFixed(2),a.mode)
 }
 if(full)await p.locator('#programme').waitFor({state:'visible'})
 else await click('playlist')
 assert.equal(await p.locator('#programme .track').count(),2)
 await shot('playlist')
 if(full){
   if(compare)await capture(p)
   await p.evaluate(()=>{
      const e=vayu.engine
      const seen=window.seen=[]
      const accept=e.telemetry.accept.bind(e.telemetry)
      e.telemetry.accept=(data,score)=>{
        accept(data,score)
        if(!e.replay||!data.replay)return
        let sample=seen.at(-1)
        if(sample?.title!==e.replay.title){
           sample={title:e.replay.title,at:performance.now(),packets:0,last:0,low:10,high:0,peak:0,breath:0,turn:0,lean:0,keys:[0,0,0],stop:false}
           seen.push(sample)
        }
        const s=e.telemetry.live
        sample.packets++
        sample.low=Math.min(sample.low,s.volume)
        sample.high=Math.max(sample.high,s.volume)
        sample.peak=Math.max(sample.peak,s.peak)
        sample.breath=Math.max(sample.breath,s.inspiration)
        sample.turn=Math.max(sample.turn,Math.abs(s.bellTurn))
        sample.lean=Math.max(sample.lean,Math.abs(s.leanIn))
        for(let i=0;i<3;i++)sample.keys[i]=Math.max(sample.keys[i],s.press[i])
        sample.last=data.frames/48000
        if(data.end){sample.stop=true;sample.wall=(performance.now()-sample.at)/1000}
      }
   })
   await click('playBoth')
   await playing(0,1.8)
   const start=Date.now()
   let stamp=-1
   while(Date.now()-start<780000){
     const a=await view()
     if(a.failed)throw Error('Audio engine failed')
     if(!a.title)break
     const sec=Math.floor((Date.now()-start)/30000)
     if(sec!==stamp){console.log('Elapsed',sec*30,a.title,a.elapsed.toFixed(2),'s',a.underruns,'drops');stamp=sec}
     await wait(1200)
   }
   const seen=await p.evaluate(()=>window.seen)
   console.log('Worklet',JSON.stringify(seen))
   assert.equal((await view()).underruns,0)
   assert.deepEqual(seen.map(q=>q.title),pieces)
   for(const [i,q] of seen.entries()){
      assert.equal(q.last,[282,318][i])
      assert.ok(q.stop&&q.low>0&&q.high-q.low>1&&q.peak>500&&q.breath>.2&&q.keys.every(k=>k>.95))
      assert.ok(q.turn>1&&q.lean>.45&&q.packets>q.last*20)
   }
   if(compare)await compareMonitor(p)
   return
 }
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('#programme').isVisible(),false)
 assert.equal((await view()).mode,'play')
 await click('playlist')
 await click('readProgramme')
 assert.equal(await p.locator('#leaf').getAttribute('data-page'),'study/recital')
 await p.locator('[data-playlist]').click()
 assert.ok(await p.locator('#programme').isVisible())
 await click('track0')
 await playing(0,1.83)
 await check(0)
 await shot('playing')
 await click('listen')
 await wait(380)
 const a=await view()
 assert.ok(a.paused)
 await wait(350)
 assert.equal((await view()).elapsed,a.elapsed)
 await click('listen')
 await click('inspect')
 await p.locator('#object').selectOption('lungs')
 await playing(0,a.elapsed+.25)
 await check(0)
 await click('inspectPlay')
 await click('playlist')
 assert.equal(await p.locator('#track0').getAttribute('aria-current'),'true')
 await click('track1')
 await playing(1,2.25)
 await check(1)
 assert.ok((await view()).elapsed>=2.25)
 await shot('second')
 await click('more')
 const before=(await view()).elapsed
 await click('solo')
 await wait(310)
 assert.ok(await p.evaluate(()=>vayu.engine.solo))
 assert.ok((await view()).elapsed>before)
 await click('more')
 await click('solo')
 assert.ok(!await p.evaluate(()=>vayu.engine.solo))
 await click('more')
 const download=p.waitForEvent('download')
 await click('saveScore')
 const score=readScore(readFileSync(await (await download).path(),'utf8'))
 assert.ok(score.recital&&score.prism?.length&&score.title===pieces[1])
 await click('rewind')
 await p.waitForFunction(()=>vayu.engine.elapsed/48000<1.85)
 await click('again')
 assert.equal(await p.locator('#again').getAttribute('aria-pressed'),'true')
 await click('again')
 await click('playlist')
 assert.equal(await p.locator('#track1').getAttribute('aria-current'),'true')
 for(const [width,height] of [[390,844],[320,568],[667,375]]){
    await p.setViewportSize({width,height})
    await wait(290)
    const dims=await p.evaluate(()=>{
       const q=id=>document.getElementById(id).getBoundingClientRect()
       const d=q('programme')
       return [d.left>=0,d.right<=innerWidth+.3,d.bottom<=innerHeight+.3,q('about').right<q('play').left]
    })
    assert.ok(dims.every(Boolean),JSON.stringify({width,height,dims}))
    if(width===390)await shot('programme-mobile')
 }
 await click('closePlaylist')
 await p.setViewportSize({width:1280,height:760})
 await click('play')
 assert.equal((await view()).title,undefined)
 await click('capture')
 await wait(200)
 await click('playlist')
 await click('track0')
 await playing(0,1.7)
 await p.waitForFunction(()=>!vayu.engine.recording&&!!vayu.engine.last)
 assert.equal((await view()).title,pieces[0])
 assert.equal(await p.locator('#take optgroup[label="My takes"] option').count(),1)
 await click('play')
 await click('replay')
 assert.equal(await p.locator('#take optgroup[label=Studies] option').count(),4)
 await p.locator('#take').selectOption('-3')
 await click('listen')
 await p.waitForFunction(()=>vayu.engine.replay?.title==='Three feet away')
 await click('play')
 console.log('Playlist checks passed')
},{query:full?'test&live#playlist':'test&live&skip',width:1380,height:820})
