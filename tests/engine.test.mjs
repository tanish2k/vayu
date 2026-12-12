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

// Fixed historical geometry. These two regressions check the original
// two-volume player independently of the instrument selected at startup.
const simpleTube={length:1053,radius:6.15,cup:2.26,throat:2.46,neck:4.71,mouth:33,tongue:.70,hz:249,gap:.107,lean:1.11,width:7.69,thick:2.405,quality:2.99,weight:1.147,asym:.147,glottis:85,tissue:0,airway:0,arch:0,depth:4,pivot:1,contact:1,stretch:1,room:.36,gain:2.45,air:1.03,motion:.86,vibrato:.134}
test('Lumped tract keeps the Rohrer relation separate from recoil and effort',()=>{
 const k=160+keys.length
 const probe=(p={})=>{
   const v=instrument()
   live(v,'line',{...simpleTube,pressure:0,inhale:.78,capacity:5,air:0,motion:0,vibrato:0,...p})
   const out=sustain(v,.65).m
   assert.ok(Math.abs(out[k+4]+out[k+5]-out[k+6])<.001)
   return out
 }
 const open=probe(),narrow=probe({glottis:18})
 assert.ok(open[k+7]>narrow[k+7]&&open[k+6]<-300&&open[3]>narrow[3])
 for(const [m,area] of [[open,85],[narrow,18]]){
   // At steady intake, suction should equal the two resistive drops.
   const q=m[k+7],drop=248*q+(286+.588*(1000/(area+22))**2)*q*q
   assert.ok(Math.abs(drop+m[k+6])<1)
 }
 assert.ok(open[k+4]>500&&open[k+5]<-900)
 const opposed=probe({pressure:1800,inhale:0})
 const relaxed=probe({pressure:1800,inhale:0,balance:0})
 assert.ok(Math.abs(opposed[k+6]-1800)<10)
 assert.ok(relaxed[k+6]-opposed[k+6]>500&&relaxed[k+5]>opposed[k+5])
 assert.ok(probe({inhale:0,pressure:0,capacity:2})[3]<=2)
})
test('Air is finite even if a key stays held. Inhaling can restart the note.',()=>{
 const v=instrument()
 live(v,'line',{...simpleTube,pressure:3400,motion:0,vibrato:0,capacity:1.5})
 const a=sustain(v,1.2)
 assert.ok(a.m[3]<1.45&&a.hz>210)
 stream(v,48000*15)
 const b=sustain(v,.085)
 assert.ok(b.m[3]<.13&&b.m[0]<360&&b.rms<.002)
 v.event({type:'pose',values:{inhale:1,pressure:0},touch:-2})
 const c=sustain(v,1.22)
 assert.ok(c.m[3]>1.1&&c.m[3]<=1.5)
 v.event({type:'pose',values:{inhale:0,pressure:2350},initial:true,touch:-1})
 const d=sustain(v,.58)
 assert.ok(d.hz>210&&d.rms>.035&&d.m[3]<c.m[3]+.015)
})

test('Intake through the branching airway responds to glottis and soft palate',()=>{
 const k=160+keys.length
 function probe(p){
   const v=instrument()
   live(v,'line',{airway:1,tissue:1,pressure:0,inhale:.78,capacity:5,air:0,motion:0,vibrato:0,...p})
   const r=sustain(v,.65)
   const m=r.m
   assert.equal(m[22],0)
   assert.ok(m[1]<-15&&m[k+6]<-500)
   assert.ok(Math.abs(m[k+7]+m[29])<.002,'smoothed inspiration agrees with signed flow')
   assert.ok(Math.abs(m[k+4]+m[k+5]-m[k+6])<.002)
   return m
 }
 const both=probe({nasal:.24}),mouth=probe({nasal:0}),nose=probe({nasal:1}),small=probe({nasal:.24,drawArea:32})
 assert.ok(both[k+7]>mouth[k+7]&&both[k+7]>nose[k+7])
 assert.ok(both[3]>4.0&&small[3]<3.7)
 assert.ok(both[k+7]>2*small[k+7]&&Math.abs(both[k+6]-small[k+6])<.01)
})
test('A tight lip seal can retain pressure after oscillation stops. Continued leakage drains it.',()=>{
 const v=instrument()
 live(v,'line',{pressure:3400,motion:0,vibrato:0,capacity:1.5})
 const a=sustain(v,1.2)
 assert.ok(a.m[3]<1.45&&a.hz>210)
 stream(v,48000*15)
 const b=sustain(v,.085)
 assert.ok(b.m[3]<.07&&b.m[0]<600&&b.rms<.0001&&b.m[4]<.004)
 stream(v,48000*9)
 const end=sustain(v,.085)
 assert.ok(end.m[3]<b.m[3]&&end.m[0]<360&&end.rms<.0001)
 v.event({type:'pose',values:{inhale:1,pressure:0},touch:-2})
 const c=sustain(v,1.22)
 assert.ok(c.m[3]>1.1&&c.m[3]<=1.5)
 v.event({type:'pose',values:{inhale:0,pressure:2350},initial:true,touch:-1})
 const d=sustain(v,.58)
 assert.ok(d.hz>210&&d.rms>.035&&d.m[3]<c.m[3]+.015&&d.m[22]===0)
})

