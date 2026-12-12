// Exercise the release folder directly from file://. Intercept only the
// test context's copy action, leaving the system clipboard untouched.
import {chromium,webkit} from 'playwright'
import {existsSync,mkdirSync,statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {thread,short,pictures} from './posts.mjs'
const dir=process.argv[2]||'build/Launch'
const file=pathToFileURL(resolve(dir,'index.html'))
const place='build/film/page-check'
mkdirSync(place,{recursive:true})
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROME||
     (existsSync(chrome)?chrome:undefined),args:['--mute-audio']})
const errors=[]
const work=dir.endsWith('workprint')
const prefix=dir.split('/').at(-1)+(process.env.WEBKIT?'-wk':'')
try{
   const page=await browser.newPage({viewport:{width:1440,height:925},reducedMotion:'reduce',acceptDownloads:true})
   page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
   page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,164));errors.push(m.text().slice(0,164))}})
   page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
   await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}}})
   })
   const get=q=>page.locator(q)
   const click=q=>get(q).first().click()
   const read=()=>page.evaluate(()=>window.copied)
   const snap=async(label,selector)=>{
      const f=place+'/'+prefix+'-'+label+'.png'
      await page.evaluate(async()=>{await document.fonts.ready})
      if(selector)await get(selector).screenshot({path:f})
      else await page.screenshot({path:f})
   }
   const fit=async tag=>{
      const spill=await page.evaluate(()=>{
         const ww=innerWidth
         return {body:document.body.scrollWidth-ww,items:[...document.querySelectorAll('button,a,blockquote,h1,h2,video,#description,.file,.meta')].filter(b=>{
            const r=b.getBoundingClientRect()
            return r.width>0&&(r.right>ww+1||r.left< -1||b.scrollWidth>b.clientWidth+2&&b.clientWidth>0)
         }).map(q=>q.outerHTML.slice(0,130)).slice(0,4)}
      })
      if(spill.body>1||spill.items.length)errors.push({tag,spill})
   }
   await page.goto(file.href)
   await get('#post').waitFor()
   await page.evaluate(()=>document.fonts.ready)
   await snap('film')
   assert.equal(await get('#gallery figure').count(),10)
   const sources=await page.evaluate(()=>[...document.querySelectorAll('a[download],img,link,video,audio')].filter(e=>!e.matches('#large,#saveImage,[hidden]')).map(e=>e.getAttribute('href')||e.getAttribute('src')))
   for(const src of sources)assert.ok(src&&existsSync(join(dir,src)),src)
   const testMovie=async (tall,duration,cues)=>{
      await click(tall?'#tall':'#wide')
      await click('#watch')
      await page.waitForFunction(()=>document.querySelector('video').currentTime>.065,null,{timeout:10000})
      const durationRead=await get('video').evaluate(e=>{e.pause();e.textTracks[0].mode='hidden';return e.duration})
      assert.ok(Math.abs(durationRead-duration)<.01,durationRead+' vs '+duration)
      if(!work){
         const size=await get('#screen').evaluate(v=>[v.videoWidth,v.videoHeight])
         assert.deepEqual(size,tall?[1062,1888]:[1920,1080])
         const output=await get('#download').getAttribute('href')
         assert.equal(output,tall?'Vayu-Portrait.mp4':'Vayu-X.mp4')
         const master=await get('#master').getAttribute('href')
         const available=existsSync(join(dir,'Vayu-4K.mp4'))
         assert.equal(master,available?(tall?'Vayu-Portrait-HD.mp4':'Vayu-4K.mp4'):null)
         if(master)assert.ok(existsSync(join(dir,master)))
      }
      await page.waitForFunction(n=>document.querySelector('video').textTracks[0]?.cues?.length===n,cues,{timeout:8000})
      console.log('Plays',duration,'s. Captions',cues)
   }
   await testMovie(false,88,36)
   await testMovie(true,23.9,9)
   await click('details summary')
   await get('.chapters button').nth(7).click()
   await page.waitForFunction(()=>document.querySelector('video').currentTime>42)
   await get('video').evaluate(v=>v.pause())
   await click('details summary')
   await click('#copy')
   assert.equal(await read(),short)
   await click('#series')
   for(const [i,t] of thread.entries()){
      if(i>0)await click('#next')
      await click('#copy')
      assert.equal(await read(),t.text)
      if(i===1)await snap('draft','#drafts')
      if(t.images.length){
         assert.equal(await get('#attachments img').count(),t.images.length)
         await click('.copyalt')
         assert.equal(await read(),t.images[0].alt)
      }
   }
   assert.ok(await get('#next').isDisabled())
   await get('#gallery figure').nth(3).getByRole('button').click()
   await click('#copyAlt')
   assert.equal(await read(),pictures[3].alt)
   await page.keyboard.press('ArrowRight')
   assert.equal(await get('#description').innerText(),pictures[4].alt)
   await page.keyboard.press('Escape')
   await snap('stills','#stills')
   await get('#divider').scrollIntoViewIfNeeded()
   await page.evaluate(()=>Promise.all([...document.querySelectorAll('#glass img')].map(i=>i.decode())))
   await snap('glass','#depth')
   if(!work){
      await click('#motion')
      await page.waitForFunction(()=>document.querySelector('#duo video')?.currentTime>.075)
      const depth=await get('#duo video').evaluate(e=>{e.pause();e.textTracks[0].mode='hidden';return e.duration})
      assert.ok(Math.abs(depth-7.4)<.01)
      await page.waitForFunction(()=>document.querySelector('#duo video').textTracks[0].cues?.length===3)
      await fit('Two panes')
      const step=async n=>{
         await page.waitForFunction(index=>{
            const e=document.querySelector('#duo video')
            return e.paused&&!e.seeking&&Math.abs(e.currentTime-(index+.5)/30)<.001
         },n,{timeout:5000})
         assert.equal(await get('#scan').inputValue(),String(n))
      }
      await get('#scan').fill('35')
      await step(35)
      await page.waitForFunction(()=>document.querySelector('#spoken').textContent==='[A low note dips and returns]',null,{timeout:5000})
      await get('#scan').focus()
      await page.keyboard.press('ArrowRight')
      await step(36)
      await click('#quiet')
      assert.equal(await get('#duo video').evaluate(v=>v.muted),true)
      await page.keyboard.press('ArrowLeft')
      await step(35)
      await click('#quiet')
      assert.equal(await get('#duo video').evaluate(v=>v.muted),false)
      await get('#scan').focus()
      await page.keyboard.press('End')
      await step(221)
      await page.keyboard.press('Home')
      await step(0)
      await page.keyboard.press('Space')
      await page.waitForFunction(()=>document.querySelector('#duo video').currentTime>.1)
      await click('#roll')
      assert.equal(await get('#duo video').evaluate(v=>v.paused),true)
      await get('#scan').fill('137')
      await step(137)
      await page.waitForFunction(()=>document.querySelector('#spoken').textContent==='[The sustained note slowly fades]',null,{timeout:5000})
      await snap('duo')
      await click('#stopDepth')
      await get('#duo video').waitFor({state:'detached'})
      console.log('Matched views play. Captions',3)
   }
   const testDuo=async label=>{
      await click('#motion')
      await page.waitForFunction(()=>document.querySelector('#duo video')?.currentTime>.075)
      await get('#scan').fill('48')
      await page.waitForFunction(()=>document.querySelector('#spoken').textContent==='[A low note dips and returns]',null,{timeout:5000})
      await page.waitForFunction(()=>!document.querySelector('#duo video').seeking)
      await get('#scan').blur()
      assert.equal(await get('#pair').isVisible(),label.startsWith('phone'))
      await fit(label)
      const overflow=await get('#duo').evaluate(d=>[d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight,d.querySelector('video').controls])
      assert.deepEqual(overflow,[0,0,false])
      await snap('duo-'+label)
      await page.keyboard.press('Escape')
      await get('#duo video').waitFor({state:'detached'})
   }
   if(!work){
      await page.setViewportSize({width:844,height:390})
      await testDuo('landscape')
   }
   await get('#divider').focus()
   await page.keyboard.press('End')
   assert.equal(await get('#glass').evaluate(e=>e.style.getPropertyValue('--pos')),'100%')
   await page.keyboard.press('Home')
   assert.equal(await get('#divider').inputValue(),'0')
   await page.keyboard.press('ArrowRight')
   assert.equal(await get('#divider').inputValue(),'1')
   await get('#divider').fill('42')
   await get('#divider').blur()
   for(const width of [1440,1024,840,710,620,390,320]){
       await page.setViewportSize({width,height:width>1000?864:830})
       await click('#one')
       await click('#tall')
       await fit(width+'/portrait')
       if(width===390){await page.evaluate(()=>window.scrollTo(0,0));await snap('phone-portrait')}
       await click('#wide')
       await page.evaluate(()=>window.scrollTo(0,0))
       await fit(width+'/film')
       if(width===390)await snap('phone')
       await click('#series');await click('#next')
       await fit(width+'/thread')
       if(!work&&width<=390)await testDuo('phone-'+width)
       if(width===390){await snap('thread-phone','#drafts');await snap('glass-phone','#depth')}
       await get('#gallery figure').nth(0).getByRole('button').click()
       await fit(width+'/lightbox')
       await click('#dismiss')
   }
   const urls=await page.evaluate(()=>[...document.querySelectorAll('#gallery img')].map(i=>i.getAttribute('src')))
   for(const url of urls)assert.ok(statSync(join(dir,url)).size>10000)
   if(!work)for(const item of pictures)assert.ok(statSync(join(dir,'stills',item.file)).size<5000000)
   console.log('Checked all notes, copies, media, captions and seven widths',errors.slice(0,4))
   assert.deepEqual(errors,[])
}finally{await browser.close()}
