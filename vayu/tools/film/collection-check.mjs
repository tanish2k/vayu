// Open the release as a local file and test the common camera clock.
import {chromium,webkit} from 'playwright'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const full=process.argv[2],root=full||'build/film/collection-preview'
const url=pathToFileURL(resolve(root,'index.html'))
const reports='build/film/collection-check'
const prefix=process.env.WEBKIT?'webkit-':'chrome-'
mkdirSync(reports,{recursive:true})
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({
 executablePath:process.env.CHROME||(existsSync(chrome)?chrome:undefined),args:['--mute-audio']})
try{
 const p=await browser.newPage({viewport:{width:1440,height:870},reducedMotion:'reduce',offline:true})
 const errors=[]
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 p.setDefaultTimeout(14000)
 const el=id=>p.locator('#'+id),snap=(label,all=false)=>p.screenshot({path:reports+'/'+prefix+label+'.png',fullPage:all})
 await p.goto(url.href)
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,x=>x.decode()))})
 await snap('room',true)
 const reference=JSON.parse(readFileSync(full?join(root,'Verification/depth/measurements.json'):'build/film/depth-sides/comparison.json','utf8'))
 const sensor=await p.evaluate(()=>data)
 assert.equal(sensor.fps,reference.fps)
 assert.deepEqual(sensor.points,reference.rows.map(s=>[s.gas,s.pressure]))
 if(full){
    const resources=await p.evaluate(()=>[...document.querySelectorAll('[href],[src]')].map(x=>x.src||x.href).filter(x=>typeof x==='string'&&x.startsWith('file:')))
    for(const r of resources)assert.ok(existsSync(fileURLToPath(r)),r)
    console.log('Local resources',resources.length)
 }
 const fit=async section=>{
    const result=await p.evaluate(()=>{
       const w=innerWidth,problems=[]
       if(document.body.scrollWidth>w)problems.push('page too wide '+w)
       for(const child of document.querySelectorAll('a,button,p,h1,h2,.views,.legend,#plot,.transport,nav,small')){
         const r=child.getBoundingClientRect()
         if(!r.width)continue
         if(r.left< -1||r.right>w+1)problems.push('horizontal overflow '+child.outerHTML.slice(0,60))
         if(child.closest('#study, #intro')&&r.bottom>document.querySelector('#room').getBoundingClientRect().bottom)
            problems.push('cropped at bottom '+child.tagName)
       }
       const boxes=['header','#intro','#study','#back','.doors'].map(q=>document.querySelector(q).getBoundingClientRect()).filter(r=>r.width>0)
       for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1))
           if(a.bottom>b.top+1&&b.bottom>a.top+1&&a.right>b.left+1&&b.right>a.left+1)
              problems.push('overlap '+a.top+' '+b.top)
       const control=document.querySelector('.transport').getBoundingClientRect()
       if(w<=430&&innerHeight>=568&&control.bottom>innerHeight+1)problems.push('controls below screen')
       if(w>800){
          const titles=[...document.querySelectorAll('.card h2')].map(el=>el.getBoundingClientRect().top)
          if(Math.max(...titles)-Math.min(...titles)>2)problems.push('uneven row')
       }
       return problems
    })
    if(result.length)errors.push({section,result})
 }
 const time=()=>el('comparison').evaluate(x=>x.currentTime)
 const start=async()=>{
    await el('hear').click()
    await p.waitForFunction(()=>document.getElementById('comparison').currentTime>.14)
    assert.equal(await el('new').getAttribute('aria-pressed'),'true')
 }
 await start()
 assert.equal(await el('comparison').evaluate(v=>v.duration),7.4)
 // The first A/B switch must not reload the movie, skip or rewind.
 const first=await time()
 await el('old').click()
 const second=await time()
 assert.ok(second>=first&&second<first+2)
 assert.ok(await el('comparison').evaluate(v=>!v.paused))
 await el('new').click()
 const seek=async index=>{
    await el('seek').fill(String(index))
    await p.waitForFunction(i=>{
       const v=document.querySelector('video')
       return v.paused&&!v.seeking&&Math.abs(v.currentTime-(i+.5)/30)<.001
    },index)
    const row=reference.rows[index]
    assert.equal(await el('air').textContent(),row.gas.toFixed(2)+' L')
    assert.equal(await el('pressure').textContent(),(row.pressure/1000).toFixed(2).replace('-','−')+' kPa')
    assert.equal(await el('seek').inputValue(),String(index))
    const t=(index+.5)/30
    assert.equal(await el('caption').textContent(),sensor.cues.find(c=>t>=c[0]&&t<c[1])?.[2]||'')
 }
 for(const i of [4,9,24,25,26,104,106,107,108,211,215,221,0,48])await seek(i)
 await el('seek').blur()
 await snap('glass')
 const current=await time()
 await el('old').click()
 assert.equal(await time(),current)
 await snap('before')
 await p.keyboard.press('ArrowRight')
 assert.equal(await time(),current)
 assert.equal(await el('new').getAttribute('aria-pressed'),'true')
 await p.keyboard.press('Escape')
 assert.ok(await el('comparison').evaluate(v=>v.paused))
 assert.ok(await el('hear').evaluate(e=>e===document.activeElement))
 console.log('Matched all',sensor.points.length,'sensor pairs, playing and paused switches, cue edges and return to the room')
 for(const [width,height] of [[1920,1080],[1440,870],[1111,784],[960,650],[804,727],[768,1024],[620,840],[390,840],[375,667],[320,568],[844,390]]){
    await p.setViewportSize({width,height})
    await fit('room '+width)
    if([804,390].includes(width))await snap('room-'+width,true)
    await start()
    await seek(48)
    await el('seek').blur()
    await p.evaluate(()=>window.scrollTo(0,0))
    await fit('preview '+width)
    if([804,390,320].includes(width))await snap('glass-'+width)
    if(width===390){
       await seek(218)
       await el('pause').click()
       await p.waitForFunction(()=>document.querySelector('video').ended)
       await el('pause').click()
       await p.waitForFunction(()=>!document.querySelector('video').paused&&document.querySelector('video').currentTime<2)
    }
    await el('back').click()
 }
 console.log('Eleven sizes. Errors',JSON.stringify(errors))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
