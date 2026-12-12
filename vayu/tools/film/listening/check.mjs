import {chromium,webkit} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const wk=process.env.WEBKIT==='1'
const dir='build/Listening',kit=JSON.parse(readFileSync(join(dir,'support/tracks.json')))
const folder='build/film/listening-check/'
mkdirSync(folder,{recursive:true})
const root=pathToFileURL(resolve(dir,'index.html')).href
const web=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio']})
const errors=[]
try{
 const tab=await web.newPage({viewport:{width:1430,height:935},deviceScaleFactor:1})
 const $=s=>tab.locator(s)
 tab.setDefaultTimeout(24000)
 tab.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
 tab.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 await tab.addInitScript(()=>{document.addEventListener('DOMContentLoaded',()=>{document.querySelector('#audio').muted=true})})
 await tab.goto(root)
 await tab.waitForFunction(()=>isFinite(document.querySelector('audio').duration))
 await tab.evaluate(async()=>{await document.fonts.ready;await document.querySelector('img').decode()})
 const duration=await tab.evaluate(()=>document.querySelector('audio').duration)
 console.log('Duration',duration,'Rows',await $('.row').count(),errors)
 assert.ok(Math.abs(duration-kit.total*.001)<.01)
 const snap=async name=>tab.screenshot({path:folder+(wk?'wk-':'')+name+'.png',fullPage:true})
 await snap('desk')
 const press=async id=>$('#'+id).click()
 const wait=async (id,playing=true)=>tab.waitForFunction(({id,playing})=>{
    const a=document.getElementById('audio'),t=takeData.tracks[id],ms=1000*a.currentTime
    return (a.paused!==playing)&&current===id&&ms>=t.start+(playing?75:-1)&&ms<=t.end+1
 },{id,playing})
 assert.equal(await $('.row').count(),8)
 await press('toggle')
 await wait(0)
 await press('toggle')
 await wait(0,false)
 await press('next')
 await wait(1,false)
 await press('prev')
 await wait(0,false)
 await press('repeat')
 await press('toggle')
 await $('#time').fill('13025')
 await tab.waitForFunction(()=>phase<.25&&!document.querySelector('audio').paused)
 await press('repeat')
 await $('#time').fill('13000')
 await wait(1)
 for(let i=0;i<8;i++){
   await $('.row').nth(i).click()
   await wait(i)
   assert.equal(await $('#name').innerText(),kit.tracks[i].name)
   assert.equal(await $('#hint').innerText(),kit.tracks[i].note)
 }
 await $('#time').fill('36000')
 await tab.waitForFunction(()=>phase>.406)
 await press('toggle')
 await wait(7,false)
 await snap('solo')
 await press('reset')
 await wait(7,false)
 await tab.keyboard.press('Shift+ArrowLeft')
 await wait(6,false)
 await tab.keyboard.press('Shift+ArrowRight')
 await wait(7,false)
 await $('#time').fill(process.argv.includes('--edge')?'87910':'87450')
 await press('toggle')
 await tab.waitForFunction(()=>finished&&document.querySelector('#toggle').getAttribute('aria-label')==='Play')
 await press('toggle')
 await wait(0)
 await press('toggle')
 for(const [width,height] of [[1660,940],[1280,720],[1024,768],[840,790],[736,820],[735,830],[430,914],[390,840],[320,634]]){
   await tab.setViewportSize({width,height})
   await tab.evaluate(()=>scrollTo(0,0))
   const test=await tab.evaluate(()=>{
     const spill=[...document.querySelectorAll('.row,.inst,button,footer,a,h1,#name,canvas,.when,.num,.by')].filter(q=>{
        const t=q.getBoundingClientRect()
        return t.width&&(t.left< -1||t.right>innerWidth+1||q.scrollWidth>q.clientWidth+2&&q.clientWidth>0)
     }).map(q=>q.outerHTML.slice(0,85))
     return [document.body.scrollWidth-innerWidth,...spill]
   })
   if(test[0]>1||test.length>1)errors.push([width,...test])
   const controls=await $('#toggle').boundingBox()
   if(controls.y+controls.height>height)errors.push([width,'Play is below the fold',controls])
   if([1280,736,390,320].includes(width))await snap('layout-'+width)
 }
 console.log('All chapters, seek, repeat, advance and nine widths',errors.slice(0,4))
 assert.deepEqual(errors,[])
}finally{await web.close()}
