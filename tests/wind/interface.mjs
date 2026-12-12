import test from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,trumpet,pair,cylinder,natural,slit,foldedTrumpet,rate,gauges,probe,passages,openingsAt,regionLengths,travelling,dx} from '../../build/wind.mjs'

test('separate resonators accept human gestures without a browser',async()=>{
 const horn=await Simulation.create()
 const tube=await Simulation.create({strategy:pair(natural,cylinder())})
 horn.motor({effort:.54});tube.motor({effort:.415})
 const h=horn.render(36000),t=tube.render(36000)
 assert.equal(horn.telemetry.data.sensors.length,gauges.count)
 assert.ok(Math.abs(h.state.frequency-349)<2)
 assert.ok(Math.abs(t.state.frequency-234)<5)
 assert.ok(t.state.pressure<h.state.pressure)
 assert.equal(t.state.instrument,0)
 assert.equal(h.state.instrument,1)
 for(const q of [h,t]){
    assert.ok(q.left.every(x=>Math.abs(x)<1))
    assert.ok(q.state.areas[38]>0)
 }
})
test('folded path, all eight routes and all three slides',()=>{
 const g=foldedTrumpet(trumpet.base)
 for(let i=0;i<8;i++){
    const valves=[i&1,i>>1&1,i>>2&1]
    const q=g.path(valves)
    let len=0
    for(let j=1;j<q.length;j++){
       const d=Math.hypot(...q[j].map((v,k)=>v-q[j-1][k]))
       assert.ok(d>0)
       len+=d
    }
    const l=g.depth+1351.6+175.8*valves[0]+88.5*valves[1]+285.55*valves[2]
    assert.ok(Math.abs(l-len)<1e-6)
    assert.equal(q[0][0],0)
    assert.equal(q.at(-1)[0],546)
 }
})
test('lip opening, wall displacement, power and branch conservation',async()=>{
 const s=await Simulation.create({slow:true,automatic:false})
 s.motor({effort:.52})
 let motion=0,contact=0
 for(let k=0;k<430;k++){
    if(k===128)s.motor({valves:[1,1,1]})
    if(k===232)s.motor({valves:[0,.52,1]})
    if(k===283)s.motor({seal:1})
    if(k===301)s.motor({seal:0})
    const {state:x}=s.render(160)
    if(!x.open)contact++
    const v=slit(x)
    let area=0
    for(let j=0;j<240;j++){
       const z=(j+.5)*x.width/240-v.radius
       area+=v.opening(z)*x.width/240
    }
    motion=Math.max(motion,v.gap)
    assert.ok(Math.abs(area-x.open)<.0001)
    assert.ok(Math.abs(x.jet+x.sweep-x.mouthOut)<1.e-6)
    assert.ok(Math.abs(x.mouthOut-x.storage-x.through)<1.e-6)
    assert.ok(Math.abs(x.portPower-x.jetPower-x.tissuePower)<1.e-5)
    for(let j=2;j>=0;j--){
       const b=x.branches,h=j*80
       assert.ok(Math.abs(x.commonFlow[2*j]-b[h+68]-b[h+69])<.00001)
       assert.ok(Math.abs(x.portOut[j*2]+x.portOut[j*2+1]-x.commonFlow[2*j+1])<.00001)
    }
 }
 assert.ok(contact>5&&motion>.25)
})
test('rendering and telemetry are independent of graphics cadence',async()=>{
 const a=await Simulation.create({seed:8445,slow:false})
 const b=await Simulation.create({seed:8445,slow:true})
 for(const s of [a,b])s.motor({effort:.46})
 const whole=a.render(24000)
 const slices=[]
 for(let k=0;k<75;k++)slices.push(...b.render(320).left)
 assert.ok(whole.left.every((x,k)=>x===slices[k]))
})

