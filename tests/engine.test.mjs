import test from 'node:test'
import assert from 'node:assert/strict'
import {instrument,perform,stats,live,stream,patches,pieces,keys,defaults,idx,fromMap,wasm,wav,noteHz} from '../scripts/kit.mjs'

const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
function sustain(v,seconds=.6){
 const hz=[]
 let pressure=0,air=0,gap=0,peak=0
 const y=stream(v,Math.round(seconds*48000),128,(m,j)=>{
   if(j>seconds*30000)hz.push(m[15])
   pressure=Math.max(pressure,m[13])
   air=Math.max(air,m[4]);gap=Math.max(gap,m[5]);peak=Math.max(peak,m[14])
 })
 return {hz:median(hz),peak,air,pressure,gap,m:v.read().slice(),...stats(y),unlimitedPeak:peak}
}
test('Self-contained root with no host imports',()=>{
 assert.deepEqual(WebAssembly.Module.imports(wasm),[])
 assert.equal(instrument().e.sizeOfPanel(),keys.length)
 for(const p of patches){
    for(const [k,v] of Object.entries(p.body))assert.ok(k in idx&&Number.isFinite(v),p.name+' '+k)
    assert.ok(pieces.find(e=>e.patch===p.id&&e.id===p.phrase),p.name+' needs a performance')
 }
 for(const p of pieces){
    assert.deepEqual(Object.keys(p.base).sort(),[...keys].sort())
    for(const [k,v] of Object.entries(p.tracks)){
       assert.ok(k in idx)
       assert.equal(v[0][0],0)
       assert.ok(v.every(([t,x],i)=>Number.isFinite(x)&&t<p.duration&&(i===0||t>v[i-1][0])))
    }
 }
})
test('No forcing and fixed lips leave a resting instrument silent',()=>{
 const v=instrument()
 v.event({type:'reset',seed:301,values:{...defaults,motion:0,vibrato:0,air:0}})
 assert.equal(stats(stream(v,48000)).peak,0)
})
test('One physical performance is independent of device block size',()=>{
 const take=pieces[0]
 const a=perform(take,128),b=perform(take,223)
 assert.equal(a.length,take.duration*96)
 assert.ok(a.every((x,i)=>x===b[i]))
 assert.ok(stats(a).rms>.015)
 assert.ok(stats(a).peak<.7)
 assert.ok(stats(a.slice(-22000)).rms<.0001)
})
test('The pressure field does not feed back into the signal path',()=>{
 function play(show){
   const v=instrument()
   v.event({type:'inspect',value:show})
   live(v,'bb',fromMap(65,1,1))
   const frames=[]
   const y=stream(v,34000,128,(m,j)=>{if(j>20000)frames.push(m.slice())})
   return {y,frames}
 }
 const a=play(false),b=play(true)
 assert.ok(a.y.every((x,i)=>x===b.y[i]))
 assert.ok(b.frames.some(m=>m[160+keys.length+1]>0))
 assert.ok(b.frames.some(m=>m.slice(32,160).some(x=>Math.abs(x)>60)))
 assert.ok(b.frames.some(m=>m[5]>.08))
 assert.ok(b.frames.some(m=>m[5]<.02))
})
test('Pressure, geometry, aperture and air supply determine the note',()=>{
 const play=(params={})=>{
   const v=instrument()
   live(v,'line',params)
   const r=sustain(v,.95)
   assert.equal(r.m[22],0)
   return r
 }
 const base=play(),shorter=play({length:1009}),quiet=play({pressure:190})
 assert.ok(base.hz>228&&base.hz<241)
 assert.ok(shorter.hz>base.hz+3)
 assert.ok(base.air>.03&&base.gap>.1&&base.pressure>350)
 assert.ok(base.m[3]<3.23&&quiet.m[3]>base.m[3])
 assert.ok(quiet.pressure<base.pressure*.2&&quiet.rms<base.rms*.1)
})
test('All calibrated settings actually speak through the browser ABI',()=>{
 const v=instrument()
 const cents=[]
 for(let st=0;st<3;st++)for(let n=52;n<=82;n++){
    live(v,'bb',{...fromMap(n,st,1),motion:.59,air:.9,vibrato:.077},221+st*314+n)
    const m=sustain(v,.381)
    const error=1200*Math.log2(m.hz/noteHz(n))
    if(!(Math.abs(error)<32))console.log(st,n,m.hz,error)
    cents.push(Math.abs(error))
    assert.equal(m.m[22],0)
    assert.ok(m.rms>.003&&m.peak<=.751&&m.pressure>60)
 }
 assert.ok(Math.max(...cents)<32,'largest pitch error '+Math.max(...cents))
})
test('Legato, note release, re-inhalation and immediate reset',()=>{
 const v=instrument()
 live(v,'bb',{...fromMap(68,0,1),pressure:0,attack:80,release:280})
 const on=(n,first=false)=>v.event({type:'pose',values:fromMap(n,0,1),initial:first,touch:n})
 on(68,true);const a=sustain(v,.56)
 on(57);const b=sustain(v,.62)
 assert.ok(Math.abs(a.hz/noteHz(68)-1)<.02&&Math.abs(b.hz/noteHz(57)-1)<.02)
 v.event({type:'pose',values:{pressure:0},touch:0})
 assert.ok(stats(stream(v,2100)).rms>.004)
 const c=sustain(v,1.)
 assert.ok(c.m[13]<15)
 v.event({type:'pose',values:{inhale:.9},touch:-2})
 const d=sustain(v,.8)
 assert.ok(d.m[3]>b.m[3]+.4&&d.rms>.0001)
 v.event({type:'silence'})
 stream(v,780)
 assert.equal(stats(stream(v,1024)).peak,0)
})
test('Generated stereo WAV uses interleaved 24-bit PCM',async()=>{
 const v=new DataView(await wav([new Float32Array([1,-1,0,.5])],48000).arrayBuffer())
 assert.equal(v.byteLength,56)
 assert.equal(v.getUint32(24,true),48000)
 assert.equal(v.getUint16(22,true),2)
 assert.equal(v.getUint16(34,true),24)
 assert.equal(v.getUint32(40,true),12)
 assert.equal(v.getUint8(46),127)
 assert.equal(v.getUint8(49),128)
})
