// Use a disposable browser context and only the visible controls.
// Test a public build with VAYU_URL=https://playtime.sh/vayu.
import {chromium} from 'playwright'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const home=process.env.VAYU_URL||'http://127.0.0.1:4179/vayu'
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||
   (existsSync(chrome)?chrome:undefined),args:['--mute-audio','--enable-unsafe-swiftshader']})
const dir='build/film/proof-ui/'
const target='Three-feet-away.sotto.json'
const digest=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
mkdirSync(dir,{recursive:true})
try{
    const page=await browser.newPage({viewport:{width:1280,height:720},acceptDownloads:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(90000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
    const click=q=>page.locator(q).click()
    async function download(q,name){
        const got=page.waitForEvent('download',{timeout:240000})
        await click(q)
        const d=await got
        await d.saveAs(dir+name)
        console.log(name,d.suggestedFilename(),digest(dir+name))
    }
    await page.goto(home,{waitUntil:'domcontentloaded'})
    await page.locator('#threshold').waitFor({state:'detached'})
    await click('#replay')
    await page.selectOption('#take','-3')
    const name=await page.locator('#take option:checked').innerText()
    assert.ok(name.startsWith('Three feet away')&&name.includes('1:28'),name)
    await click('#more')
    await download('#saveScore','from-player.sotto.json')
    assert.deepEqual(JSON.parse(readFileSync(dir+'from-player.sotto.json')),JSON.parse(readFileSync('build/film/'+target)))
    // Import into this test profile, then start playback from the new take.
    await click('#more')
    const picker=page.waitForEvent('filechooser')
    await click('#openScore')
    await (await picker).setFiles(resolve('build/film/'+target))
    await page.waitForFunction(()=>Number(document.getElementById('take').value)>0)
    await click('#rewind')
    await page.waitForFunction(()=>document.querySelector('#concert').textContent.includes('F4'))
    await page.screenshot({path:dir+'heard.png'})
    console.log('Replayed imported gestures',await page.locator('#pitch').innerText())
    await click('#listen')
    await download('#print','performance.wav')
    assert.equal(digest(dir+'performance.wav'),digest('build/film/source.wav'))
    console.log('Export matches all samples of the original performance',digest(dir+'performance.wav'))
    await page.reload({waitUntil:'domcontentloaded'})
    await page.locator('#threshold').waitFor({state:'detached'})
    await click('#replay')
    await page.waitForFunction(()=>document.querySelectorAll('#take option').length===5)
    const entry=page.locator('#take optgroup[label="My takes"] option')
    assert.equal(await entry.count(),1)
    assert.equal(await entry.innerText(),name)
    assert.deepEqual(errors,[])
    console.log('Saved in a temporary IndexedDB profile and read back after reload')
}finally{await browser.close()}