test('a probe follows both piston routes, through travel, slide and return',async()=>{
 const g=foldedTrumpet(trumpet.base),lens=regionLengths(g)
 const sim=await Simulation.create({automatic:false})
 const pos=[0,.5,1]
 const check=(x,y,tolerance=1e-5)=>assert.ok(Math.abs(x-y)<tolerance, x+' vs '+y)
 for(const slide of [0,14,-4]){
    sim.motor({effort:.49,valves:pos,slide})
    const {state:s}=sim.render(34320)
    check(s.delay*dx+dx*g.entrance,lens.lead+slide*2,.0001)
    check((s.post+160)*dx,lens.rear,.0001)
    const p=passages(g,s)
    assert.deepEqual(p.map(q=>q.index),[2,2,2,1,1,1,0,0])
    for(const q of p){
       const {leg,index,opening}=q
       const z=lens.pistons[index][leg]
       const v=probe(g,s,{leg,index,mm:.6*z})
       check(v.opening,opening)
       assert.ok(Number.isFinite(v.pressure)&&Number.isFinite(v.flow))
       if(leg==='link')continue
       const target=openingsAt(pos[index],trumpet.base.portSpan)[+(leg==='loop')]
       check(opening,target,1e-4)
       if(!target){
         check(q.inlet,0);check(q.outlet,0)
       }
    }
    const v=probe(g,s,{leg:'rear',mm:lens.rear*.94})
    assert.ok(Number.isFinite(v.flow)&&Math.abs(v.flow)>1e-6)
    check(probe(g,s,{leg:'rear',mm:lens.rear}).flow,s.flux)
    const a=probe(g,s,{leg:'lead',mm:320})
    const w=travelling(a.pressure,a.flow,trumpet.base.radius)
    check(w.forward+w.backward,a.pressure)
 }
})

test('slow view stretches a measured stroke while the audio stream remains identical',async()=>{
 const real=await Simulation.create({automatic:false,seed:1}),slow=await Simulation.create({automatic:false,seed:1})
 for(const r of [real,slow]){r.motor({effort:.48});r.render(17600)}
 slow.motion(true)
 let travel=0,lag=0,tip=0
 for(let j=0;j<202;j++){
    if(j===20)for(const r of [real,slow])r.motor({valves:[0,1,0]})
    if(j===86)for(const r of [real,slow])r.motor({seal:1})
    if(j===148)for(const r of [real,slow])r.motor({seal:0,valves:[0,0,0]})
    const one=real.render(128),other=slow.render(128)
    for(const channel of ['left','right'])assert.deepEqual(one[channel],other[channel])
    const s=other.state
    if(s.transient===2&&s.press[1]>.2&&s.press[1]<.8)travel++
    if(s.transient===8&&s.articulation>.25&&s.articulation<.86)tip++
    if(s.transient===2&&s.press[1]>.28&&s.press[1]<.71){
       assert.ok(one.state.press[1]>.99)
       assert.ok(Math.abs(s.lag-(j-19)*128*.875/rate)<.001)
    }
    lag=Math.max(lag,s.lag)
 }
 assert.ok(lag>.07&&lag<.172)
 assert.ok(travel>=9&&tip>=8)
})

test('a warm restart preserves the first sample and every gesture across quantum boundaries',async()=>{
 const {Score}=await import('../../build/wind.mjs')
 const sc=new Score('Boundary study',7253)
   .at(0,{effort:.34})
   .at(.00002,{valves:[0,0,1]})
   .to(.23137,{effort:.5})
   .at(.359361,{valves:[0,1,0]})
   .at(.432,{seal:1}).at(.4785,{seal:0})
   .to(.69693,{effort:.293})
   .at(.7207,{effort:0}).finish(1.8729)
 const a=await Simulation.create({seed:22})
 const b=await Simulation.create({seed:42})
 b.motor({effort:.85})
 b.render(42189)
 const p=await Simulation.create({seed:99})
 // A live session fades its outgoing sound for 480 frames. An unused
 // engine starts directly at frame zero.
 for(const s of [a,b,p])s.play(sc)
 const length=sc.duration
 const cold=a.render(length),hot=b.render(length+480)
 const left=new Float32Array(length),right=new Float32Array(length)
 let gap=0
 for(let i=0;i<length;){
    const n=Math.min(1+(17*i+51)%319,length-i)
    const chunk=p.render(n)
    left.set(chunk.left,i);right.set(chunk.right,i)
    i+=n
 }
 for(const c of ['left','right']){
   for(let i=0;i<length;i++){
      const u=cold[c][i]
      gap=Math.max(gap,Math.abs(u-hot[c][i+480]),Math.abs(u-(c==='left'?left:right)[i]))
   }
 }
 assert.equal(gap,0)
 for(const s of [a,b,p]){
    assert.equal(s.time,sc.duration/rate)
    assert.equal(s.session.ended,true)
 }
})

