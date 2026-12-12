import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {RadiationMap,Simulation,natural,cylinder,pair} from '../../build/wind.mjs'

const url=new URL('../../engine/bell/field.gz',import.meta.url)
const js=()=>new RadiationMap(Uint8Array.from(gunzipSync(readFileSync(url))).buffer,1)

test('observations are local to the measured load and to a single player',async()=>{
  const horn=await Simulation.create()
  const tube=await Simulation.create({strategy:pair(natural,cylinder())})
  const [a,b]=await Promise.all([RadiationMap.open(),RadiationMap.open()])
  assert.equal(a.disk(),null)
  horn.motor({effort:.42})
  tube.motor({effort:.32})
  assert.ok(a.update(horn.render(19000).state))
  assert.ok(b.update(horn.state))
  const peak=a.disk().flow
  assert.notEqual(peak,0)
  assert.ok(!b.update(tube.render(21600).state))
  assert.equal(b.disk(),null)
  assert.ok(b.pressure.every(x=>x===0))
  assert.equal(a.disk().flow,peak)
  for(let i=0;i<a.width;i++)assert.ok(Math.abs(a.column(a.position(i))-i)<1.e-10)
  assert.equal(a.at(0,62),null)
  assert.equal(a.at(0,-1),null)
  assert.equal(a.at(a.z0-.1,0),null)
  assert.equal(a.at(a.far+.1,0),null)
  assert.equal(a.at(0,0).radial,0)
  assert.ok(a.at(a.far,0))
  assert.ok(a.at(0,a.radius(0)))
})

test('reduced radiation field agrees with pressure and flux during valve transit',async()=>{
 const field=await RadiationMap.open(),portable=js()
 const horn=await Simulation.create({slow:true})
 horn.motor({effort:.625})
 horn.render(24000)
 let p=0,u=0,dp=0,du=0,sign=0,ref=0,delta=0,work=0
 for(let i=0;i<500;i++){
   if(i===201)horn.motor({valves:[.65,1,0]})
   if(i===249)horn.motor({valves:[1,1,0]})
   const {state:s}=horn.render(48)
   assert.ok(field.update(s))
   const disk=field.disk()
   dp+=(disk.pressure-s.bellPressure)**2;du+=(disk.flow-s.flux)**2
   p+=s.bellPressure**2;u+=s.flux**2
   sign+=Math.sign(disk.flow)
   work+=disk.power
   if(i%24===0){
     portable.update(s)
     for(const k of ['pressure','axial','outward']){
        const z=k==='pressure'?1:field.densitySpeed
        const a=portable[k],b=field[k]
        for(let j=0;j<a.length;j++){
           ref+=(z*a[j])**2
           delta+=(z*(a[j]-b[j]))**2
        }
     }
   }
 }
 assert.ok(Math.abs(sign)<420&&work>0)
 assert.ok(p>0&&u>0)
 assert.ok(Math.sqrt(dp/p)<.00015)
 assert.ok(Math.sqrt(du/u)<.00015)
 assert.ok(Math.sqrt(delta/ref)<.000002)
})

test('annular integration handles uniform and linear products',async()=>{
 const map=await RadiationMap.open()
 map.update({radiator:1,incident:new Float32Array(448)})
 const R=map.radius(0)
 const area=Math.PI*(R*.001)**2
 for(let j=0;j<map.height;j++){
   const k=j*map.width+map.up
   map.pressure[k]=3+2*map.fraction(j)
   map.axial[k]=2-map.fraction(j)
 }
 const q=map.disk()
 assert.ok(Math.abs(q.pressure-13/3)<1.e-6)
 assert.ok(Math.abs(q.flow/area*.001-4/3)<1.e-6)
 assert.ok(Math.abs(q.power/area-17/3)<1.e-6)
})

test('the last six milliseconds follow the 96 kHz wave, including during an attack',async()=>{
  const horn=await Simulation.create({automatic:false})
  horn.motor({effort:.52})
  horn.render(3800)
  const field=await RadiationMap.open()
  const history=[]
  for(let j=0;j<=24;j++){
     if(j)horn.render(12)
     assert.ok(field.update(horn.state))
     history.push(field.at(-18.79,11.6))
  }
  const past=field.history(horn.state,-18.79,11.6)
  assert.equal(past.rate,96000)
  assert.equal(past.pressure.length,577)
  for(let i=0;i<=24;i++){
     field.update(horn.state,(24-i)*24)
     const x=field.at(-18.79,11.6)
     for(const k in x){
       assert.equal(x[k],history[i][k])
       assert.ok(Math.abs(x[k]-past[k][24*i])<(k==='pressure'?.002:.00002))
     }
  }
  assert.equal(field.history(horn.state,90,44),null)
  assert.ok(!field.update(horn.state,577))
})
