import {test} from 'node:test'
import assert from 'node:assert/strict'
import {placements,versions} from '../../lab/breath/placements.mjs'

const group=(source,player,choices)=>Array.from('ABBA',(human,i)=>({source,player,human,chosen:choices[i]}))

test('a fixed response is exactly chance for every balanced answer key',()=>{
 const rows=['iowa','sol'].flatMap(s=>['experimental','release'].flatMap(p=>group(s,p,'AAAA')))
 const r=placements(rows)
 assert.equal(r.total,6**4)
 assert.equal(r.histogram[8],r.total)
 assert.equal(r.equalOrHigher,r.total)
})

test('a perfect response has only one compatible key, including both muted groups',()=>{
 const a=group('straight','experimental','ABBA')
 const b=group('harmon','experimental','ABBA')
 assert.deepEqual(placements(a),{histogram:[1,0,4,0,1],total:6,equalOrHigher:1})
 assert.deepEqual(placements([...a,...b]),{histogram:[1,0,8,0,18,0,8,0,1],total:36,equalOrHigher:1})
 assert.throws(()=>placements([...a,...a]))
 assert.throws(()=>placements(b.slice(1)))
})

test('asymmetric listener choices can score an odd number',()=>{
 assert.deepEqual(placements(group('iowa','experimental','AAAB')),{histogram:[0,3,0,3,0],total:6,equalOrHigher:6})
})

test('player reassignment preserves the pitches, sources and human sides',()=>{
 const rows=['iowa','sol'].flatMap(s=>[...group(s,'release','ABBA'),...group(s,'experimental','BAAB')])
 const result=versions(rows)
 assert.equal(result.total,1296)
 assert.equal(result.difference,8)
 assert.equal(result.asExtreme,2)
 assert.deepEqual(result.histogram,result.histogram.slice().reverse())
 assert.equal(versions(rows.map(a=>({...a,player:a.player==='release'?'experimental':'release'}))).difference,-8)
 const fixed=versions(rows.map(a=>({...a,chosen:'A'})))
 assert.equal(fixed.difference,0)
 assert.equal(fixed.histogram[8],1296)
 assert.equal(fixed.asExtreme,1296)
 assert.throws(()=>versions(rows.slice(0,8)))
})
