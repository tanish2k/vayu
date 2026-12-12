import {field} from '../app/field.ts'
import {readFileSync,writeFileSync} from 'node:fs'
import {nominal} from '../app/mesh.ts'
const {exports:engine}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('build/exterior.wasm')))
console.log('Heap',engine.memory.buffer.byteLength/1048576)
for(const size of process.argv.slice(2).map(Number)){
 const start=performance.now()
 const f=field(engine,nominal,size,+(process.env.TICKS||640),+(process.env.ORDER||0))
 const {info:stats,grid:g,L,sub,stride,waves,ticks}=f
 const time=Math.round(performance.now()-start)
 console.log(size+'mm',g.points.length,sub+'x',L+' modes',time+' ms',g.points[stats[10]].map(v=>Math.round(v*10000)/10),Array.from(stats.slice(0,3)),stats[1]+stats[2])
 const b=new Float64Array(5+ticks*sub*(L+2))
 b.set([sub,L,g.R,ticks,size])
 for(let i=0;i<ticks*sub;i++){
  b.set(waves.subarray(i*stride,i*stride+2),5+i*(L+2))
  b.set(waves.subarray(i*stride+3,i*stride+L+3),7+i*(L+2))
 }
 writeFileSync('build/mesh'+Math.round(size*1000)+'.bin',b)
}
