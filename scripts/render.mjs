// No post processing. Sum, space, and level are set by the physics and the score.
import fs from 'node:fs'
import {pieces,perform,stats,wav} from './kit.mjs'
import {createHash} from 'node:crypto'
const args=process.argv.slice(2)
const release=args.includes('--release')
const dir=release?'demos':'build/performances'
fs.mkdirSync(dir,{recursive:true})
const manifest=[]
for(let i=0;i<pieces.length;i++){
 const a=pieces[i]
 if(args.filter(x=>!x.startsWith('--')).length&&!args.includes(a.id))continue
 const t=performance.now()
 let minL=10,peak=0,flow=0,lipContact=0,active=0
 const data=perform(a,128,(v)=>{
   minL=Math.min(minL,v[3]);peak=Math.max(peak,v[14])
   flow=Math.max(flow,v[4])
   if(v[13]>90){active++;lipContact+=v[5]<=0}
 })
 const name=String(i+1).padStart(2,'0')+'   '+a.title+'.wav'
 const elapsed=performance.now()-t
 const buf=Buffer.from(await wav([data],48000).arrayBuffer())
 const sum=createHash('sha256').update(buf).digest('hex')
 fs.writeFileSync(dir+'/'+name,buf)
 const s=stats(data)
 if(s.peak<.01||s.peak>.751||minL<-.01)throw Error(a.title+' outside working range')
 const log={name,seconds:a.duration/1000,rmsDB:20*Math.log10(s.rms),peakDB:20*Math.log10(s.peak),unlimitedPeak:peak,
     minLitres:minL,maxMeanFlow:flow,sha256:sum}
 console.log(name,log.seconds+'s',log.rmsDB.toFixed(2),'dB RMS',log.peakDB.toFixed(2),'dBFS peak','max before clamp',peak.toFixed(4),Math.round(a.duration/elapsed)+'×')
 manifest.push(log)
}
if(manifest.length===pieces.length)fs.writeFileSync(release?'docs/results/performances.json':'build/performances.json',JSON.stringify(manifest,null,2)+'\n')
