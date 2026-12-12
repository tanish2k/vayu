// Visit the release with no automation flags in its URL. Verify the UI
// from the outside, on the default production canvas and audio path.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const url=process.env.VAYU_URL||'http://127.0.0.1:4179/vayu'
const name=process.argv[2]||'live'
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(chrome)?chrome:undefined),args:['--mute-audio','--enable-unsafe-swiftshader']})
mkdirSync('build/vayu',{recursive:true})
const problems=[]
const prefix='build/vayu/'+name
const shots=async(p,where)=>p.screenshot({path:prefix+'-'+where+'.png'})
const start=Date.now()
try{
 const p=await b.newPage({viewport:{width:1440,height:810}})
 p.on('pageerror',e=>problems.push(e.message))
 p.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,170))})
 const assets=[]
 p.on('response',r=>{if(r.url().includes('/vayu/a/'))assets.push([new URL(r.url()).pathname.split('/').pop(),r.status()])})
 await p.addInitScript(()=>{
    window.steps=[]
    new MutationObserver(()=>{
       const progress=document.querySelector('.intake')
       if(progress)window.steps.push(Number(progress.getAttribute('aria-valuenow')))
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['aria-valuenow']})
 })
 const response=await p.goto(url,{waitUntil:'domcontentloaded'})
 assert.equal(response?.status(),200)
 await p.locator('#threshold').waitFor({state:'detached'})
 const ready=Date.now()-start
 const steps=await p.evaluate(()=>window.steps)
 assert(steps.length>1&&steps.at(-1)===100&&steps.every((x,i)=>!i||x>=steps[i-1]),'loader '+steps)
 assert.equal(await p.evaluate(()=>typeof window.vayu),'undefined')
 console.log('Ready',p.url(),ready+' ms',steps.length,'progress steps',assets.length,'resources')
 await shots(p,'arrival')
 await p.locator('#play').waitFor({state:'visible'})
 await p.waitForTimeout(780)
 await shots(p,'stage')
 const k=p.keyboard,click=s=>p.locator(s).first().click()
 await k.down('a')
 await p.waitForFunction(()=>document.querySelector('#cents').textContent.includes('¢')&&document.querySelector('#concert').textContent.includes('F4'))
 await k.down('k')
 await p.waitForFunction(()=>document.querySelector('#concert').textContent.includes('E4'))
 await p.waitForTimeout(350)
 console.log('K',await p.locator('#pitch').innerText(),await p.locator('#driving').innerText())
 await shots(p,'sustain')
 await k.up('k')
 await k.up('a')
 await k.press('n')
 await click('.index a[href="#research"]')
 await click('.paperlink[href="#study/vayubell"]')
 await click('[data-visit]')
 await k.down('a')
 await k.press('t')
 await p.waitForFunction(()=>document.querySelector('#slowLabel').textContent.includes('Hz'))
 await p.waitForTimeout(965)
 await shots(p,'section')
 await k.up('a')
 await k.press('Escape')
 await k.press('t')
 await click('#replay')
 await p.waitForTimeout(515)
 await shots(p,'replay')
 await click('#play')
 const plan=new Set((await response.text()).match(/\/vayu\/a\/[A-Za-z0-9_]+-[0-9a-f]{16}\.(?:bin|js)/g)?.map(s=>s.split('/').pop()))
 assert(plan.size>=14&&[...plan].some(f=>f.startsWith('lobes-')))
 assert.deepEqual(new Set(assets.map(([file])=>file)),plan)
 assert.equal(assets.length,plan.size)
 assert.ok(assets.every(([,s])=>s===200))
 assert.deepEqual(problems,[])
 console.log('Release passed')
 if(process.argv.includes('--fault')){
    const bad=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
    const errors=[]
    bad.on('pageerror',e=>errors.push(e.message))
    bad.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
    await bad.route('**/vayu/a/figure-*.bin',async rule=>{
       const source=await rule.fetch()
       const body=await source.body()
       body[0]^=1
       await rule.fulfill({response:source,body})
    },{times:1})
    await bad.goto(url)
    await bad.locator('#retry').waitFor()
    await shots(bad,'fault')
    assert.ok(errors.some(m=>m.includes('Changed resource')),errors.join(' '))
    errors.length=0
    await Promise.all([bad.waitForEvent('domcontentloaded'),bad.locator('#retry').click()])
    try{
        await bad.waitForFunction(()=>!document.querySelector('#threshold')||document.querySelector('#threshold.fault'))
        assert.deepEqual(errors,[])
        await bad.locator('#play').waitFor({state:'visible'})
    }catch(e){
        console.log('Retry',errors,await bad.locator('#phase').allTextContents())
        await shots(bad,'retry-failed')
        throw e
    }
    await shots(bad,'narrow')
    console.log('Intake recovered on retry')
 }
}finally{
 if(problems.length)console.log(problems)
 await b.close()
}