test('The airway sensors preserve the audio and the pressure and flow directions',()=>{
 function render(show){
   const v=instrument()
   v.event({type:'inspect',value:show})
   v.event({type:'take',piece:pieces.find(e=>e.id==='threshold')})
   const b=222+keys.length, draw=[],sustain=[]
   const y=stream(v,174000,128,(m,j)=>{
     assert.ok(m.length>=b+24+249)
     assert.ok(m.every(Number.isFinite))
     assert.equal(m[22],0)
     assert.equal(m[b],1)
     if(j>16500&&j<32000)draw.push(m.slice(b))
     if(j>148000)sustain.push(m.slice(b))
   })
   const avg=(a,k)=>a.reduce((total,v)=>total+v[k],0)/a.length
   const P=24,U=P+83,A=U+83
   assert.ok(avg(draw,1)>126)
   assert.ok(avg(draw,5)>18)
   assert.ok(avg(draw,P+37)<-40)
   assert.ok(avg(draw,6)>.16&&avg(draw,7)<-.2&&avg(draw,8)>.54)
   for(const k of [59,71])assert.ok(avg(draw,U+k)>.065)
   for(const frame of draw){
     for(let i=0;i<83;i++)assert.ok(frame[A+i]>0)
     assert.ok(frame[A+61]<frame[A+73])
     assert.ok(frame[A+55]>frame[A+59])
   }
   assert.ok(avg(sustain,P+51)>680)
   assert.ok(avg(sustain,6)<.001)
   assert.ok(avg(sustain,8)<0)
   return y
 }
 const without=render(0),withSensors=render(2)
 assert.ok(without.every((x,i)=>x===withSensors[i]))
})

test('Compression at the rim changes the moving patch. Grip can also be isolated.',()=>{
 const run=(rimForce,grip=1,rimWidth=3.15)=>{
   const v=instrument()
   live(v,'line',{pressure:0,rimForce,grip,rimWidth,motion:0,vibrato:0})
   stream(v,4800)
   v.event({type:'pose',values:{pressure:2190},initial:true,touch:-1})
   const force=[],x=[],gap=[],hz=[]
   const y=stream(v,34400,128,(m,j)=>{
     if(j<26800)return
     const b=170+keys.length
     force.push(m[b]);x.push(m[b+1]);gap.push(m[b+6]);hz.push(m[b+9])
     assert.equal(m[22],0)
   })
   return {y,x:median(x),f:median(force),hz:median(hz),gap:median(gap)}
 }
 const low=run(5),high=run(18),broad=run(18,1,5.2)
 assert.ok(Math.abs(low.f-5)<.15&&Math.abs(high.f-18)<.15)
 assert.ok(high.x>low.x+.7&&broad.x<high.x)
 assert.ok(high.hz>low.hz+5&&low.gap>high.gap+.03)
 const a=run(5,0),b=run(18,0)
 assert.ok(a.y.every((x,i)=>x===b.y[i]))
})
test('A short physical tap has a different result with a slow breath',()=>{
 const tap=props=>{
   const v=instrument()
   live(v,'line',{pressure:0,...props})
   v.event({type:'pose',values:{pressure:2190},initial:true,touch:-1})
   stream(v,3900)
   v.event({type:'pose',values:{pressure:0},touch:0})
   const y=stream(v,69700)
   assert.ok(v.read()[13]<2)
   assert.equal(v.read()[22],0)
   return stats(y).peak
 }
 const air=tap({leadIn:288,attack:465,release:1220,shaping:.978,tonguing:.114,voiceOn:.92,letGo:.62,taper:.67})
 const direct=tap({leadIn:0,attack:32,release:143,shaping:.376,tonguing:.72,voiceOn:.27,letGo:.41,taper:.32})
 assert.ok(direct>.04&&air<direct*.19)
})
