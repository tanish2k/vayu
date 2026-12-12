// Archive only the measured columns displayed in the instrument. This
// command is separate from the web build. See VAYU.md for prerequisites.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
process.chdir(join(dirname(fileURLToPath(import.meta.url)),'..'))
const text=key=>read('build/vayu/'+key,'utf8').trim()
const save=(name,data)=>write('docs/results/'+name+'.json',JSON.stringify(data,null,2)+'\n')
const {rows}=JSON.parse(text('compare-'+(process.argv[2]||'full')+'.json'))
assert.equal(rows.length,1116)
const pitches=Array.from(new Set(rows.map(q=>q.note)))
assert.equal(pitches.length,31)
const quantile=(a,t)=>a.toSorted((x,y)=>x-y)[Math.floor(t*a.length)]
const measure=r=>{
 const c=r.map(q=>q.return.cents)
 return {trials:r.length,medianAbsolute:quantile(c.map(Math.abs),.5),minCents:Math.min(...c),maxCents:Math.max(...c),
         minVoicedFraction:Math.min(...r.map(q=>q.return.voiced)),safetyTrips:r.reduce((a,x)=>a+x.return.fail,0),
         outliers:r.filter(q=>Math.abs(q.return.cents)>15||q.return.voiced<.7).length}
}
save('attacks',{source:'vayu/tools/intonation.mjs --full',model:'VĀYU • concert B♭ trumpet',units:'Sounding MIDI number and cents from equal temperament at A4 = 440 Hz',
   method:'Upper median of valid pitch estimates after 420 ms. Count an outlier above 15 cents or below 70% voiced observations.',
   effort:[...new Set(rows.map(q=>q.v))],seeds:[...new Set(rows.map(q=>q.seed))],overall:measure(rows),
   perNote:pitches.map(n=>({soundingMidi:n,...measure(rows.filter(q=>q.note===n))}))})
save('passages',{
   models:'Diagnostics at nominal test slide lengths. See tests/wind and vayu/tools/reactance.py.',
   increment:'DC phase length of the matched test section, relative to a straight reference. Columns show buttons 1, 2 and 3.',
   fields:'Errors in the scattering coefficients, internal pressure and normalized velocity. Limits in Hz.',
   ...Object.fromEntries(['ports','gate','cavity'].map(n=>[n,text('validation/'+n+'.txt').split('\n')]))
})
save('meridian',{source:'vayu/tools/modes.py',units:'Relative L2 errors as fractions',relativeColumns:['pressure','axial velocity','radial velocity'],
   testColumns:['disk pressure','volume velocity','on-axis inlet pressure','on-axis rim pressure'],bands:'Lower and upper frequencies in Hz',
   ...JSON.parse(text('plane/map.json'))})
