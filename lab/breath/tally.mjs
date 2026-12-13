// Analyse explicit, local exports. Recompute each randomisation from the
// choices and trial assignments. Report session counts, never identities.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {placements,versions} from './placements.mjs'

function validate(run){
 const {protocol,mode,priorExposureInTab,answers,stimuli}=run
 const open=mode==='open'
 const sources=open?['iowa','sol']:['straight','harmon']
 const n=open?16:8
 if(protocol!=='vayu-one-breath-1'||!(open||mode==='mutes')||typeof priorExposureInTab!=='boolean'||
    !/^[0-9a-f]{64}$/.test(stimuli)||!Array.isArray(answers)||answers.length!==n)throw Error('Expected a complete One breath export')
 const notes=new Set()
 for(const [index,a] of answers.entries()){
    if(a.trial!==index+1||!sources.includes(a.source)||!Number.isInteger(a.note)||a.note<0||a.note>127||
       !(a.player==='experimental'||(open&&a.player==='release'))||!['A','B'].includes(a.human)||
       !['A','B'].includes(a.chosen)||a.correct!==(a.human===a.chosen)||
       !Array.isArray(a.completePlays)||a.completePlays.length!==2||!a.completePlays.every(v=>Number.isInteger(v)&&v>0)||
       ![null,1,2,3].includes(a.confidence))throw Error('Incomplete or inconsistent trial '+(index+1))
    notes.add(a.source+'-'+a.note)
 }
 if(notes.size!==n||run.correct!==answers.filter(a=>a.correct).length||run.total!==n)throw Error('Invalid trial totals')
 return [...notes].sort().join('/')
}

// Independent schedules across runs. Normalise at each step instead
// of counting 1296^N as a JavaScript number.
function tail(distributions,include){
 let dist=[1]
 for(const {histogram,total} of distributions){
    const next=Array(dist.length+histogram.length-1).fill(0)
    for(const [i,p] of dist.entries())if(p){
       for(const [j,n] of histogram.entries())if(n)next[i+j]+=p*(n/total)
    }
    dist=next
 }
 const value=dist.reduce((s,p,k)=>s+(include(k)?p:0),0)
 return Number(Math.min(1,value).toPrecision(7))
}
function group(runs){
 const {mode,priorExposureInTab}=runs[0]
 const open=mode==='open'
 const rows=runs.flatMap(r=>r.answers)
 const count=list=>({correct:list.filter(a=>a.correct).length,trials:list.length})
 const overall=count(rows)
 const parts=open?['release','experimental']:['straight','harmon']
 const groups=Object.fromEntries(parts.map(k=>[k,count(rows.filter(a=>(open?a.player:a.source)===k))]))
 const result={mode,priorExposureInTab,sessions:runs.length,overall,groups,
    chanceEqualOrHigher:tail(runs.map(r=>placements(r.answers)),i=>i>=overall.correct)}
 if(open){
    const difference=groups.release.correct-groups.experimental.correct
    const histograms=runs.map(r=>versions(r.answers))
    result.versionContrast={
       releaseMinusExperimentalHits:difference,
       equalOrLargerGapEitherDirection:tail(histograms,i=>Math.abs(i-8*runs.length)>=Math.abs(difference))
    }
 }
 return result
}
export function tally(reports){
 if(!reports.length)throw Error('Pass at least one results file')
 const sets=new Map(),notes=new Map(),known=new Set()
 const stimuli=reports[0].stimuli
 for(const r of reports){
    const pitches=validate(r)
    if(r.stimuli!==stimuli||(notes.has(r.mode)&&notes.get(r.mode)!==pitches))throw Error('Different listening sets')
    notes.set(r.mode,pitches)
    const id=JSON.stringify(r.answers.map(a=>[a.source,a.note,a.player,a.human,a.chosen]))
    if(known.has(id))throw Error('Duplicate answer sequence. Check that each session is included only once.')
    known.add(id)
    const key=r.mode+'-'+r.priorExposureInTab
    if(!sets.has(key))sets.set(key,[])
    sets.get(key).push(r)
 }
 return {stimuli,groups:[...sets.values()].map(group)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
    const reports=process.argv.slice(2).map(file=>JSON.parse(readFileSync(file,'utf8')))
    console.log(JSON.stringify(tally(reports),null,2))
 }catch(error){
    console.error(error.message)
    process.exitCode=1
 }
}
