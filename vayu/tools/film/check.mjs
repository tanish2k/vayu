// Run once on the proof, again on all native frames. Verify sample
// times and signal continuity separately from camera and image changes.
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,statSync,existsSync,openSync,readSync,closeSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {fps,cutOf,cuts,nameOf,total,phaseAt} from './edit.mjs'
import {times} from './shutter.mjs'

const dir=join('build/film',process.argv[2]||'master')
const width=Number(process.argv[3]||3840),height=width*9/16
const {meta,log}=JSON.parse(readFileSync('build/film/capture.json','utf8'))
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
assert.equal(hash('build/film/capture.f32'),meta.path)
assert.equal(hash('build/film/Three-feet-away.sotto.json'),meta.score)
assert.equal(hash('engine/native/observer.wasm'),meta.engine)
assert.equal(meta.fps,fps)
assert.equal(meta.total,total)
assert.equal(meta.rateStep*fps,meta.rate)
const stamp=join(dir,'take.json')
if(existsSync(stamp)){
   const identity=JSON.parse(readFileSync(stamp,'utf8'))
   assert.equal(identity.width,width)
   assert.equal(identity.height,height)
   assert.equal(identity.fps,fps)
   assert.equal(identity.frames,total)
   assert.equal(identity.capture,meta.path)
   assert.equal(identity.score,meta.score)
   assert.equal(identity.engine,meta.engine)
   if(identity.exposure&&!process.argv.includes('--partial')){
      const stream=createHash('sha256')
      const fd=openSync('build/film/exposure.f32','r'),block=Buffer.allocUnsafe(2**22)
      for(;;){
         const k=readSync(fd,block,0,block.length,null)
         if(!k)break
         stream.update(block.subarray(0,k))
      }
      closeSync(fd)
      assert.equal(stream.digest('hex'),identity.exposure)
   }
}
const records=new Map()
for(const line of readFileSync(join(dir,'frames.jsonl'),'utf8').trim().split('\n')){
    const m=JSON.parse(line)
    records.set(m.frame,m)
}
const early=process.argv.includes('--partial')
if(!early)assert.equal(records.size,total)
const count=records.size
const path=i=>join(dir,nameOf(i)+'.png')
const clips=cuts.filter(c=>c.begin<count).map(c=>({...c,p95:0,peak:0,at:-1,deltas:[],lo:255,hi:0}))
const audit={width,height,count,exposures:0,voiced:0,jetSign:[0,0],combinations:[],trace:0,contacts:0,pulses:0,frames:[]}
const header=Buffer.allocUnsafe(24)
const combos=new Set()
const delta=(a,b)=>Math.abs(a-b)
let wasOpen=false
for(let i=0;i<count;i++){
    const row=records.get(i),c=cutOf(i),capture=log[i]
    assert.equal(row.cut,c.name);assert.equal(row.frame,i)
    assert.equal(row.phase,phaseAt(i))
    assert.equal(capture.phase,row.phase)
    assert.ok(delta(row.time,(i+(row.samples?.5:1))/fps)<1e-8)
    if(records.get(0).samples)assert.equal(row.samples,times(c.name).length)
    assert.equal(statSync(path(i)).size,row.size)
    assert.ok(row.size>4600)
    const fd=openSync(path(i),'r')
    assert.equal(readSync(fd,header,0,24,0),24)
    closeSync(fd)
    assert.equal(header.readUInt32BE(16),width)
    assert.equal(header.readUInt32BE(20),height)
    audit.exposures+=row.samples||1
    assert.ok(row.press.length===3&&row.press.every(v=>v>=-.01&&v<=1.01))
    for(const x of ['pressure','gap','opening','speed','hz','gas','lift','amp','lag'])
       assert.ok(Number.isFinite(row[x]),'Invalid '+x+' on '+i)
    assert.ok(row.gas>.99&&row.gas<6.4)
    if(row.hz>50&&row.pressure>900&&row.amp>.02){
       audit.voiced++
       if(row.lift<.995)audit.frames.push({issue:'Unseated horn',i,at:row.time,lift:row.lift})
    }
    if(row.trace)audit.trace++
    if(c.name==='membrane'){
       const open=row.opening>.19
       if(open&&!wasOpen)audit.pulses++
       if(!open)audit.contacts++
       wasOpen=open
       audit.jetSign[+(row.speed>=0)]++
    }
    if((c.name==='paths'||c.name==='mechanism')&&row.press.every(x=>x<.08||x>.92))
       combos.add(row.press.map(v=>Math.round(v)).join(''))
}
audit.combinations=[...combos].sort()
console.log('Signals',JSON.stringify(audit).slice(0,700))
if(!early){
   assert.equal(combos.size,8)
   assert.ok(audit.pulses>=3&&audit.contacts>=5)
   assert.ok(audit.voiced>30*35)
   assert.ok(audit.trace>30*7)
   assert.equal(audit.frames.length,0)
}
if(process.argv.includes('--signals'))process.exit(0)
const size=192*108
// FFmpeg decodes every output image. Compare low-pass linear-size
// previews so grain and the tiny specular glints do not dominate.
const decoder=spawn('ffmpeg',['-nostdin','-v','error','-xerror','-threads','4','-framerate',String(fps),'-i',join(dir,'%05d.png'),'-frames:v',String(count),'-vf','scale=192:108:flags=area,format=gray','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']})
const status=new Promise((ok,no)=>{decoder.once('exit',ok);decoder.once('error',no)})
let prev,offset=0,i=0,hold=Buffer.alloc(size),still=0,longest=0,flatAt=0
for await(const bytes of decoder.stdout){
   let at=0
   while(at<bytes.length){
      const n=Math.min(bytes.length-at,size-offset)
      bytes.copy(hold,offset,at,at+n);offset+=n;at+=n
      if(offset===size){
          const c=clips[cutOf(i).index],test=prev&&i!==c.begin
          let lum=0,d=0
          for(let j=0;j<size;j++){
             lum+=hold[j]
             if(test)d+=Math.abs(prev[j]-hold[j])
          }
          lum/=size;d/=size
          c.lo=Math.min(c.lo,lum);c.hi=Math.max(c.hi,lum)
          if(test){
              c.deltas.push(d)
              if(d>c.peak){c.peak=d;c.at=i}
              if(d<.017){still++;if(still>longest){longest=still;flatAt=i}}else still=0
          }else still=0
          ;[prev,hold]=[hold,prev??Buffer.alloc(size)]
          i++;offset=0
      }
   }
}
assert.equal(await status,0)
assert.equal(i,count);assert.equal(offset,0)
for(const c of clips){
    const a=c.deltas.sort((a,b)=>a-b)
    c.p95=a[Math.floor(.95*a.length)]||0
    if(c.peak>Math.max(3,c.p95*3.4))audit.frames.push({issue:'Inspect transition',i:c.at})
    delete c.deltas
    console.log(c.name,'Y',c.lo.toFixed(1),c.hi.toFixed(1),'step',c.p95.toFixed(2),c.peak.toFixed(2),'at',c.at)
}
console.log('Longest quiet stretch',longest,'ending at',flatAt,'frames to review',audit.frames)
const report={...audit,longest,flatAt,clips}
writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n')
assert.ok(clips.every(c=>c.lo>2&&c.hi<217))
