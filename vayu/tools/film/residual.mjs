// The authored gestures are calculated at full JS precision. Check
// how any last-place differences in the browser affect 24-bit audio.
import {readFileSync,writeFileSync} from 'node:fs'
import {wave,readScore,compile} from '../../../build/wind.mjs'
import assert from 'node:assert/strict'
const root='build/film/'
const take=readScore(readFileSync(root+'proof-ui/from-player.sotto.json','utf8'))
const cache=root+'score-from-public.wav'
const generated=process.argv.includes('--from-cache')?readFileSync(cache):Buffer.from(wave(await compile(),take))
writeFileSync(cache,generated)
const raw=readFileSync(root+'source.wav')
assert.ok(readFileSync(root+'proof-ui/performance.wav').equals(raw),'The imported take has changed')
assert.equal(raw.length,generated.length)
let first=-1,changes=0,maximum=0,residual=0,signal=0
for(let i=44;i<raw.length;i+=3){
   const a=raw.readIntLE(i,3),b=generated.readIntLE(i,3)
   if(a!==b){changes++;if(first<0)first=Math.floor((i-44)/6)}
   maximum=Math.max(Math.abs(a-b),maximum)
   residual+=(a-b)**2
   signal+=a*a
}
const samples=(raw.length-44)/6
const report={fromFile:'identical',samples,channels:2,first,changes,maximum,
   ratioDB:residual?10*Math.log10(signal/residual):null,
   levelDBFS:residual?10*Math.log10(residual/(2*samples)/8388607**2):null}
writeFileSync(root+'comparison.json',JSON.stringify(report,null,2)+'\n')
console.log(report)
assert.ok(maximum<=1)
