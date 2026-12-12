// Compare both original stereo worklet channels against regenerated
// audio. Keep the monitor level fixed. No microphone permission is used.
import {visit} from './look.mjs'
import {strict as assert} from 'node:assert'
await visit(async p=>{
 const wait=t=>p.waitForTimeout(t)
 const k=p.keyboard
 await p.evaluate(()=>vayu.engine.level(1))
 await p.locator('#skip').isVisible()
 await k.press('r')
 await p.mouse.click(20,30)
 await p.waitForFunction(()=>vayu.engine.ready)
 await wait(428)
 await p.evaluate(()=>{
    const a=vayu.engine
    window.original=[]
    window.copy=[]
    a.onSamples=chunk=>original.push(chunk)
    a.send({type:'listen',value:true})
    a.record()
 })
 await wait(101)
 await k.down('Shift')
 await wait(137)
 await k.up('Shift')
 await wait(146)
 await k.down('a')
 await wait(231)
 await k.down('j')
 await wait(132)
 await k.down('l')
 await wait(206)
 await k.up('j');await k.up('l')
 await k.down('Space')
 await wait(73)
 await k.up('Space')
 await wait(466)
 await k.up('a')
 await p.evaluate(()=>vayu.engine.record())
 await p.waitForFunction(()=>vayu.engine.last)
 await wait(1170)
 await p.evaluate(()=>vayu.engine.send({type:'listen',value:false}))
 await wait(98)
 await p.evaluate(()=>{
   const a=vayu.engine
   a.onSamples=chunk=>copy.push(chunk)
   a.send({type:'listen',value:true})
   a.play(a.last)
 })
 await p.waitForFunction(()=>!vayu.engine.replay)
 await p.evaluate(()=>vayu.engine.send({type:'listen',value:false}))
 await wait(112)
 const result=await p.evaluate(()=>{
    const a=vayu.engine
    const join=q=>{
       const frames=new Float32Array(q.reduce((s,a)=>s+a.length,0))
       let j=0
       for(const b of q){frames.set(b,j);j+=b.length}
       return frames
    }
    const u=join(original),v=join(copy)
    let diff=0,first=-1,last=-1,at=0,count=0
    const n=a.last.duration
    for(let j=960;j<960+2*n;j++){
       const d=Math.abs(u[j]-v[j])
       if(d>0){if(first===-1)first=j;last=j;count++}
       if(d>diff){diff=d;at=j}
    }
    return {n,src:u.length/2,dst:v.length/2,diff,first,last,at,count,timing:a.timing,events:a.last.moves.map(([n,m])=>[n,m.touch])}
 })
 console.log(JSON.stringify(result))
 assert.ok(result.src>=result.n+480&&result.dst>=result.n+480)
 assert.equal(result.count,0)
},{query:'test&live&skip',width:1270,height:728})
