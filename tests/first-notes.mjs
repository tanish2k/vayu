// Run against a staged build with the production hostname. No request leaves
// this browser. Keep automated visits and simulated performances out of reports.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'

const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser=await chromium.launch({executablePath:process.env.CHROME||(existsSync(mac)?mac:undefined),
  args:['--mute-audio','--enable-unsafe-swiftshader']})
const origin='https://www.playtime.sh'
const errors=[]
async function scene(touch=false,privacy=false){
 const p=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:760},hasTouch:touch,reducedMotion:'reduce'})
 p.on('pageerror',e=>errors.push(e.message))
 if(privacy)await p.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}))
 await p.route('**/*',route=>{
   const u=new URL(route.request().url())
   if(u.protocol==='blob:'||u.protocol==='data:')return route.continue()
   if(u.origin===origin){
     if(u.pathname==='/_vercel/insights/script.js'){
       if(privacy)errors.push('Analytics script requested despite opt-out')
       return route.fulfill({contentType:'text/javascript',body:'/* Inspect SDK queue only. */'})
     }
     if(u.pathname==='/vayu')return route.fulfill({path:'build/publish/vayu/index.html'})
     if(/^\/vayu\/(a\/)?[a-zA-Z0-9_.-]+$/.test(u.pathname))return route.fulfill({path:'build/publish'+u.pathname})
   }
   errors.push('Unexpected request '+u.pathname)
   return route.abort()
 })
 await p.goto(origin+'/vayu?skip&via=private#top')
 await p.locator('#threshold').waitFor({state:'detached'})
 await p.waitForSelector('#firstNotes[data-step="0"]')
 return p
}
try{
 const p=await scene()
 const step=async n=>p.waitForSelector('#firstNotes[data-step="'+n+'"]')
 await p.mouse.move(980,465)
 await p.mouse.down()
 await step(1)
 await p.waitForFunction(()=>window.vaq.some(([,event])=>event.name==='Vayu first note'))
 await p.mouse.move(980,414,{steps:6})
 await step(2)
 await p.mouse.move(1050,414,{steps:6})
 await p.mouse.up()
 await step(3)
 await p.keyboard.down('Shift')
 await step(4)
 await p.keyboard.up('Shift')
 await p.locator('#firstNotes').waitFor({state:'hidden'})
 await p.locator('#playlist').click()
 await p.locator('#track1').click()
 await p.waitForFunction(()=>parseInt(document.querySelector('#elapsed').innerText.slice(2,4))>=2)
 await p.locator('#listen').click()
 await p.waitForTimeout(600)
 const events=await p.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    return window.vaq.map(([type,event])=>type==='beforeSend'?event({url:location.href}).url:event)
 })
 assert.equal(events[0],origin+'/vayu')
 assert.ok(!JSON.stringify(events).includes('private'))
 assert.equal(events.filter(e=>e.name==='Vayu first note').length,1)
 assert.equal(events.filter(e=>e.name==='Vayu track start').length,1)
 assert.equal(events.find(e=>e.name==='Vayu track start').data.piece,'Salt Meridian')
 assert.ok(events.some(e=>e.data?.kind==='Guide complete'))
 assert.ok(events.some(e=>e.name==='Vayu time'&&e.data.notes>=1&&e.data.listening_s>=1))
 await p.reload()
 await p.locator('#threshold').waitFor({state:'detached'})
 assert.ok(await p.locator('#firstNotes').isHidden())
 await p.locator('#help').click()
 await p.locator('#restartNotes').click()
 await step(0)
 await p.locator('#dismissNotes').click()
 await p.locator('#firstNotes').waitFor({state:'hidden'})
 await p.close()
 const phone=await scene(true,true)
 assert.match(await phone.locator('#firstTitle').innerText(),/Touch/)
 assert.equal(await phone.evaluate(()=>window.vaq),undefined)
 await phone.mouse.move(246,520)
 await phone.mouse.down()
 await phone.waitForSelector('#firstNotes[data-step="1"]')
 await phone.mouse.move(243,460,{steps:6})
 await phone.waitForSelector('#firstNotes[data-step="2"]')
 await phone.mouse.move(305,460,{steps:6})
 await phone.mouse.up()
 await phone.waitForSelector('#firstNotes[data-step="3"]')
 assert.match(await phone.locator('#firstTitle').innerText(),/Breath/)
 await phone.locator('#volume').hover()
 await phone.mouse.down()
 await phone.waitForSelector('#firstNotes[data-step="4"]')
 await phone.mouse.up()
 await phone.close()
 assert.deepEqual(errors,[])
 console.log('Desktop and touch layouts, replay, first note, restart and privacy checks passed.')
}finally{await browser.close()}