test('24-bit export preserves timing, level, valve movement and the take’s automatic breath',async()=>{
 const {Score,compile,wave}=await import('../../build/wind.mjs')
 const score=new Score('Wave',839,{tension:.25})
    .at(.092,{inhale:.47})
    .at(.24,{inhale:0})
    .at(.31,{effort:.34})
    .at(.55,{valves:[1,0,0]})
    .at(.701,{effort:0}).finish(1.748)
 const module=await compile()
 const reader=new DataView(wave(module,score))
 assert.equal(reader.getUint16(22,true),2)
 assert.equal(reader.getUint16(34,true),24)
 assert.equal(reader.getUint32(24,true),rate)
 assert.equal(reader.getUint32(40,true),6*score.duration)
 const sim=new Simulation(module,{automatic:false})
 sim.play(score)
 const {left,right}=sim.render(score.duration)
 const sample=p=>((reader.getUint16(p,true)|reader.getInt8(p+2)<<16)/8388607)
 let diff=0,peak=0
 for(let i=0;i<left.length;i++){
   peak=Math.max(peak,Math.abs(left[i]))
   diff=Math.max(diff,Math.abs(left[i]-sample(44+i*6)),Math.abs(right[i]-sample(47+i*6)))
 }
 assert.ok(peak>.01)
 assert.ok(diff<6e-8)
})

test('integrated measurements and point probes agree with the sample stream',async()=>{
 const {BoreTrace,meterAt,points}=await import('../../build/wind.mjs')
 const s=await Simulation.create({seed:7205})
 const compare=await Simulation.create({seed:7205})
 const g=foldedTrumpet(trumpet.base)
 const path=new BoreTrace(g)
 s.monitor(true)
 for(const a of [s,compare])a.motor({effort:.462,valves:[1,0,1]})
 const clip=s.render(43601)
 assert.deepEqual(clip.left,compare.render(43601).left)
 const v=s.state
 assert.equal(v.meters.length,5*points.count)
 path.follow(v)
 assert.ok(Math.abs(path.extent-g.total-461.35)<1.e-4)
 assert.ok(path.segments.map(b=>b.leg).join(' ')==='cup lead loop link direct link loop rear')
 const p=path.at(path.extent)
 assert.equal(p.leg,'rear')
 assert.equal(path.read(v,path.extent).flow,v.flux)
 assert.ok(path.read(v,path.extent).meter.rmsFlow>.1)
 for(let j=0;j<points.count;j++){
    const m=meterAt(v,0,j)
    assert.ok(Math.abs(m.covariance)<=m.rmsPressure*m.rmsFlow*1.000001+.000001)
    assert.ok(Number.isFinite(m.pressure+m.flow))
 }
 for(const b of path.segments){
    const x=b.offset+.5*b.span
    const q=path.read(v,x)
    assert.ok(q.meter.rmsPressure>.01)
    assert.ok(q.opening>.99)
    assert.ok(path.point(v,path.at(x)).every(Number.isFinite))
 }
 for(const i of [0,1,2]){
    path.follow(v,i===1?'loop':'direct',i)
    const q=path.read(v,path.extent*.5)
    assert.ok(q.opening<.001&&Math.abs(q.meter.flow)<.0001)
 }
 s.motor({valves:[.5,.5,.5]})
 s.render(4995);path.follow(v)
 assert.equal(path.split,true)
 s.monitor(false)
 s.render(20);assert.equal(s.state.meters,undefined)
 const tube=await Simulation.create({strategy:pair(natural,cylinder())})
 tube.motor({effort:.375})
 const human=tube.render(24000).state
 assert.ok(human.thorax>2&&human.muscle>0&&human.wall.some(a=>a!==0))
})

