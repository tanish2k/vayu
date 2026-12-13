import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tally} from '../../lab/breath/tally.mjs'

// Deterministic examples only. No results from listeners are included.
function example(mode,priorExposureInTab=false,flip=false){
 const open=mode==='open',answers=[]
 for(const source of open?['iowa','sol']:['straight','harmon']){
    for(let i=0;i<(open?8:4);i++){
       const human=(i%4<2)!==flip?'A':'B'
       const player=i<4?'experimental':'release'
       const chosen=i<4&&open?(human==='A'?'B':'A'):human
       answers.push({trial:answers.length+1,source,note:60+i,player,human,chosen,
          completePlays:[1,1],correct:human===chosen,confidence:null})
    }
 }
 return {protocol:'vayu-one-breath-1',mode,priorExposureInTab,answers,stimuli:'f'.repeat(64),total:answers.length,correct:8}
}

test('combining independent schedules preserves the exact extremes',()=>{
 const {groups:[open,mutes,practice]}=tally([example('open'),example('open',false,true),
    example('mutes'),example('mutes',false,true),example('open',true,true)].map((r,i)=>{
       if(i===4){
          r.answers.reverse().forEach((a,j)=>a.trial=j+1)
       }
       return r
    }))
 assert.equal(open.sessions,2)
 assert.deepEqual(open.groups,{release:{correct:16,trials:16},experimental:{correct:0,trials:16}})
 assert.ok(Math.abs(open.versionContrast.equalOrLargerGapEitherDirection-2/1296**2)<1e-12)
 assert.ok(Math.abs(mutes.chanceEqualOrHigher-1/36**2)<1e-10)
 assert.equal(mutes.versionContrast,undefined)
 assert.equal(practice.sessions,1)
 assert.equal(practice.priorExposureInTab,true)
})
test('duplicate reports, changed clips and incomplete answers cannot be pooled',()=>{
 const a=example('open'),b=example('open',false,true)
 assert.throws(()=>tally([]))
 assert.throws(()=>tally([a,a]),/Duplicate/)
 assert.throws(()=>tally([a,{...b,stimuli:'e'.repeat(64)}]),/Different/)
 assert.throws(()=>tally([{...a,correct:9}]),/totals/)
 b.answers[0].completePlays[0]=0
 assert.throws(()=>tally([b]),/trial 1/)
})
