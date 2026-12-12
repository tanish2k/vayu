// Render the very same gestures used by Playlist. These disposable files
// are for listening and auditing. Nothing in the app imports this folder.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {performanceScore,programme,rate,readScore,storeScore} from '../../build/vayu/sound.mjs'
import {bench,write} from './bench.mjs'

const dir='build/vayu/playlist'
mkdirSync(dir,{recursive:true})
function quantile(values,p){
  const v=values.slice().sort((a,b)=>a-b)
  const t=p*(v.length-1),l=Math.floor(t)
  return v[l]+(t-l)*(v[Math.ceil(t)]-v[l])
}
const round=v=>Number(v.toFixed(3))
function run(work,i){
  const name=work.title.replaceAll(' ','-')
  const path=dir+'/'+name
  const data=storeScore(performanceScore(i))
  writeFileSync(path+'.sotto.json',data)
  const score=readScore(data)
  console.log('Rendering',score.title)
  const amp=[]
  const {frames,pcm,max,db}=bench({name,score,save:false,log:false,step:20,clock:(m,t,v)=>{
     amp.push(m[13])
     if(t%60===0)console.log(work.title,t,'seconds')
     if(t===work.seconds)assert.ok(v.ended)
  }})
  assert.equal(pcm.length,score.duration*2)
  assert.ok(Number.isFinite(db)&&max<1&&db> -45)
  const events=score.moves.flatMap(([t,m])=>m.touch===undefined?[]:[[t/rate,m.touch]])
  const errors=[],ranges=[]
  let played=0,breaths=0,last=0
  for(let j=0;j<events.length-1;j++){
     const [a,n]=events[j],[b]=events[j+1]
     if(!n){last=a;continue}
     if(!j||events[j-1][1]===0){
        // Positive measured inspiratory flow in the rest before each line.
        if(frames.slice(Math.floor(last*50),Math.floor(a*50)).some(f=>f.inhale>.1))breaths++
     }
     played+=b-a
     // Exclude the valve transit and the very end of the release.
     const start=Math.floor((a+Math.min(.165,.35*(b-a)))*50)
     const end=Math.floor((b-.01)*50)
     const cents=[]
     for(let k=start;k<end;k++){
        if(amp[k]>180&&frames[k].f>68)cents.push((frames[k].n-n)*100)
     }
     const why=work.title+' at '+a.toFixed(2)+' s, concert MIDI '+n
     assert.ok(cents.length>=.6*(end-start)&&cents.length,why+' lost tone')
     const offset=Math.abs(quantile(cents,.5))
     assert.ok(offset<(score.prism?140:32),why+' off centre by '+offset+' cents')
     assert.ok(cents.filter(c=>Math.abs(c)>195).length<4,why+' left the register')
     errors.push(offset)
     ranges.push(quantile(cents,.95)-quantile(cents,.05))
  }
  assert.equal(breaths,work.lines.length)
  assert.equal(errors.length,work.lines.reduce((total,line)=>total+line[3].length,0))
  assert.ok(frames.every(f=>f.v>0&&f.v<score.base.capacity))
  writeFileSync(path+'.csv','seconds,hz,rms\n'+frames.map(f=>[f.t,f.f,f.rms].join(',')).join('\n')+'\n')
  write(path+'.wav',pcm)
  const file=readFileSync(path+'.wav')
  assert.equal(file.length,44+score.duration*6)
  const row={
     title:work.title,seconds:work.seconds,breaths,notes:errors.length,motorEvents:score.moves.length,
     phraseSeconds:round(played),litres:[round(Math.min(...frames.map(f=>f.v))),round(Math.max(...frames.map(f=>f.v)))],
     medianPitchDistanceCents:round(quantile(errors,.5)),medianPitchRangeCents:round(quantile(ranges,.5)),
     upperDecilePitchRangeCents:round(quantile(ranges,.9)),peakLinear:round(max),rmsDbfs:round(db),
     wavSha256:createHash('sha256').update(file).digest('hex')
  }
  console.log(row)
  return row
}
const results={rateHz:rate,stepMs:20,performances:programme.map(run)}
writeFileSync(dir+'/recital.json',JSON.stringify(results,null,2)+'\n')