test('paired nasal ducts, opening drops and shunt currents',async()=>{
 const {across,sinusAt,points,throatAt}=await import('../../build/wind.mjs')
 const m=await Simulation.create({automatic:false}),clean=await Simulation.create({automatic:false})
 m.monitor(true)
 const run=(h,n)=>{
   for(const a of [m,clean])a.motor(h)
   const {state:s,left}=m.render(n)
   assert.deepEqual(left,clean.render(n).left)
   assert.equal(s.meters.length,points.count*5)
   return s
 }
 const s=run({effort:.5},21840)
 const nose=s.areas.slice(52)
 // Do not collapse the two airways when the velum seals them off.
 assert.equal(s.palate,0)
 assert.equal(s.nasal,0)
 assert.ok(nose.every(v=>v>20))
 assert.equal(s.areas[52],289)
 assert.equal(s.areas[58],83)
 for(let j=0;j<12;j++){
   const sum=[170,120,71,91,139,148,156,141,113,115,131,233][j]
   assert.ok(Math.abs(s.areas[59+j]+s.areas[71+j]-sum)<1e-5)
 }
 const jet=across(s,'slit')
 assert.equal(jet.pressure,s.mouthPhase-s.cupPhase)
 assert.equal(jet.flow,s.jet)
 assert.ok(jet.meter.rmsPressure>500&&jet.meter.rmsFlow>.01)
 assert.ok(Math.abs(jet.flow+s.sweep-s.storage-s.through)<.000001)
 assert.equal(across(s,'velum').flow,0)
 assert.equal(throatAt(s,24).area,s.throat)
 for(const [channel,j] of [['glottis',24],['tip',49]]){
    const tap=across(s,channel)
    assert.equal(tap.pressure,s.tract[j-1]-s.tract[j])
    assert.equal(tap.flow,s.speed[j])
    assert.equal(tap.area,j===24?s.throat:s.areas[j])
    assert.ok(tap.meter.flow>.01&&tap.meter.rmsPressure>0)
    assert.ok(Math.abs(tap.meter.flow-s.meters[j*5+1])<1.e-6)
 }
 run({effort:0,inhale:.85},17706)
 assert.deepEqual(s.areas.slice(52),nose)
 assert.ok(s.nostrils[0]>.1&&s.nostrils[1]>.1)
 assert.ok(across(s,'velum').meter.flow>.1)
 assert.ok(across(s,'corner').meter.flow<-.1)
 assert.ok(across(s,'glottis').meter.flow<-.1)
 assert.ok(across(s,'tip').meter.flow<-.1)
 assert.ok(sinusesReady())
 function sinusesReady(){
    return [654,989,678,534].every((expected,i)=>{
      const a=sinusAt(s,i)
      return Math.abs(a.frequency/expected-1)<.011&&a.pressure===s.sinus[i*2]&&
        a.flow===s.sinus[2*i+1]&&a.meter.rmsPressure>1&&a.meter.rmsFlow>0
    })
 }
 run({inhale:0,effort:.42},29704)
 assert.deepEqual(s.areas.slice(52),nose)
 assert.equal(s.nasal,0)
 assert.ok(s.sinus.every(p=>p===0))
})

test('path station numbers do not bleed between the two nasal branches',async()=>{
 const {AirwayTrace,sectionLength}=await import('../../build/wind.mjs')
 const m=await Simulation.create({seed:1})
 m.motor({inhale:.83})
 const s=m.render(10526).state
 const line=new AirwayTrace()
 for(const name of ['air','left','right','bronchi']){
    line.follow(s,name)
    const seq=name==='air'?[[14,51]]:name==='bronchi'?[[0,13]]:[name==='left'?[59,70]:[71,82],[52,58]]
    let length=0
    for(const [first,last] of seq)for(let j=first;j<=last;j++){
       const x=line.distance(j),pt=line.at(x),a=line.read(x)
       assert.ok(Math.abs(j-pt.site)<1.e-6)
       assert.ok(Math.abs(a.pressure-s.tract[j])<1.e-6)
       assert.ok(Math.abs(a.flow-s.speed[j])<1.e-6)
       length+=sectionLength(s,j)
    }
    assert.ok(Math.abs(length-line.span)<1.e-7)
    if(name==='air')assert.ok(Math.abs(line.read(120).area-s.throat)<.001)
    if(name==='right'||name==='left'){
       assert.equal(length,114)
       assert.equal(line.at(71.999).site,name==='left'?70:82)
       assert.equal(line.at(72).site,52)
       assert.equal(line.at(114).site,58)
       assert.throws(()=>line.distance(name==='left'?71:59),RangeError)
    }
 }
})

