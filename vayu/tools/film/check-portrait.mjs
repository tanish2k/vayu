import {readFileSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {fps,nameOf} from './edit.mjs'
import {start,end,count,shotAt,sequence} from './vertical.mjs'

const film='build/film'
const dir=join(film,process.argv[2]||'portrait')
const meta=JSON.parse(readFileSync(join(dir,'take.json')))
const observed=JSON.parse(readFileSync(join(film,'exposure.json')))
assert.equal(meta.eye,observed.sha256)
assert.equal(meta.start,start)
assert.equal(meta.end,end)
assert.equal(meta.frames,count)
assert.equal(meta.width*16,meta.height*9)
assert.equal(meta.fps,fps)
const records=new Map()
for(const line of readFileSync(join(dir,'frames.jsonl'),'utf8').trim().split('\n')){
    const row=JSON.parse(line)
    records.set(row.index,row)
}
assert.equal(records.size,count)
let samples=0,locked=0,low=Infinity,high=0
const paths=new Set(),shots=new Set()
for(let j=0;j<count;j++){
    const row=records.get(j),i=start+j
    const cut=shotAt(i)
    assert.equal(row.frame,i)
    assert.equal(row.scene,cut.scene)
    assert.equal(row.lift,1)
    assert.equal(row.time,(i+.5)/fps)
    assert.equal(statSync(join(dir,nameOf(j)+'.png')).size,row.size)
    assert.equal(row.samples,meta.proof?1:['grip','brass','articulation'].includes(row.scene)?9:5)
    samples+=row.samples
    if(row.trace)locked++
    if(row.scene==='air'){
        low=Math.min(low,row.gas)
        high=Math.max(high,row.gas)
    }
    if(row.press.every(v=>v<.08||v>.92))paths.add(row.press.map(v=>Math.round(v)).join(''))
    shots.add(row.scene)
}
const result={count,samples,locked,low,high,paths:[...paths].sort(),shots:[...shots]}
console.log(result)
assert.equal(shots.size,sequence.length)
assert.equal(paths.size,8)
assert.ok(locked>fps*2)
assert.ok(high-low>.38)
if(!meta.proof){
    const sampleCount=count*48000/fps
    const file=join(film,'Portrait.wav')
    const pcm=execFileSync('ffmpeg',['-v','error','-i',file,'-c:a','pcm_s24le','-f','s24le','-'],{maxBuffer:32*1024*1024})
    assert.equal(pcm.length,sampleCount*6)
    const ref=readFileSync(join(film,'Three-feet-away.wav'))
    const offset=44+6*start*48000/fps
    // The interior must be an exact excerpt, right down to the last bit.
    assert.ok(pcm.subarray(2180*6,-5220*6).equals(ref.subarray(offset+2180*6,offset+pcm.length-5220*6)))
    result.audio=sampleCount
}
writeFileSync(join(dir,'report.json'),JSON.stringify(result,null,2)+'\n')
