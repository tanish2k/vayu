// End-to-end listening-room QA. Picks A on purpose. This checks the
// counterbalancing and local export. It is never a human listening result.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright'
import {tally} from '../../lab/breath/tally.mjs'
const bin='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROME||(existsSync(bin)?bin:undefined),headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const base=process.env.LISTEN_URL??pathToFileURL(resolve('build/breath/listen/index.html')).href
const full=process.argv.includes('--full')
const online=process.argv.includes('--demo')
const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true})
const failures=[],traffic=[],groups=[]
const site=new URL(base)
const portal=site.pathname==='/vayu/listen'
page.on('pageerror',e=>failures.push(e.message))
page.on('request',r=>{
 if(r.url()===base||!r.url().startsWith('http'))return
 const url=new URL(r.url())
 if(portal&&url.origin===site.origin&&/^\/vayu\/a\/pair-[0-9a-f]{16}\.bin$/.test(url.pathname)
    &&!url.search&&r.method()==='GET')groups.push(r.url())
 else traffic.push(r.url())
})
page.setDefaultTimeout(18000)
async function layout(label){
 const box=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth])
 assert.ok(box[0]<=box[1],label+' horizontal overflow '+box.join('/'))
}
async function download(id,encoding='utf-8'){
 const [event]=await Promise.all([page.waitForEvent('download'),page.click(id)])
 const raw=readFileSync(await event.path(),encoding)
 await event.delete()
 return raw
}
async function checkStream(note){
 // Inspect only the two comparison buffers, after decoding, fades and gain.
 // The in-memory copies never enter the instrument or a test fixture.
 await page.evaluate(()=>{
    const prototype=AudioBufferSourceNode.prototype
    const start=prototype.start
    window.comparisonClips=[]
    prototype.start=function(...args){
       if(this.buffer.sampleRate!==48000||this.buffer.numberOfChannels!==1)throw Error('Unexpected format')
       const bytes=new Uint8Array(this.buffer.getChannelData(0).buffer)
       let data=''
       for(let j=0;j<bytes.length;j+=16384)data+=String.fromCharCode(...bytes.subarray(j,j+16384))
       window.comparisonClips.push(btoa(data))
       if(window.comparisonClips.length===2)prototype.start=start
       return start.apply(this,args)
    }
 })
 await page.click('#both')
 await page.waitForFunction(()=>document.getElementById('both').textContent.includes('Play both'),null,{timeout:55000})
 assert.equal(await page.locator('#streamError').textContent(),'')
 const clips=await page.evaluate(()=>window.comparisonClips.splice(0))
 assert.equal(clips.length,2)
 const input=Buffer.concat(clips.map(data=>Buffer.from(data,'base64')))
 const python=existsSync('.venv/bin/python')?'.venv/bin/python':'python3'
 execFileSync(python,['tests/breath/decode.py',note],{input,stdio:['pipe','inherit','inherit']})
}
async function test(mode,count){
 await page.click('[data-set="'+mode+'"]')
 await page.click('#begin')
 const a=page.locator('#pick0')
 await layout(mode)
 assert.ok(await a.isDisabled())
 assert.equal(await page.locator('.focus-tools').count(),0)
 await page.click('.listen:first-child button')
 await page.waitForTimeout(100)
 await page.click('.listen:first-child button')
 assert.ok(await a.isDisabled(),'interrupting the first clip unlocked the trial')
 await page.click('#compareLink')
 await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('Finish'))
 assert.equal(await page.locator('#example').count(),0)
 for(let k=0;k<(full?count:1);k++){
   assert.ok(await a.isDisabled())
   const [left,right]=await page.locator('.listen .meta').allTextContents()
   assert.equal(left,right)
   await page.click('#both')
   await page.waitForFunction(()=>document.querySelector('#pick0:not(:disabled)'))
   assert.ok(await page.locator('#pick1').isEnabled())
   await page.check('input[name=confidence][value="1"]')
   await a.click()
 }
 if(!full){await page.click('#exit');return}
 await layout('results')
 const report=JSON.parse(await download('#export'))
 await page.click('#chance summary')
 assert.match(await page.locator('#chance').innerText(),/every balanced arrangement/)
 assert.equal(report.chance.total,6**(count/4))
 assert.equal(report.chance.histogram[count/2],report.chance.total)
 if(mode==='open'){
    assert.equal(report.contrast.difference,0)
    assert.equal(report.contrast.total,6**4)
    assert.equal(report.contrast.asExtreme,report.contrast.total)
    assert.equal(report.contrast.histogram[8],report.contrast.total)
 }else assert.ok(!('contrast' in report))
 assert.equal(report.total,count)
 assert.equal(report.correct,count/2)
 assert.match(report.stimuli,/^[0-9a-f]{64}$/)
 assert.equal(report.answers.length,count)
 assert.deepEqual(tally([report]).groups[0].overall,{correct:count/2,trials:count})
 assert.equal(report.priorExposureInTab,mode!=='open')
 const groups=new Map(),ids=new Set()
 for(const v of report.answers){
    assert.equal(v.confidence,1)
    assert.equal(v.chosen,'A')
    assert.deepEqual(v.completePlays,[1,1])
    assert.equal(v.correct,v.human==='A')
    ids.add(v.source+'/'+v.note)
    const key=v.source+'-'+v.player
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(v.human)
 }
 assert.equal(ids.size,count)
 assert.equal(groups.size,count/4)
 for(const group of groups.values())assert.equal(group.sort().join(''),'AABB')
 await page.click('#decisions summary')
 const item=report.answers.find(a=>a.player==='release')??report.answers[0]
 const link='#decisions tr:nth-child('+item.trial+') a'
 assert.equal(await page.locator('#decisions tbody a').count(),count)
 await page.click(link)
 await page.waitForSelector('#example')
 assert.equal(await page.inputValue('#example'),item.source+'/'+item.note)
 assert.equal(await page.locator('.listen:last-child .meta').textContent(),item.player==='release'?'Release':'New player')
 await page.click('#blindLink')
 assert.deepEqual(JSON.parse(await download('#export')),report)
 console.log(mode,count,'test pairs complete • unique and balanced • local export verified')
 await page.click('#again')
}
try{
 await page.goto(base)
 await page.waitForSelector('#begin')
 assert.equal(groups.length,0,'unused comparisons fetched at startup')
 await page.click('#sources')
 assert.ok(await page.locator('dialog[open]').isVisible())
 await page.keyboard.press('Escape')
 await test('open',16)
 await test('muted',8)
 assert.equal(traffic.length,0,'unexpected external traffic during blind testing')
 if(portal){
    assert.equal(groups.length,full?24:2,'expected one request per trial including both takes')
    assert.equal(new Set(groups).size,groups.length)
 }
 await page.click('#compareLink')
 await page.waitForSelector('#example')
 assert.equal(await page.locator('#example option').count(),30)
 for(const key of ['iowa/58','sol/59','straight/74','harmon/60','study/65','demo/76','demo/71']){
   await page.selectOption('#example',key)
   await page.waitForFunction(v=>location.hash==='#compare/'+v&&document.querySelector('#example').value===v,key)
   await layout(key)
   const fullNote=key.startsWith('study/')||key.startsWith('iowa/')
   assert.equal(await page.locator('.metrics tbody tr').count(),fullNote?6:4)
   if(fullNote)assert.match(await page.innerText('.metrics tbody'),/Release\s+\d+ ms/)
   await page.click('#measurements summary')
   const gaps=await page.locator('#tracking tbody td').allTextContents()
   assert.equal(gaps.length,4)
   assert.ok(parseFloat(gaps[0])<=parseFloat(gaps[1])&&parseFloat(gaps[2])<=parseFloat(gaps[3]))
   if(key==='study/65')assert.equal(gaps[0],'1.50 ¢')
   await layout('Time comparison '+key)
   await page.click('#measurements summary')
   if(key.startsWith('demo')||key.startsWith('study')){
     if(key==='study/65'){
       if(base.startsWith('http')){
         const sampler=await download('#sampler',null)
         assert.ok(sampler.equals(readFileSync('build/breath/Four-comparisons.wav')))
       }
       await page.click('[data-chart=pitch]')
       await page.click('[data-part="3"]')
       await page.click('#loop')
       await page.click('#both')
       // Release begins late on the original, uncut time axis.
       await page.waitForSelector('#cursor[opacity="1"]')
       const x=await page.getAttribute('#cursor','transform')
       assert.ok(parseFloat(x.slice(10))>200,x)
       await page.waitForSelector('.listen:last-child button.active')
       await page.waitForSelector('.listen:first-child button.active')
       await page.keyboard.press('Escape')
       assert.match(await page.textContent('#both'),/Play both/)
       await page.click('#loop')
       await page.click('[data-part="0"]')
     }
     const raw=await download('#gestures')
     assert.equal(raw,readFileSync('build/breath/bench/echo-'+key.slice(-2)+'.json','utf-8'))
     assert.ok((await page.locator('#onStage').getAttribute('href')).endsWith('#echo-'+key.slice(-2)))
     if(key==='demo/76'){
       // Even the offline suite can test a missing public reference.
       // Refuse every external request before it leaves the browser.
       const remote=url=>url.protocol==='https:'&&url.origin!==site.origin
       const block=route=>route.abort()
       await page.route(remote,block)
       await page.click('#both')
       await page.waitForFunction(()=>document.getElementById('streamError').textContent.includes('could not load'))
       await page.unroute(remote,block)
       await page.click('.listen:last-child button')
       await page.waitForSelector('.listen:last-child button.active')
       await page.waitForFunction(()=>!document.querySelector('.listen:last-child button.active'))
       assert.equal(await page.locator('#streamError').textContent(),'')
     }
     if(online&&key.startsWith('demo'))await checkStream(key.slice(-2))
   }else if(key.startsWith('iowa')||key.startsWith('sol')){
     await page.click('[data-chart=pitch]')
     await page.click('.listen:last-child button')
     await page.waitForFunction(()=>document.querySelector('#cursor[opacity="1"]')?.getAttribute('transform')!=='translate(38,0)'&&document.querySelector('#cursor[opacity="1"]'))
     await page.click('[data-chart=level]')
     assert.match(await page.locator('#plot').textContent(),/Harmonic level/)
     await page.click('#version')
     assert.equal(await page.locator('.listen:last-child .meta').textContent(),'Release')
   }
 }
 await page.selectOption('#example','fourths/cup')
 for(const mute of ['cup','straight','harmon']){
   const href='#compare/fourths/'+mute
   await page.click('a[href="'+href+'"]')
   await page.waitForFunction(m=>document.querySelector('#example').value==='fourths/'+m&&
      document.querySelector('[aria-current=true]')?.getAttribute('href')==='#compare/fourths/'+m,mute)
   await layout(href)
   assert.equal(await page.locator('#intervalRows tr').count(),7)
   assert.equal(await page.locator('.focus-list button').count(),8)
   if(portal&&mute==='cup'){
      // A partial response must neither play nor poison a later attempt.
      const paired=/\/vayu\/a\/pair-[0-9a-f]{16}\.bin$/
      await page.route(paired,r=>r.fulfill({body:'invalid',contentType:'application/octet-stream'}),{times:1})
      await page.click('#both')
      await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('could not load'))
      assert.equal(await page.locator('.listen button.active').count(),0)
      assert.equal(await page.getAttribute('#room','aria-busy'),null)
   }
   await page.click('[data-part="7"]')
   await page.click('#both')
   // Some intervals are shorter than a selector poll. Read the cursor
   // during playback of the second clip, on the same animation frame.
   const marker=await (await page.waitForFunction(()=>{
      if(!document.querySelector('.listen:last-child button.active'))return false
      return document.querySelector('#cursor[opacity="1"]')?.getAttribute('transform')
   })).jsonValue()
   assert.ok(parseFloat(marker.slice(10))>225,marker)
   await page.click('[data-part="0"]')
   await page.click('[data-measure=cents]')
   assert.match(await page.locator('#intervalRows').innerText(),/¢/)
   assert.ok((await page.locator('#onStage').getAttribute('href')).endsWith('#fourths-'+mute))
   assert.equal(await download('#gestures'),readFileSync('build/breath/bench/fourths-'+mute+'.json','utf-8'))
   await page.click('#both')
   await page.waitForSelector('#cursor[opacity="1"]')
   await page.click('[data-measure=centroid]')
   await page.waitForSelector('#cursor[opacity="1"]')
   assert.match(await page.locator('#intervalRows').innerText(),/Hz/)
   if(full)await page.waitForFunction(()=>document.getElementById('both').textContent.includes('Play both'))
   else await page.click('#both')
 }
 await page.click('.findings summary')
 await layout('across-note measurements')
 assert.equal(await page.locator('.findings tbody tr').count(),6)
 assert.deepEqual(failures,[])
 console.log('Listening controls and local files verified',online?'including public streaming':'offline')
}finally{await browser.close()}
