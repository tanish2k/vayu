// Sample the actual instrument inside each 30 fps exposure. The extra
// observations may not change a single sample of the original take.
import {openSync,closeSync,writeSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {Session,rate,readScore} from '../../../build/vayu/sound.mjs'
import {write,wasm} from '../bench.mjs'
import {fps,total,phaseAt} from './edit.mjs'
const dir='build/film/'
const score=readScore(readFileSync(dir+'Three-feet-away.sotto.json','utf8'))
const session=new Session(wasm)
session.send({type:'play',score})
session.send({type:'monitor',value:true})
const steps=16,n=rate/(fps*steps)
assert.equal(n,100)
const left=new Float32Array(n),right=left.slice()
const pcm=new Float32Array(score.duration*2)
const {meta}=JSON.parse(readFileSync(dir+'capture.json','utf8'))
const digest=createHash('sha256')
const eye=openSync(dir+'exposure.f32.partial','w')
const source=readFileSync(dir+'capture.f32')
const b=(meta.sensors+meta.meters)*4
const frame=Buffer.allocUnsafe(b*steps)
let t=0,slow=false,misses=0
for(let i=0;i<total;i++){
   const phase=phaseAt(i)
   if(phase!==slow){
      slow=phase;session.send({type:'view',value:slow})
   }
   for(let j=0;j<steps;j++){
      session.render(left,right)
      for(let k=0;k<n;k++){
          pcm[t++]=left[k];pcm[t++]=right[k]
      }
      const f=session.read(),level=session.measures()
      assert.equal(f.length,meta.sensors);assert.equal(level.length,meta.meters)
      assert.equal(session.time,n*(i*steps+j+1))
      assert(f.every(Number.isFinite)&&level.every(Number.isFinite))
      const out=new Float32Array(frame.buffer,frame.byteOffset+j*b,b/4)
      out.set(f);out.set(level,f.length)
   }
   // Scope::pitch smooths its period per observation. In slow motion
   // this also changes the exact fractional delay of the history tap.
   // Absolute readings and all 364 pressure/flow meters must still agree.
   const raw=source.subarray(i*b,(i+1)*b),last=frame.subarray(b*(steps-1))
   const same=(a,c)=>assert(raw.subarray(4*a,4*c).equals(last.subarray(4*a,4*c)),
                           'Observer changed a live measurement on frame '+i)
   if(!last.equals(raw)){
      misses++
      if(phase){
          same(0,5);same(12,15);same(16,23);same(24,27);same(28,32)
          same(meta.sensors,meta.sensors+meta.meters)
      }else{same(0,15);same(16,b/4)}
   }
   digest.update(frame)
   assert.equal(writeSync(eye,frame),b*steps)
   if(i%300===299)console.log('Multiple exposure',i+1,'of',total,'end packets different',misses)
}
closeSync(eye)
write(dir+'exposure.wav',pcm)
assert.equal(t,score.duration*2)
assert.ok(readFileSync(dir+'exposure.wav').equals(readFileSync(dir+'source.wav')),'Exposure pass altered the sound')
console.log('Audio identical, packet differences',misses)
renameSync(dir+'exposure.f32.partial',dir+'exposure.f32')
const manifest={steps,n,rate,total,score:meta.score,engine:meta.engine,reference:meta.path,sha256:digest.digest('hex')}
writeFileSync(dir+'exposure.json',JSON.stringify(manifest,null,2)+'\n')
