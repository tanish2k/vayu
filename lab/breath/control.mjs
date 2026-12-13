// Full-length regression. Use --capture only with the original release
// unpacked and built in build/control (see the experiment notes).
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const capture=process.argv.includes('--capture')
const file=capture?'build/control/engine/native/recital.wasm':'build/inserts/performer.wasm'
const {Session,studies,performanceScore,storeScore}=capture?
  await import('../../build/control/build/vayu/sound.mjs'):await import('../../build/vayu/sound.mjs')
const reference=capture?{}:JSON.parse(readFileSync('lab/breath/control.json'))
const binary=readFileSync(file)
const hash=data=>createHash('sha256').update(data).digest('hex')
if(capture)assert.equal(hash(binary),'fe2cbd9facc600927f16bb5b58933dcf4d4ad656a3c4207f2c5242e45756a9dc')
const module=new WebAssembly.Module(binary)
let count=0
for(const make of [...studies,()=>performanceScore(0),()=>performanceScore(1)]){
   const score=make()
   const player=new Session(module)
   player.send({type:'play',score})
   const left=new Float32Array(128),right=left.slice()
   const pcm=createHash('sha256')
   for(let t=0;t<score.duration;t+=128){
      const n=Math.min(128,score.duration-t)
      player.render(left,right,n)
      pcm.update(left.subarray(0,n)).update(right.subarray(0,n))
   }
   assert.ok(player.ended)
   const result={frames:score.duration,gestures:hash(storeScore(score)),samples:pcm.digest('hex')}
   if(capture)reference[score.title]=result
   else assert.deepEqual(result,reference[score.title],score.title+' changed')
   console.log(score.title,result.frames,result.samples)
   count+=score.duration
}
if(capture)writeFileSync('build/control/control.json',JSON.stringify(reference,null,2)+'\n')
else assert.equal(Object.keys(reference).length,studies.length+2)
console.log(count,'stereo frames',capture?'captured':'matched')
