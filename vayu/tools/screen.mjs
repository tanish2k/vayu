// Record the browser surface (including the DOM) and the PCM delivered
// to Web Audio. There is no microphone, room recording or OS-level grab.
import {visit} from './look.mjs'
import {mkdirSync,renameSync,writeFileSync} from 'node:fs'
import {execFileSync as exec} from 'node:child_process'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const name=process.argv[2]||'walk'
const width=Number(process.argv[3]||1280),height=Math.round(width*9/16)
const out=resolve('build/vayu/'+name)
const video=out+'.webm'
mkdirSync('build/vayu',{recursive:true})
let handle,rate,events,report
const stills=[]
await visit(async(p)=>{
   // A simultaneous full PNG readback can stall the video encoder for
   // several frames. Mark the instant now and extract it after muxing.
   const shot=async label=>stills.push([label,await p.evaluate(()=>performance.now())])
   handle=await p.video().path()
   const wait=t=>p.waitForTimeout(t)
   const k=p.keyboard,mouse=p.mouse
   const hover=async(x,y)=>mouse.move(x*width,y*height)
   const click=id=>p.locator('#'+id).click()
   const stamp=async label=>{
     const data=await p.evaluate(()=>{
       const {d,state:s,engine:a,renderer:r}=vayu
       return {time:performance.now(),at:d.at,frames:a.telemetry.data?.frames,part:d.part,
         f:s.frequency,pressure:s.pressure,volume:s.volume,fill:s.fill,press:s.press,
         calls:r.info.render.calls,triangles:r.info.render.triangles}
     })
     events.push({label,...data});console.log(label,data.at.toFixed(2),data.f.toFixed(1))
   }
   events=[]
   await p.evaluate(()=>{
      window.samples=[]
      const w=vayu.world,r=w.renderer,d=vayu.d
      r.info.autoReset=false
      window.slow=[]
      window.times=[]
      let previous,begin,draw,pose
      const track=(o,method,before,after=()=>{})=>{
         const fn=o[method].bind(o)
         o[method]=(...params)=>{before();const a=fn(...params);after();return a}
      }
      track(vayu.engine.telemetry,'settle',()=>{begin=performance.now();r.info.reset()})
      track(w,'pose',()=>{},()=>{pose=performance.now()})
      track(w,'draw',()=>{draw=performance.now()},()=>{
         const end=performance.now(),gap=begin-(previous?.begin??begin)
         if(previous&&gap>41)slow.push({...previous,gap})
         const q={begin,at:d.at,part:d.part??d.mode,pose:pose-begin,ui:draw-pose,draw:end-draw,
            total:end-begin,programs:r.info.programs.length,calls:r.info.render.calls,
            tris:r.info.render.triangles,buffers:r.info.memory.geometries}
         previous=q
         times.push(q)
      })
      const a=vayu.engine
      a.onSamples=packet=>samples.push(packet)
      void a.unlock()
   })
   await p.waitForFunction(()=>vayu.engine.ready)
   rate=await p.evaluate(()=>{
      const a=vayu.engine
      vayu.play()
      a.send({type:'listen',value:true})
      // A small sync patch in a region removed from the review copy.
      const sync=document.createElement('i')
      sync.style.cssText='position:fixed;z-index:999;background:white;left:0;top:0;width:10px;height:10px;pointer-events:none'
      document.body.appendChild(sync)
      setTimeout(()=>sync.remove(),191)
      return a.context.sampleRate
   })
   await stamp('audio')
   await p.waitForFunction(()=>vayu.d.at>.79)
   await shot(name+'-entry')
   await p.waitForFunction(()=>vayu.d.at>4.04)
   await shot(name+'-rise')
   await p.waitForFunction(()=>vayu.d.entered)
   await stamp('arrival')
   await hover(.34,.39)
   await wait(432)
   await k.down('Shift');await wait(457);await k.up('Shift')
   await wait(339)
   await k.down('a');await wait(781);await stamp('open')
   await k.down('k');await wait(704)
   await stamp('second');await shot(name+'-second')
   await hover(.232,.76)
   await wait(345)
   await k.up('k')
   await k.down('j');await wait(415)
   await k.down('l');await wait(510)
   await k.up('j');await k.up('l')
   await k.down('Space');await wait(65);await k.up('Space')
   await wait(795);await k.up('a')
   await wait(685);await hover(.621,.717)
   await click('inspect');await wait(542)
   await k.down('a');await wait(688);await k.down('k')
   await wait(469);await shot(name+'-inspect')
   await click('airToggle')
   await wait(461);await k.press('t')
   await wait(382);await k.up('k')
   await wait(833);await stamp('pressure')
   for(const part of ['lip','bell','lungs','valve2']){
       await p.selectOption('#object',part)
       await wait(1230)
       await stamp(part);await shot(name+'-'+part)
       if(part==='lip'){
          await k.down('Space');await wait(117);await k.up('Space')
          await wait(640)
       }
       if(part==='bell'){
          await wait(410)
          await k.down('l');await wait(581);await k.up('l')
          await wait(871)
          await click('cross')
          await wait(492)
          await click('cross')
          await wait(406)
       }
       if(part==='lungs'){
          await k.up('a');await wait(449)
          await k.down('Shift');await wait(658);await k.up('Shift')
          await k.press('t')
       }
       if(part==='valve2'){
          await k.down('a');await wait(480);await k.down('k');await wait(669)
          await k.up('k');await wait(285);await k.up('a')
       }
   }
   await k.press('Escape')
   await wait(1632)
   await stamp('end')
   await p.evaluate(()=>vayu.engine.send({type:'listen',value:false}))
   await wait(113)
   report=await p.evaluate(()=>{
     const {engine:a}=vayu
     const data=times.slice(5).map(({begin},j)=>begin-times[j+4].begin).sort((a,b)=>a-b)
     const n=data.length
     const total=samples.reduce((q,v)=>q+v.length,0)
     const pcm=new Float32Array(total)
     let offset=0
     for(const q of samples){pcm.set(q,offset);offset+=q.length}
     window.buffer=new Uint8Array(pcm.buffer)
     const u={n,delta50:data[n>>1],delta95:data[Math.floor(.95*n)],delta99:data[Math.floor(.99*n)],
        long:data.filter(i=>i>50).length,worst:data[n-1],underruns:a.timing,bytes:buffer.length,
        fps:1000*n/data.reduce((a,b)=>a+b,0),slow,times}
     return u
   })
   const bufs=[]
   for(let i=0;i<report.bytes;i+=262144){
     const text=await p.evaluate(i=>{
        const parts=[]
        for(let j=i;j<i+262144&&j<buffer.length;j+=24576)parts.push(String.fromCharCode(...buffer.subarray(j,Math.min(j+24576,i+262144))))
        return btoa(parts.join(''))
     },i)
     bufs.push(Buffer.from(text,'base64'))
   }
   writeFileSync(out+'.pcm',Buffer.concat(bufs))
   const {times,slow,...core}=report
   console.log(core)
   for(const q of slow.slice(0,12))console.log(q.part,+q.at.toFixed(2),q.programs,...[q.gap,q.total,q.pose,q.ui,q.draw].map(Math.round))
},{width,height,video:true,query:'test&live&cue'})
renameSync(handle,video)
const mask=exec('ffmpeg',['-v','error','-i',video,'-vf','crop=8:8:0:0,scale=1:1:flags=area,format=gray','-f','rawvideo','-'])
const frames=mask.findIndex((v,j)=>j>0&&v>198&&mask[j+1]>180&&mask[j-1]<126)
const delay=frames<0?0:frames/25
writeFileSync(out+'.json',JSON.stringify({width,height,rate,delay,report,events},null,2))
exec('ffmpeg',['-y','-v','error','-ss',String(delay),'-i',video,'-f','f32le','-ar',String(rate),'-ac','2','-i',out+'.pcm',
    '-vf','crop=iw-20:ih-12:10:6','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-preset','veryfast',
    '-c:a','aac','-b:a','256k','-movflags','+faststart','-shortest',out+'.mp4'])
console.log('Sync',frames,delay,'seconds')
for(const [label,at] of stills){
   exec('ffmpeg',['-y','-v','error','-ss',String((at-events[0].time)/1000),'-i',out+'.mp4',
        '-frames:v','1','build/vayu/'+label+'.png'])
}
assert.ok(report.bytes>1400000&&rate>=44100)
assert.ok(events.find(q=>q.label==='open').f>100)
assert.ok(events.find(q=>q.label==='second').press[1]>.95)
assert.ok(frames>0,'No browser sync patch in capture')
