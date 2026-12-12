import fs from 'node:fs'
import {performance} from 'node:perf_hooks'
const raw=fs.readFileSync('build/voice.wasm')
const m=await WebAssembly.instantiate(raw)
const e=m.instance.exports
e._initialize()
const keys=Array.from(fs.readFileSync('lib/Controls.def','utf8').matchAll(/PARAM\((\w+),/g),x=>x[1])
if(e.sizeOfPanel()!==keys.length)throw new Error('Wrong parameter count')
const v=new Float64Array(e.memory.buffer,e.sliders(),keys.length)
const audio=new Float32Array(e.memory.buffer,e.samples(),256)
const willow=JSON.parse(fs.readFileSync('data/willow.json','utf8'))
for (const [name,settings] of Object.entries({
 Straight:{pressure:2700,hz:232,gain:.27},
 Flared:{horn:1,pressure:2700,hz:232,gain:.27,length:1355,radius:5.825,cup:1.645,throat:1.752,neck:10.37},
 Willow:{...willow.body,...willow.notes[1][16]},
 Clarion:{...willow.body,...willow.notes[2][30]}
})){
 e.init(37)
 for(const [k,x] of Object.entries(settings))v[keys.indexOf(k)]=x
 if(process.env.BOWL){v[keys.indexOf('profileCup')]=1; v[keys.indexOf('lining')]=1;v[keys.indexOf('neck')]=5}
 if(process.env.FIELD)v[keys.indexOf('fieldModel')]=1
 if(process.env.AIRWAY){v[keys.indexOf('airway')]=1;v[keys.indexOf('glottis')]=32; e.inspect(1)}
 e.commit()
 const times=[]
 let max=0
 for(let i=0;i<6400;i++){
  const t=performance.now()
  e.render(128)
  if(i%8===0)e.snapshot()
  if(i>=400)times.push(performance.now()-t)
  for(const a of audio)max=Math.max(Math.abs(a),max)
 }
 const avg=times.reduce((a,b)=>a+b)/times.length
 times.sort((a,b)=>a-b)
 const snap=new Float32Array(e.memory.buffer,e.snapshot(),32)
 if(!(max>.005&&max<.8)||snap[22]!==0)throw new Error('Invalid audio')
 console.log(name,'peak',max.toFixed(4),'ms per block avg',avg.toFixed(4),'p99',times[5940].toFixed(4),'vs budget 2.667 ms,',Math.round(2.667/avg)+'x real time.')
}
