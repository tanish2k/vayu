import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {Session,phrase,rate,storeScore,readScore,gesture,standard,studies,mutes,echo,echoes,fourths,PlayerControls} from '../../build/vayu/sound.mjs'

const moduleOf=p=>new WebAssembly.Module(readFileSync(p))
const module=moduleOf('build/inserts/performer.wasm')
const original=moduleOf('engine/native/recital.wasm')
const equal=(a,b)=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength))
function render(s,score,n,block=128){
 s.send({type:'play',score})
 const l=new Float32Array(n),r=l.slice()
 for(let i=0;i<n;i+=block)s.render(l.subarray(i,i+block),r.subarray(i,i+block))
 assert.equal(s.read()[22],0)
 assert.ok(l.every(Number.isFinite)&&r.every(Number.isFinite))
 return [l,r]
}
test('new bell responses are complete and used by the actual bore',()=>{
 assert.deepEqual(WebAssembly.Module.imports(module),[])
 for(const [i,kind] of ['release',...mutes].entries()){
   const {e,v}=new Session(module)
   v.event({type:'reset',seed:56,values:{...standard,...gesture(58,0),pressure:0}})
   e.recital(1)
   assert.equal(e.mute(-1),0)
   assert.equal(e.mute(4),0)
   if(i){
     const bytes=readFileSync('engine/bell/mutes/'+kind+'.bank')
     const ptr=e.mute(i)
     assert.ok(ptr)
     assert.equal(bytes.length,140416)
     assert.ok(Buffer.from(e.memory.buffer,ptr,bytes.length).equals(bytes))
   }
   const data=new Float32Array(96*512)
   for(let j=0;j<data.length;j+=512){
     assert.equal(e.probe(j===0?1:0),512)
     data.set(v.y,j)
   }
   assert.ok(data.every(Number.isFinite))
   writeFileSync('build/inserts/'+kind+'.z',Buffer.from(data.buffer))
 }
})
test('the locked comparison shares every physical command with its open twin',()=>{
 for(const articulation of ['spoken','bloom','air'])for(const note of [58,62,65,67,70,74,76,81]){
    const a=phrase({note,articulation})
    for(const mute of mutes){
       const b=phrase({note,mute,articulation,adjust:false})
       assert.deepEqual(b.base,a.base)
       assert.deepEqual(b.moves,a.moves)
       assert.equal(b.seed,a.seed)
       assert.deepEqual(readScore(storeScore(b)),b)
    }
 }
})
test('unsupported inserts cannot be read or silently played as open trumpet',()=>{
 const take=phrase({note:67,mute:'straight'})
 const frozen=new Session(original)
 assert.throws(()=>frozen.send({type:'play',score:take}),/insert/)
 for(const mute of ['open','bogus','__proto__',1,null,{}]){
   assert.throws(()=>readScore(storeScore({...take,mute})))
   assert.throws(()=>new Session(module).send({type:'play',score:{...take,mute}}))
 }
 assert.throws(()=>readScore(storeScore({...take,recital:false})))
 for(const change of [{horn:0},{source:1},{lining:0}]){
    assert.throws(()=>readScore(storeScore({...take,base:{...take.base,...change}})))
 }
 for(const note of [NaN,51,83,60.2])assert.throws(()=>phrase({note}))
})
test('the three single-note reconstructions render from gestures on both open instruments',()=>{
 for(const n of echoes){
    const score=echo(n)
    const take=readScore(storeScore(score))
    assert.deepEqual(take,score)
    assert.equal(take.mute,undefined)
    const a=render(new Session(module),score,score.duration)
    const b=render(new Session(original),take,take.duration,211)
    for(const [i,channel] of a.entries()){
       assert.ok(equal(channel,b[i]),'open render differs for note '+n)
       assert.ok(channel.some(x=>Math.abs(x)>.005)&&channel.every(x=>Math.abs(x)<1))
    }
 }
})
test('unmuted hands and telemetry match the reference module across gestures',()=>{
 const players=[original,module].map(m=>{
   const s=new Session(m)
   const p=new PlayerControls(e=>s.send(e))
   p.reset(81031)
   return {s,p}
 })
 for(const pose of [{inhale:.62},{inhale:0,effort:.42},{valves:[1,0,1]},{tension:.61},
                   {effort:.59},{seal:1},{seal:0},{valves:[0,0,0]},{effort:0}]){
    const [a,b]=players.map(({s,p})=>{
      Object.assign(p.h,pose);p.update()
      const l=new Float32Array(7488),r=l.slice()
      s.render(l,r)
      return [l,r,s.read().slice()]
    })
    a.forEach((x,i)=>assert.ok(equal(x,b[i]),'open signal '+i+' has changed'))
 }
})
test('a muted take is deterministic across block sizes and distinct from open',()=>{
 const settings={note:65,hold:1.7,dry:true,adjust:false}
 const open=phrase(settings)
 const [base]=render(new Session(module),open,open.duration)
 for(const mute of mutes){
   const score=phrase({...settings,mute})
   const a=render(new Session(module),score,score.duration,137)
   const b=render(new Session(module),score,score.duration,8192)
   assert.ok(!equal(a[0],base))
   for(const i of [0,1]){
     assert.ok(equal(a[i],b[i]))
     assert.ok(a[i].some(x=>Math.abs(x)>.001))
   }
 }
})
test('a new score resets the old ringing state, including a pending mute change',()=>{
 const b=studies[0](), n=Math.round(rate*2.1)
 const a=render(new Session(original),b,n)
 const v=new Session(module)
 render(v,phrase({note:70,mute:'harmon'}),2*rate)
 v.send({type:'play',score:phrase({note:65,mute:'cup'})})
 const result=render(v,b,n+480)
 assert.equal(v.time,n)
 for(const i of [0,1])assert.ok(equal(result[i].subarray(480),a[i]))
})
test('each one-breath climb speaks all seven registers without a numerical reset or clipping',()=>{
 const pieces=JSON.parse(readFileSync('vayu/performance/fourths.json','utf8'))
 for(const mute of mutes){
   const {times}=pieces[mute],score=readScore(storeScore(fourths(mute)))
   const player=new Session(module)
   const notes=Array.from({length:7},()=>[])
   const l=new Float32Array(240),r=l.slice()
   player.send({type:'play',score})
   for(let t=0;t<score.duration;t+=l.length){
      const size=Math.min(l.length,score.duration-t)
      player.render(l,r,size)
      const sensors=player.read()
      assert.equal(sensors[22],0)
      for(let i=0;i<size;i++)assert.ok(Math.max(Math.abs(l[i]),Math.abs(r[i]))<1)
      const time=t/rate-.8
      const i=times.findLastIndex(x=>time-x>.117)
      if(i>=0&&i<7&&time-times[i]<.321){
         notes[i].push(1200*Math.log2(sensors[15]/(440*2**((53+i*5-69)/12))))
      }
   }
   assert.ok(player.ended)
   for(const [i,samples] of notes.entries()){
      const locked=samples.filter(x=>Math.abs(x)<70)
      assert.ok(samples.length>=40&&locked.length>=.85*samples.length,mute+' note '+i+' failed to lock in its register')
   }
 }
})
