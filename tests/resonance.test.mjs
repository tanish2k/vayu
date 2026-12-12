import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {instrument,keys,defaults,patches,measure,cupSurface,cupDepth,pipeSurface,hornMin} from '../scripts/kit.mjs'
const file=name=>JSON.parse(readFileSync(name))
const ref=file('docs/results/bore.json')
const response=(p,bank)=>measure(instrument().e,Float64Array.from(keys,k=>p[k]??defaults[k]),bank)
test('the impedance display resolves a measured family of resonance frequencies',()=>{
 // The native verification study uses a slightly shorter, untapered
 // record and a different frequency grid. The test checks the WASM port.
 for(let mask=0;mask<8;mask++){
   const {peaks}=response({...ref.bach_input,valve1:mask&1,valve2:(mask>>1)&1,valve3:mask>>2})
   const expected=ref.fitted.frequencies_Hz[mask]
   const error=expected.slice(0,9).map((f,j)=>Math.abs(peaks[j].hz-f))
   assert.ok(Math.max(...error)<.21,'mask '+mask+'  '+error)
 }
})
test('shaping the cup preserves its volume while changing depth and impedance',()=>{
 let last=Infinity
 const found=[]
 for(const curvature of [-.84,0,.84]){
   const pose={...defaults,...ref.bach_input,cup:1.445,rimRadius:8.35,throat:1.83,curvature}
   const knots=cupSurface(pose)
   const depth=cupDepth(pose)
   assert.ok(depth<last);last=depth
   let sum=0
   for(let j=0;j<12;j++){
     const a=knots[j],b=knots[j+1]
     sum+=Math.PI*(b.x-a.x)/3*(a.r*a.r+a.r*b.r+b.r*b.r)
   }
   assert.ok(Math.abs(sum-pose.cup*1000)<1e-7)
   assert.ok(Math.abs(knots.at(-1).x-depth-pose.neck)<1e-7)
   assert.ok(Math.abs(knots[2].r-pose.rimRadius)<1e-7)
   found.push(response(pose).peaks[8].hz)
 }
 assert.ok(Math.abs(found[0]-found[2])>.1)
})
test('dimensioned section starts with the shank and exposes the receiver gap',()=>{
 const p={...defaults,...ref.bach_input}
 const k=pipeSurface(p)
 assert.equal(k[0].r,p.b0)
 assert.equal(k.at(-1).x,p.length)
 assert.ok(Math.abs(k[4].x-k[3].x-p.receiver)<1e-7)
 assert.equal(k[3].r,k[4].r)
 assert.ok(k[4].r>k[5].r)
 assert.equal(hornMin(p),982)
})
test('straight tube peaks move with length without playing a note',()=>{
 const p=patches[0].body
 const a=response(p),b=response({...p,length:p.length*1.035})
 assert.ok(Math.abs(a.peaks[1].hz-232.4)<.3)
 assert.ok(a.peaks[1].hz-b.peaks[1].hz>6.)
})
