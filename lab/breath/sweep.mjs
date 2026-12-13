// Run with one argument (open, straight, cup, harmon), or no argument for
// all 168 combinations in four workers. No recording is required.
import {Session,phrase,rate,storeScore,readScore,mutes} from '../../build/vayu/sound.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {Worker,isMainThread,workerData} from 'node:worker_threads'

const kinds=['open',...mutes]
const path=kind=>'build/inserts/sweep-'+kind+'.json'
function run(kind){
  assert.ok(kinds.includes(kind))
  const mute=kind==='open'?undefined:kind
  const module=new WebAssembly.Module(readFileSync('build/inserts/performer.wasm'))
  const data=[]
  for(const articulation of ['spoken','air','bloom']){
    for(const adjust of mute?[true,false]:[false]){
      for(const note of [58,62,65,67,70,74,76,81]){
        const score=phrase({note,mute,adjust,articulation,hold:4.18})
        const player=new Session(module)
        player.send({type:'play',score:readScore(storeScore(score))})
        const pitches=[]
        const l=new Float32Array(480),r=l.slice()
        let peak=0,power=0
        for(let t=0;t<score.duration;t+=l.length){
          const size=Math.min(l.length,score.duration-t)
          player.render(l,r,size)
          const m=player.read()
          assert.equal(m[22],0,'numerical reset')
          const body=t>=rate*2&&t<rate*5
          if(body&&m[15]>0)pitches.push(1200*Math.log2(m[15]/(440*2**((note-69)/12))))
          for(let k=0;k<size;k++){
            peak=Math.max(peak,Math.abs(l[k]),Math.abs(r[k]))
            if(body)power+=(l[k]**2+r[k]**2)*.5
          }
        }
        assert.ok(player.ended)
        pitches.sort((a,b)=>a-b)
        const quantile=p=>Number(pitches[Math.floor(p*pitches.length)].toFixed(2))
        const row={kind,note,articulation,adjust,peak:Number(peak.toFixed(4)),
          dB:Number((10*Math.log10(power/(3*rate))).toFixed(2)),
          p10:quantile(.1),cents:quantile(.5),p90:quantile(.9)}
        const label=JSON.stringify(row)
        assert.ok(peak>0&&peak<.76&&row.dB>-55,label)
        assert.ok(pitches.length>=295&&row.p90-row.p10<43,label)
        assert.ok(Math.abs(row.cents)<(adjust||!mute?11:50),label)
        data.push(row)
      }
    }
  }
  writeFileSync(path(kind),JSON.stringify(data,null,1)+'\n')
  for(const adjust of mute?[true,false]:[false]){
    const group=data.filter(r=>r.adjust===adjust)
    console.log(kind,adjust?'adjusted':'locked',group.length,
      'worst median',Math.max(...group.map(r=>Math.abs(r.cents))),'cents',
      'peak',Math.max(...group.map(r=>r.peak)))
  }
}
if(!isMainThread)run(workerData)
else if(process.argv[2])run(process.argv[2])
else{
 await Promise.all(kinds.map(kind=>new Promise((resolve,reject)=>{
    const task=new Worker(new URL(import.meta.url),{workerData:kind})
    task.on('error',reject)
    task.on('exit',code=>{if(code)reject(Error(kind+' failed'));else resolve()})
 })))
 const count=kinds.reduce((n,k)=>n+JSON.parse(readFileSync(path(k))).length,0)
 assert.equal(count,168)
 console.log(count,'combinations verified')
}
