import assert from 'node:assert/strict'
import {visit} from './look.mjs'
import {journal} from '../../scripts/journal.mjs'
const content=journal()
const prefix=process.env.WEBKIT?'wk':'chrome'
const widths=[[320,565],[390,844],[568,320],[740,515],[831,1060],[1168,805],[1440,900]]
await visit(async(p,shot)=>{
 const click=selector=>p.locator(selector).first().click()
 const check=id=>p.waitForFunction(id=>location.hash==='#'+id&&document.querySelector('#leaf').dataset.page===id,id)
 const closed=()=>p.waitForFunction(()=>!location.hash&&!document.querySelector('#book').open)
 await check('timeline')
 assert.equal(await p.locator('.commits time').count(),88)
 const cold=await p.evaluate(()=>({seconds:performance.now()/1000,context:!!vayu.engine.context,distinct:new Set(Array.from(document.querySelectorAll('[id]')).map(e=>e.id)).size}))
 console.log(prefix,'cold load',cold)
 assert.equal(cold.context,false)
 await click('a[href="#research"]')
 await check('research')
 await click('a[href="#study/passages"]')
 await check('study/passages')
 await click('a[href="#data/attacks"]')
 await check('data/attacks')
 const detail=JSON.parse(await p.locator('.data').textContent())
 assert.equal(detail.overall.trials,1116)
 await p.goBack()
 await check('study/passages')
 await p.keyboard.press('Escape')
 await closed()
 for(let i=0;i<6;i++){
    await p.keyboard.press('n')
    await check('notes')
    if(i<5){await p.keyboard.press('Escape');await closed()}
 }
 await click('a[href="#prompts"]')
 assert.deepEqual(await p.locator('.words').allTextContents(),content.briefs.map(b=>b.text))
 await p.keyboard.press('a')
 assert.equal(await p.evaluate(()=>!!vayu.engine.context),false)
 const screens=['notes','research','timeline','prompts','credits','measurements',
    ...content.papers.map(x=>'study/'+x.id),...Object.keys(content.results).map(id=>'data/'+id)]
 for(const [width,height] of widths){
    await p.setViewportSize({width,height})
    const problems=await p.evaluate(ids=>{
       const b=vayu.ui.book,root=document.getElementById('leaf'),bad=[]
       for(const id of ids){
          b.display(id,false)
          for(const d of root.querySelectorAll('details'))d.open=true
          if(root.scrollWidth>root.clientWidth+1||root.scrollHeight<root.clientHeight-1)bad.push([id,root.clientWidth,root.scrollWidth])
          for(const t of root.querySelectorAll('time'))if(t.getBoundingClientRect().height>30)bad.push([id,t.textContent])
          for(const a of root.querySelectorAll('a[href^="#"]'))if(!ids.includes(a.hash.slice(1)))bad.push([id,'missing link',a.hash])
          for(const a of root.querySelectorAll('a:not([href^="#"])'))if(!['https:','http:'].includes(a.protocol)||!a.rel.includes('noopener'))bad.push([id,'link',a.href])
          if(!root.querySelector('h2'))bad.push([id,'missing title'])
       }
       return bad.slice(0,6)
    },screens)
    assert.deepEqual(problems,[],width+'×'+height+' '+JSON.stringify(problems))
 }
 console.log(screens.length*widths.length,'pages and layouts')
 await p.keyboard.press('n')
 await closed()
 await click('#about')
 await check('notes')
 await click('a[href="#research"]')
 await click('a[href="#study/vayubell"]')
 await p.evaluate(()=>vayu.engine.level(0))
 await click('[data-visit]')
 await closed()
 await p.waitForFunction(()=>vayu.d.part==='bell'&&vayu.d.meridian>.95)
 await p.keyboard.down('a')
 await p.waitForFunction(()=>vayu.engine.ready&&vayu.state.frequency>90)
 await p.keyboard.press('t')
 await p.waitForFunction(()=>vayu.state.locked)
 await p.waitForTimeout(485)
 const pitch=await p.evaluate(()=>vayu.state.frequency)
 await p.keyboard.up('a')
 assert.ok(Math.abs(1200*Math.log2(pitch/440) - 100*(65-69))<25,'Frequency '+pitch)
 console.log(prefix,'bell section, measured',pitch.toFixed(2),'Hz')
 await p.keyboard.press('Escape')
 await p.keyboard.press('Slash')
 await click('#readNotes')
 await check('notes')
 await click('#closeNotes')
 await closed()
 console.log('Notebook and launch passed')
},{width:1200,height:730,query:'test&live&skip&loader#timeline',reducedMotion:'reduce'})