test('both sides of all eighteen openings share measured flow and retain independent pressures',async()=>{
  const {bypass,valveWindows,lensPoint,uncovered,loopStation}=await import('../../build/wind.mjs')
  const g=foldedTrumpet(trumpet.base)
  const sim=await Simulation.create({automatic:false,seed:90857})
  sim.monitor(true)
  const {radius}=trumpet.base
  const peak=[0,0,0]
  let splits=0
  for(const x of [0,.47,.5,.53,1,0]){
     sim.motor({effort:.5,valves:[x,x,x]})
     const s=sim.render(x===0||x===1?17511:4800).state
     for(const r of g.routes){
        const q=valveWindows(r,s)
        assert.equal(q.length,6)
        const {start,stop}=bypass(r)
        assert.deepEqual([loopStation(r,start,'before'),loopStation(r,start),
                          loopStation(r,stop,'before'),loopStation(r,stop)],[4,5,26,27])
        for(const u of q){
           if(u.opening===0)assert.equal(Math.abs(u.flow),0)
           if(u.opening>0&&u.opening<1)splits++
           const index=r.index,mm=u.station,leg=u.leg
           const a=probe(g,s,{leg,index,mm,face:'before'})
           const b=probe(g,s,{leg,index,mm,face:'after'})
           assert.ok(Math.abs(a.flow-u.flow)<1.e-6&&Math.abs(b.flow-u.flow)<1.e-6)
           if(u.id.startsWith('slide')){
              assert.ok(Math.abs(a.pressure-u.upstream)<.001)
              assert.ok(Math.abs(b.pressure-u.downstream)<.001)
              assert.equal(a.meter.flow,b.meter.flow)
              assert.equal(a.meter.rmsFlow,b.meter.rmsFlow)
              if(u.opening>.99)assert.ok(Math.abs(a.pressure-b.pressure)<.001)
              if(u.opening>.01&&u.opening<.92)peak[index]=Math.max(peak[index],Math.abs(u.pressureDrop))
           }
           const area=uncovered(radius,u.shift)
           assert.ok(Math.abs(u.opening*Math.PI*radius*radius-area)<.001)
           if(!area)continue
           let poly=0,last=lensPoint(0,radius,u.shift)
           for(let j=1;j<=256;j++){
              const [a,b]=lensPoint(2*Math.PI*j/256,radius,u.shift)
              assert.ok(Math.hypot(a,b)<=radius+.00001&&Math.hypot(a,b-u.shift)<=radius+.00001)
              poly+=(last[0]*b-last[1]*a)*.5
              last=[a,b]
           }
           assert.ok(Math.abs(poly-area)<.011)
        }
     }
  }
  assert.ok(splits>=54&&peak.every(k=>k>.01))
})

test('releasing pressure does not command a breath when flow reverses',async()=>{
 const s=await Simulation.create({automatic:false})
 s.motor({effort:.86,tension:.74})
 s.render(15876)
 s.motor({effort:.22,tension:.09})
 const a=s.render(1764).state
 assert.ok(a.reversed>1)
 assert.ok(a.lungFlow<0)
 assert.equal(a.inhale,0)
 assert.equal(a.inspiration,0)
 assert.ok(a.coupling>.999)
 s.motor({inhale:1})
 const b=s.render(11520).state
 assert.ok(b.lungFlow<0&&b.inspiration>.1)
 assert.ok(b.inhale>.95)
 assert.ok(b.coupling<.002&&b.vent<0)
})
