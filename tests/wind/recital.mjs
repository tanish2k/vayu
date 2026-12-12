import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {compile,Session,Simulation,rate,readScore,storeScore,wave} from '../../build/wind.mjs'

async function load(path){
 const output=await build({entryPoints:[path],bundle:true,write:false,format:'esm',platform:'node'})
 return import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'))
}
const {programme,performanceScore}=await load('vayu/performance/programme.ts')
const {studies}=await load('vayu/etudes.ts')
const module=await compile()
const original=new WebAssembly.Module(readFileSync('engine/native/observer.wasm'))
const pieces=programme.map((_,index)=>performanceScore(index))

test('two complete, portable performances consist only of motor events and optional live sends',()=>{
 assert.deepEqual(pieces.map(w=>w.duration/rate),[282,318])
 assert.equal(pieces[0].prism,undefined)
 assert.ok(pieces[1].prism.length>8)
 for(const [i,w] of pieces.entries()){
   const file=storeScore(w)
   assert.deepEqual(readScore(file),w)
   assert.ok(w.recital&&!w.automatic)
   const lines=programme[i].lines
   const played=w.moves.filter(([,m])=>m.touch>0)
   assert.deepEqual(played.map(([,m])=>m.touch),lines.flatMap(line=>line[3].map(n=>n.key)))
   assert.equal(w.moves.filter(([,m])=>m.initial).length,lines.length)
   assert.equal(w.moves.filter(([,m])=>m.touch===0).length,lines.length)
   assert.ok(w.moves.at(-1)[0]/rate>w.duration/rate-6)
   let active=false,inhale=0,breaths=0
   for(const [,m] of w.moves){
      if(m.values.inhale>0&&!inhale)breaths++
      inhale=m.values.inhale??inhale
      if(m.touch!==undefined)active=m.touch>0
      assert.ok(!active||!inhale)
   }
   assert.equal(breaths,lines.length)
 }
})
test('malformed or unbounded live returns cannot enter the audio graph',()=>{
 const b=studies[0]()
 for(const prism of [[],[[1,0,0,0]],[[0,0,0]],[[0,-1,0,0]],[[0,1.1,0,0]],[[0,0,0,0],[0,1,1,1]],[[0,0,0,0],[8,0,0,0]],'bad']){
   assert.throws(()=>readScore(storeScore({...b,prism})))
 }
})

function play(v,b,n,step){
 v.send({type:'play',score:b})
 const l=new Float32Array(n),r=l.slice()
 for(let j=0;j<n;j+=step){
   v.render(l.subarray(j,j+step),r.subarray(j,j+step))
 }
 return [l,r]
}
test('all four previous scores use the original engine path',()=>{
 for(const build of studies){
    const s=build()
    const n=process.env.VAYU_FULL?s.duration:Math.round(rate*1.37)
    const a=play(new Session(original),s,n,8192)
    const b=play(new Session(module),s,n,8192)
    for(const i of [0,1])assert.ok(Buffer.from(a[i].buffer).equals(Buffer.from(b[i].buffer)),s.title)
 }
})
test('manual air, lip changes, valve strokes and releases preserve audio and measurements',()=>{
 const players=[original,module].map(m=>new Simulation(m,{seed:451889,automatic:false}))
 const actions=[{inhale:.74},{inhale:0,effort:.38},{valves:[1,0,0]},
    {valves:[1,1,0],tension:.65},{valves:[0,0,1],aperture:.46},
    {valves:[0,1,0],effort:.73},{seal:.84},{seal:0},{effort:0}]
 for(const action of actions){
    const [a,b]=players.map(p=>{p.motor(action);return p.render(7920)})
    for(const channel of ['left','right'])
       assert.ok(Buffer.from(a[channel].buffer).equals(Buffer.from(b[channel].buffer)))
    const [x,y]=players.map(p=>p.session.read())
    assert.ok(x.every((v,i)=>v===y[i]))
    assert.equal(b.state.bellTurn,0)
    assert.equal(b.state.leanIn,0)
 }
})
test('returns are causal, start empty, respect mute and reproduce across quantum boundaries',()=>{
 const sample={...pieces[1],prism:[[0,.4,.22,.35]],duration:rate*3}
 sample.moves=sample.moves.filter(([t])=>t<sample.duration)
 const dry=play(new Session(module),{...sample,prism:undefined},sample.duration,128)
 const a=play(new Session(module),sample,sample.duration,128)
 const b=play(new Session(module),readScore(storeScore(sample)),sample.duration,4096)
 for(const i of [0,1]){
   assert.ok(Buffer.from(a[i].buffer).equals(Buffer.from(b[i].buffer)))
   assert.ok(a[i].slice(0,1024).every((s,j)=>s===dry[i][j]))
   assert.ok(a[i].some((s,j)=>Math.abs(s-dry[i][j])>.001))
   assert.ok(a[i].every(s=>Math.abs(s)<1))
 }
 const v=new Session(module)
 play(v,sample,rate*2,128)
 for(const solo of [true,false]){
   const start=v.time
   v.send({type:'solo',value:solo})
   const pair=[new Float32Array(12000),new Float32Array(12000)]
   v.render(...pair)
   for(const [i,signal] of pair.entries()){
      const expected=(solo?dry:a)[i]
      assert.ok(signal.slice(1024).every((x,n)=>x===expected[start+1024+n]))
   }
 }
 v.send({type:'volume',value:0})
 const l=new Float32Array(12000),r=l.slice()
 v.render(l,r)
 assert.ok(l.slice(-1024).every(x=>Math.abs(x)<1e-8))
 v.send({type:'volume',value:1})
 v.send({type:'pause',value:true})
 v.render(l,r)
 const held=v.time
 v.render(l,r)
 assert.equal(held,v.time)
 assert.ok(!l.some(Boolean))
 v.send({type:'pause',value:false})
 v.render(l,r)
 assert.ok(v.ended)
 assert.equal(v.time,sample.duration)
})
test('switching from a treated performance to a study clears the musician and echo history',()=>{
 const v=new Session(module)
 play(v,{...pieces[1],prism:[[0,.3,.22,.33]]},rate*2.4,128)
 const s=studies[0]()
 v.send({type:'play',score:s})
 const a=new Float32Array(480),b=a.slice()
 v.render(a,b)
 const n=rate*1.41
 const l=new Float32Array(n),r=l.slice()
 v.render(l,r)
 const ref=play(new Session(original),s,n,8192)
 for(const [i,actual] of [l,r].entries())assert.ok(Buffer.from(actual.buffer).equals(Buffer.from(ref[i].buffer)))
 const path=wave(module,{...s,duration:rate})
 assert.equal(path.byteLength,44+rate*6)
})
