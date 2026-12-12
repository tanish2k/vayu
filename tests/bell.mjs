// Actual Worker and AudioWorklet, including the offline file transport.
import {visit} from './chrome.mjs'
import assert from 'node:assert/strict'
export async function bell(p,shot){
 const at=s=>p.locator(s)
 const press=async k=>at('#'+k).click()
 const state=async()=>[await at('#pitch').textContent(),await at('#graphInfo').textContent(),await at('#status').textContent()]
 const edit=async(k,x)=>{
   const c=at('#in-'+k)
   await c.fill(String(x));await c.press('Enter')
 }
 let workers=0
 p.on('worker',()=>workers++)
 await press('choose')
 await at('.list').filter({hasText:'B♭ trumpet'}).click()
 await at('[data-view=profile]').click()
 await press('latch')
 await press('blow')
 await p.waitForTimeout(520)
 console.log('initial',await state())
 await press('settings')
 for(const [k,v] of [['b11',78],['b10',37],['b9',20],['b8',15],['b7',12]])await edit(k,v)
 await press('hide')
 await p.mouse.move(2,2)
 await p.waitForFunction(()=>/nodes/.test(document.querySelector('#graphInfo').textContent))
 const observed=await state()
 console.log('solved',observed)
 assert.equal(workers,1)
 assert.equal(observed[2],'Sounding')
 assert.ok(parseFloat(observed[0])>100)
 await shot('solved')
 await press('latch')
 await press('reset')
 await p.waitForTimeout(550)
 assert.doesNotMatch(await at('#graphInfo').textContent(),/nodes/)
}
await visit(bell)
