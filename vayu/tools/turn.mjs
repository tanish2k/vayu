// Assemble the reflected wave, outgoing partial waves, pressure and volume
// velocity at sixteen stations from one impulse on the candidate bell.
import {field} from '../../engine/bell/field.ts'
import {resolve,maximum,defaultBell} from '../../engine/bell/kernel.ts'
import {ordinate} from '../../engine/bell/meridian.ts'
import {stations} from '../../engine/bell/mesh.ts'
import {readFileSync,writeFileSync} from 'node:fs'
const root='build/vayu/'
const {exports:e}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.env.FIELD||'engine/native/radiation.wasm')))
const size=Number(process.env.SIZE||1.35)
for(const file of process.argv.slice(2)){
 const t=performance.now()
 const path=root+'turn-'+file
 const turn=file==='original'?undefined:JSON.parse(readFileSync(path+'.json'))
 const blend=process.env.BLEND===undefined?undefined:Number(process.env.BLEND)
 const profile=turn?[7.5,...stations.map(x=>ordinate(turn,x*1e3))]:[7.5,...defaultBell.slice(1)]
 const f=field(e,profile.slice(1),size,588,0,1,turn,blend)
 const {out,peak}=resolve(f,profile)
 const result={file,size,blend,points:f.grid.points.length,sub:f.sub,volume:f.info[7]*1.e6,residual:f.info[5],peak,max:maximum(out),ms:performance.now()-t,profile}
 console.log(file, result.points, result.sub, result.volume.toFixed(2)+' ml',result.residual.toExponential(3),peak.toFixed(5),result.max.toFixed(7), Math.round(result.ms)+' ms')
 const tag=process.env.LABEL||''
 writeFileSync(path+tag+'.dat',out)
 writeFileSync(path+tag+'-report.json',JSON.stringify(result)+'\n')
}
