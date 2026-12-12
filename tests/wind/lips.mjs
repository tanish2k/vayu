import test from 'node:test'
import assert from 'node:assert/strict'
import {lipResponse,Simulation} from '../../build/wind.mjs'

test('free lip response has unity static gain and the expected resonant gain',()=>{
  for(const q of [1,2.3,4.7,9]){
    const s={tension:323,lipQuality:q,lipAsymmetry:0,lipStretch:1.1}
    const f=s.tension*s.lipStretch
    assert.equal(lipResponse(s,0),1)
    assert.ok(Math.abs(lipResponse(s,f)-q)<1.e-11)
    assert.ok(Math.abs(lipResponse(s,f*.6,.6)-q)<1.e-11)
    assert.ok(lipResponse(s,20*f)<.003)
    s.lipAsymmetry=.255
    assert.ok(Math.abs(lipResponse(s,0)-1)<1.e-11)
    if(q>=2)assert.ok(lipResponse(s,f)<q)
  }
})

test('the transverse diagnostic uses current lip properties',async()=>{
   const sim=await Simulation.create()
   sim.motor({effort:.42})
   const {state:s}=sim.render(35840)
   assert.ok(s.lipQuality>.5&&s.lipStretch>.3&&s.lipAsymmetry>=0)
   assert.ok(s.frequency>200)
   for(let i=-12;i<=12;i++)assert.ok(lipResponse(s,s.frequency,2**(i/12))>0)
})
