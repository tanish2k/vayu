import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {lowpass,resolve,N} from '../../engine/bell/kernel.ts'
import {triangulate,step,stations} from '../../engine/bell/mesh.ts'
import {ordinate} from '../../engine/bell/meridian.ts'

const out='build/vayu/plane/'
mkdirSync(out,{recursive:true})
const wall=JSON.parse(readFileSync('engine/bell/spun.json'))
const profile=[7.5,...stations.map(x=>ordinate(wall,x*1e3))]
const grid=triangulate(profile.slice(1),.000765,0,.00054,wall)
const {points,inlet,rim,tri,dome,R}=grid
const L=Math.min(78,Math.ceil(7+R*2*Math.PI*14500/346.2))
const args=[points.length,tri.length/3,inlet[0],inlet.length,rim.length,dome[0],dome.length,L,R,588,1]
const probes=Array.from({length:12},(_,i)=>{
    const z=step*61*(i/11-1)
    return grid.axis.concat(0,inlet[0]).reduce((a,j)=>Math.abs(points[j][0]-z)<Math.abs(points[a][0]-z)?j:a,0)
})
const sub=22
if(process.argv.includes('--grid')){
    writeFileSync(out+'grid.json',JSON.stringify({args,probes,profile,sub,wall:grid.drawn,original:wall}))
    writeFileSync(out+'xy',Float64Array.from(points.flat()))
    writeFileSync(out+'tri',Int32Array.from(tri))
    writeFileSync(out+'filter',lowpass(sub))
}else{
    const buffer=readFileSync(out+'waves')
    const waves=new Float64Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/8)
    const tr=new Float64Array(N*2)
    const {out:impulse}=resolve({waves,L,stride:107,ticks:588,sub,grid},profile,undefined,tr)
    const lines=readFileSync('engine/native/Spun.inc','utf8').trim().split('spun[size]={')[1].split('};')[0].trim().split(',').filter(Boolean).map(parseFloat)
    const bank=Float32Array.from(lines)
    const max=Math.max(...bank.map((x,i)=>Math.abs(x-impulse[i])))
    console.log(bank.length,'coefficients, max WASM vs lab error',max)
    if(max>1.e-6||bank.length!==impulse.length)throw Error('Impulse repeatability')
    writeFileSync(out+'travel',tr)
    writeFileSync(out+'bank',bank)
}
