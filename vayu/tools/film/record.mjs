// One uninterrupted acoustic performance. Capture exact visual packets
// to decouple the sample clock from GPU and video-encoder throughput.
import {mkdirSync,writeFileSync,openSync,writeSync,closeSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {Session,rate,threeFeet,storeScore,readScore} from '../../../build/vayu/sound.mjs'
import {wasm,write,db} from '../bench.mjs'
import {fps,total,phaseAt} from './edit.mjs'

const dir='build/film'
mkdirSync(dir,{recursive:true})
const text=storeScore(threeFeet()),score=readScore(text)
writeFileSync(dir+'/Three-feet-away.sotto.json',text)
const rateStep=rate/fps
assert.equal(rateStep,Math.floor(rateStep))
assert.equal(total*rateStep,score.duration)
const session=new Session(wasm)
session.send({type:'play',score})
session.send({type:'monitor',value:true})
const left=new Float32Array(128),right=left.slice()
const pcm=new Float32Array(score.duration*2)
const file=openSync(dir+'/capture.f32','w')
const log=[]
let count=0,view=false,sensors=0,meters=0,peak=0,sum=0,minimum=20
const start=performance.now()
function packet(data){
   const length=data.byteLength
   assert(data.every(Number.isFinite))
   assert.equal(writeSync(file,Buffer.from(data.buffer,data.byteOffset,length)),length)
}
for(let frame=0;frame<total;frame++){
   const goal=(frame+1)*rateStep
   const phase=phaseAt(frame)
   if(phase!==view){
      view=phase;session.send({type:'view',value:view})
   }
   // Each sample belongs to exactly one frame. No repeated replays or
   // spliced attacks. The camera samples the final state of its interval.
   let power=0
   while(count<goal){
      const n=Math.min(128,goal-count)
      session.render(left,right,n)
      for(let j=0;j<n;j++){
          const a=left[j],b=right[j]
          pcm[2*count]=a;pcm[2*count+1]=b
          peak=Math.max(peak,Math.abs(a),Math.abs(b))
          power+=.5*(a*a+b*b)
          count++
      }
   }
   assert.equal(session.time,count)
   const f=session.read(),level=session.measures()
   if(!frame){sensors=f.length;meters=level.length}
   assert.equal(f.length,sensors)
   assert.equal(level.length,meters)
   assert.equal(f[22],0)
   packet(f);packet(level)
   minimum=Math.min(minimum,f[3])
   sum+=power
   log.push({frame,phase,hz:f[15],pressure:f[0],volume:f[3],flow:f[4],
             level:db(Math.sqrt(power/rateStep)),valves:Array.from(f.slice(19,22))})
   if((frame+1)%(fps*10)===0)console.log('Played',count/rate,'s in',Math.round((performance.now()-start)/100)/10,'s')
}
closeSync(file)
assert.equal(count,score.duration)
assert.ok(minimum>.5)
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const meta={rate,rateStep,fps,total,sensors,meters,minimum,peak:db(peak),
  rms:db(Math.sqrt(sum/count)),score:hash(dir+'/Three-feet-away.sotto.json'),
  path:hash(dir+'/capture.f32'),engine:hash('engine/native/observer.wasm')}
writeFileSync(dir+'/capture.json',JSON.stringify({meta,log})+'\n')
write(dir+'/source.wav',pcm)
const level=10**(9.6/20)
assert.ok(peak*level<.902)
const smooth=x=>.5-.5*Math.cos(Math.PI*Math.min(1,x))
for(let i=0;i<count;i++){
   const envelope=level*smooth(i/(rate*.04))*smooth((count-i-1)/(rate*.275))
   pcm[2*i]*=envelope;pcm[2*i+1]*=envelope
}
write(dir+'/Three-feet-away.wav',pcm)
console.log(meta)
