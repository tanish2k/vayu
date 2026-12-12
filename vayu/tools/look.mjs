import {chromium,webkit} from 'playwright'
import {existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
export const url=process.env.VAYU_URL||pathToFileURL(resolve('Vayu.html')).href
export async function visit(run,{width=1440,height=810,query='test',video=false,errors=true,...other}={}){
 const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
 const browser=process.env.WEBKIT?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(chrome)?chrome:undefined),
 args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 const page=await browser.newPage({viewport:{width,height},acceptDownloads:true,...(video?{recordVideo:{dir:'build/vayu',size:{width,height}}}:{}),...other})
 const messages=[]
 page.on('pageerror',e=>{messages.push(e.message);console.error(e)})
 page.on('console',x=>{
   if(x.type()==='error'){messages.push(x.text());console.error(x.text().slice(0,2300))}
   else if(!x.text().includes('GPU stall'))console.log(x.text().slice(0,1000))
 })
 page.setDefaultTimeout(Number(process.env.TIMEOUT)||30000)
 const shot=async(label,...params)=>{
    if(params.length)console.log(label,JSON.stringify(await page.evaluate(args=>window.vayu.test(...args),params)))
    await page.screenshot({path:resolve('build/vayu',label+'.png')})
 }
 try{
   await page.goto(url+(query?'?'+query:''))
   await page.waitForFunction(()=>window.vayu||document.querySelector('#threshold.fault'))
   if(!await page.evaluate(()=>!!window.vayu))throw Error(await page.locator('#phase').innerText())
   await page.evaluate(()=>document.fonts.ready)
   await run(page,shot)
   if(errors&&messages.length)throw Error(messages.join('\n'))
 }finally{await page.close();await browser.close()}
}
